//! Alpaca market data and the US trading calendar. The trading host also serves orders, positions and the account.
//! There is no path for them here, so nothing can ask for them.

use std::{
    fmt,
    path::{Path, PathBuf},
    time::Duration,
};

use reqwest::{Client, header::HeaderValue, redirect::Policy};

use crate::keys::{self, Keys};

const DATA: &str = "https://data.alpaca.markets";
const TRADING: &str = "https://paper-api.alpaca.markets";
const TIMEOUT: Duration = Duration::from_secs(20);

/// The complete list of what can be asked.
#[derive(Clone, Copy, Debug)]
pub enum AlpacaPath {
    Calendar,
    Snapshots,
    Bars,
}

/// Why there is no answer. The words are for the screen: no address, no key, nothing Alpaca wrote.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Failure {
    NoKeys,
    UnusableKeys,
    NoConnection,
    TimedOut,
    Status(u16),
    Interrupted,
}

impl fmt::Display for Failure {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Failure::NoKeys => write!(f, "ALPACA_KEY_ID / ALPACA_SECRET_KEY missing from .env"),
            Failure::UnusableKeys => write!(f, "the Alpaca keys in .env contain characters that can't be sent"),
            Failure::NoConnection => write!(f, "no connection to Alpaca"),
            Failure::TimedOut => write!(f, "Alpaca did not answer within {} seconds", TIMEOUT.as_secs()),
            Failure::Status(s @ (401 | 403)) => write!(f, "Alpaca refused the keys or the request (HTTP {s})"),
            Failure::Status(429) => write!(f, "Alpaca asks for fewer requests (HTTP 429)"),
            Failure::Status(s) => write!(f, "Alpaca answered with an error (HTTP {s})"),
            Failure::Interrupted => write!(f, "Alpaca's answer broke off"),
        }
    }
}

impl std::error::Error for Failure {}

pub struct Alpaca {
    client: Client,
    environment: keys::Environment,
    project: PathBuf,
    data: String,
    trading: String,
}

impl Alpaca {
    /// `project` is the folder that holds `.env`.
    pub fn new(project: &Path) -> Alpaca {
        Self::at(project, keys::environment, DATA, TRADING, true)
    }

    fn at(project: &Path, environment: keys::Environment, data: &str, trading: &str, https_only: bool) -> Alpaca {
        let client = Client::builder()
            .https_only(https_only)
            .redirect(Policy::none())
            .no_proxy() // a key goes straight to Alpaca, whatever the environment says
            .timeout(TIMEOUT)
            .build()
            .expect("Windows provides encryption");
        Alpaca {
            client,
            environment,
            project: project.to_owned(),
            data: data.to_owned(),
            trading: trading.to_owned(),
        }
    }

    /// The answer as Alpaca wrote it, or the reason there is none.
    pub async fn get(&self, path: AlpacaPath, query: &[(&str, &str)]) -> Result<String, Failure> {
        let address = match path {
            AlpacaPath::Calendar => format!("{}/v2/calendar", self.trading),
            AlpacaPath::Snapshots => format!("{}/v2/stocks/snapshots", self.data),
            AlpacaPath::Bars => format!("{}/v2/stocks/bars", self.data),
        };
        let keys = Keys::read(&self.project, self.environment).ok_or(Failure::NoKeys)?;
        let answer = self
            .client
            .get(address)
            .query(query)
            .header("APCA-API-KEY-ID", secret(&keys.id)?)
            .header("APCA-API-SECRET-KEY", secret(&keys.secret)?)
            .send()
            .await
            .map_err(|e| failure(&e))?;
        if answer.status().as_u16() != 200 {
            return Err(Failure::Status(answer.status().as_u16()));
        }
        answer.text().await.map_err(|e| failure(&e))
    }
}

fn secret(key: &str) -> Result<HeaderValue, Failure> {
    let mut value = HeaderValue::from_str(key).map_err(|_| Failure::UnusableKeys)?;
    value.set_sensitive(true);
    Ok(value)
}

