//! Gate 2 of the roadmap: is a finding real, and what may it become?

use serde::{Deserialize, Serialize};

use lab_core::day::Day;

use crate::{
    judge::{Answer, BLOCKS, bar},
    model::{Compared, Learner, Model},
    register::{Family, Measure, Question},
};

/// What it costs to trade the finding once, in and out, as the study worked it out from `costs`.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Cost {
    pub bp: f64,
    /// Where the number comes from, in words.
    pub source: String,
    /// For events and comparisons of the study's own: what the outcome is on average, in bp before costs, with nothing
    /// taken off for the equals and the sign of the question's points. Without it a finding is never called a trade of its own.
    pub alone: Option<f64>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Check {
    Yes,
    No,
    /// The scored time is too short to tell.
    NotPossible,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Standing {
    Real,
    /// It clears the bar and nothing speaks against it, but the scored time is too short for every check: it needs more
    /// months.
    Promising,
    NotReal,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Use {
    /// At least 4 times its cost.
    OwnTrade,
    /// An input to the trade forecast.
    Input,
    /// When to send an order, when to pull one.
    Timing,
    PositionSize,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Gate {
    pub standing: Standing,
    /// The four reasons, and one more where the register names a direction or trees.
    pub checks: Vec<(&'static str, Check)>,
    /// None for what isn't real or promising.
    pub becomes: Option<Use>,
}

/// So far about 40% of a gain found this way was left later, so 2.5 times would only break even.
const TIMES_ITS_COST: f64 = 4.0;

/// Every check but the bar.
fn checks(answer: &Answer, question: &Question, compared: Option<&Compared>) -> Vec<(&'static str, Check)> {
    let yes = |good: bool| if good { Check::Yes } else { Check::No };
    let side = side(answer, question);
    let one_year = answer.without_year.is_empty();
    let over_years = |good: bool| if one_year { Check::NotPossible } else { yes(good) };
    let planned = question.folds.last().map(|f| Day::at(f.score.1 - 1).year());
    let reached = answer.by_year.last().map(|y| y.0) == planned;
    let mut checks = vec![
        (
            "Adds something, measured in blocks of 14, 30 and 90 days",
            if answer.mean * side > 0.0 && answer.blocks.len() < BLOCKS.len() {
                Check::NotPossible
            } else {
                yes(answer.mean * side > 0.0)
            },
        ),
        (
            "Stays positive whichever year is left out",
            over_years(answer.without_year.iter().all(|(_, mean)| mean * side > 0.0)),
        ),
        (
            "The last year keeps at least half of the years before",
            if reached {
                over_years(answer.last_year_kept.is_some_and(|kept| kept >= 0.5))
            } else {
                Check::NotPossible // the last planned year has no data
            },
        ),
    ];
    if let Some(expected) = question.direction {
        let learned = compared.and_then(|c| c.direction);
        checks.push(("Goes in the direction that was asked", yes(learned == Some(expected))));
    }
    if question.model() == Some(Model::Adds(Learner::Trees)) {
        let over_line = compared.and_then(|c| c.over_line);
        checks.push((
            "The trees beat the straight line with the same facts",
            yes(over_line.is_some_and(|better| better > 0.0)),
        ));
    }
    checks
}

/// A question that looks both ways may find either sign. Every check has to keep it.
fn side(answer: &Answer, question: &Question) -> f64 {
    if question.side == 0 && answer.mean < 0.0 {
        -1.0
    } else {
        1.0
    }
}

fn standing(checks: &[(&'static str, Check)]) -> Standing {
    let any = |check: Check| checks.iter().any(|(_, c)| *c == check);
    if any(Check::No) {
        Standing::NotReal
    } else if any(Check::NotPossible) {
        Standing::Promising
    } else {
        Standing::Real
    }
}

/// What the question can still be, before the bar.
pub fn candidate(answer: &Answer, question: &Question, compared: Option<&Compared>) -> Standing {
    standing(&checks(answer, question, compared))
}

/// Which questions of a family clear its bar. `family` holds every question: its p and what it can be; void, open and
/// unanswerable ones as p = 1.
///
/// The other checks come BEFORE the bar. A question that fails one of them counts as p = 1. Otherwise strong effects that
/// fail them would lower the bar for the rest, and all that is left at the end could be false. For the real ones only those
/// count that can be real, for the promising ones only those that can be promising. So the share of false findings holds for
/// each of the two lists by itself, not for both together.
pub fn clears(family: &[(f64, Standing)], share: f64) -> Vec<bool> {
    let among = |counts: &dyn Fn(Standing) -> bool| {
        let ps: Vec<f64> = family.iter().map(|&(p, s)| if counts(s) { p } else { 1.0 }).collect();
        bar(&ps, share)
    };
    let real = among(&|s| s == Standing::Real);
    let promising = among(&|s| s == Standing::Promising);
    let all = among(&|_| true); // only shown, for those that fail another check anyway
    (family.iter().enumerate())
        .map(|(i, (_, s))| match s {
            Standing::Real => real[i],
            Standing::Promising => promising[i],
            Standing::NotReal => all[i],
        })
        .collect()
}

/// `clears_bar` is this question's entry in [`clears`].
pub fn gate(
    answer: &Answer,
    question: &Question,
    clears_bar: bool,
    compared: Option<&Compared>,
    cost: Option<&Cost>,
) -> Gate {
    let mut checks = checks(answer, question, compared);
    checks.insert(
        0,
        (
            "Clears the bar of its family",
            if clears_bar { Check::Yes } else { Check::No },
        ),
    );
    let standing = standing(&checks);
    // A trade of its own has to earn it, not only to lose less than a bad base.
    let earns = match compared {
        Some(c) => {
            let moments: usize = c.folds.iter().map(|f| f.moments).sum();
            c.folds.iter().map(|f| f.with.result * f.moments as f64).sum::<f64>() / moments.max(1) as f64
        }
        None => cost.and_then(|c| c.alone).unwrap_or(0.0) * side(answer, question),
    };
    let size = (answer.mean * side(answer, question)).min(earns);
    let pays = standing == Standing::Real
        && question.measure == Measure::Gain
        && cost.is_some_and(|c| size >= TIMES_ITS_COST * c.bp);
    let becomes = match question.family {
        _ if pays => Use::OwnTrade,
        Family::Money => Use::Input,
        Family::Timing => Use::Timing,
        Family::Risk => Use::PositionSize,
    };
    Gate {
        standing,
        checks,
        becomes: (standing != Standing::NotReal).then_some(becomes),
    }
}
