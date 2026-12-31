//! The event studies: C01, C02, C15, E01 to E06, G01, G02 and G04 (docs/research/map/QUESTIONS.md).
//!
//! - **An event** is a large move with a condition, and it is compared with five earlier equal moves without it ([`crate::equals`]).
//!   E01, E02, E06 and G04 have nothing to be compared with: there the event's own result counts.
//! - **Large moves come first.** After one, the same coin counts again only when the span is over, whatever the condition says and in
//!   whichever direction it moves next. Only then are they split into events and comparisons.
//! - **Everything is decided before an outcome is looked at:** large moves, conditions, comparisons and how often one is used.
//! - **The gain of E01 to E05 is that of the rest:** the coin's move minus the shares of Bitcoin's and Ether's moves, as they stood at the
//!   decision. The intercept stays out. Nobody can earn it, and the fall itself is in its 60 days: a coin that fell by 1,200 bp has an
//!   intercept 20 bp a day lower, so its rest would seem to recover by itself: E02 found 29 bp more
//!   with it, on made-up markets without any effect.
//!
//! How the words of the questions were read, and what the data can answer: docs/research/map/events-data.md.

mod asked;
mod described;
mod early;
mod large;
pub mod market;
mod nasdaq;
mod waves;

use std::{
    collections::BTreeMap,
    sync::{Arc, OnceLock},
};

use costs::{Account, Order, Venue};
use lab_core::day::Day;
use map_core::{Cost, Description, Future, Point, Study, Trade, Work};

use crate::equals::{Candidate, EQUALS, Kind, Limit, Tally, choose};
pub use asked::{ASKED, Asked, CAPPED_FROM, Condition, Gain, LARGE, LIMIT, LIMIT_FREE_DAYS, Large, NEAR, Plan, Rule};
pub use described::{Sheet, Told, told};
use market::{BITCOIN, Disk, ETHER, Eye, Raw, Seen, Source, World};

/// Faults put in on purpose, for the tests.
#[derive(Clone, Copy, Debug, Default)]
pub struct Trick {
    /// Reads the facts so many hours too late.
    pub ahead: usize,
}

/// The rows a question needs, taken out of the data once.
struct Loaded {
    coins: Vec<String>,
    rows: Vec<Raw>,
    hours: Vec<nasdaq::Hour>,
}

/// An event that counts: its point, what it earned itself before costs, and what trading it costs.
#[derive(Clone, Debug)]
struct Judged {
    point: Point,
    /// First the position: 1 is a coin that is bought, −1 one that is sold, and E06 takes anything between. Then the shares of the
    /// hedge, and of each equal move its moment, its coin and its result, which was over by then.
    decided: Vec<f64>,
    own: f64,
    cost: f64,
}

impl Judged {
    fn position(&self) -> f64 {
        self.decided[0]
    }
}

/// Places of the five equal moves, and whether the limit changed them.
type Five = ([usize; EQUALS], bool);

/// An event and its five comparisons, each as moment and coin.
#[derive(Clone, Debug, PartialEq)]
pub struct Compared {
    pub event: (i64, String),
    pub equals: Vec<(i64, String)>,
    pub limited: bool,
}

/// What became of the moves, by year. Never an outcome.
#[derive(Clone, Debug, Default)]
pub struct Counts {
    pub by_year: BTreeMap<&'static str, BTreeMap<i32, usize>>,
    pub tally: Tally,
}

impl Counts {
    fn add(&mut self, t: i64, what: &'static str) {
        *self
            .by_year
            .entry(what)
            .or_default()
            .entry(Day::at(t).year())
            .or_default() += 1;
    }

    pub fn total(&self, what: &str) -> usize {
        self.by_year.get(what).map_or(0, |years| years.values().sum())
    }
}

pub struct Events {
    pub asked: Asked,
    source: Arc<dyn Source>,
    limit: Limit,
    trick: Trick,
    loaded: OnceLock<Result<Loaded, String>>,
}

impl Events {
    pub fn new(asked: Asked, source: Arc<dyn Source>) -> Self {
        Self::with(asked, source, asked.limit(), Trick::default())
    }

    pub fn with(asked: Asked, source: Arc<dyn Source>, limit: Limit, trick: Trick) -> Self {
        Self {
            asked,
            source,
            limit,
            trick,
            loaded: OnceLock::new(),
        }
    }

    fn loaded(&self) -> Result<&Loaded, String> {
        self.loaded.get_or_init(|| self.load()).as_ref().map_err(Clone::clone)
    }

