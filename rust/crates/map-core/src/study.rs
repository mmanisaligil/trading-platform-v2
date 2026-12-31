//! What a study hands to the judge, and the checks it has to survive before anybody sees a result.

use std::collections::BTreeMap;

use sha2::{Digest, Sha256};

use crate::{
    gate::Cost,
    judge::Point,
    model::Row,
    numbers::Rng,
    register::{Question, hex},
    years::years,
};

/// One question's work. `map-crypto` and `map-stocks` implement it, `map` runs it.
pub trait Study: Sync {
    /// The question in the register.
    fn id(&self) -> &str;

    /// The names of the base facts and of the new ones, in the order of the columns. They have to be the register's.
    fn facts(&self) -> (Vec<String>, Vec<String>) {
        (Vec::new(), Vec::new())
    }

    /// Everything there is to judge. Every value that is read has to go through [`sees`] with the moment it became known,
    /// so that the leak check can change the future.
    fn work(&self, future: Option<&Future>) -> Result<Work, String>;

    /// What trading it once costs, in and out.
    fn cost(&self) -> Option<Cost> {
        None
    }

    /// Where the data comes from, with its fingerprint if the reader has one.
    fn data(&self) -> String;
}

/// Something that is only described. Its text may hold results, but never a p-value.
pub trait Description: Sync {
    fn id(&self) -> &str;
    fn text(&self) -> Result<String, String>;
}

/// Rows for a comparison of models, or finished trades.
#[derive(Clone, Debug, PartialEq)]
pub enum Work {
    Rows(Rows),
    Trades(Vec<Trade>),
}

/// A finished point and everything that was chosen for it at its moment: side, size, hedge, and which others it is compared with and
/// what became of them. The judge only sees whether these numbers change with the future, so what is left out here isn't checked.
#[derive(Clone, Debug, PartialEq)]
pub struct Trade {
    pub point: Point,
    pub decided: Vec<f64>,
}

/// The points alone, for the judge.
pub fn points(trades: &[Trade]) -> Vec<Point> {
    trades.iter().map(|trade| trade.point).collect()
}

/// Many [`Row`]s in one piece of memory.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Rows {
    widths: (usize, usize),
    moments: Vec<(i64, i64, u32)>,
    base: Vec<f32>,
    new: Vec<f32>,
    y: Vec<f32>,
}

impl Rows {
    pub fn new(base: usize, new: usize) -> Self {
        Self {
            widths: (base, new),
            ..Self::default()
        }
    }

    pub fn push(&mut self, row: Row) {
        assert_eq!((row.base.len(), row.new.len()), self.widths, "the number of facts");
        self.moments.push((row.t, row.end, row.key));
        self.base.extend_from_slice(row.base);
        self.new.extend_from_slice(row.new);
        self.y.push(row.y);
    }

    pub fn len(&self) -> usize {
        self.moments.len()
    }

    pub fn is_empty(&self) -> bool {
        self.moments.is_empty()
    }

    pub fn view(&self) -> Vec<Row<'_>> {
        let (b, n) = self.widths;
        (self.moments.iter().zip(&self.y).enumerate())
            .map(|(i, (&(t, end, key), &y))| Row {
                t,
                end,
                key,
                base: &self.base[i * b..(i + 1) * b],
                new: &self.new[i * n..(i + 1) * n],
                y,
            })
            .collect()
    }
}

/// Another future after one moment: every number that became known later is changed, or missing.
#[derive(Clone, Copy, Debug)]
pub struct Future {
    pub cut: i64,
    /// Later values don't exist instead of being different.
    pub gone: bool,
    seed: u64,
}

impl Future {
    pub fn new(cut: i64, gone: bool, seed: u64) -> Self {
        Self { cut, gone, seed }
    }

    /// A value as it is in this future. `known` is the moment it became known; `which` tells values of one moment apart.
    ///
    /// A price has to stay a price, so a positive value stays positive. A negative one is no price and turns: otherwise a side that was
    /// chosen by the sign of a later number would never change.
    pub fn value(&self, known: i64, which: u64, value: f64) -> Option<f64> {
        if known <= self.cut {
            Some(value)
        } else if self.gone {
            None
        } else {
            let mut rng = Rng::new(self.seed ^ (known as u64).rotate_left(20) ^ which.wrapping_mul(0x9e37_79b9));
            Some(value.abs() * jsnum::exp(2.0 * rng.draw() - 1.0) + 1e-3 * rng.normal())
        }
    }
}

/// The value, or what it is in another future.
pub fn sees(future: Option<&Future>, known: i64, which: u64, value: f64) -> Option<f64> {
    match future {
        Some(future) => future.value(known, which, value),
        None => Some(value),
    }
}

