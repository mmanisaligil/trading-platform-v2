//! Binance's public market data for USDT-M futures. No key, and no path here places, changes or reads an order.

use std::{fmt, time::Duration};

use reqwest::{Client, Response};

use crate::web;

const FUTURES: &str = "https://fapi.binance.com";
const TIMEOUT: Duration = Duration::from_secs(20);

/// The complete list of what can be asked.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BinancePath {
    ExchangeInfo,
    Ticker24h,
    PremiumIndex,
    BookTicker,
    LastPrice,
}

/// Why there is no answer. The words are for the screen: no address, and nothing Binance wrote.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BinanceFailure {
    NoConnection,
    TimedOut,
    Interrupted,
    /// `retry_after` is how many seconds Binance wants to be left alone, if it said so.
    Status {
        status: u16,
        retry_after: Option<u64>,
    },
}

impl BinanceFailure {
    /// Asking again can help. After a refusal it can turn a rate limit into a ban.
    pub fn lost_connection(self) -> bool {
        !matches!(self, BinanceFailure::Status { .. })
    }
}

impl fmt::Display for BinanceFailure {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            BinanceFailure::NoConnection => write!(f, "no connection to Binance"),
            BinanceFailure::TimedOut => write!(f, "Binance did not answer within {} seconds", TIMEOUT.as_secs()),
            BinanceFailure::Interrupted => write!(f, "Binance's answer broke off"),
            BinanceFailure::Status { status, .. } if web::TOO_MANY.contains(status) => {
                write!(f, "Binance asks for fewer requests (HTTP {status})")
            }
            BinanceFailure::Status { status, .. } => write!(f, "Binance refused the request (HTTP {status})"),
        }
    }
}

impl std::error::Error for BinanceFailure {}

/// `weight` is the request weight Binance counted for this address in the current minute.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BinanceAnswer {
    pub text: String,
    pub weight: Option<u32>,
}

pub struct Binance {
    client: Client,
    futures: String,
}

impl Default for Binance {
    fn default() -> Binance {
        Self::at(FUTURES, true)
    }
}

impl Binance {
    fn at(futures: &str, https_only: bool) -> Binance {
        Binance {
            client: web::client(https_only, TIMEOUT),
            futures: futures.to_owned(),
        }
    }

    /// The answer as Binance wrote it, or the reason there is none.
    pub async fn get(&self, path: BinancePath, query: &[(&str, &str)]) -> Result<BinanceAnswer, BinanceFailure> {
        let path = match path {
            BinancePath::ExchangeInfo => "/fapi/v1/exchangeInfo",
            BinancePath::Ticker24h => "/fapi/v1/ticker/24hr",
            BinancePath::PremiumIndex => "/fapi/v1/premiumIndex",
            BinancePath::BookTicker => "/fapi/v1/ticker/bookTicker",
            BinancePath::LastPrice => "/fapi/v1/ticker/price",
        };
        let answer = self
            .client
            .get(format!("{}{path}", self.futures))
            .query(query)
            .send()
            .await
            .map_err(|e| failure(&e))?;
        let status = answer.status().as_u16();
        if status != 200 {
            return Err(BinanceFailure::Status {
                status,
                retry_after: number(&answer, "retry-after"),
            });
        }
        let weight = number(&answer, "x-mbx-used-weight-1m");
        let text = answer.text().await.map_err(|e| failure(&e))?;
        Ok(BinanceAnswer { text, weight })
    }
}

fn number<T: std::str::FromStr>(answer: &Response, header: &str) -> Option<T> {
    answer.headers().get(header)?.to_str().ok()?.trim().parse().ok()
}

fn failure(error: &reqwest::Error) -> BinanceFailure {
    match web::broken(error) {
        web::Broken::TimedOut => BinanceFailure::TimedOut,
        web::Broken::NoConnection => BinanceFailure::NoConnection,
        web::Broken::Interrupted => BinanceFailure::Interrupted,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::web::tests::{closed, reply, server};

    #[tokio::test]
    async fn asks_with_get_at_the_fixed_path_without_a_key_and_reads_the_weight() {
        for (path, line) in [
            (BinancePath::ExchangeInfo, "GET /fapi/v1/exchangeInfo?a=x%26z HTTP/1.1"),
            (BinancePath::Ticker24h, "GET /fapi/v1/ticker/24hr?a=x%26z HTTP/1.1"),
            (BinancePath::PremiumIndex, "GET /fapi/v1/premiumIndex?a=x%26z HTTP/1.1"),
            (
                BinancePath::BookTicker,
                "GET /fapi/v1/ticker/bookTicker?a=x%26z HTTP/1.1",
            ),
            (BinancePath::LastPrice, "GET /fapi/v1/ticker/price?a=x%26z HTTP/1.1"),
        ] {
            let (address, asked) = server(reply("200 OK", "x-mbx-used-weight-1m: 41\r\n", "[1.10]"));
            let answer = Binance::at(&address, false).get(path, &[("a", "x&z")]).await.unwrap();
            assert_eq!((answer.text.as_str(), answer.weight), ("[1.10]", Some(41)));
            let asked = asked.join().unwrap().to_lowercase();
            assert_eq!(asked.lines().next(), Some(line.to_lowercase().as_str()));
            assert!(!asked.contains("key") && !asked.contains("signature"), "{asked}");
        }
    }

    #[tokio::test]
    async fn a_refusal_keeps_its_status_and_the_pause_but_not_binances_words() {
        for (status, headers, retry_after) in [
            ("302 Found", "location: http://127.0.0.1:1/elsewhere\r\n", None), // not followed
            ("204 No Content", "", None),
            ("400 Bad Request", "", None),
            ("418 I'm a teapot", "retry-after: 120\r\n", Some(120)),
            ("429 Too Many Requests", "retry-after: soon\r\n", None),
            ("500 Internal Server Error", "", None),
        ] {
            let (address, _asked) = server(reply(status, headers, "their words"));
            let failure = Binance::at(&address, false)
                .get(BinancePath::Ticker24h, &[])
                .await
                .unwrap_err();
            let number = status[..3].parse().unwrap();
            assert_eq!(
                failure,
                BinanceFailure::Status {
                    status: number,
                    retry_after
                }
            );
            assert!(!failure.lost_connection());
            assert!(!failure.to_string().contains("their words"));
        }
    }

    #[tokio::test]
    async fn a_lost_connection_is_told_apart_and_shows_no_address() {
        let ask = async |address: &str, https_only| {
            Binance::at(address, https_only)
                .get(BinancePath::LastPrice, &[("symbol", "NVDAUSDT")])
                .await
                .unwrap_err()
        };
        let (half, _asked) = server("HTTP/1.1 200 OK\r\ncontent-length: 50\r\n\r\nhalf".to_owned());
        for (failure, expected) in [
            (ask(&closed(), false).await, BinanceFailure::NoConnection),
            (ask(&half, false).await, BinanceFailure::Interrupted),
            // A plain address is refused before anything is sent.
            (ask(&closed(), true).await, BinanceFailure::Interrupted),
        ] {
            assert_eq!(failure, expected);
            assert!(failure.lost_connection());
            let words = format!("{failure} {failure:?}");
            for hidden in ["http:", "https:", "127.0.0.1", "/fapi", "NVDA"] {
                assert!(!words.contains(hidden), "{words}");
            }
        }
    }

    #[test]
    fn the_real_host_is_encrypted_and_fixed() {
        assert_eq!(Binance::default().futures, "https://fapi.binance.com");
    }
}
