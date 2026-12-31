//! Is an improvement real, or luck?
//!
//! `lab_core::judge` isn't used here. Its blocks are counts of dates, so for events they would hold a week or a year; it
//! shortens long blocks silently; and it stops at 20 dates. Here a block is a stretch of the calendar.
//!
//! 1. Coins at one moment are averaged: they are one date. Every moment counts the same.
//! 2. The moments are laid on a calendar of days (UTC). Blocks of 14, 30 and 90 days are drawn from it, going round at the
//!    end, and each resample's mean is divided by its own error.
//! 3. For each block length Student's t gives a second p-value, with one degree of freedom less than there are blocks. The
//!    resamples can't show more than the few long blocks that exist, and Student's t allows for that.
//! 4. The largest p of all counts.

use std::fmt;

use lab_core::day::{DAY, Day};
use serde::{Deserialize, Serialize};

use crate::{
    numbers::{Rng, student_above, student_quantile},
    register::{Question, Way},
};

pub const BLOCKS: [usize; 3] = [14, 30, 90];
/// A block length is only used when the scored time holds this many of them.
pub const FEWEST_BLOCKS: usize = 8;

/// One scored moment: how much better it went WITH the new information than with the plain base alone.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Point {
    pub t: i64,
    pub end: i64,
    pub key: u32,
    /// Always counted in the expected direction.
    pub better: f64,
}

/// What one block length says.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Block {
    pub days: usize,
    /// How many of them the scored time holds.
    pub count: usize,
    /// The same, less for blocks with few moments or none.
    pub effective: f64,
    pub error: f64,
    pub p: f64,
    /// How many errors a mean needs, for each p-value of [`TAIL`].
    pub needs: Vec<f64>,
}

/// The p-values for which an answer keeps what they need.
pub const TAIL: [f64; 7] = [0.05, 0.01, 0.002, 0.001, 0.0005, 0.0002, 0.0001];

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Answer {
    /// Moments times coins.
    pub points: usize,
    pub moments: usize,
    /// Outcomes that don't overlap in time.
    pub dates: usize,
    /// Different days (UTC).
    pub days: usize,
    pub mean: f64,
    /// The result of the worst single moment.
    pub worst: f64,
    /// The largest of the block lengths.
    pub error: f64,
    /// The worst of blocks of 14, 30, 90 days.
    pub p: f64,
    /// The block lengths that could be used.
    pub blocks: Vec<Block>,
    /// Year, moments, mean, and its error where the year holds enough blocks of 30 days.
    pub by_year: Vec<(i32, usize, f64, Option<f64>)>,
    /// The mean without each year. Empty when only one year was scored.
    pub without_year: Vec<(i32, f64)>,
    /// The last year's mean as a share of the mean of all years before. None when only one year was scored, or when the
    /// years before gave nothing.
    pub last_year_kept: Option<f64>,
    /// Calendar quarters with a mean above 0, and all quarters with a moment. Told beside p, not judged: regimes as long as
    /// a quarter leave too few of them for any test.
    pub quarters: (usize, usize),
}

/// No answer, not a weak one.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct TooFew {
    pub dates: usize,
    pub days: usize,
    pub why: String,
}

impl fmt::Display for TooFew {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "can't be answered: {}", self.why)
    }
}

/// How many resamples: at least `first`, then on until `hits` of them were as good as the real result, or `most`.
#[derive(Clone, Copy, Debug)]
pub struct Effort {
    pub first: usize,
    pub hits: usize,
    pub most: usize,
    /// When Student's p is above this, nothing is drawn. 1 for answers; simulations save time with less.
    pub stop: f64,
}

impl Effort {
    /// For answers: a p-value near 0.02% has an error of about a twentieth of itself.
    pub const FULL: Effort = Effort {
        first: 200_000,
        hits: 1000,
        most: 2_000_000,
        stop: 1.0,
    };
}

/// One moment, its coins averaged.
#[derive(Clone, Copy)]
struct Moment {
    t: i64,
    end: i64,
    better: f64,
}