/// Does the work belong to this question? Any fault is returned in words.
pub fn fits(study: &dyn Study, question: &Question, work: &Work) -> Result<(), String> {
    let id = &question.id;
    let rows_expected = question.model().is_some();
    if rows_expected != matches!(work, Work::Rows(_)) {
        return Err(format!("{id}: the study hands over the wrong kind of work for its way"));
    }
    if rows_expected && study.facts() != (question.base.clone(), question.new.clone()) {
        return Err(format!("{id}: the study's facts aren't the ones in the register"));
    }
    if let Work::Rows(rows) = work
        && rows.widths != (question.base.len(), question.new.len())
    {
        return Err(format!("{id}: the rows don't have as many facts as the register names"));
    }
    let shut = years(question.market).1;
    let mut seen = BTreeMap::new();
    for (t, end, key) in moments(work) {
        let inside = question
            .folds
            .iter()
            .any(|f| (f.learn.0 <= t && t < f.learn.1) || (f.score.0 <= t && t < f.score.1));
        if !inside {
            return Err(format!("{id}: a moment outside the question's folds ({t})"));
        }
        if end <= t || end > shut {
            return Err(format!(
                "{id}: an outcome that ends before its moment or after the years of the map ({t})"
            ));
        }
        if seen.insert((t, key), ()).is_some() {
            return Err(format!("{id}: one coin twice at the same moment ({t})"));
        }
    }
    if seen.is_empty() {
        return Err(format!("{id}: no moments at all"));
    }
    if let Work::Trades(trades) = work {
        for Trade { point: p, decided } in trades {
            if decided.is_empty() {
                return Err(format!("{id}: a trade that doesn't say what was decided ({})", p.t));
            }
            if !p.better.is_finite() {
                return Err(format!("{id}: a result that isn't a number ({})", p.t));
            }
            if !question.folds.iter().any(|f| f.score.0 <= p.t && p.t < f.score.1) {
                return Err(format!("{id}: a result from the learning time ({})", p.t));
            }
        }
    }
    Ok(())
}

fn moments(work: &Work) -> Vec<(i64, i64, u32)> {
    match work {
        Work::Rows(rows) => rows.moments.clone(),
        Work::Trades(trades) => trades
            .iter()
            .map(|Trade { point: p, .. }| (p.t, p.end, p.key))
            .collect(),
    }
}

/// A fingerprint of everything that is judged, so that a second run shows whether the data was the same.
pub fn fingerprint(work: &Work) -> String {
    let mut sha = Sha256::new();
    for (t, end, key) in moments(work) {
        sha.update(t.to_le_bytes());
        sha.update(end.to_le_bytes());
        sha.update(key.to_le_bytes());
    }
    match work {
        Work::Rows(rows) => {
            for v in rows.base.iter().chain(&rows.new).chain(&rows.y) {
                sha.update(v.to_bits().to_le_bytes());
            }
        }
        Work::Trades(trades) => {
            for trade in trades {
                for v in std::iter::once(&trade.point.better).chain(&trade.decided) {
                    sha.update(v.to_bits().to_le_bytes());
                }
            }
        }
    }
    hex(&sha.finalize())
}

/// Futures that are tried, half of them changed and half of them missing.
pub const CUTS: usize = 10;

/// Changes everything after a moment and builds the work again. What was decided until then must not change. The cuts are
/// decision moments themselves, so a fact that is known only a second too late is caught there. A leak in a few rows only
/// can slip through.
///
/// A trade's own result is compared once it is over. Until then only what the study says it decided can show a leak.
pub fn leaks(study: &dyn Study, now: &Work) -> Result<Vec<String>, String> {
    let known: BTreeMap<(i64, u32), Seen> = seen(now);
    let mut times: Vec<i64> = known.keys().map(|k| k.0).collect();
    times.dedup();
    let mut rng = Rng::new(times.len() as u64);
    let mut found = Vec::new();
    for i in 0..CUTS {
        // One cut from each stretch of the time, so that early and late years are both tried.
        let from = i * times.len() / CUTS;
        let to = ((i + 1) * times.len() / CUTS).max(from + 1);
        let cut = times[(from + rng.index(to - from)).min(times.len() - 1)];
        let future = Future::new(cut, i % 2 == 1, rng.bits());
        let work = study.work(Some(&future))?;
        let then = seen(&work);
        let how = if future.gone { "missing" } else { "changed" };
        let mut wrong = |what: &str, t: i64| {
            found.push(format!("{what} at {t} changes when everything after {cut} is {how}"));
        };
        let until = |all: &BTreeMap<(i64, u32), Seen>| -> Vec<((i64, u32), Seen)> {
            all.range(..=(cut, u32::MAX)).map(|(k, s)| (*k, s.clone())).collect()
        };
        for (at, was) in until(&known) {
            let over = was.end <= cut;
            match then.get(&at) {
                // Without a future there may be no outcome, and so no row.
                None if over || !future.gone => wrong("a decision", at.0),
                None => {}
                Some(is) if is.facts != was.facts => wrong("a fact", at.0),
                Some(is) if over && (is.end, is.result) != (was.end, was.result) => {
                    wrong("an outcome that was over", at.0);
                }
                Some(_) => {}
            }
        }
        for (at, _) in until(&then) {
            if !known.contains_key(&at) {
                wrong("a new decision", at.0);
            }
        }
        let later = known.range((cut + 1, 0)..).next().is_some();
        if later && then == known {
            found.push(format!(
                "nothing at all changes when everything after {cut} is {how}: the study doesn't pass its values through `sees`"
            ));
        }
    }
    Ok(found)
}

/// One decision, in bits, so that missing values can be compared.
#[derive(Clone, Debug, PartialEq)]
struct Seen {
    end: i64,
    facts: Vec<u32>,
    result: u64,
}

fn seen(work: &Work) -> BTreeMap<(i64, u32), Seen> {
    match work {
        Work::Rows(rows) => (rows.view().iter())
            .map(|r| {
                let facts = r.base.iter().chain(r.new).map(|v| v.to_bits()).collect();
                let result = f64::from(r.y).to_bits();
                (
                    (r.t, r.key),
                    Seen {
                        end: r.end,
                        facts,
                        result,
                    },
                )
            })
            .collect(),
        Work::Trades(trades) => (trades.iter())
            .map(|Trade { point: p, decided }| {
                let halves = |v: &f64| [(v.to_bits() >> 32) as u32, v.to_bits() as u32];
                (
                    (p.t, p.key),
                    Seen {
                        end: p.end,
                        facts: decided.iter().flat_map(halves).collect(),
                        result: p.better.to_bits(),
                    },
                )
            })
            .collect(),
    }
}
