//! The questions as the program knows them: what an event is, which way the bet goes, and which years are scored.

use lab_core::day::{DAY, Day, HOUR};
use map_core::{Family, Fold, Market, Measure, Question, Way, folds};

use super::market::SHUT;
use crate::equals::{Limit, Near};

/// A rest of so many units is large.
pub const LARGE: f64 = 2.5;

/// How far a comparison may be from its event: the same for all event questions, and the same as E07's.
pub const NEAR: Near = Near {
    size: (0.5, 0.25),
    volatility: 1.0,
    bitcoin: 1.0,
};

/// How often one move may serve as a comparison. Fixed from made-up markets (docs/research/map/events-data.md), never from a result.
/// Distant events that share comparisons err together, and the judge only sees that within his longest blocks, 90 days. A longer age
/// makes the comparisons fit better, but the true error stays the same while the judge's gets too small.
pub const LIMIT: Limit = Limit {
    moments: 20,
    age: 90 * DAY,
    near: NEAR,
};
/// The free days lie a month apart, so an age would leave three of them.
pub const LIMIT_FREE_DAYS: Limit = Limit {
    moments: 5,
    age: i64::MAX,
    near: NEAR,
};

/// From this day on Binance reported at most one forced sale a second for each contract.
pub const CAPPED_FROM: i64 = store::map::LIQUIDATIONS_CAPPED_FROM.start();

/// Which price the gain is about.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Gain {
    Coin,
    Rest,
}

/// Is it true? It gets the direction of the move and the facts of [`Large::facts`], all of them known.
pub type Condition = fn(bool, &[f64]) -> bool;

/// What the fact `forced-sales-1h` of a large move is turned into, for the descriptions. Known on the free days only.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Forced {
    /// 1 when the coin itself had a wave of forced sales as in C15, else 0.
    Own,
    /// How many busy coins had one in this hour.
    Coins,
}

/// Events among the large moves of the busy coins.
#[derive(Clone, Copy, Debug)]
pub struct Large {
    /// The span of the move: `1h` or `1d`.
    pub over: &'static str,
    /// Only rises, only falls, or both.
    pub rising: Option<bool>,
    pub facts: &'static [&'static str],
    /// None: every large move is an event, and there is nothing to compare it with.
    pub condition: Option<Condition>,
    /// The last of the facts is forced sales, turned into this.
    pub forced: Option<Forced>,
}

#[derive(Clone, Copy, Debug)]
pub enum Rule {
    Large(Large),
    /// C15: forced sales on the free days.
    Waves,
    /// G04: a settlement that came sooner than usual.
    Early,
    /// E06: Ether's rest after Bitcoin, Nasdaq and the dollar.
    Nasdaq,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Plan {
    /// Scored from 2021 to 2023. 2020 only gives comparisons.
    Years,
    /// Open interest begins in December 2021: scored by half-years from July 2022 on, as C05.
    Late,
    /// Depth begins with 2023.
    Year2023,
    /// The free days from the fifth of each part on.
    FreeDays,
}

#[derive(Clone, Copy, Debug)]
pub struct Asked {
    pub id: &'static str,
    pub rule: Rule,
    pub span: i64,
    /// 1: the bet is that the move goes on. −1: that it comes back.
    pub with: f64,
    pub gain: Gain,
    pub side: i8,
    pub plan: Plan,
    pub least: usize,
    pub least_days: usize,
    /// How many times the usual distance a comparison may be away. More than once only where too few events were left, by counts alone.
    pub wide: f32,
}

pub(super) const TOP: f64 = 0.7;

/// The place of demand counted in the direction of the move.
pub(super) fn along(rising: bool, place: f64) -> f64 {
    if rising { place } else { 1.0 - place }
}

pub(super) const HOURLY: Large = Large {
    over: "1h",
    rising: None,
    facts: &[],
    condition: None,
    forced: None,
};
pub(super) const HOURLY_FALL: Large = Large {
    rising: Some(false),
    ..HOURLY
};
const DAILY_FALL: Large = Large {
    over: "1d",
    rising: Some(false),
    facts: &[],
    condition: None,
    forced: None,
};
const DEMANDS: &[&str] = &["spot-demand-1h-place", "futures-demand-1h-place"];

pub(super) const fn asked(id: &'static str, rule: Rule, span: i64, with: f64) -> Asked {
    Asked {
        id,
        rule,
        span,
        with,
        gain: Gain::Coin,
        side: 1,
        plan: Plan::Years,
        least: 200,
        least_days: 0,
        wide: 1.0,
    }
}

pub(super) const fn of_the_rest(id: &'static str, rule: Rule, span: i64, with: f64) -> Asked {
    Asked {
        gain: Gain::Rest,
        ..asked(id, rule, span, with)
    }
}

pub(super) const BACK: f64 = -1.0;
pub(super) const ON: f64 = 1.0;

pub const ASKED: [Asked; 12] = [
    asked(
        "C01",
        Rule::Large(Large {
            facts: DEMANDS,
            condition: Some(|up, x| along(up, x[0]) >= TOP && along(up, x[1]) >= TOP),
            ..HOURLY
        }),
        4 * HOUR,
        ON,
    ),
    asked(
        "C02",
        Rule::Large(Large {
            facts: DEMANDS,
            condition: Some(|up, x| along(up, x[0]) <= 0.5 && along(up, x[1]) >= TOP),
            ..HOURLY
        }),
        4 * HOUR,
        BACK,
    ),
    Asked {
        plan: Plan::FreeDays,
        least: 20,
        least_days: 20,
        ..asked("C15", Rule::Waves, HOUR, BACK)
    },
    of_the_rest("E01", Rule::Large(DAILY_FALL), 4 * HOUR, BACK),
    of_the_rest("E02", Rule::Large(DAILY_FALL), DAY, BACK),
    // "Less than the others": the bet is that the fall goes on.
    Asked {
        wide: 2.0,
        ..of_the_rest(
            "E03",
            Rule::Large(Large {
                facts: &["spot-demand-1d-place"],
                condition: Some(|_, x| x[0] <= 0.3),
                ..DAILY_FALL
            }),
            DAY,
            ON,
        )
    },
    Asked {
        plan: Plan::Late,
        ..of_the_rest(
            "E04",
            Rule::Large(Large {
                rising: Some(true),
                facts: &["open-interest-change-1d", "spot-demand-1d-place"],
                condition: Some(|_, x| x[0] > 0.0 && x[1] >= TOP),
                ..DAILY_FALL
            }),
            DAY,
            ON,
        )
    },
    Asked {
        side: 0,
        ..of_the_rest(
            "E05",
            Rule::Large(Large {
                facts: &["moves-down-together"],
                condition: Some(|_, x| x[0] >= 5.0),
                ..HOURLY_FALL
            }),
            4 * HOUR,
            BACK,
        )
    },
    of_the_rest("E06", Rule::Nasdaq, HOUR, BACK),
    Asked {
        plan: Plan::Late,
        ..asked(
            "G01",
            Rule::Large(Large {
                facts: &["open-interest-change-1h-place"],
                condition: Some(|_, x| x[0] <= 0.1),
                ..HOURLY_FALL
            }),
            4 * HOUR,
            BACK,
        )
    },
    Asked {
        plan: Plan::Year2023,
        least: 100,
        wide: 2.0,
        ..asked(
            "G02",
            Rule::Large(Large {
                facts: &["depth-before-1h-place"],
                condition: Some(|_, x| x[0] <= 1.0 / 3.0),
                ..HOURLY_FALL
            }),
            HOUR,
            BACK,
        )
    },
    Asked {
        least: 20,
        ..asked("G04", Rule::Early, DAY, BACK)
    },
];

impl Asked {
    pub fn of(id: &str) -> Self {
        *ASKED.iter().find(|a| a.id == id).expect("one of the event questions")
    }