/// Panics on a number that isn't one, and on an outcome that ends before it starts: these are faults of the study.
fn moments(points: &[Point]) -> Vec<Moment> {
    let mut order: Vec<&Point> = points.iter().collect();
    order.sort_by_key(|p| (p.t, p.key)); // so that the order of the points changes nothing
    let mut all: Vec<Moment> = Vec::new();
    let mut coins = 0.0;
    for (i, p) in order.iter().enumerate() {
        assert!(p.better.is_finite() && p.end > p.t, "a bad point at {}", p.t);
        assert!(
            i == 0 || (order[i - 1].t, order[i - 1].key) != (p.t, p.key),
            "two points of one coin at {}",
            p.t
        );
        if all.last().is_none_or(|m| m.t != p.t) {
            all.push(Moment {
                t: p.t,
                end: p.end,
                better: 0.0,
            });
            coins = 0.0;
        }
        let m = all.last_mut().expect("just added");
        coins += 1.0;
        m.better += (p.better - m.better) / coins;
        m.end = m.end.max(p.end);
    }
    all
}

fn mean(moments: &[Moment], keep: impl Fn(&Moment) -> bool) -> (usize, f64) {
    let (mut n, mut sum) = (0, 0.0);
    for m in moments.iter().filter(|m| keep(m)) {
        n += 1;
        sum += m.better;
    }
    (n, sum / n as f64)
}

/// Days from the first moment to the last, each with the sum of its moments (less their overall mean) and their number.
struct Calendar {
    sums: Vec<f64>,
    counts: Vec<f64>,
}

impl Calendar {
    fn new(moments: &[Moment], mean: f64) -> Self {
        let day = |t: i64| t.div_euclid(DAY);
        let (Some(first), Some(last)) = (moments.first(), moments.last()) else {
            return Self {
                sums: Vec::new(),
                counts: Vec::new(),
            };
        };
        let days = (day(last.t) - day(first.t) + 1) as usize;
        let mut all = Self {
            sums: vec![0.0; days],
            counts: vec![0.0; days],
        };
        for m in moments {
            let d = (day(m.t) - day(first.t)) as usize;
            all.sums[d] += m.better - mean;
            all.counts[d] += 1.0;
        }
        all
    }

    /// Sum and count of the block that starts at each day, going round at the end.
    fn blocks(&self, length: usize) -> Vec<(f64, f64)> {
        let days = self.sums.len();
        let add = |of: &[f64], i: usize| (i..i + length).fold(0.0, |s, d| s + of[d % days]);
        (0..days).map(|i| (add(&self.sums, i), add(&self.counts, i))).collect()
    }
}

/// The error of a mean from its blocks.
struct Spread {
    blocks: Vec<(f64, f64)>,
    /// Blocks in one resample.
    draws: usize,
    effective: f64,
    error: f64,
}

impl Spread {
    fn new(calendar: &Calendar, length: usize, fewest: usize) -> Option<Self> {
        let days = calendar.sums.len();
        let draws = days / length;
        if draws < fewest {
            return None;
        }
        let blocks = calendar.blocks(length);
        let (mut squares, mut count, mut counts_squared) = (0.0, 0.0, 0.0);
        for (sum, n) in &blocks {
            squares += sum * sum;
            count += n;
            counts_squared += n * n;
        }
        let k = draws as f64;
        let per_block = count / days as f64;
        Some(Self {
            effective: k * per_block * per_block / (counts_squared / days as f64),
            error: (squares / days as f64 / (k - 1.0)).sqrt() / per_block,
            draws,
            blocks,
        })
    }

    fn freedom(&self) -> f64 {
        (self.effective - 1.0).max(1.0)
    }

