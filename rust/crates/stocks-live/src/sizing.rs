//! The account's rules and the numbers of one position, after `src/stocks/sizing.js`. Nothing here places an order.

use jsnum::{fixed, round, to_fixed, to_text};
use serde::{Deserialize, Serialize};

pub const EQUITY: f64 = 50.0;
pub const MARGIN_PER_POSITION: f64 = 10.0;
pub const LEVERAGE: f64 = 3.0;
pub const MAX_POSITIONS: u32 = 5;
pub const TP1_FRACTION: f64 = 0.5;
pub const TAKER_FEE: f64 = 0.0005;
pub const MAKER_FEE: f64 = 0.0002;

const EPS: f64 = 1e-9;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum Side {
    Long,
    Short,
}

impl Side {
    pub fn is_long(self) -> bool {
        self == Side::Long
    }

    /// 1 for long, -1 for short.
    pub(crate) fn sign(self) -> f64 {
        if self.is_long() { 1.0 } else { -1.0 }
    }

    pub(crate) fn text(self) -> &'static str {
        if self.is_long() { "LONG" } else { "SHORT" }
    }
}

/// Decimals a step is written with: 0.01 has 2, 0.25 has 2, 1e-7 has 7.
fn decimals_of(step: f64) -> u8 {
    let text = to_text(step);
    let (digits, power) = text.split_once('e').unwrap_or((&text, "0"));
    let after_point = digits.split_once('.').map_or(0, |(_, part)| part.len());
    let power: i64 = power.parse().unwrap_or(0);
    // `toFixed` takes at most 100.
    (after_point as i64 - power).clamp(0, 100) as u8
}

/// The nearest multiple of an exchange step, without float residue.
fn round_to(v: f64, step: f64) -> f64 {
    fixed(round(v / step) * step, decimals_of(step))
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Size {
    pub steps: f64,
    pub qty: f64,
    pub notional: f64,
    pub margin: f64,
    pub tp1_qty: f64,
    pub tp2_qty: f64,
    pub split_exact: bool,
    pub feasible: bool,
    pub reasons: Vec<String>,
}

/// What $10 at 3x buys, rounded down to the contract's step, and how it splits into two exits.
pub fn plan_size(price: f64, step_size: f64, min_notional: f64) -> Size {
    let mut size = Size {
        steps: 0.0,
        qty: 0.0,
        notional: 0.0,
        margin: 0.0,
        tp1_qty: 0.0,
        tp2_qty: 0.0,
        split_exact: false,
        feasible: false,
        reasons: Vec::new(),
    };
    if price.is_nan() || price <= 0.0 {
        size.reasons.push("no price".to_owned());
        return size;
    }
    let target = MARGIN_PER_POSITION * LEVERAGE;
    let steps = (target / price / step_size + EPS).floor();
    let qty = round_to(steps * step_size, step_size);
    let notional = qty * price;
    let tp1_steps = (steps * TP1_FRACTION - EPS).ceil();
    if steps < 1.0 {
        size.reasons.push(format!(
            "one step ({}) costs ${} — above the ${} budget",
            to_text(step_size),
            to_fixed(price * step_size, 2),
            to_text(target)
        ));
    } else if steps < 2.0 {
        size.reasons.push("only one step: TP1/TP2 cannot be split".to_owned());
    }
    if steps >= 1.0 && notional + EPS < min_notional {
        size.reasons.push(format!(
            "notional ${} below the ${} minimum",
            to_fixed(notional, 2),
            to_text(min_notional)
        ));
    }
    Size {
        steps,
        qty,
        notional,
        margin: notional / LEVERAGE,
        tp1_qty: round_to(tp1_steps * step_size, step_size),
        tp2_qty: round_to((steps - tp1_steps) * step_size, step_size),
        split_exact: steps >= 2.0 && steps % 2.0 == 0.0,
        feasible: size.reasons.is_empty(),
        reasons: size.reasons,
    }
}

/// About where Binance closes the position by force, without fees and funding.
pub fn liquidation_price(side: Side, entry: f64, maint_pct: f64) -> f64 {
    match side {
        Side::Long => entry * (1.0 - 1.0 / LEVERAGE) / (1.0 - maint_pct),
        Side::Short => entry * (1.0 + 1.0 / LEVERAGE) / (1.0 + maint_pct),
    }
}

#[derive(Clone, Copy, Debug)]
pub struct Levels {
    pub side: Side,
    pub entry: f64,
    pub sl: f64,
    pub tp1: f64,
    pub tp2: f64,
}

/// What each path pays, fees included.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Usd {
    pub stop: f64,
    #[serde(rename = "tp1ThenBE")]
    pub tp1_then_be: f64,
    pub tp1_then_tp2: f64,
    pub fees: f64,
}