/// Keeps only the kind of the error. reqwest's own text contains the address.
fn failure(error: &reqwest::Error) -> Failure {
    if error.is_timeout() {
        Failure::TimedOut
    } else if error.is_connect() {
        Failure::NoConnection
    } else {
        Failure::Interrupted
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use std::{
        fs,
        io::{Read, Write},
        net::TcpListener,
        thread::{self, JoinHandle},
    };

    use super::*;

    const ID: &str = "dummy-id-1f6c";
    const SECRET: &str = "dummy-secret-90ab";

    /// A new empty folder.
    pub(crate) fn folder(name: &str) -> PathBuf {
        let folder = std::env::temp_dir().join(format!("trading-platform-net-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&folder);
        fs::create_dir_all(&folder).unwrap();
        folder
    }

    /// Never looks at the real environment: these tests talk to a plain server on this PC.
    fn local(project: &Path, address: &str, https_only: bool) -> Alpaca {
        Alpaca::at(project, |_| None, address, address, https_only)
    }

    /// Answers one request with `answer` and returns what was asked.
    fn server(answer: String) -> (String, JoinHandle<String>) {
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

    fn reply(status: &str, headers: &str, body: &str) -> String {
        format!(
            "HTTP/1.1 {status}\r\n{headers}content-length: {}\r\nconnection: close\r\n\r\n{body}",
            body.len()
        )
    }

    fn with_keys(name: &str) -> PathBuf {
        let project = folder(name);
        fs::write(
            project.join(".env"),
            format!("ALPACA_KEY_ID={ID}\nALPACA_SECRET_KEY={SECRET}\n"),
        )
        .unwrap();
        project
    }

    #[tokio::test]
    async fn asks_with_get_at_the_fixed_path_and_sends_both_keys() {
        for (path, line) in [
            (AlpacaPath::Calendar, "GET /v2/calendar?a=x%2Cy%26z HTTP/1.1"),
            (AlpacaPath::Snapshots, "GET /v2/stocks/snapshots?a=x%2Cy%26z HTTP/1.1"),
            (AlpacaPath::Bars, "GET /v2/stocks/bars?a=x%2Cy%26z HTTP/1.1"),
        ] {
            let project = with_keys("asks");
            let (address, asked) = server(reply("200 OK", "", "[1.10]"));
            let alpaca = local(&project, &address, false);
            assert_eq!(alpaca.get(path, &[("a", "x,y&z")]).await.unwrap(), "[1.10]");
            let asked = asked.join().unwrap();
            fs::remove_dir_all(project).unwrap();
            assert_eq!(asked.lines().next(), Some(line));
            assert!(asked.contains(&format!("apca-api-key-id: {ID}")));
            assert!(asked.contains(&format!("apca-api-secret-key: {SECRET}")));
        }
    }

    #[tokio::test]
    async fn every_other_status_is_a_failure_without_alpacas_words() {
        for (status, headers) in [
            ("302 Found", "location: http://127.0.0.1:1/elsewhere\r\n"), // not followed
            ("204 No Content", ""),
            ("401 Unauthorized", ""),
            ("429 Too Many Requests", ""),
            ("500 Internal Server Error", ""),
        ] {
            let project = with_keys("status");
            let (address, _asked) = server(reply(status, headers, SECRET));
            let failure = local(&project, &address, false)
                .get(AlpacaPath::Bars, &[])
                .await
                .unwrap_err();
            fs::remove_dir_all(project).unwrap();
            assert_eq!(failure, Failure::Status(status[..3].parse().unwrap()));
            assert!(!format!("{failure} {failure:?}").contains(SECRET));
        }
    }

    #[tokio::test]
    async fn no_failure_shows_a_key_or_an_address() {
        let project = with_keys("quiet");
        let closed = {
            let listener = TcpListener::bind("127.0.0.1:0").unwrap();
            format!("http://{}", listener.local_addr().unwrap())
        };
        let ask = async |address: &str, https_only| {
            local(&project, address, https_only)
                .get(AlpacaPath::Snapshots, &[("symbols", "NVDA")])
                .await
                .unwrap_err()
        };
        let mut failures = vec![(ask(&closed, false).await, Failure::NoConnection)];
        let (address, _asked) = server("HTTP/1.1 200 OK\r\ncontent-length: 50\r\n\r\nhalf".to_owned());
        failures.push((ask(&address, false).await, Failure::Interrupted));
        // A plain address is refused before anything is sent.
        failures.push((ask(&closed, true).await, Failure::Interrupted));
        fs::write(project.join(".env"), "ALPACA_KEY_ID=a\u{1}b\nALPACA_SECRET_KEY=c\n").unwrap();
        failures.push((ask(&closed, false).await, Failure::UnusableKeys));
        fs::write(project.join(".env"), "").unwrap();
        failures.push((ask(&closed, false).await, Failure::NoKeys));
        fs::remove_dir_all(&project).unwrap();
        for (failure, expected) in failures {
            assert_eq!(failure, expected);
            let words = format!("{failure} {failure:?}");
            for hidden in [ID, SECRET, "http:", "https:", "127.0.0.1", "/v2", "NVDA"] {
                assert!(!words.contains(hidden), "{words}");
            }
        }
    }

    /// The tests in `test/stocks.test.js` for the proxy, turned round: these three are all there is.
    #[test]
    fn the_real_hosts_are_encrypted_and_fixed() {
        let alpaca = Alpaca::new(Path::new("."));
        assert_eq!(alpaca.data, "https://data.alpaca.markets");
        assert_eq!(alpaca.trading, "https://paper-api.alpaca.markets");
    }
}
