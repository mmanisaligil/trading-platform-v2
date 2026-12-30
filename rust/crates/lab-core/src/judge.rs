//! Did a set of bets make money for a reason or by luck? After `lab/core/judge.js`.
//!
//! Bets on one date are averaged first, because names move together. The dates are then resampled in blocks,
//! because neighbouring dates do too. Each resample is divided by its own error, which keeps the false-alarm
//! rate honest when dates are few or returns have fat tails.

use jsnum::Seeded;

pub const ALPHA: f64 = 0.05;
const MIN_DATES: usize = 20;
const RESAMPLES: usize = 20_000;
/// The most resamples a close call can get.
const MOST: usize = 1_600_000;

/// How a p-value near its mark is judged. A test keeps the rules it was locked under.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Judge {
    /// T1 to T27, as in the JavaScript lab of `0b1165a`: one set of resamples, and p at the mark passes. Only for
    /// replays: the test list refuses to lock it.
    UntilT27,
    /// Every later test: more resamples near the mark. What is still too close to call is a tie, and a tie is no pass.
    Today,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Bet {
    /// The decision, or the first one among holds that overlap ([`merge_overlaps`]).
    pub t: i64,
    pub key: String,
    /// +1 long, -1 short; a fraction is allowed.
    pub side: f64,
    /// What a +1 bet returned.
    pub ret: f64,
    pub cost: f64,
    pub start: i64,
    pub end: i64,
    /// What it earned beyond a simpler rule; none when the theory names no such rule.
    pub skill: Option<f64>,
}

/// The average bet of one date.
#[derive(Clone, Debug, PartialEq)]
pub struct Date {
    pub t: i64,
    pub n: usize,
    pub gross: f64,
    pub net: f64,
    pub skill: Option<f64>,
}

/// One row per `t`, in order. Panics on a bet without a number: that is a fault in the theory.
pub fn by_date(bets: &[Bet]) -> Vec<Date> {
    let mut order: Vec<&Bet> = bets.iter().collect();
    for b in bets {
        assert!(
            b.side.is_finite() && b.ret.is_finite() && b.cost.is_finite(),
            "bad bet at {}",
            b.t
        );
    }
    order.retain(|b| b.side != 0.0);
    order.sort_by_key(|b| b.t); // stable, so the sums run in the given order
    let mut dates: Vec<Date> = Vec::new();
    for b in order {
        if dates.last().is_none_or(|d| d.t != b.t) {
            dates.push(Date {
                t: b.t,
                n: 0,
                gross: 0.0,
                net: 0.0,
                skill: b.skill.map(|_| 0.0),
            });
        }
        let d = dates.last_mut().expect("just added");
        d.n += 1;
        d.gross += b.side * b.ret;
        d.net += b.side * b.ret - b.side.abs() * b.cost;
        if let Some(sum) = &mut d.skill {
            *sum += b.skill.expect("every bet of a date has a skill, or none has");
        }
    }
    for d in &mut dates {
        let n = d.n as f64;
        d.gross /= n;
        d.net /= n;
        d.skill = d.skill.map(|s| s / n);
    }
    dates
}