    pub fn folds(&self) -> Vec<Fold> {
        let day = |y, m, d| Day::of(y, m, d).start();
        let fold = |a: i64, b: i64, c: i64| Fold {
            learn: (a, b),
            score: (b, c),
        };
        let late = day(2021, 12, 1);
        match self.plan {
            Plan::Years => folds(Market::Crypto),
            Plan::Late => vec![
                fold(late, day(2022, 7, 1), day(2023, 1, 1)),
                fold(late, day(2023, 1, 1), day(2023, 7, 1)),
                fold(late, day(2023, 7, 1), SHUT),
            ],
            Plan::Year2023 => vec![fold(day(2023, 1, 1), day(2023, 1, 1), SHUT)],
            Plan::FreeDays => vec![
                fold(day(2020, 1, 1), day(2020, 6, 1), CAPPED_FROM),
                fold(CAPPED_FROM, day(2021, 9, 1), SHUT),
            ],
        }
    }

    pub fn scored(&self, t: i64) -> bool {
        self.folds().iter().any(|f| f.score.0 <= t && t < f.score.1)
    }

    pub fn limit(&self) -> Limit {
        let limit = match self.plan {
            Plan::FreeDays => LIMIT_FREE_DAYS,
            _ => LIMIT,
        };
        // When five coins fall together Bitcoin nearly always falls too: that is almost E05's condition.
        let bitcoin = if self.id == "E05" {
            f32::INFINITY
        } else {
            NEAR.bitcoin * self.wide
        };
        let near = Near {
            size: (NEAR.size.0 * self.wide, NEAR.size.1 * self.wide),
            volatility: NEAR.volatility * self.wide,
            bitcoin,
        };
        Limit { near, ..limit }
    }

    /// Is an event held against five equal moves, or does its own result count?
    pub fn compares(&self) -> bool {
        match self.rule {
            Rule::Large(large) => large.condition.is_some(),
            Rule::Waves => true,
            Rule::Early | Rule::Nasdaq => false,
        }
    }

    /// The question as the judge needs it. Its words stand in the register.
    pub fn question(&self) -> Question {
        Question {
            id: self.id.into(),
            study: self.id.chars().next().expect("a letter"),
            family: Family::Money,
            asks: String::new(),
            measure: Measure::Gain,
            way: if let Rule::Nasdaq = self.rule {
                Way::Own
            } else {
                Way::Events
            },
            learner: None,
            side: self.side,
            direction: None,
            span_ms: self.span,
            who: String::new(),
            market: Market::Crypto,
            moments: String::new(),
            outcome: String::new(),
            event: None,
            equals: None,
            folds: self.folds(),
            least: self.least,
            least_days: self.least_days,
            least_learned: 0,
            base: Vec::new(),
            new: Vec::new(),
        }
    }
}

impl Large {
    /// Size, volatility before it, Bitcoin's move, and the condition's facts.
    pub fn columns(&self) -> Vec<&'static str> {
        let first = match self.over {
            "1h" => ["rest-1h-units", "volatility-before-1h-units", "bitcoin-move-1h-units"],
            "1d" => ["rest-1d-units", "volatility-before-1d-units", "bitcoin-move-1d-units"],
            other => panic!("no large moves over {other}"),
        };
        first.into_iter().chain(self.facts.iter().copied()).collect()
    }
}
