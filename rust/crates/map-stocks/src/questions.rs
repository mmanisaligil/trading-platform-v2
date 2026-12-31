//! The three stock questions of the map as the judge wants them: E07 ([`crate::results`]), D11 and D12 ([`crate::breadth`]), and
//! their described entries. The prices are read when the first of them is asked, and once for all.

use std::{
    env,
    sync::{Arc, OnceLock},
};

use costs::{Order, Venue};
use lab_core::day::Day;
use map_core::{Cost, Description, Future, Study, Work};
use store::Data;

use crate::{breadth, market::Market, results};

const TODAY: i64 = Day::of(2026, 12, 31).start();

type Reader = fn() -> Result<Market, String>;

struct Source {
    read: Reader,
    market: OnceLock<Result<Market, String>>,
}

impl Source {
    fn market(&self) -> Result<&Market, String> {
        self.market.get_or_init(self.read).as_ref().map_err(Clone::clone)
    }
}

fn real() -> Result<Market, String> {
    let here = env::current_dir().map_err(|e| e.to_string())?;
    Market::load(&Data::find(&here)?)
}

#[derive(Clone, Copy, PartialEq)]
enum Asks {
    Results,
    /// A fall within this many sessions.
    Fall(usize),
}

struct Question {
    id: &'static str,
    asks: Asks,
    source: Arc<Source>,
}

impl Study for Question {
    fn id(&self) -> &str {
        self.id
    }

    fn facts(&self) -> (Vec<String>, Vec<String>) {
        match self.asks {
            Asks::Results => (Vec::new(), Vec::new()),
            Asks::Fall(_) => (
                breadth::BASE.map(String::from).to_vec(),
                breadth::NEW.map(String::from).to_vec(),
            ),
        }
    }

    fn work(&self, future: Option<&Future>) -> Result<Work, String> {
        let market = self.source.market()?.after(future);
        Ok(match self.asks {
            Asks::Results => Work::Trades(results::trades(&results::events(&market).0)),
            Asks::Fall(span) => Work::Rows(breadth::rows(&market, span)),
        })
    }

    /// Only asked for together with an answer: `alone` is a result.
    fn cost(&self) -> Option<Cost> {
        if self.asks != Asks::Results {
            return None;
        }
        let market = self.source.market().ok()?;
        // The stock and its hedge, each in and out. Fees as they are at the end of 2026: the contracts are younger than the years
        // of the study.
        let one = costs::round_trip(Venue::BinanceStocks, "a stock", TODAY, Order::Market, Order::Market);
        Some(Cost {
            bp: 2.0 * one.total(),
            source: format!(
                "The stock and its hedge, each in and out at the market: {}. Such contracts exist for few of the 550 stocks",
                one.sources().join("; ")
            ),
            alone: Some(results::alone(&results::events(market).0)),
        })
    }

    fn data(&self) -> String {
        match self.asks {
            Asks::Results => {
                "Alpaca SIP: data/equity/morning, daily, dollars, ext/SPY; SEC: data/sec/results.json, names.json; \
                 2016 to 2021"
            }
            Asks::Fall(_) => {
                "Alpaca SIP: data/equity/morning (lists only), daily, dollars, ext/SPY; SEC: data/sec/names.json; 2016 to 2021"
            }
        }
        .into()
    }
}

struct Told {
    id: &'static str,
    source: Arc<Source>,
    table: fn(&Market) -> String,
}

impl Description for Told {
    fn id(&self) -> &str {
        self.id
    }

    fn text(&self) -> Result<String, String> {
        Ok((self.table)(self.source.market()?))
    }
}

fn source(read: Reader) -> Arc<Source> {
    Arc::new(Source {
        read,
        market: OnceLock::new(),
    })
}

fn of(source: &Arc<Source>) -> Vec<Box<dyn Study>> {
    let question = |id, asks| -> Box<dyn Study> {
        Box::new(Question {
            id,
            asks,
            source: source.clone(),
        })
    };
    vec![
        question("E07", Asks::Results),
        question("D11", Asks::Fall(1)),
        question("D12", Asks::Fall(5)),
    ]
}

pub fn studies() -> Vec<Box<dyn Study>> {
    of(&source(real))
}

pub fn described() -> Vec<Box<dyn Description>> {
    let source = source(real);
    vec![
        Box::new(Told {
            id: "E07-volume-spread",
            source: source.clone(),
            table: results::table,
        }),
        Box::new(Told {
            id: "D-strong-index",
            source,
            table: breadth::table,
        }),
    ]
}

/// Counts for `docs/research/map/stock-studies-data.md`. No price after a decision is read except to see whether it exists.
pub fn count() -> Result<String, String> {
    // Other work runs on this PC at the same time.
    let threads = rayon::ThreadPoolBuilder::new().num_threads(3).build();
    threads.map_err(|e| e.to_string())?.install(|| {
        let market = real()?;
        Ok(format!("{}\n{}", results::count(&market), breadth::count(&market)))
    })
}

#[cfg(test)]
#[path = "questions_tests.rs"]
mod tests;
