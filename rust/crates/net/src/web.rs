//! What every request shares: encrypted only, no redirect, no proxy, and errors without an address.

use std::time::Duration;

use reqwest::{Client, RequestBuilder, Response, redirect::Policy};

/// Answers that mean "slow down".
pub(crate) const TOO_MANY: [u16; 2] = [418, 429];

pub(crate) fn client(https_only: bool, timeout: Duration) -> Client {
    Client::builder()
        .https_only(https_only)
        .redirect(Policy::none())
        .no_proxy() // a key goes straight to its service, whatever the environment says
        .timeout(timeout)
        .build()
        .expect("Windows provides encryption")
}

/// How often a request is tried again, and how long after the connection was cut.
const RETRIES: usize = 4;
const PAUSE: Duration = Duration::from_millis(100);

/// Sends a request that only reads. When the connection is cut before an answer has begun, it is tried again.
///
/// Between one in ten and one in three new connections to Binance were cut within 40 ms on 2026-12-31, from Node too.
/// Browsers try again without a word. Alpaca's never were.
pub(crate) async fn send(request: RequestBuilder) -> reqwest::Result<Response> {
    for _ in 0..RETRIES {
        let again = request.try_clone().expect("a request without a body");
        match again.send().await {
            Err(e) if e.is_request() && !e.is_timeout() => tokio::time::sleep(PAUSE).await,
            done => return done,
        }
    }
    request.send().await
}

pub(crate) enum Broken {
    TimedOut,
    NoConnection,
    Interrupted,
}

/// Keeps only the kind of the error. reqwest's own text contains the address.
pub(crate) fn broken(error: &reqwest::Error) -> Broken {
    if error.is_timeout() {
        Broken::TimedOut
    } else if error.is_connect() {
        Broken::NoConnection
    } else {
        Broken::Interrupted
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use std::{
        io::{Read, Write},
        net::TcpListener,
        thread::{self, JoinHandle},
    };

    use super::*;

    /// Answers one request with `answer` and returns what was asked.
    pub(crate) fn server(answer: String) -> (String, JoinHandle<String>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = format!("http://{}", listener.local_addr().unwrap());
        let asked = thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut request = Vec::new();
            let mut part = [0; 4096];
            while !request.windows(4).any(|w| w == b"\r\n\r\n") {
                let n = stream.read(&mut part).unwrap();
                request.extend_from_slice(&part[..n]);
            }
            stream.write_all(answer.as_bytes()).unwrap();
            String::from_utf8(request).unwrap()
        });
        (address, asked)
    }

    pub(crate) fn reply(status: &str, headers: &str, body: &str) -> String {
        format!(
            "HTTP/1.1 {status}\r\n{headers}content-length: {}\r\nconnection: close\r\n\r\n{body}",
            body.len()
        )
    }

    /// Cuts every connection once something was read from it, after sending `answer`. Returns how many there were
    /// until none came for a while.
    fn cutting(answer: &'static str) -> (String, JoinHandle<usize>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap().to_string();
        let cut = thread::spawn(move || {
            let (mut count, mut quiet) = (0, 0);
            listener.set_nonblocking(true).unwrap();
            while quiet < 100 {
                if let Ok((mut stream, _)) = listener.accept() {
                    stream.set_nonblocking(false).unwrap();
                    assert!(stream.read(&mut [0; 4096]).unwrap() > 0);
                    stream.write_all(answer.as_bytes()).unwrap();
                    (count, quiet) = (count + 1, 0);
                }
                quiet += 1;
                thread::sleep(Duration::from_millis(10));
            }
            count
        });
        (address, cut)
    }

    #[tokio::test]
    async fn a_connection_that_is_cut_is_tried_again() {
        let client = client(false, Duration::from_secs(5));
        for scheme in ["https", "http"] {
            let (address, cut) = cutting("");
            let error = send(client.get(format!("{scheme}://{address}"))).await.unwrap_err();
            assert!(!error.is_timeout(), "{scheme}");
            assert_eq!(cut.join().unwrap(), RETRIES + 1, "{scheme}");
        }
    }

    #[tokio::test]
    async fn an_answer_that_has_begun_is_not_asked_for_again() {
        for answer in [
            "HTTP/1.1 200 OK\r\ncontent-length: 100\r\n\r\nhalf",
            "HTTP/1.1 429 Too Many Requests\r\ncontent-length: 0\r\n\r\n",
        ] {
            let (address, cut) = cutting(answer);
            let client = client(false, Duration::from_secs(5));
            let answer = send(client.get(format!("http://{address}"))).await.unwrap();
            let _ = answer.text().await;
            assert_eq!(cut.join().unwrap(), 1);
        }
    }

    /// An address where nobody listens.
    pub(crate) fn closed() -> String {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        format!("http://{}", listener.local_addr().unwrap())
    }
}
