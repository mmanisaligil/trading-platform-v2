//! The raw numbers of one question: only the columns it needs, only at its own moments and coins.
//!
//! **How a column is changed after a cut.** The leak check asks for the whole work again in ten futures, in each of which
//! everything after a moment is different. Building all columns of four years anew for each would take a quarter of an hour. Instead:
//!
//! 1. The numbers of the real table are taken once ([`Cells::of`]) and kept.
//! 2. For each future the hourly inputs from 130 days before the cut to 10 days after it are cut out. Two small tables are built
//!    from them: one as it is, one with every input that became known after the cut sent through `sees` ([`market::other`]).
//! 3. Up to the cut both have to agree bit by bit. Where they do, the kept number stands. Where they don't, the column knows what
//!    comes later, and the number of the changed table takes the place of the kept one, so that the leak check finds it
//!    ([`Cells::another`]). The two small tables are only compared with each other and never with the big one, because a small
//!    table counts a contract's age from its own beginning and rounds running sums differently.
//! 4. Every number goes through `sees` with the moment of the row it was read from ([`Another::value`]). That finds a study that
//!    reads the wrong row, however far ahead, and changes everything after the cut.
//!
//! What this can't see: a column that looks more than ten days ahead without showing it within them. `facts/tests/leaks.rs`
//! checks all columns over all years for that.

use std::{
    collections::{BTreeMap, HashMap, HashSet},
    ops::Range,
};

use facts::{
    Table,
    inputs::{Inputs, RawCoin},
    series::{QUARTER, place},
};
use lab_core::day::HOUR;
use map_core::{Fold, Future, sees};
use rayon::prelude::*;

use super::{
    ask::{Ask, GROWN, Who},
    market::{self, Shelf},
};

/// One number about a coin at a moment.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum Need {
    /// A column of the table, so many hours after the decision. Facts are read at 0, outcomes later.
    At { column: String, later: usize },
    /// The place of a column's value `later` hours after the decision among the 90 days up to the decision.
    Place { column: String, later: usize },
}

impl Need {
    pub fn now(column: &str) -> Self {
        Self::later_on(column, 0)
    }

    pub fn later_on(column: &str, later: usize) -> Self {
        Self::At {
            column: column.to_owned(),
            later,
        }
    }

    fn column(&self) -> &str {
        match self {
            Self::At { column, .. } | Self::Place { column, .. } => column,
        }
    }

    pub fn later(&self) -> usize {
        match self {
            Self::At { later, .. } | Self::Place { later, .. } => *later,
        }
    }
}

