//! What the stock hub asks Binance: every US-equity contract with its prices, and one contract's last price.
//!
//! After `getJSON` and `fetchEquityPerps` in `src/adapters/binance.js`. Answers are handed on as Binance wrote them;
//! `stocks-live` reads them. One thing is stricter here: when Binance asks for a pause, no request at all is sent
//! until it is over. The page only stops the request that was refused.

use std::{
    fmt,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

use net::{BinanceAnswer, BinanceFailure, BinancePath};
use serde::{Deserialize, de::IgnoredAny};

/// The contract list is about 1 MB and changes only when something is listed.
const LIST_LASTS: Duration = Duration::from_secs(3600);
const RETRIES: u32 = 3;
/// A longer pause is reported at once. The page waited silently, even for hours.
const LONGEST_WAIT: u64 = 10;

/// A contract such as `NVDAUSDT`.
#[derive(Clone, Debug, Deserialize)]
#[serde(try_from = "String")]
pub struct Symbol(String);

impl Symbol {
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl TryFrom<String> for Symbol {
    type Error = &'static str;
    fn try_from(text: String) -> Result<Symbol, Self::Error> {
        let good = |b: u8| b.is_ascii_uppercase() || b.is_ascii_digit();
        if (5..=20).contains(&text.len()) && text.bytes().all(good) {
            Ok(Symbol(text))
        } else {
            Err("not a contract")
        }
    }
}

/// Why there is no data, in words for the screen.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Problem {
    Net(BinanceFailure),
    /// Binance asked for a pause that isn't over. Nothing was sent.
    Pausing {
        seconds: u64,
    },
    NotData,
}

impl Problem {
    /// Asking again by itself is fine. After a refusal it can turn a rate limit into a ban.
    pub fn lost_connection(self) -> bool {
        matches!(self, Problem::Net(failure) if failure.lost_connection())
    }
}

impl fmt::Display for Problem {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Problem::Net(failure) => failure.fmt(f),
            Problem::Pausing { seconds } => write!(f, "Binance asked for a pause, {seconds} seconds left"),
            Problem::NotData => write!(f, "Binance answered with something other than the data asked for"),
        }
    }
}

impl std::error::Error for Problem {}

/// The four answers `stocks-live` joins into contracts with prices.
#[derive(Clone, Debug)]
pub struct Market {
    pub info: Arc<str>,
    pub tickers: String,
    pub premium: String,
    pub book: String,
    /// The request weight Binance counted in this minute, the highest of the four answers.
    pub weight: Option<u32>,
}

/// Who sends the requests. `net::Binance`, or a script in the tests.
pub trait Ask: Send + Sync {
    fn ask(
        &self,
        path: BinancePath,
        query: &[(&str, &str)],
    ) -> impl Future<Output = Result<BinanceAnswer, BinanceFailure>> + Send;
}

impl Ask for net::Binance {
    async fn ask(&self, path: BinancePath, query: &[(&str, &str)]) -> Result<BinanceAnswer, BinanceFailure> {
        self.get(path, query).await
    }
}

pub struct Binance<A = net::Binance> {
    net: A,
    /// Held while the list is fetched, so that two questions at once fetch it once.
    list: tokio::sync::Mutex<Option<(Instant, Arc<str>)>>,
    pause_until: Mutex<Option<Instant>>,
    /// One second. Shorter in the tests.
    second: Duration,
}

impl Default for Binance {
    fn default() -> Binance {
        Binance::through(net::Binance::default(), Duration::from_secs(1))
    }
}

impl<A: Ask> Binance<A> {
    fn through(net: A, second: Duration) -> Binance<A> {
        Binance {
            net,
            list: tokio::sync::Mutex::new(None),
            pause_until: Mutex::new(None),
            second,
        }
    }

    /// Every contract, its day, its funding and its best prices. If one of the four fails, there is no answer.
    pub async fn market(&self) -> Result<Market, Problem> {
        let ((info, a), tickers, premium, book) = tokio::try_join!(
            self.list(),
            self.get(BinancePath::Ticker24h, &[]),
            self.get(BinancePath::PremiumIndex, &[]),
            self.get(BinancePath::BookTicker, &[]),
        )?;
        let weight = a.max(tickers.weight).max(premium.weight).max(book.weight);
        Ok(Market {
            info,
            tickers: tickers.text,
            premium: premium.text,
            book: book.text,
            weight,
        })
    }

    pub async fn last_price(&self, symbol: &Symbol) -> Result<BinanceAnswer, Problem> {
        self.get(BinancePath::LastPrice, &[("symbol", &symbol.0)]).await
    }

