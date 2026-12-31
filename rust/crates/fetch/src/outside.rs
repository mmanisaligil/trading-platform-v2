use std::{
    path::Path,
    sync::Mutex,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use net::{Answer, Downloads, Source, Trouble};
use serde_json::Value;

use crate::Fetch;

/// Everything a download needs from outside. Tests bring saved answers and a clock of their own.
pub trait Outside {
    fn get(&self, source: Source<'_>, query: &[(&str, &str)]) -> impl Future<Output = Result<Answer, Trouble>>;
    fn rest(&self, time: Duration) -> impl Future<Output = ()>;
    /// Milliseconds since 1970.
    fn now(&self) -> i64;
    /// When each server may be asked again.
    fn turns(&self) -> &Mutex<Turns>;
}

pub struct Internet {
    downloads: Downloads,
    turns: Mutex<Turns>,
}

impl Internet {
    /// `project` is the folder that holds `.env`.
    pub fn new(project: &Path) -> Self {
        Self {
            downloads: Downloads::new(project),
            turns: Mutex::default(),
        }
    }

    /// The same, but all answers together at most this fast.
    #[must_use]
    pub fn at_most(mut self, bytes_a_second: u32) -> Self {
        self.downloads = self.downloads.at_most(bytes_a_second);
        self
    }
}

impl Outside for Internet {
    async fn get(&self, source: Source<'_>, query: &[(&str, &str)]) -> Result<Answer, Trouble> {
        self.downloads.get(source, query).await
    }

    async fn rest(&self, time: Duration) {
        tokio::time::sleep(time).await;
    }

    fn now(&self) -> i64 {
        let since = SystemTime::now().duration_since(UNIX_EPOCH);
        since.expect("a clock after 1970").as_millis() as i64
    }

    fn turns(&self) -> &Mutex<Turns> {
        &self.turns
    }
}

/// Requests to one server keep a distance.
#[derive(Debug, Default)]
pub struct Turns([i64; 7]);

/// Which server a source belongs to, and the milliseconds between two requests.
fn distance(source: Source) -> (usize, i64) {
    match source {
        Source::BinanceList | Source::BinanceFile(_) => (0, 0), // a file store: only the number at once is limited
        Source::BinanceBars => (1, 150),
        Source::AlpacaCalendar
        | Source::AlpacaAssets
        | Source::AlpacaBars
        | Source::AlpacaBarsOf(_)
        | Source::AlpacaCorporateActions => (2, 320), // 200 a minute are allowed
        Source::Fred => (3, 600), // 120 a minute are allowed
        Source::French(_)
        | Source::CboeIndex(_)
        | Source::CboeFuture(_)
        | Source::CboeOldFuture(_)
        | Source::ShortSales(_)
        | Source::InflationForecasts
        | Source::TraderPositions
        | Source::FearGreed
        | Source::CoinGlobal => (4, 100),
        Source::Tardis(_) => (5, 100),
        Source::CoinbaseBars(_) => (6, 300),
    }
}

const TRIES: u32 = 6;
/// A server that wants more than this is left alone.
const LONGEST_WAIT: Duration = Duration::from_mins(5);

impl<O: Outside> Fetch<'_, O> {
    /// Asks until there is an answer that asking again won't change. `what` names it in an error, because an address must
    /// not appear there.
    pub(crate) async fn ask(&self, what: &str, source: Source<'_>, query: &[(&str, &str)]) -> Result<Answer, String> {
        let (server, gap) = distance(source);
        let mut tries = 0;
        loop {
            let now = self.outside.now();
            let turn = {
                let mut turns = self.outside.turns().lock().expect("no panic while waiting");
                let turn = turns.0[server].max(now);
                turns.0[server] = turn + gap;
                turn
            };
            if turn > now {
                self.outside.rest(Duration::from_millis((turn - now) as u64)).await;
            }
            tries += 1;
            let pause = Duration::from_secs(1 << (tries - 1).min(5));
            let (why, wait) = match self.outside.get(source, query).await {
                Ok(answer) if matches!(answer.status, 418 | 429 | 500..) => {
                    (format!("HTTP {}", answer.status), answer.wait.unwrap_or(pause))
                }
                Ok(answer) => return Ok(answer),
                Err(trouble @ (Trouble::NoConnection | Trouble::TimedOut | Trouble::Interrupted)) => {
                    (trouble.to_string(), pause)
                }
                Err(trouble) => return Err(format!("{what}: {trouble}")),
            };
            if tries == TRIES {
                return Err(format!("{what}: {why}, {TRIES} times"));
            }
            if wait > LONGEST_WAIT {
                let minutes = wait.as_secs().div_ceil(60);
                return Err(format!("{what}: {why}, the server asks to wait {minutes} minutes"));
            }
            self.outside.rest(wait.max(Duration::from_millis(250))).await;
        }
    }

    /// The body of a good answer. None when the server doesn't have the file.
    pub(crate) async fn file(
        &self,
        what: &str,
        source: Source<'_>,
        query: &[(&str, &str)],
    ) -> Result<Option<Vec<u8>>, String> {
        let answer = self.ask(what, source, query).await?;
        match answer.status {
            200 => Ok(Some(answer.body)),
            403 | 404 => Ok(None),
            status => Err(format!("{what}: HTTP {status}")),
        }
    }

    pub(crate) async fn json(&self, what: &str, source: Source<'_>, query: &[(&str, &str)]) -> Result<Value, String> {
        let answer = self.ask(what, source, query).await?;
        if answer.status != 200 {
            return Err(format!("{what}: HTTP {}", answer.status));
        }
        serde_json::from_slice(&answer.body).map_err(|e| format!("{what}: an answer that can't be read: {e}"))
    }
}
