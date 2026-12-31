//! Gate 2 of the roadmap: is a finding real, and what may it become?

use serde::{Deserialize, Serialize};

use crate::{
    judge::{Answer, BLOCKS},
    register::{Family, Measure, Question},
};

/// What it costs to trade the finding once, in and out, as the study worked it out from `costs`.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Cost {
    pub bp: f64,
    /// Where the number comes from, in words.
    pub source: String,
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
    /// The four reasons, and a fifth where the register names a direction.
    pub checks: Vec<(&'static str, Check)>,
    /// None for what isn't real or promising.
    pub becomes: Option<Use>,
}

/// So far about 40% of a gain found this way was left later, so 2.5 times would only break even.
const TIMES_ITS_COST: f64 = 4.0;

/// `clears_bar` is this question's entry in [`crate::judge::bar`]. `direction` is what the model learned.
pub fn gate(
    answer: &Answer,
    question: &Question,
    clears_bar: bool,
    direction: Option<i8>,
    cost: Option<&Cost>,
) -> Gate {
    let yes = |good: bool| if good { Check::Yes } else { Check::No };
    // A question that looks both ways may find either sign. Every later check has to keep it.
    let side = if question.side == 0 && answer.mean < 0.0 {
        -1.0
    } else {
        1.0
    };
    let size = answer.mean * side;
    let one_year = answer.without_year.is_empty();
    let over_years = |good: bool| if one_year { Check::NotPossible } else { yes(good) };
    let mut checks = vec![
        ("clears the bar of its family", yes(clears_bar)),
        (
            "adds something, measured in blocks of 14, 30 and 90 days",
            if size > 0.0 && answer.blocks.len() < BLOCKS.len() {
                Check::NotPossible
            } else {
                yes(size > 0.0)
            },
        ),
        (
            "stays positive whichever year is left out",
            over_years(answer.without_year.iter().all(|(_, mean)| mean * side > 0.0)),
        ),
        (
            "its last year keeps at least half of the years before",
            over_years(answer.last_year_kept.is_some_and(|kept| kept >= 0.5)),
        ),
    ];
    if let Some(expected) = question.direction {
        checks.push(("goes in the direction that was asked", yes(direction == Some(expected))));
    }
    let any = |check: Check| checks.iter().any(|(_, c)| *c == check);
    let standing = if any(Check::No) {
        Standing::NotReal
    } else if any(Check::NotPossible) {
        Standing::Promising
    } else {
        Standing::Real
    };
    let pays = question.measure == Measure::Gain && cost.is_some_and(|c| size >= TIMES_ITS_COST * c.bp);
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