    async fn list(&self) -> Result<(Arc<str>, Option<u32>), Problem> {
        let mut kept = self.list.lock().await;
        if let Some((at, info)) = &*kept
            && at.elapsed() < LIST_LASTS
        {
            return Ok((info.clone(), None));
        }
        *kept = None;
        let answer = self.get(BinancePath::ExchangeInfo, &[]).await?;
        // Garbage must not be kept for an hour.
        #[derive(Deserialize)]
        struct Info {
            #[allow(dead_code, reason = "only that it is there")]
            symbols: Vec<IgnoredAny>,
        }
        serde_json::from_str::<Info>(&answer.text).map_err(|_| Problem::NotData)?;
        let info: Arc<str> = answer.text.into();
        *kept = Some((Instant::now(), info.clone()));
        Ok((info, answer.weight))
    }

    async fn get(&self, path: BinancePath, query: &[(&str, &str)]) -> Result<BinanceAnswer, Problem> {
        for attempt in 0.. {
            if let Some(seconds) = self.pause_left() {
                return Err(Problem::Pausing { seconds });
            }
            let failure = match self.net.ask(path, query).await {
                Ok(answer) => return Ok(answer),
                Err(failure) => failure,
            };
            let BinanceFailure::Status {
                status: 418 | 429,
                retry_after,
            } = failure
            else {
                return Err(Problem::Net(failure));
            };
            let wait = retry_after.unwrap_or(1 << attempt.min(RETRIES));
            if wait > LONGEST_WAIT {
                *self.pause_until.lock().unwrap() = Some(Instant::now() + self.time(wait));
            }
            if wait > LONGEST_WAIT || attempt == RETRIES {
                return Err(Problem::Net(failure));
            }
            tokio::time::sleep(self.time(wait)).await;
        }
        unreachable!("the last attempt returns")
    }

    fn time(&self, seconds: u64) -> Duration {
        // No pause is believed for longer than a month, which also keeps the sum in range.
        self.second * u32::try_from(seconds).unwrap_or(u32::MAX).min(30 * 86_400)
    }