    /// The chance of a mean this good when the true one is 0, and how many errors each p-value of [`TAIL`] needs.
    fn p(&self, mean: f64, two_sided: bool, effort: Effort, seed: u64) -> (f64, Vec<f64>) {
        let sides = if two_sided { 2.0 } else { 1.0 };
        let student_needs = || {
            TAIL.iter()
                .map(|p| student_quantile(p / sides, self.freedom()))
                .collect()
        };
        if self.error <= 0.0 {
            return (1.0, student_needs()); // every block gave the same: nothing to judge by
        }
        let t = mean / self.error;
        let student = if two_sided {
            2.0 * student_above(t.abs(), self.freedom())
        } else {
            student_above(t, self.freedom())
        };
        if student > effort.stop {
            return (student, student_needs());
        }
        // How often each size of t came up, in steps of a fiftieth. The last step holds everything above 40.
        let mut sizes = vec![0usize; 2001];
        let mut rng = Rng::new(seed);
        let (mut done, mut hits) = (0, 0);
        let k = self.draws as f64;
        while done < effort.first || (hits < effort.hits && done < effort.most) {
            done += 1;
            let (mut s, mut n, mut ss, mut sn, mut nn) = (0.0, 0.0, 0.0, 0.0, 0.0);
            for _ in 0..self.draws {
                let (sum, count) = self.blocks[rng.index(self.blocks.len())];
                s += sum;
                n += count;
                ss += sum * sum;
                sn += sum * count;
                nn += count * count;
            }
            if n == 0.0 {
                hits += 1; // nothing was drawn: counted against the finding
                sizes[2000] += 1;
                continue;
            }
            let m = s / n;
            let squares = (ss - 2.0 * m * sn + m * m * nn).max(0.0);
            let error = (squares * k / (k - 1.0)).sqrt() / n;
            let good = if two_sided {
                m.abs() >= t.abs() * error
            } else {
                m >= t * error
            };
            hits += usize::from(good);
            let size = if two_sided { m.abs() } else { m } / error;
            if size > 0.0 {
                sizes[((size * 50.0) as usize).min(2000)] += 1;
            }
        }
        let resampled = (hits + 1) as f64 / (done + 1) as f64;
        let needs = (TAIL.iter().zip(student_needs()))
            .map(|(p, student): (&f64, f64)| {
                let allowed = (p * done as f64) as usize;
                let mut above = 0;
                let step = (0..sizes.len()).rev().find(|&i| {
                    above += sizes[i];
                    above > allowed
                });
                student.max((step.unwrap_or(0) + 1) as f64 / 50.0)
            })
            .collect();
        (resampled.max(student).min(1.0), needs)
    }
}

/// Outcomes that don't overlap: a moment counts once every counted outcome before it has ended.
fn independent(moments: &[Moment]) -> usize {
    let (mut count, mut until) = (0, i64::MIN);
    for m in moments {
        if m.t >= until {
            count += 1;
            until = m.end;
        }
    }
    count
}

fn year(t: i64) -> i32 {
    Day::at(t).year()
}

fn quarter(t: i64) -> (i32, i32) {
    let (year, month, _) = Day::at(t).parts();
    (year, (month - 1) / 3)
}

/// Events compared with equals share some of them, over longer times than any block. On made-up markets the error came out up to a
/// quarter too small (docs/research/map/events-data.md), so for these questions it is made that much larger.
const SHARED: f64 = 1.25;

/// The moments on their calendar, before anything is judged.
struct Laid {
    moments: Vec<Moment>,
    mean: f64,
    dates: usize,
    days: usize,
    /// The block lengths that fit in.
    spreads: Vec<(usize, Spread)>,
}

impl Laid {
    fn new(points: &[Point], way: Way) -> Self {
        let moments = moments(points);
        let (_, mean) = mean(&moments, |_| true);
        let calendar = Calendar::new(&moments, mean);
        let spread = |length: usize| {
            let mut spread = Spread::new(&calendar, length, FEWEST_BLOCKS)?;
            if way == Way::Events {
                spread.error *= SHARED;
            }
            Some((length, spread))
        };
        Self {
            dates: independent(&moments),
            days: calendar.counts.iter().filter(|&&n| n > 0.0).count(),
            spreads: BLOCKS.iter().filter_map(|&length| spread(length)).collect(),
            moments,
            mean,
        }
    }

