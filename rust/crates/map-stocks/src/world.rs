//! The sessions, and the days of the 60 tickers as the rules read them.

use lab_core::day::DAY;
use macro_data::calendar;
use rayon::prelude::*;
use stocks_live::{
    days::{Day, build_days},
    strategies::{Code, TRIALS, Trial},
    universe::UNIVERSE,
};
use store::{Bar, Data, Stocks};
use us_session::Session;

/// At most this many threads: other work runs on this PC at the same time.
const THREADS: usize = 3;
const LONG_GAP: i64 = 30 * DAY;

pub struct World {
    data: Data,
    stocks: Stocks,
    pub sessions: Vec<Session>,
    threads: rayon::ThreadPool,
}

/// One entry per session.
pub type Days = Vec<Option<Day>>;

impl World {
    /// Everything ends with 2024, because `store` cuts there.
    pub fn open(data: Data) -> Result<World, String> {
        let stocks = data.open_stocks();
        let threads = rayon::ThreadPoolBuilder::new().num_threads(THREADS).build();
        Ok(World {
            sessions: calendar(&stocks)?,
            threads: threads.map_err(|e| e.to_string())?,
            stocks,
            data,
        })
    }

    /// Days from the prices of all exchanges.
    ///
    /// Bars before a gap of more than 30 days belong to another company or another time, and the published test left them out. All
    /// 60 tickers trade today, so one whose bars end long before the sealed date has such a gap too: DRAM was a small company until
    /// 2017 and is a fund since 2026. `build_days` can't see that gap, because its far side is sealed.
    pub fn sip(&self, ticker: &str) -> Result<Days, String> {
        let bars = self.stocks.five_minutes(ticker)?;
        let mut bars = bars.ok_or_else(|| format!("{ticker} has no bars from all exchanges"))?;
        let end = self.sessions.last().map_or(0, |s| s.close);
        if bars.last().is_some_and(|b| end - b.t > LONG_GAP) {
            bars.clear();
        }
        Ok(self.days(&bars))
    }

    /// Days from the prices of IEX alone.
    pub fn iex(&self, ticker: &str) -> Result<Days, String> {
        let bars = self.data.iex_five_minutes(ticker)?;
        Ok(self.days(&bars.ok_or_else(|| format!("{ticker} has no bars from IEX: lab fetch iex"))?))
    }

    fn days(&self, bars: &[Bar]) -> Days {
        let rows: Vec<[f64; 6]> = bars.iter().map(|b| [b.t as f64, b.o, b.h, b.l, b.c, b.v]).collect();
        build_days(&rows, &self.sessions)
    }

    /// The same work for every ticker of the research list, in its order.
    pub fn each<R: Send>(&self, work: impl Fn(&'static str) -> Result<R, String> + Sync) -> Result<Vec<R>, String> {
        self.threads
            .install(|| UNIVERSE.par_iter().map(|(ticker, _)| work(ticker)).collect())
    }

    /// Runs something that splits its own work, on the same few threads.
    pub fn on_threads<R: Send>(&self, work: impl FnOnce() -> R + Send) -> R {
        self.threads.install(work)
    }

    pub fn year(&self, session: usize) -> i32 {
        self.sessions[session].date[..4].parse().expect("a date")
    }

    /// Months since the year 0, to group trades by month.
    pub fn month(&self, session: usize) -> i64 {
        let date = &self.sessions[session].date;
        let part = |range| {
            date.get(range)
                .and_then(|p: &str| p.parse::<i64>().ok())
                .expect("a date")
        };
        part(0..4) * 12 + part(5..7)
    }
}

pub const RULES: [Trial; 3] = TRIALS;

/// E2 measures a stock against SPY, so SPY itself is never traded there.
pub fn trades(rule: &Trial, ticker: &str) -> bool {
    rule.code != Code::E2 || ticker != "SPY"
}
