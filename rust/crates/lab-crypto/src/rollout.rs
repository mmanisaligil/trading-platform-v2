//! T19: when a big hour leaves the 24-hour change, after `lab/crypto/rollout.js`, which gives the reason.
//!
//! At hour t the hour that began 24 hours ago leaves the number every exchange screen ranks by. If it moved the price
//! by at least 10%, was the largest move in its direction among the last 24 hours, and the coin traded $240 million
//! in a day, the bet goes against it from t to t + 1 hour. Coins must be 30 days old. The authors of the published rule
//! chose these numbers on 2022-2026, so the second period was never untouched.

use std::collections::BTreeSet;

use lab_core::{
    day::HOUR,
    judge::Judge,
    run::{Info, Outcome, Pick, Theory},
    sealed::{self, Market},
};
use rayon::prelude::*;
use store::Crypto;

use crate::panel::{Coin, Panel, PanelView};

const DAY: usize = 24;
const AGE: usize = 30 * DAY;

/// Which hours count.
#[derive(Clone, Copy, Debug)]
pub struct Rule {
    pub size: f64,
    pub volume: f64,
}

const PUBLISHED: Rule = Rule {
    size: 0.10,
    volume: 2.4e8,
};

/// A coin whose large hour is leaving the window now.
pub struct Leaving<'a> {
    pub coin: &'a Coin,
    /// -1 after a rise, +1 after a fall.
    pub side: f64,
    /// Cost of one side of a market order.
    pub fee: f64,
}

pub fn leaving<'a>(view: &PanelView<'a>, rule: &Rule) -> Vec<Leaving<'a>> {
    let mut found = Vec::new();
    for coin in view.live(AGE) {
        let r = view.change(coin, 1, DAY - 1);
        if r.is_nan() || r.abs() < rule.size {
            continue;
        }
        let day = view.volume(coin, DAY);
        if day.is_nan() || day < rule.volume {
            continue;
        }
        let side = if r > 0.0 { -1.0 } else { 1.0 };
        let same_direction = (0..DAY - 1).map(|ago| -side * view.change(coin, 1, ago));
        let next = same_direction.fold(f64::NEG_INFINITY, |next, x| if x > next { x } else { next });
        if r.abs() > next {
            found.push(Leaving {
                coin,
                side,
                fee: if day >= 1e8 { 0.0008 } else { 0.0012 },
            });
        }
    }
    found
}

/// Hours at which some coin's hour of at least `size` is a day old. Only a shortlist: the rule itself decides from the
/// view. The JavaScript asks whether the coin still trades in the hour after the decision, which nobody knows yet.
/// Here it doesn't. In such an hour that coin gives no bet, because it has no opening price. It could let in another
/// coin with a gap of its own, which the shortlist misses; in the real data that never happens.
fn event_hours(panel: &Panel, size: f64) -> Vec<i64> {
    let mut hours = BTreeSet::new();
    for coin in &panel.coins {
        for i in AGE - DAY..(coin.hours() + 1).saturating_sub(DAY) {
            let change = f64::from(coin.bars.c[i]) / f64::from(coin.bars.c[i - 1]) - 1.0;
            if change.abs() >= size * 0.99 {
                hours.insert(coin.first + (i + DAY) as i64);
            }
        }
    }
    let inside = |t: &i64| t + HOUR < panel.until && *t < Market::Crypto.sealed_from();
    hours.into_iter().map(Panel::moment).filter(inside).collect()
}

pub struct Rollout;

/// Cost of one side.
#[derive(Clone, Copy, Debug)]
pub struct Fee(f64);

impl Theory for Rollout {
    type Data = Crypto;
    type World = Panel;
    type More = Fee;

    fn info(&self) -> Info {
        Info {
            id: "T19",
            round: 6,
            title: "One hour against a move of 10% as it leaves the 24-hour change, busy coins",
            market: Market::Crypto,
            periods: sealed::CRYPTO,
            block: 40,
            two_sided: false,
            judge: Judge::UntilT27,
        }
    }

    fn load(&self, from: &Crypto) -> Result<Panel, String> {
        Panel::load(from)
    }

    fn moments(&self, panel: &Panel) -> Vec<i64> {
        event_hours(panel, PUBLISHED.size)
    }

    fn decide(&self, panel: &Panel, moments: &[i64]) -> Vec<Vec<Pick<Fee>>> {
        let pick = |x: Leaving| Pick {
            key: x.coin.sym.clone(),
            side: x.side,
            more: Fee(x.fee),
        };
        moments
            .par_iter()
            .map(|&t| leaving(&panel.at(t), &PUBLISHED).into_iter().map(pick).collect())
            .collect()
    }

    fn outcome(&self, panel: &Panel, t: i64, pick: &Pick<Fee>) -> Option<Outcome> {
        let ret = panel.held(&pick.key, t, t + HOUR)?;
        Some(Outcome {
            ret,
            cost: 2.0 * pick.more.0,
            start: None,
            end: t + HOUR,
            base: None,
        })
    }
}