    fn load(&self) -> Result<Loaded, String> {
        let ahead = self.trick.ahead;
        if let Rule::Nasdaq = self.asked.rule {
            return Ok(Loaded {
                coins: vec![ETHER.into()],
                rows: Vec::new(),
                hours: nasdaq::hours(&*self.source, ahead)?,
            });
        }
        let world = World::load(&*self.source)?;
        let rows = match self.asked.rule {
            Rule::Large(large) => large::rows(&world, &large, self.asked.gain, ahead)?,
            Rule::Waves => waves::rows(&world, ahead)?,
            Rule::Early => early::rows(&world, ahead)?,
            Rule::Nasdaq => unreachable!("needs no table"),
        };
        Ok(Loaded {
            rows: world.finish(rows, self.asked.span)?,
            coins: world.table.coins.clone(),
            hours: Vec::new(),
        })
    }

    /// The gain of a coin over the span for whoever bought it, hedged when the question is about the rest.
    fn gain(&self, all: &Loaded, row: &Raw, eye: Eye) -> Option<f64> {
        let after = row.after?;
        let (bitcoin, ether) = self.shares(all, row, eye)?;
        let hedge = |share: f64, field: u64, leader: Seen| {
            if share == 0.0 {
                Some(0.0)
            } else {
                Some(share * eye.read(row.key, field, leader)?)
            }
        };
        let coin = eye.read(row.key, 100, after.coin)?;
        Some(coin - hedge(bitcoin, 101, after.bitcoin)? - hedge(ether, 102, after.ether)?)
    }

    /// The shares of Bitcoin and Ether as they stood at the decision: none when the question is about the coin alone, and Ether has no
    /// share of itself.
    fn shares(&self, all: &Loaded, row: &Raw, eye: Eye) -> Option<(f64, f64)> {
        let (Rule::Large(large), Gain::Rest) = (self.asked.rule, self.asked.gain) else {
            return Some((0.0, 0.0));
        };
        let first = large.columns().len();
        let read = |k: usize| eye.read(row.key, (first + k) as u64, row.facts[first + k]);
        let ether = if all.coins[row.key as usize] == ETHER {
            0.0
        } else {
            read(1)?
        };
        Some((read(0)?, ether))
    }

    /// What it costs to trade this event once, in and out, with its hedge.
    fn trade(&self, all: &Loaded, row: &Raw) -> f64 {
        let (bitcoin, ether) = self.shares(all, row, Eye(None)).unwrap_or((0.0, 0.0));
        round_trip(&all.coins[row.key as usize], row.dollars, row.t)
            + bitcoin.abs() * round_trip(BITCOIN, f64::NAN, row.t)
            + ether.abs() * round_trip(ETHER, f64::NAN, row.t)
    }

    fn judged(&self, future: Option<&Future>) -> Result<(Vec<Judged>, Vec<Compared>, Counts), String> {
        let all = self.loaded()?;
        let (eye, asked) = (Eye(future), &self.asked);
        let mut counts = Counts::default();
        let found: Vec<(Candidate, usize)> = match asked.rule {
            Rule::Nasdaq => {
                let judged = nasdaq::judged(&all.hours, eye, |t| asked.scored(t), &mut counts);
                return Ok((judged, Vec::new(), counts));
            }
            Rule::Large(large) => large::candidates(&large, &all.rows, eye, asked.span, &mut counts),
            Rule::Waves => waves::candidates(&all.rows, eye, &mut counts),
            Rule::Early => early::candidates(&all.rows, eye, asked.span, &mut counts),
        };
        let (moves, rows): (Vec<Candidate>, Vec<usize>) = found.into_iter().unzip();
        let events: Vec<(usize, Option<Five>)> = if asked.compares() {
            let (choices, tally) = choose(&moves, |t| asked.scored(t), self.limit);
            counts.tally = tally;
            (choices.iter())
                .map(|c| (c.event, Some((c.equals, c.limited))))
                .collect()
        } else {
            let events = (0..moves.len()).filter(|&i| moves[i].kind == Kind::Event && asked.scored(moves[i].t));
            events.map(|i| (i, None)).collect()
        };
        let sign = |i: usize| asked.with * if moves[i].rising { 1.0 } else { -1.0 };
        let name = |i: usize| (moves[i].t, all.coins[moves[i].key as usize].clone());
        let (mut judged, mut compared) = (Vec::new(), Vec::new());
        for (i, equals) in events {
            let (t, row) = (moves[i].t, &all.rows[rows[i]]);
            counts.add(t, "scored events, with their equal moves");
            if let Some((equals, limited)) = equals {
                compared.push(Compared {
                    event: name(i),
                    equals: equals.iter().map(|&k| name(k)).collect(),
                    limited,
                });
            }
            let equals = equals.map_or(Vec::new(), |(equals, _)| equals.to_vec());
            let one = |&k: &usize| Some(sign(k) * self.gain(all, &all.rows[rows[k]], eye)?);
            let theirs: Option<Vec<f64>> = equals.iter().map(one).collect();
            let found = (self.gain(all, row, eye), theirs, self.shares(all, row, eye));
            let (Some(gain), Some(theirs), Some((bitcoin, ether))) = found else {
                counts.add(t, "left out: no price within an hour, no share, or over after 2023");
                continue;
            };
            let after = row.after.expect("there was a gain");
            counts.add(t, "judged");
            if after.stopped {
                counts.add(t, "of them the contract stopped trading within the span");
            }
            let mut decided = vec![sign(i), bitcoin, ether];
            for (&k, &gain) in equals.iter().zip(&theirs) {
                decided.extend([moves[k].t as f64, f64::from(moves[k].key), gain]);
            }
            judged.push(Judged {
                point: Point {
                    t,
                    end: after.over(),
                    key: row.key,
                    better: sign(i) * gain - theirs.iter().sum::<f64>() / EQUALS as f64,
                },
                decided,
                own: sign(i) * gain,
                cost: self.trade(all, row),
            });
        }
        Ok((judged, compared, counts))
    }