    fn too_few(&self, question: &Question) -> Option<String> {
        let Self { dates, days, .. } = self;
        if *dates < question.least.max(1) {
            return Some(format!(
                "{dates} independent dates, at least {} are needed",
                question.least
            ));
        }
        if *days < question.least_days {
            return Some(format!("{days} days, at least {} are needed", question.least_days));
        }
        // The shortest length fits whenever a longer one does.
        let enough = self
            .spreads
            .first()
            .is_some_and(|(_, s)| s.effective >= FEWEST_BLOCKS as f64);
        (!enough).then(|| {
            format!(
                "the moments fill fewer than {FEWEST_BLOCKS} separate blocks of {} days",
                BLOCKS[0]
            )
        })
    }
}

/// What can be said before any result is known.
#[derive(Clone, Debug, PartialEq)]
pub struct Coverage {
    pub points: usize,
    pub moments: usize,
    pub dates: usize,
    pub days: usize,
    /// Year and moments.
    pub by_year: Vec<(i32, usize)>,
    /// Length in days, how many fit in, and how many are filled.
    pub blocks: Vec<(usize, usize, f64)>,
    /// Why there will be no answer.
    pub too_few: Option<String>,
    /// The smallest effect that can be found in 80% of all cases, as a share of the scatter of one date, if all dates were
    /// independent and normal. The real one is larger. Worked out by judging noise on the same moments.
    pub smallest: Option<f64>,
}

/// Counts moments. The results in `points` are not looked at.
pub fn coverage(points: &[Point], question: &Question, mark: f64) -> Coverage {
    let mut blind: Vec<Point> = points.iter().map(|p| Point { better: 0.0, ..*p }).collect();
    blind.sort_by_key(|p| (p.t, p.key));
    // Outcomes that overlap share their luck.
    let (mut rng, mut luck, mut until) = (Rng::new(1), 0.0, i64::MIN);
    for p in &mut blind {
        if p.t >= until {
            luck = rng.normal();
            until = p.end;
        }
        p.better = luck;
    }
    let laid = Laid::new(&blind, question.way);
    let too_few = laid.too_few(question);
    let mut by_year: Vec<(i32, usize)> = Vec::new();
    for m in &laid.moments {
        match by_year.last_mut() {
            Some((y, n)) if *y == year(m.t) => *n += 1,
            _ => by_year.push((year(m.t), 1)),
        }
    }
    let smallest = too_few.is_none().then(|| {
        (laid.spreads.iter()).fold(0.0, |most: f64, (length, s)| {
            let (_, needs) = s.p(0.0, question.side == 0, Effort::FULL, *length as u64);
            most.max(visible(needed(&needs, mark), s.freedom()) * s.error)
        })
    });
    Coverage {
        points: points.len(),
        moments: laid.moments.len(),
        dates: laid.dates,
        days: laid.days,
        by_year,
        blocks: laid
            .spreads
            .iter()
            .map(|(length, s)| (*length, s.draws, s.effective))
            .collect(),
        smallest,
        too_few,
    }
}

/// How many errors a true effect has to be for 80% of all samples to reach `needed` errors. The error is only estimated, so
/// there is luck in it too (the usual approximation of the noncentral t distribution).
fn visible(needed: f64, freedom: f64) -> f64 {
    needed + 0.841_621 * (1.0 + needed * needed / (2.0 * freedom)).sqrt()
}

/// How many errors a mean needs at this p-value, between the values of [`TAIL`] or beyond them on a line through the
/// logarithm of p.
fn needed(needs: &[f64], mark: f64) -> f64 {
    let log = |p: f64| jsnum::log(p);
    let i = TAIL.iter().position(|&p| p <= mark).unwrap_or(TAIL.len() - 1).max(1);
    let share = (log(mark) - log(TAIL[i - 1])) / (log(TAIL[i]) - log(TAIL[i - 1]));
    needs[i - 1] + share * (needs[i] - needs[i - 1])
}

pub fn answer(points: &[Point], question: &Question) -> Result<Answer, TooFew> {
    answer_with(points, question, Effort::FULL)
}

