//! A made-up theory on made-up prices. It proves that a test can go from its lock to its last result in Rust alone, and it is the
//! shortest example of how a theory is written. The command line keeps it off the real test list.

use lab_core::{
    clock::{Future, Series, World},
    day::Day,
    judge::Judge,
    run::{Info, Outcome, Pick, Theory},
    sealed::{self, Market},
};
use macro_data::{Known, new_york};
use store::Stocks;

pub const ID: &str = "rehearsal";
/// No such ticker exists. A test writes its file.
pub const TICKER: &str = "MADE-UP";
/// A round trip.
const COST: f64 = 0.0002;

pub struct Closes(Series<Known>);

impl World for Closes {
    fn next(&self, cut: i64) -> Option<i64> {
        self.0.next(cut)
    }

    fn with_future(&self, future: &mut Future) -> Self {
        Self(self.0.with_future(future))
    }
}

/// After a day on which the price fell: long from the next close to the one after it.
pub struct Rehearsal;

impl Theory for Rehearsal {
    type Data = Stocks;
    type World = Closes;
    type More = ();

    fn info(&self) -> Info {
        Info {
            id: ID,
            round: 0,
            title: "Made up: a price that rises two days after a fall",
            market: Market::Stocks,
            periods: sealed::STOCKS,
            block: 5,
            two_sided: false,
            judge: Judge::Today,
        }
    }

    fn load(&self, from: &Stocks) -> Result<Closes, String> {
        let bars = from
            .daily(TICKER)?
            .ok_or("the made-up prices aren't in the data folder")?;
        let row = |b: &store::Bar| Known {
            known: new_york(Day::at(b.t), "16:20"),
            day: Day::at(b.t),
            value: b.c,
        };
        Ok(Closes(Series::new(Market::Stocks, bars.iter().map(row).collect())))
    }

    fn moments(&self, closes: &Closes) -> Vec<i64> {
        closes.0.finished().iter().map(|r| r.known).collect()
    }

    fn decide(&self, closes: &Closes, moments: &[i64]) -> Vec<Vec<Pick<()>>> {
        let decide = |&now: &i64| match closes.0.tail(now, 2) {
            Some([before, today]) if today.value < before.value => vec![Pick {
                key: TICKER.into(),
                side: 1.0,
                more: (),
            }],
            _ => Vec::new(),
        };
        moments.iter().map(decide).collect()
    }

    fn outcome(&self, closes: &Closes, t: i64, _: &Pick<()>) -> Option<Outcome> {
        let rows = closes.0.finished();
        let i = rows.partition_point(|r| r.known <= t);
        let (enter, leave) = (rows.get(i)?, rows.get(i + 1)?);
        Some(Outcome {
            ret: leave.value / enter.value - 1.0,
            cost: COST,
            start: Some(enter.known),
            end: leave.known,
            base: None,
        })
    }
}