    /// Every event with its comparisons, for the test that the choice knows nothing of the future.
    pub fn compared(&self, future: Option<&Future>) -> Result<Vec<Compared>, String> {
        Ok(self.judged(future)?.1)
    }

    /// Moment, coin and position of everything that is judged.
    pub fn positions(&self, future: Option<&Future>) -> Result<Vec<(i64, u32, f64)>, String> {
        let (judged, ..) = self.judged(future)?;
        Ok(judged.iter().map(|j| (j.point.t, j.point.key, j.position())).collect())
    }

    /// Counts only.
    pub fn counts(&self) -> Result<Counts, String> {
        Ok(self.judged(None)?.2)
    }
}

/// Market orders in and out of a contract on Binance, in bp.
fn round_trip(coin: &str, dollars: f64, t: i64) -> f64 {
    let dollars = Some(dollars).filter(|x| x.is_finite());
    let venue = Venue::BinanceFutures;
    Account::OURS
        .round_trip(venue, coin, dollars, t, Order::Market, Order::Market)
        .total()
}

/// The average over moments, each moment being the average of its coins, as the judge counts.
fn by_moments(judged: &[Judged], f: impl Fn(&Judged) -> f64) -> f64 {
    let mut moments: BTreeMap<i64, (f64, f64)> = BTreeMap::new();
    for j in judged {
        let m = moments.entry(j.point.t).or_default();
        *m = (m.0 + f(j), m.1 + 1.0);
    }
    moments.values().map(|(sum, n)| sum / n).sum::<f64>() / moments.len() as f64
}

impl Study for Events {
    fn id(&self) -> &str {
        self.asked.id
    }

    fn work(&self, future: Option<&Future>) -> Result<Work, String> {
        let (judged, ..) = self.judged(future)?;
        let trade = |j: Judged| Trade {
            point: j.point,
            decided: j.decided,
        };
        Ok(Work::Trades(judged.into_iter().map(trade).collect()))
    }

    /// **Holds a result** (`alone`). `map ask` calls it, and nothing may before the register is frozen.
    fn cost(&self) -> Option<Cost> {
        let (judged, ..) = self.judged(None).ok()?;
        if judged.is_empty() {
            return None;
        }
        let what = match (self.asked.rule, self.asked.gain) {
            (Rule::Nasdaq, _) => {
                "Ether, and Bitcoin and a contract on QQQ by their shares, times the average position. The dollar's share isn't hedged, \
                 and in these years there was no such contract"
            }
            (_, Gain::Rest) => "the coin, and Bitcoin and Ether by their shares",
            (_, Gain::Coin) => "the coin",
        };
        Some(Cost {
            bp: by_moments(&judged, |j| j.cost),
            source: format!(
                "Market orders in and out (crate costs), averaged over the events: {what}. Funding isn't in it"
            ),
            alone: Some(by_moments(&judged, |j| j.own)),
        })
    }

    fn data(&self) -> String {
        self.source.words()
    }
}

pub fn studies() -> Vec<Box<dyn Study>> {
    let disk: Arc<dyn Source> = Arc::new(Disk::here());
    let study = |a: Asked| Box::new(Events::new(a, disk.clone())) as Box<dyn Study>;
    ASKED.into_iter().map(study).collect()
}

pub fn described() -> Vec<Box<dyn Description>> {
    let disk: Arc<dyn Source> = Arc::new(Disk::here());
    let one = |t: Told| Box::new(t) as Box<dyn Description>;
    told(&disk).into_iter().map(one).collect()
}
