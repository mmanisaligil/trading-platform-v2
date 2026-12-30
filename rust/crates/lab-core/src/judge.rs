//! Did a set of bets make money for a reason or by luck? After `lab/core/judge.js`.
//!
//! Bets on one date are averaged first, because names move together. The dates are then resampled in blocks,
//! because neighbouring dates do too. Each resample is divided by its own error, which keeps the false-alarm
//! rate honest when dates are few or returns have fat tails.

use jsnum::Seeded;

pub const ALPHA: f64 = 0.05;
const MIN_DATES: usize = 20;
const RESAMPLES: usize = 20_000;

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
    let n = x.len();
    let mean = if n > 0 { jsnum::sum(x) / n as f64 } else { 0.0 };
    let hopeless = |se| Test {
        n,
        mean,
        se,
        t: 0.0,
        p: 1.0,
    };
    if n < MIN_DATES {
        return hopeless(f64::NAN);
    }
    let block = how.block.min(n / 8).max(1);
    let draws = n / block;
    // The mean of the circular block that starts at i, less the overall mean.
    let mut blocks = vec![0.0; n];
    let mut sum = jsnum::sum(&x[..block]);
    let mut squares = 0.0;
    for i in 0..n {
        blocks[i] = sum / block as f64 - mean;
        squares += blocks[i] * blocks[i];
        sum += x[(i + block) % n] - x[i];
    }
    let se = (squares / n as f64 / draws as f64).sqrt();
    if se.is_nan() || se <= 0.0 {
        return hopeless(se);
    }
    let t = mean / se;
    let tiny = 1e-9 * se;
    let mut rand = Seeded::new(how.seed);
    let mut as_good = 0;
    for _ in 0..how.resamples {
        let (mut sum, mut squares) = (0.0, 0.0);
        for _ in 0..draws {
            let y = blocks[rand.index(n)];
            sum += y;
            squares += y * y;
        }
        let k = draws as f64;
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
        if if how.two_sided {
            resampled.abs() >= t.abs()
        } else {
            resampled >= t
        } {
            as_good += 1;
        }
    }
    Test {
        n,
        mean,
        se,
        t,
        p: f64::from(as_good + 1) / (how.resamples + 1) as f64,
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
    pub resamples: usize,
}

impl Terms {
    pub fn new(tests: usize, confirms: usize, block: usize, two_sided: bool) -> Self {
        Self {
            tests,
            confirms,
            block,
            two_sided,
            resamples: RESAMPLES,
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
        let test = |value: &dyn Fn(&Date) -> f64, resamples| {
            mean_test(&dates.iter().map(value).collect::<Vec<_>>(), &how(resamples))
        };
        let net = test(&|d| d.net, enough);
        let has_skill = dates.first().is_some_and(|d| d.skill.is_some());
        let skill = has_skill.then(|| test(&|d| d.skill.expect("as the first date"), enough));
        let good = |x: &Test| x.mean > 0.0 && x.p <= mark;
        Look {
            bets: bets.len(),
            dates: dates.len(),
            gross: test(&|d| d.gross, terms.resamples),
            pass: good(&net) && skill.as_ref().is_none_or(good),
            net,
            skill,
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