/// A coin of the table: its contract, and the hours since 1970 in which it traded under this name.
#[derive(Clone, Debug)]
pub struct Coin {
    pub name: String,
    /// Its contract's place in the inputs.
    raw: usize,
    pub hours: Range<i32>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Cell {
    pub t: i64,
    /// Its place in [`Cells::coins`].
    pub coin: u32,
}

pub struct Cells {
    pub coins: Vec<Coin>,
    /// In order of time, then of coins.
    pub cells: Vec<Cell>,
    needs: Vec<Need>,
    /// [cell × needs + need].
    values: Vec<f32>,
    /// Is the outcome one number for the whole market?
    market: bool,
}

/// With more numbers than this the inputs aren't kept beside them but read again for each future.
const MANY: usize = 40_000_000;

/// The contract of a coin's name in the table. `BNXUSDT#2` is what came back in new units.
fn contract(name: &str) -> &str {
    name.split('#').next().unwrap_or(name)
}

fn is_leader(name: &str) -> bool {
    ["BTCUSDT", "ETHUSDT"].contains(&name)
}

/// The coins of the table with their hours. A coin's age begins an hour after its first bar.
fn coins(table: &Table, inputs: &Inputs) -> Result<Vec<Coin>, String> {
    let age = table.compute("age-days").ok_or("the table has no age-days")?;
    let width = table.hours.len();
    let base = (inputs.from / HOUR) as i32;
    let end = base + width as i32;
    let start = |c: usize| {
        let known = age[c * width..(c + 1) * width].iter().position(|x| !x.is_nan());
        known.map_or(end, |h| base + h as i32 - 1)
    };
    let raws: HashMap<&str, usize> = (inputs.coins.iter().enumerate())
        .map(|(i, c)| (&c.name[..], i))
        .collect();
    let one = |c: usize| {
        let name = &table.coins[c];
        let next = table.coins.get(c + 1).filter(|next| contract(next) == contract(name));
        Ok(Coin {
            raw: *raws.get(contract(name)).ok_or_else(|| format!("{name} has no bars"))?,
            hours: start(c)..next.map_or(end, |_| start(c + 1)),
            name: name.clone(),
        })
    };
    (0..table.coins.len()).map(one).collect()
}

/// Reads the needs at (row of the table, coin of the table). No coin, or a row outside the table: not known.
///
/// What comes later about the whole `market` stands in the rows of every coin, but only while that coin trades. So it is read from
/// Bitcoin's, not from those of a coin that may be young or about to end.
fn gather(table: &Table, needs: &[Need], cells: &[(usize, Option<usize>)], market: bool) -> Result<Vec<f32>, String> {
    let bitcoin = table.coin("BTCUSDT").filter(|_| market);
    let mut by_column: BTreeMap<&str, Vec<usize>> = BTreeMap::new();
    for (j, need) in needs.iter().enumerate() {
        by_column.entry(need.column()).or_default().push(j);
    }
    let width = table.hours.len();
    let mut values = vec![f32::NAN; cells.len() * needs.len()];
    for (column, places) in by_column {
        let all = table
            .compute(column)
            .ok_or_else(|| format!("the table has no {column}"))?;
        let one = |&(hour, coin): &(usize, Option<usize>), need: &Need| -> Option<f32> {
            let coin = if need.later() > 0 { bitcoin.or(coin) } else { coin };
            let row = &all[coin? * width..][..width];
            match need {
                Need::At { later, .. } => row.get(hour + later).copied(),
                Need::Place { later, .. } => {
                    // Exactly the hours of one place, so that only its last moment has one.
                    let end = hour + later + 1;
                    place(row.get(end.checked_sub(QUARTER + later)?..end)?, *later, QUARTER).pop()
                }
            }
        };
        (values.par_chunks_mut(needs.len()).zip(cells))
            .with_min_len(1000)
            .for_each(|(row, cell)| {
                for &j in &places {
                    row[j] = one(cell, &needs[j]).unwrap_or(f32::NAN);
                }
            });
    }
    Ok(values)
}

impl Cells {
    /// Every moment and coin of the question in the learning or scored time, whose outcome can be over in the years of the map.
    pub fn of(ask: &Ask, folds: &[Fold], mut needs: Vec<Need>, shelf: &Shelf, inputs: &Inputs) -> Result<Self, String> {
        needs.sort();
        needs.dedup();
        let table = Table::with(inputs, shelf.facts());
        let coins = coins(&table, inputs)?;
        let to = inputs.to;
        let grown = match ask.who {
            Who::Grown => table.compute("age-days"),
            _ => None,
        };
        let wanted = |c: usize, h: usize| {
            let leader = is_leader(&coins[c].name);
            match ask.who {
                Who::Ether => coins[c].name == "ETHUSDT",
                Who::Leaders => leader,
                Who::Busy => true,
                Who::Grown => !leader && grown.as_ref().is_some_and(|age| age[table.at(c, h)] >= GROWN),
                Who::Market => !leader,
            }
        };
        let span = ask.span.hours() as i64 * HOUR;
        let (mut cells, mut places) = (Vec::new(), Vec::new());
        for (h, &t) in table.hours.iter().enumerate() {
            let asked = (t / HOUR) % ask.every as i64 == 0 && t + span < to;
            let inside = |(from, to): (i64, i64)| from <= t && t < to;
            if !asked || !folds.iter().any(|f| inside(f.learn) || inside(f.score)) {
                continue;
            }
            for c in (0..coins.len()).filter(|&c| table.busy(c, h) && wanted(c, h)) {
                cells.push(Cell { t, coin: c as u32 });
                places.push((h, Some(c)));
            }
        }
        let market = ask.who == Who::Market;
        let values = gather(&table, &needs, &places, market)?;
        Ok(Self {
            coins,
            cells,
            needs,
            values,
            market,
        })
    }

    /// So many numbers that the inputs should be given back after each use.
    pub fn many(&self) -> bool {
        self.values.len() > MANY
    }

    pub fn need(&self, need: &Need) -> usize {
        self.needs
            .binary_search(need)
            .unwrap_or_else(|_| panic!("{need:?} wasn't gathered"))
    }

