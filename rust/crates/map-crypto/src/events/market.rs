//! What the event studies read. The big table of facts is built once, the few rows a question needs are taken out of it, and it is
//! dropped again: the PC has little memory to spare.
//!
//! **Every value carries the moment of the row or bar it was read from** ([`Seen`]), not the moment of the decision. So a value read
//! one row too late changes in the leak check's other future, and the check finds it.

use std::{ops::Range, path::PathBuf};

use facts::{
    Table, disk,
    inputs::{Hourly, Inputs},
};
use lab_core::day::{DAY, Day, HOUR};
use map_core::{Future, sees};
use outcomes::{Bar, Bars, Plan, Side, outcome};
use store::{Data, map::FundBar};

/// The end of the map's years for crypto. Later prices stay shut.
pub const SHUT: i64 = Day::of(2024, 1, 1).start();
pub const BITCOIN: &str = "BTCUSDT";
pub const ETHER: &str = "ETHUSDT";

/// The market data, or a made-up market.
pub trait Source: Send + Sync {
    /// Hourly rows of every coin contract up to the end of 2023.
    fn inputs(&self) -> Result<Inputs, String>;
    /// The futures of one contract alone, by the hour.
    fn hours(&self, contract: &str) -> Result<Vec<Hourly>, String>;
    /// QQQ or UUP by the minute.
    fn fund(&self, ticker: &str) -> Result<Vec<FundBar>, String>;
    fn words(&self) -> String;
}

/// The files of the main checkout.
pub struct Disk {
    from: PathBuf,
}

impl Disk {
    pub fn here() -> Self {
        Self {
            from: env!("CARGO_MANIFEST_DIR").into(),
        }
    }
}

impl Source for Disk {
    fn inputs(&self) -> Result<Inputs, String> {
        disk::read(&self.from)
    }

    fn hours(&self, contract: &str) -> Result<Vec<Hourly>, String> {
        let rows = Data::find(&self.from)?.open_crypto().hours(contract)?;
        let rows = rows.iter().filter(|r| r[0] as i64 + HOUR <= SHUT);
        let bar = |&[t, o, h, l, c, dollars, trades, bought]: &[f64; 8]| Hourly {
            hour: (t as i64 / HOUR) as i32,
            o: o as f32,
            h: h as f32,
            l: l as f32,
            c: c as f32,
            dollars: dollars as f32,
            trades: trades as f32,
            bought: bought as f32,
        };
        Ok(rows.map(bar).collect())
    }

    fn fund(&self, ticker: &str) -> Result<Vec<FundBar>, String> {
        let bars = Data::find(&self.from)?.open_map().fund(ticker)?;
        bars.ok_or_else(|| format!("{ticker} by the minute isn't there"))
    }

    fn words(&self) -> String {
        "Binance's hourly bars, funding, premium, open interest and depth (data/vision, data/map), the free days of Tardis, QQQ and UUP of Alpaca"
            .into()
    }
}

/// A number and the moment from which it was known.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Seen {
    pub known: i64,
    pub x: f32,
}

pub const NOT: Seen = Seen { known: 0, x: f32::NAN };

/// Reads numbers as they are in one future.
#[derive(Clone, Copy)]
pub struct Eye<'a>(pub Option<&'a Future>);

impl Eye<'_> {
    /// `field` tells the numbers of one coin apart that became known together. None when it isn't known.
    pub fn read(self, key: u32, field: u64, seen: Seen) -> Option<f64> {
        let which = (u64::from(key) << 8) + field;
        sees(self.0, seen.known, which, seen.x.into()).filter(|x| x.is_finite())
    }
}

/// What came after a decision, over a full span from the first price after it. In bp of the price, for whoever bought.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct After {
    pub entered: i64,
    pub coin: Seen,
    /// Bitcoin and Ether over the same span.
    pub bitcoin: Seen,
    pub ether: Seen,
    /// The contract stopped trading and left at its last price.
    pub stopped: bool,
}

impl After {
    /// When all of it was over and known.
    pub fn over(&self) -> i64 {
        self.coin.known.max(self.bitcoin.known).max(self.ether.known)
    }
}

/// How many facts a row can hold.
pub const FACTS: usize = 8;

/// One coin at one moment, with the facts in the order in which the question names them.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Raw {
    pub t: i64,
    pub key: u32,
    pub facts: [Seen; FACTS],
    /// Dollars traded a day over the last 30 days, for the cost.
    pub dollars: f64,
    pub after: Option<After>,
}

/// Bars of a contract between two hours since 1970, without the hours in which nothing traded.
pub fn bars(rows: &[Hourly], hours: Range<i64>, until: i64) -> Bars {
    let traded = rows
        .iter()
        .filter(|b| b.trades > 0.0 && hours.contains(&i64::from(b.hour)));
    let bar = |b: &Hourly| Bar {
        t: i64::from(b.hour) * HOUR,
        o: b.o.into(),
        h: b.h.into(),
        l: b.l.into(),
        c: b.c.into(),
    };
    Bars::new(HOUR, until, traded.map(bar).collect())
}

/// One contract over a span from the decision at `t`, and when that was known.
pub(super) fn held(bars: &Bars, t: i64, span: i64) -> Option<(i64, Seen, bool)> {
    let o = outcome(bars, t, &Plan::hold(Side::Long, span)).ok()?;
    // That a contract has stopped trading is known a day later.
    let over = if o.stopped_trading {
        o.entered_at + span + DAY
    } else {
        o.entered_at + o.held_ms
    };
    let seen = Seen { known: over, x: o.ret };
    Some((o.entered_at, seen, o.stopped_trading))
}