/// Bets whose holding periods overlap share one price move, so they get the date of the first one. A bet that
/// starts as the last one ends doesn't overlap it.
pub fn merge_overlaps(mut bets: Vec<Bet>) -> Vec<Bet> {
    bets.sort_by_key(|b| (b.start, b.t));
    let (mut date, mut until) = (0, i64::MIN);
    for b in &mut bets {
        if b.start >= until {
            date = b.t;
        }
        until = until.max(b.end);
        b.t = date;
    }
    bets
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Test {
    pub n: usize,
    pub mean: f64,
    pub se: f64,
    pub t: f64,
    /// The chance of a mean this good when the true mean is zero.
    pub p: f64,
}

#[derive(Clone, Copy, Debug)]
pub struct How {
    /// How many neighbouring dates are drawn together.
    pub block: usize,
    pub resamples: usize,
    pub seed: u32,
    /// Counts equally bad means as well.
    pub two_sided: bool,
}

impl Default for How {
    fn default() -> Self {
        Self {
            block: 1,
            resamples: RESAMPLES,
            seed: 7,
            two_sided: false,
        }
    }
}

pub fn mean_test(x: &[f64], how: &How) -> Test {
    Resamples::new(x, how).up_to(how.resamples)
}

/// The resamples of one mean. They come from one stream of random numbers, so when more are needed the first ones count
/// again. JavaScript draws them again from the start, with the same outcome.
struct Resamples {
    /// Without p, unless there is nothing to draw.
    test: Test,
    /// The mean of the circular block that starts at i, less the overall mean. Empty when there is nothing to draw.
    blocks: Vec<f64>,
    /// Blocks in one resample.
    draws: usize,
    two_sided: bool,
    rand: Seeded,
    done: usize,
    as_good: u32,
}

impl Resamples {
    fn new(x: &[f64], how: &How) -> Self {
        let n = x.len();
        let mean = if n > 0 { jsnum::sum(x) / n as f64 } else { 0.0 };
        let block = how.block.min(n / 8).max(1);
        let mut all = Self {
            test: Test {
                n,
                mean,
                se: f64::NAN,
                t: 0.0,
                p: 1.0,
            },
            blocks: Vec::new(),
            draws: n / block,
            two_sided: how.two_sided,
            rand: Seeded::new(how.seed),
            done: 0,
            as_good: 0,
        };
        if n < MIN_DATES {
            return all;
        }
        let mut blocks = vec![0.0; n];
        let mut sum = jsnum::sum(&x[..block]);
        let mut squares = 0.0;
        for i in 0..n {
            blocks[i] = sum / block as f64 - mean;
            squares += blocks[i] * blocks[i];
            sum += x[(i + block) % n] - x[i];
        }
        all.test.se = (squares / n as f64 / all.draws as f64).sqrt();
        if all.test.se > 0.0 {
            all.test.t = mean / all.test.se;
            all.blocks = blocks;
        }
        all
    }

    /// The test after this many resamples; never fewer than before.
    fn up_to(&mut self, resamples: usize) -> Test {
        if self.blocks.is_empty() {
            return self.test;
        }
        let Test { t, se, .. } = self.test;
        let (blocks, rand) = (&self.blocks[..], &mut self.rand);
        let tiny = 1e-9 * se;
        for _ in self.done..resamples {
            let (mut sum, mut squares) = (0.0, 0.0);
            for _ in 0..self.draws {
                let y = blocks[rand.index(blocks.len())];
                sum += y;
                squares += y * y;
            }
            let k = self.draws as f64;
            let d = sum / k;
            let error = (jsnum::max(0.0, squares / k - d * d) / (k - 1.0)).sqrt();
            // A resample without any spread is as extreme as it gets, in the direction it lies.
            let resampled = if error > tiny {
                d / error
            } else if d.abs() <= tiny {
                0.0
            } else {
                d * f64::INFINITY
            };
            let as_good = if self.two_sided {
                resampled.abs() >= t.abs()
            } else {
                resampled >= t
            };
            self.as_good += u32::from(as_good);
        }
        self.done = resamples;
        Test {
            p: f64::from(self.as_good + 1) / (resamples + 1) as f64,
            ..self.test
        }
    }
}

/// A mean held against the p-value it has to reach.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Against {
    pub test: Test,
    /// Resamples drawn in the end.
    pub resamples: usize,
    /// A gain whose p is too close to the mark to call.
    pub tie: bool,
    pub good: bool,
}

/// p comes from random resamples and has an error of its own. While it lies within four errors of the mark, the number
/// of resamples is raised fourfold, up to `most`. What is then still within two errors is a tie, and a tie is no pass.
pub fn against(x: &[f64], mark: f64, how: &How, most: usize) -> Against {
    let mut all = Resamples::new(x, how);
    let error = |n: usize| ((mark * (1.0 - mark)) / n as f64).sqrt();
    let mut resamples = how.resamples;
    let mut test = all.up_to(resamples);
    while (test.p - mark).abs() < 4.0 * error(resamples) && resamples < most {
        resamples = most.min(4 * resamples);
        test = all.up_to(resamples);
    }
    let tie = test.mean > 0.0 && (test.p - mark).abs() <= 2.0 * error(resamples);
    Against {
        test,
        resamples,
        tie,
        good: test.mean > 0.0 && test.p <= mark && !tie,
    }
}