/// The same with fewer resamples, for simulations.
pub fn answer_with(points: &[Point], question: &Question, effort: Effort) -> Result<Answer, TooFew> {
    let laid = Laid::new(points, question.way);
    if let Some(why) = laid.too_few(question) {
        let (dates, days) = (laid.dates, laid.days);
        return Err(TooFew { dates, days, why });
    }
    let Laid {
        moments,
        mean: all,
        dates,
        days,
        spreads,
    } = laid;
    let two_sided = question.side == 0;
    let blocks: Vec<Block> = spreads
        .iter()
        .map(|(length, s)| {
            let (p, needs) = s.p(all, two_sided, effort, *length as u64);
            Block {
                days: *length,
                count: s.draws,
                effective: s.effective,
                error: s.error,
                p,
                needs,
            }
        })
        .collect();

    let mut years: Vec<i32> = moments.iter().map(|m| year(m.t)).collect();
    years.dedup();
    let by_year = years
        .iter()
        .map(|&y| {
            let these: Vec<Moment> = moments.iter().filter(|m| year(m.t) == y).copied().collect();
            let (n, average) = mean(&these, |_| true);
            let error = Spread::new(&Calendar::new(&these, average), 30, 5).map(|s| s.error);
            (y, n, average, error)
        })
        .collect();
    let quarters: Vec<f64> = moments
        .chunk_by(|a, b| quarter(a.t) == quarter(b.t))
        .map(|of| mean(of, |_| true).1)
        .collect();
    let several = years.len() > 1;
    let last = *years.last().expect("dates were counted");
    let without = |y: i32| mean(&moments, |m| year(m.t) != y).1;
    let before = if several { without(last) } else { f64::NAN };
    let side = if two_sided && all < 0.0 { -1.0 } else { 1.0 };
    Ok(Answer {
        points: points.len(),
        moments: moments.len(),
        dates,
        days,
        mean: all,
        worst: moments.iter().fold(f64::INFINITY, |w, m| m.better.min(w)),
        error: blocks.iter().fold(0.0, |e, b| b.error.max(e)),
        p: blocks.iter().fold(0.0, |p, b| b.p.max(p)),
        blocks,
        by_year,
        without_year: if several {
            years.iter().map(|&y| (y, without(y))).collect()
        } else {
            Vec::new()
        },
        quarters: (quarters.iter().filter(|&&m| m > 0.0).count(), quarters.len()),
        last_year_kept: (several && before * side > 0.0).then(|| mean(&moments, |m| year(m.t) == last).1 / before),
    })
}

impl Answer {
    /// The smallest true effect that a test at this p-value finds in 80% of all cases.
    pub fn smallest(&self, mark: f64) -> f64 {
        self.blocks.iter().fold(0.0, |most, b| {
            most.max(visible(needed(&b.needs, mark), (b.effective - 1.0).max(1.0)) * b.error)
        })
    }
}

/// The p-value that place `rank` needs among `tests` questions (Benjamini-Yekutieli, valid however they depend on each
/// other).
pub fn mark(rank: usize, tests: usize, share: f64) -> f64 {
    let harmonic: f64 = (1..=tests).map(|k| 1.0 / k as f64).sum();
    rank as f64 * share / (tests as f64 * harmonic)
}

/// Which of these p-values are findings, when at most this share of the findings may be false on average. Every question of
/// the family has to be in `ps`; void and unanswerable ones as 1.
pub fn bar(ps: &[f64], share: f64) -> Vec<bool> {
    assert!(ps.iter().all(|p| (0.0..=1.0).contains(p)), "a p-value outside 0 to 1");
    let mut sorted = ps.to_vec();
    sorted.sort_by(f64::total_cmp);
    let passes = |(i, p): &(usize, &f64)| **p <= mark(i + 1, ps.len(), share);
    match sorted.iter().enumerate().rfind(passes) {
        Some((_, &highest)) => ps.iter().map(|&p| p <= highest).collect(),
        None => vec![false; ps.len()],
    }
}