/// The leaders' bars, and what came after a moment for a coin and for them.
pub struct Leaders {
    bitcoin: Bars,
    ether: Bars,
}

impl Leaders {
    pub fn after(&self, coin: &Bars, t: i64, span: i64) -> Option<After> {
        let (entered, coin, stopped) = held(coin, t, span)?;
        Some(After {
            entered,
            coin,
            bitcoin: held(&self.bitcoin, t, span)?.1,
            ether: held(&self.ether, t, span)?.1,
            stopped,
        })
    }
}

/// The table while rows are taken out of it, and the prices that stay for the outcomes.
pub struct World {
    pub table: Table,
    inputs: Inputs,
    /// Hours since 1970 in which each coin of the table has its prices: a contract that came back in new units is another coin.
    lives: Vec<Range<i64>>,
}

impl World {
    pub fn load(source: &dyn Source) -> Result<Self, String> {
        Ok(Self::new(source.inputs()?))
    }

    pub fn new(mut inputs: Inputs) -> Self {
        let table = Table::build(&inputs);
        for coin in &mut inputs.coins {
            (coin.spot, coin.premium, coin.held) = Default::default();
            (coin.depth, coin.coinbase, coin.forced) = Default::default();
        }
        let ages = table.compute("age-days").expect("a fact of the table");
        let first = |coin: usize| -> i64 {
            let row = &ages[coin * table.hours.len()..(coin + 1) * table.hours.len()];
            let at = row.iter().position(|a| !a.is_nan());
            at.map_or(i64::MAX, |h| {
                table.hours[h] / HOUR - (f64::from(row[h]) * 24.0).round() as i64
            })
        };
        let starts: Vec<i64> = (0..table.coins.len()).map(first).collect();
        let life = |coin: usize| {
            let next = table
                .coins
                .get(coin + 1)
                .filter(|n| contract(n) == contract(&table.coins[coin]));
            starts[coin]..next.map_or(i64::MAX, |_| starts[coin + 1])
        };
        let lives = (0..table.coins.len()).map(life).collect();
        Self { table, inputs, lives }
    }

    pub fn inputs(&self) -> &Inputs {
        &self.inputs
    }

    /// The first hour of a coin, in hours since 1970.
    pub fn first(&self, coin: usize) -> i64 {
        self.lives[coin].start
    }

    pub fn bars(&self, coin: usize) -> Bars {
        let name = contract(&self.table.coins[coin]);
        let raw = self.inputs.coins.iter().find(|c| c.name == name);
        let rows = raw.map_or(&[][..], |c| &c.futures);
        bars(rows, self.lives[coin].clone(), self.inputs.to)
    }

    pub fn leaders(&self) -> Result<Leaders, String> {
        let one = |name: &str| {
            let coin = self.table.coin(name).ok_or_else(|| format!("{name} isn't there"))?;
            Ok::<_, String>(self.bars(coin))
        };
        Ok(Leaders {
            bitcoin: one(BITCOIN)?,
            ether: one(ETHER)?,
        })
    }

    /// Takes facts out for the rows `(coin, hour)`, which are in the order of coins. One column at a time is in memory. `ahead` reads
    /// so many rows too late, for the check's own test.
    pub fn rows(&self, places: &[(usize, usize)], columns: &[&str], ahead: usize) -> Result<Vec<Raw>, String> {
        assert!(columns.len() <= FACTS, "too many facts");
        let table = &self.table;
        let mut rows: Vec<Raw> = places
            .iter()
            .map(|&(coin, hour)| Raw {
                t: table.hours[hour],
                key: coin as u32,
                facts: [NOT; FACTS],
                dollars: f64::NAN,
                after: None,
            })
            .collect();
        for (k, name) in columns.iter().enumerate() {
            let column = table.compute(name).ok_or_else(|| format!("no fact is called {name}"))?;
            for (row, &(coin, hour)) in rows.iter_mut().zip(places) {
                let hour = (hour + ahead).min(table.hours.len() - 1);
                row.facts[k] = Seen {
                    known: table.hours[hour],
                    x: column[table.at(coin, hour)],
                };
            }
        }
        let dollars = table.compute("dollars-30d").expect("a fact of the table");
        for (row, &(coin, hour)) in rows.iter_mut().zip(places) {
            row.dollars = 10_f64.powf(dollars[table.at(coin, hour)].into());
        }
        Ok(rows)
    }

    /// What came after each row, and then the rows in the order of time and coins.
    pub fn finish(&self, mut rows: Vec<Raw>, span: i64) -> Result<Vec<Raw>, String> {
        let leaders = self.leaders()?;
        for of_coin in rows.chunk_by_mut(|a, b| a.key == b.key) {
            let bars = self.bars(of_coin[0].key as usize);
            for row in of_coin {
                row.after = leaders.after(&bars, row.t, span);
            }
        }
        rows.sort_by_key(|r| (r.t, r.key));
        Ok(rows)
    }
}

/// `BNXUSDT#2` is the table's name for a contract that came back in new units.
pub fn contract(coin: &str) -> &str {
    coin.split('#').next().unwrap_or(coin)
}