/// The same in multiples of the risk.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Multiples {
    #[serde(rename = "tp1ThenBE")]
    pub tp1_then_be: f64,
    pub tp1_then_tp2: f64,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Filled {
    pub side: Side,
    pub entry: f64,
    pub sl: f64,
    pub tp1: f64,
    pub tp2: f64,
    pub qty: f64,
    pub tp1_qty: f64,
    pub tp2_qty: f64,
    pub notional: f64,
    pub margin: f64,
    pub stop_dist_pct: f64,
    pub usd: Usd,
    pub r: Multiples,
    pub risk_pct_of_account: f64,
    pub liquidation: f64,
    pub stop_inside_liquidation: bool,
    pub break_even_after_tp1: bool,
}

/// The ticket, or why there is none. The page reads `ok` first.
#[derive(Clone, Debug, Serialize)]
pub struct Ticket {
    pub ok: bool,
    pub errors: Vec<String>,
    #[serde(flatten)]
    pub filled: Option<Filled>,
}

/// Entry and stop pay the taker fee, the two targets the maker fee.
pub fn ticket(levels: Levels, size: &Size, maint_pct: f64) -> Ticket {
    let Levels {
        side,
        entry,
        sl,
        tp1,
        tp2,
    } = levels;
    let mut errors = Vec::new();
    let priced = [entry, sl, tp1, tp2].iter().all(|v| v.is_finite() && *v > 0.0);
    let ordered = match side {
        Side::Long => sl < entry && entry < tp1 && tp1 <= tp2,
        Side::Short => sl > entry && entry > tp1 && tp1 >= tp2,
    };
    if !priced {
        errors.push("entry, SL, TP1 and TP2 must all be prices above zero".to_owned());
    } else if !ordered {
        errors.push(
            match side {
                Side::Long => "LONG needs SL < entry < TP1 ≤ TP2",
                Side::Short => "SHORT needs SL > entry > TP1 ≥ TP2",
            }
            .to_owned(),
        );
    }
    if !size.feasible {
        errors.extend(size.reasons.iter().cloned());
    }
    if !errors.is_empty() {
        return Ticket {
            ok: false,
            errors,
            filled: None,
        };
    }

    let Size {
        qty, tp1_qty, tp2_qty, ..
    } = *size;
    let fee = |price: f64, quantity: f64, rate: f64| price * quantity * rate;
    let entry_fee = fee(entry, qty, TAKER_FEE);
    let leg = |exit: f64, quantity: f64, rate: f64| side.sign() * (exit - entry) * quantity - fee(exit, quantity, rate);
    let stop = leg(sl, qty, TAKER_FEE) - entry_fee;
    let tp1_leg = leg(tp1, tp1_qty, MAKER_FEE);
    let tp1_then_be = tp1_leg + leg(entry, tp2_qty, TAKER_FEE) - entry_fee;
    let tp1_then_tp2 = tp1_leg + leg(tp2, tp2_qty, MAKER_FEE) - entry_fee;
    let risk = -stop;
    let liquidation = liquidation_price(side, entry, maint_pct);
    let filled = Filled {
        side,
        entry,
        sl,
        tp1,
        tp2,
        qty,
        tp1_qty,
        tp2_qty,
        notional: qty * entry,
        margin: (qty * entry) / LEVERAGE,
        stop_dist_pct: (entry - sl).abs() / entry * 100.0,
        usd: Usd {
            stop,
            tp1_then_be,
            tp1_then_tp2,
            fees: entry_fee,
        },
        r: Multiples {
            tp1_then_be: tp1_then_be / risk,
            tp1_then_tp2: tp1_then_tp2 / risk,
        },
        risk_pct_of_account: risk / EQUITY * 100.0,
        liquidation,
        stop_inside_liquidation: if side.is_long() {
            sl > liquidation
        } else {
            sl < liquidation
        },
        break_even_after_tp1: true,
    };
    Ticket {
        ok: true,
        errors,
        filled: Some(filled),
    }
}

/// How many of the account's positions are free.
pub fn free_slots(open: u32) -> u32 {
    MAX_POSITIONS - open.min(MAX_POSITIONS)
}