    pub fn raw<'a>(&self, inputs: &'a Inputs, coin: usize) -> &'a RawCoin {
        &inputs.coins[self.coins[coin].raw]
    }

    /// The numbers as they are, or in another future. This is where a column that knows what comes after the cut gives itself away.
    pub fn another<'a>(
        &'a self,
        shelf: &Shelf,
        inputs: &Inputs,
        future: Option<&'a Future>,
    ) -> Result<Another<'a>, String> {
        let mut another = Another {
            cells: self,
            future,
            differ: HashMap::new(),
            gone: HashSet::new(),
        };
        let Some(future) = future else {
            return Ok(another);
        };
        let piece = market::piece(inputs, future.cut);
        let first = self.cells.partition_point(|c| c.t < piece.from);
        let last = self.cells.partition_point(|c| c.t <= future.cut);
        let look = |inputs: &Inputs| -> Result<(Vec<f32>, Vec<bool>), String> {
            let table = Table::with(inputs, shelf.facts());
            let coins = self.same_coins(&piece, &table);
            let row = |t: i64| ((t - piece.from) / HOUR) as usize;
            let places: Vec<_> = (self.cells[first..last].iter())
                .map(|c| (row(c.t), coins[c.coin as usize]))
                .collect();
            let busy = (places.iter())
                .map(|&(h, c)| c.is_some_and(|c| table.busy(c, h)))
                .collect();
            Ok((gather(&table, &self.needs, &places, self.market)?, busy))
        };
        let (was, is) = (look(&piece)?, look(&market::other(&piece, future))?);
        for (k, cell) in self.cells[first..last].iter().enumerate() {
            if was.1[k] != is.1[k] {
                another.gone.insert(first + k);
            }
            for (j, need) in self.needs.iter().enumerate() {
                let known = cell.t + need.later() as i64 * HOUR;
                let at = k * self.needs.len() + j;
                let (a, b) = (was.0[at], is.0[at]);
                if known <= future.cut && a.to_bits() != b.to_bits() && !(a.is_nan() && b.is_nan()) {
                    another.differ.insert((first + k, j), b);
                }
            }
        }
        Ok(another)
    }

    /// For each of our coins its place in a small table, which names the coins of a contract anew, in their order within the piece.
    fn same_coins(&self, piece: &Inputs, table: &Table) -> Vec<Option<usize>> {
        let traded: HashMap<&str, Vec<i32>> = (piece.coins.iter())
            .map(|raw| {
                let bars = raw.futures.iter().filter(|b| b.trades > 0.0);
                (&raw.name[..], bars.map(|b| b.hour).collect())
            })
            .collect();
        let mut seen: HashMap<&str, usize> = HashMap::new();
        let mut same = Vec::with_capacity(self.coins.len());
        for coin in &self.coins {
            let name = contract(&coin.name);
            let there = traded
                .get(name)
                .is_some_and(|hours| hours.iter().any(|h| coin.hours.contains(h)));
            same.push(there.then(|| {
                let k = seen.entry(name).or_insert(0);
                *k += 1;
                table.coin(&if *k == 1 {
                    name.to_owned()
                } else {
                    format!("{name}#{k}")
                })
            }));
        }
        same.into_iter().map(Option::flatten).collect()
    }
}

/// The numbers of a question in one future, or as they are.
pub struct Another<'a> {
    pub cells: &'a Cells,
    pub future: Option<&'a Future>,
    /// (Cell, need): what a column that knows too much says in this future.
    differ: HashMap<(usize, usize), f32>,
    /// Coins that are chosen or not depending on what comes later.
    gone: HashSet<usize>,
}

impl Another<'_> {
    /// Is the coin still chosen at this moment?
    pub fn chosen(&self, cell: usize) -> bool {
        !self.gone.contains(&cell)
    }

    /// None when it doesn't exist in this future. NAN when it isn't known.
    pub fn value(&self, cell: usize, need: usize) -> Option<f32> {
        let kept = self.cells.values[cell * self.cells.needs.len() + need];
        let Some(future) = self.future else {
            return Some(kept);
        };
        let value = if self.differ.is_empty() {
            kept
        } else {
            self.differ.get(&(cell, need)).copied().unwrap_or(kept)
        };
        let at = self.cells.cells[cell];
        let known = at.t + self.cells.needs[need].later() as i64 * HOUR;
        let which = (u64::from(at.coin) << 16) | need as u64;
        Some(sees(Some(future), known, which, f64::from(value))? as f32)
    }
}
