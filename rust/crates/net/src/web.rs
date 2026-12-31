//! What every request shares: encrypted only, no redirect, no proxy, and errors without an address.

use std::time::Duration;

use reqwest::{Client, redirect::Policy};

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

    /// An address where nobody listens.
    pub(crate) fn closed() -> String {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        format!("http://{}", listener.local_addr().unwrap())
    }
}