    fn pause_left(&self) -> Option<u64> {
        let until = (*self.pause_until.lock().unwrap())?;
        let left = until.checked_duration_since(Instant::now())?;
        Some((left.as_secs_f64() / self.second.as_secs_f64()).ceil() as u64)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::VecDeque;

    const LIST: &str = r#"{"symbols":[]}"#;

    /// Gives the next answer planned for a path, or "[]", and remembers what was asked.
    #[derive(Default)]
    struct Script {
        planned: Mutex<VecDeque<(BinancePath, Result<&'static str, BinanceFailure>)>>,
        asked: Mutex<Vec<(BinancePath, String)>>,
    }

    impl Ask for Script {
        async fn ask(&self, path: BinancePath, query: &[(&str, &str)]) -> Result<BinanceAnswer, BinanceFailure> {
            tokio::task::yield_now().await;
            let asked = {
                let mut asked = self.asked.lock().unwrap();
                asked.push((path, query.iter().map(|(k, v)| format!("{k}={v}")).collect()));
                asked.len()
            };
            let mut planned = self.planned.lock().unwrap();
            let next = planned.iter().position(|(p, _)| *p == path);
            let answer = match next.and_then(|i| planned.remove(i)) {
                Some((_, answer)) => answer?,
                None if path == BinancePath::ExchangeInfo => LIST,
                None => "[]",
            };
            Ok(BinanceAnswer {
                text: answer.to_owned(),
                weight: u32::try_from(asked).ok(),
            })
        }
    }

    fn script(planned: Vec<(BinancePath, Result<&'static str, BinanceFailure>)>) -> Binance<Script> {
        let net = Script {
            planned: Mutex::new(planned.into()),
            ..Script::default()
        };
        Binance::through(net, Duration::from_millis(2))
    }

    fn refusal(status: u16, retry_after: Option<u64>) -> BinanceFailure {
        BinanceFailure::Status { status, retry_after }
    }

    fn count(binance: &Binance<Script>, path: BinancePath) -> usize {
        let asked = binance.net.asked.lock().unwrap();
        asked.iter().filter(|(p, _)| *p == path).count()
    }

    fn nvda() -> Symbol {
        Symbol::try_from("NVDAUSDT".to_owned()).unwrap()
    }

    #[test]
    fn only_contracts_pass() {
        assert_eq!(nvda().as_str(), "NVDAUSDT");
        for bad in [
            "",
            "NVDA",
            "nvdausdt",
            "NVDA-USDT",
            "NVDAUSDT&x=1",
            "../orders",
            "ABCDEFGHIJKLMNOPQUSDT",
        ] {
            assert!(Symbol::try_from(bad.to_owned()).is_err(), "{bad}");
        }
    }

    #[tokio::test]
    async fn the_list_is_read_once_and_the_prices_every_time() {
        let binance = script(vec![]);
        let (first, second) = tokio::join!(binance.market(), binance.market());
        assert_eq!(&*first.unwrap().info, LIST);
        assert_eq!(&*second.unwrap().info, LIST);
        binance.market().await.unwrap();
        assert_eq!(count(&binance, BinancePath::ExchangeInfo), 1);
        for path in [
            BinancePath::Ticker24h,
            BinancePath::PremiumIndex,
            BinancePath::BookTicker,
        ] {
            assert_eq!(count(&binance, path), 3);
        }
        // After an hour it is read again.
        let old = Instant::now().checked_sub(LIST_LASTS).unwrap();
        binance.list.lock().await.as_mut().unwrap().0 = old;
        binance.market().await.unwrap();
        assert_eq!(count(&binance, BinancePath::ExchangeInfo), 2);
    }

    /// The script counts one for every request, so the last of the four says 4.
    #[tokio::test]
    async fn the_highest_weight_comes_back() {
        assert_eq!(script(vec![]).market().await.unwrap().weight, Some(4));
    }

    #[tokio::test]
    async fn a_failed_or_damaged_list_is_not_kept() {
        for (answer, problem) in [
            (Err(BinanceFailure::TimedOut), Problem::Net(BinanceFailure::TimedOut)),
            (Ok("<html>"), Problem::NotData),
            (Ok("{\"code\":-1}"), Problem::NotData),
        ] {
            let binance = script(vec![(BinancePath::ExchangeInfo, answer)]);
            assert_eq!(binance.market().await.unwrap_err(), problem);
            assert!(binance.market().await.is_ok());
        }
    }

    #[tokio::test]
    async fn one_failed_answer_means_no_market() {
        for path in [
            BinancePath::Ticker24h,
            BinancePath::PremiumIndex,
            BinancePath::BookTicker,
        ] {
            let binance = script(vec![(path, Err(BinanceFailure::NoConnection))]);
            assert_eq!(
                binance.market().await.unwrap_err(),
                Problem::Net(BinanceFailure::NoConnection)
            );
        }
    }

    #[tokio::test]
    async fn a_short_pause_is_waited_for_and_three_retries_are_the_limit() {
        let planned = |n| vec![(BinancePath::LastPrice, Err(refusal(429, Some(1)))); n];
        let binance = script(planned(3));
        assert_eq!(binance.last_price(&nvda()).await.unwrap().text, "[]");
        assert_eq!(count(&binance, BinancePath::LastPrice), 4);
        assert_eq!(binance.net.asked.lock().unwrap()[0].1, "symbol=NVDAUSDT");
        let binance = script(planned(4));
        let problem = binance.last_price(&nvda()).await.unwrap_err();
        assert_eq!(problem, Problem::Net(refusal(429, Some(1))));
        assert!(!problem.lost_connection());
        assert_eq!(count(&binance, BinancePath::LastPrice), 4);
    }

    #[tokio::test]
    async fn without_a_time_the_wait_doubles() {
        let binance = script(vec![(BinancePath::LastPrice, Err(refusal(429, None))); 3]);
        let from = Instant::now();
        binance.last_price(&nvda()).await.unwrap();
        assert!(from.elapsed() >= binance.second * (1 + 2 + 4));
    }

    #[tokio::test]
    async fn a_long_pause_stops_every_request_until_it_is_over() {
        let binance = script(vec![(BinancePath::LastPrice, Err(refusal(418, Some(60))))]);
        let problem = binance.last_price(&nvda()).await.unwrap_err();
        assert_eq!(problem, Problem::Net(refusal(418, Some(60))));
        let problem = binance.market().await.unwrap_err();
        assert!(matches!(problem, Problem::Pausing { seconds: 1..=60 }), "{problem}");
        assert!(!problem.lost_connection());
        assert_eq!(binance.net.asked.lock().unwrap().len(), 1, "nothing else was sent");
        tokio::time::sleep(binance.second * 61).await;
        assert!(binance.market().await.is_ok());
    }

    #[tokio::test]
    async fn any_other_refusal_or_a_lost_connection_fails_at_once() {
        for failure in [refusal(451, None), refusal(503, Some(1)), BinanceFailure::TimedOut] {
            let binance = script(vec![(BinancePath::LastPrice, Err(failure))]);
            let problem = binance.last_price(&nvda()).await.unwrap_err();
            assert_eq!(problem, Problem::Net(failure));
            assert_eq!(problem.lost_connection(), failure == BinanceFailure::TimedOut);
            assert_eq!(count(&binance, BinancePath::LastPrice), 1);
        }
    }
}