/// The judge of T1 to T27.
fn against_until_t27(x: &[f64], mark: f64, how: &How) -> Against {
    let test = mean_test(x, how);
    Against {
        test,
        resamples: how.resamples,
        tie: false,
        good: test.mean > 0.0 && test.p <= mark,
    }
}

/// One period, judged.
#[derive(Clone, Debug)]
pub struct Look {
    pub bets: usize,
    pub dates: usize,
    pub gross: Test,
    pub net: Test,
    pub skill: Option<Test>,
    /// The p-value it had to reach.
    pub mark: f64,
    pub pass: bool,
    /// Not passed, but only because something was too close to call.
    pub tie: bool,
}

#[derive(Clone, Debug)]
pub struct Verdict {
    /// The first period: p at most 5% and a gain after costs.
    pub find: Look,
    /// The second period: 5% divided by the theories that reached it. None when the theory stopped before:
    /// then nobody has looked.
    pub confirm: Option<Look>,
    /// Both together: 5% divided by every test ever registered.
    pub pooled: Option<Look>,
    pub pass: bool,
}

#[derive(Clone, Copy, Debug)]
pub struct Terms {
    /// Tests registered so far, this one included.
    pub tests: usize,
    /// Theories that passed their first period so far.
    pub confirms: usize,
    pub block: usize,
    /// The first period chose the direction, so the marks it touches are halved.
    pub two_sided: bool,
    pub judge: Judge,
    pub resamples: usize,
    /// The most resamples a close call can get.
    pub most: usize,
}

impl Terms {
    pub fn new(tests: usize, confirms: usize, block: usize, two_sided: bool, judge: Judge) -> Self {
        Self {
            tests,
            confirms,
            block,
            two_sided,
            judge,
            resamples: RESAMPLES,
            most: MOST,
        }
    }
}

/// A theory with a simpler rule to beat must clear the same marks on `skill` too.
pub fn verdict(find: &[Bet], confirm: Option<&[Bet]>, terms: &Terms) -> Verdict {
    let look = |bets: &[Bet], mark: f64| {
        let dates = by_date(bets);
        let how = |resamples| How {
            block: terms.block,
            resamples,
            ..How::default()
        };
        let enough = terms.resamples.max((40.0 / mark).ceil() as usize);
        let all = |value: &dyn Fn(&Date) -> f64| dates.iter().map(value).collect::<Vec<_>>();
        let test = |value: &dyn Fn(&Date) -> f64| match terms.judge {
            Judge::UntilT27 => against_until_t27(&all(value), mark, &how(enough)),
            Judge::Today => against(&all(value), mark, &how(enough), terms.most),
        };
        let net = test(&|d| d.net);
        let has_skill = dates.first().is_some_and(|d| d.skill.is_some());
        let skill = has_skill.then(|| test(&|d| d.skill.expect("as the first date")));
        let both = |is: &dyn Fn(&Against) -> bool| is(&net) && skill.as_ref().is_none_or(is);
        let pass = both(&|x| x.good);
        Look {
            bets: bets.len(),
            dates: dates.len(),
            gross: mean_test(&all(&|d| d.gross), &how(terms.resamples)),
            pass,
            tie: !pass && both(&|x| x.good || x.tie),
            net: net.test,
            skill: skill.map(|s| s.test),
            mark,
        }
    };
    let sides = if terms.two_sided { 2.0 } else { 1.0 };
    let first = look(find, ALPHA / sides);
    let Some(confirm) = confirm else {
        return Verdict {
            find: first,
            confirm: None,
            pooled: None,
            pass: false,
        };
    };
    let second = look(confirm, ALPHA / terms.confirms.max(1) as f64);
    let pooled = look(&[find, confirm].concat(), ALPHA / terms.tests as f64 / sides);
    Verdict {
        pass: first.pass && second.pass && pooled.pass,
        find: first,
        confirm: Some(second),
        pooled: Some(pooled),
    }
}
