//! The Order Ticket's plan: size, outcomes, and the reasons not to enter. After `planOf` and `levelsFromR` in
//! `src/ui/stocks/in-js.js`. It is text for a person to type in. Nothing here places an order.

use jsnum::{fixed, round, to_fixed};
use serde::{Deserialize, Serialize};

use crate::{
    calendar::{Market, Phase},
    read::{Cell, Maybe, hhmm, truthy},
    sizing::{self, Levels, MAX_POSITIONS, Side, Size, Ticket, free_slots, plan_size},
};

/// Decimals a step really has: 0.01 has 2, 0.25 has 2.
fn decimals(step: f64) -> u8 {
    let scaled = |digits: u8| step * 10_f64.powi(digits.into());
    let mut digits = 0;
    while digits < 10 && (scaled(digits) - round(scaled(digits))).abs() > 1e-9 {
        digits += 1;
    }
    digits
}

fn to_tick(v: f64, tick: f64) -> f64 {
    if v.is_finite() {
        fixed(round(v / tick) * tick, decimals(tick))
    } else {
        f64::NAN
    }
}

/// A stop distance in percent and two targets in multiples of the risk. An empty field is null, and counts as 0.
#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FromRisk {
    pub side: Side,
    #[serde(default)]
    pub entry: Cell,
    #[serde(default)]
    pub sl_pct: Cell,
    #[serde(rename = "tp1R", default)]
    pub tp1_r: Cell,
    #[serde(rename = "tp2R", default)]
    pub tp2_r: Cell,
    #[serde(default)]
    pub tick: Cell,
}

/// NaN where a number is missing.
#[derive(Clone, Copy, Debug, Serialize)]
pub struct Prices {
    pub sl: f64,
    pub tp1: f64,
    pub tp2: f64,
}

pub fn levels_from_risk(q: FromRisk) -> Prices {
    let (entry, tick) = (q.entry.0, q.tick.0);
    let d = entry * q.sl_pct.0 / 100.0;
    let s = q.side.sign();
    Prices {
        sl: to_tick(entry - s * d, tick),
        tp1: to_tick(entry + s * d * q.tp1_r.0, tick),
        tp2: to_tick(entry + s * d * q.tp2_r.0, tick),
    }
}

/// The part of a contract a plan needs. The page sends the whole contract back.
#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Contract {
    #[serde(default)]
    pub step_size: Maybe,
    #[serde(default)]
    pub min_notional: Maybe,
    #[serde(default)]
    pub maint_pct: Maybe,
    #[serde(default)]
    pub funding: Maybe,
    #[serde(default)]
    pub next_funding_at: Maybe,
}

#[derive(Clone, Debug, Deserialize)]
pub struct Question {
    pub side: Side,
    pub entry: Option<f64>,
    pub sl: Option<f64>,
    pub tp1: Option<f64>,
    pub tp2: Option<f64>,
    /// Positions already open.
    pub open: u32,
    pub last: Option<f64>,
    pub contract: Contract,
    /// The phase `now` falls in, or none while the calendar isn't loaded.
    pub session: Option<Phase>,
    pub now: i64,
}

/// Whether funding is settled while the position is open, and what it costs. Long pays a positive rate.
#[derive(Clone, Copy, Debug, Serialize)]
pub struct Funding {
    pub crosses: bool,
    pub usd: f64,
}

fn funding(side: Side, qty: f64, entry: f64, contract: &Contract, close_at: Option<i64>) -> Funding {
    let (rate, next) = (contract.funding.0, contract.next_funding_at.0);
    if ![qty, entry, rate, next].iter().all(|x| x.is_finite()) {
        return Funding {
            crosses: false,
            usd: 0.0,
        };
    }
    let crosses = close_at.is_none_or(|close| next <= close as f64);
    Funding {
        crosses,
        usd: if crosses {
            -side.sign() * qty * entry * rate
        } else {
            0.0
        },
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Plan {
    pub free: u32,
    pub size: Size,
    pub missing: Vec<&'static str>,
    pub t: Option<Ticket>,
    /// Reasons not to enter: a heading and a sentence.
    pub stops: Vec<(&'static str, String)>,
    /// Worth knowing.
    pub notes: Vec<String>,
    pub fx: Option<Funding>,
    pub close_label: Option<String>,
}

fn sign(v: f64) -> &'static str {
    if v < 0.0 {
        "−"
    } else if v > 0.0 {
        "+"
    } else {
        ""
    }
}

fn signed(v: f64, digits: u8) -> String {
    format!("{}{}", sign(v), to_fixed(v.abs(), digits))
}

fn usd(v: f64) -> String {
    if v.is_finite() {
        format!("{}${}", sign(v), to_fixed(v.abs(), 2))
    } else {
        "—".to_owned()
    }
}

fn market_text(state: Market) -> &'static str {
    match state {
        Market::Open => "MARKET OPEN",
        Market::Pre => "PRE-MARKET",
        Market::Post => "AFTER-HOURS",
        Market::Closed => "MARKET CLOSED",
    }
}

const HALF_HOUR_MS: i64 = 30 * 60_000;

pub fn plan(q: &Question) -> Plan {
    let free = free_slots(q.open);
    let price = q.entry.or(q.last).unwrap_or(f64::NAN);
    let size = plan_size(price, q.contract.step_size.0, q.contract.min_notional.0);
    let fields = [(q.entry, "entry"), (q.sl, "stop loss"), (q.tp1, "TP1"), (q.tp2, "TP2")];
    let missing: Vec<&str> = fields
        .into_iter()
        .filter(|(v, _)| !v.is_some_and(|v| v > 0.0))
        .map(|(_, name)| name)
        .collect();
    let ticket = match (q.entry, q.sl, q.tp1, q.tp2) {
        (Some(entry), Some(sl), Some(tp1), Some(tp2)) if missing.is_empty() => {
            let levels = Levels {
                side: q.side,
                entry,
                sl,
                tp1,
                tp2,
            };
            Some(sizing::ticket(levels, &size, q.contract.maint_pct.0))
        }
        _ => None,
    };
    let filled = ticket.as_ref().and_then(|t| t.filled.as_ref());

    let session = q.session.as_ref();
    let running = session.is_some_and(|s| s.state == Market::Open);
    let close_at = session.and_then(|s| {
        if running {
            s.next_close
        } else {
            s.day.as_ref().map(|day| day.close)
        }
    });
    let fx = filled.map(|t| funding(q.side, t.qty, t.entry, &q.contract, close_at));

    let mut stops = Vec::new();
    let mut notes = Vec::new();
    if filled.is_some_and(|t| !t.stop_inside_liquidation) {
        stops.push((
            "STOP BEYOND LIQUIDATION",
            "The stop is beyond the liquidation price, so it would never trigger.".to_owned(),
        ));
    }
    if free == 0 {
        stops.push(("NO FREE SLOT", format!("All {MAX_POSITIONS} slots are in use.")));
    }
    match session {
        Some(s) if !running => stops.push((
            market_text(s.state),
            "The intraday plan opens positions in regular hours only.".to_owned(),
        )),
        Some(_) => {}
        None => {
            notes.push("The US calendar is not loaded, so the panel cannot say whether the market is open.".to_owned());
        }
    }
    if let Some(left) = close_at
        .map(|close| close - q.now)
        .filter(|left| running && *left < HALF_HOUR_MS)
    {
        let minutes = (left as f64 / 60_000.0).ceil().max(1.0);
        notes.push(format!(
            "The market closes in {minutes} min: too little time for an intraday plan to play out."
        ));
    }
    if let (Some(t), Some(last)) = (filled, truthy(q.last)) {
        let away = t.entry / last - 1.0;
        if away.abs() > 0.03 {
            notes.push(format!("Entry is {}% from the last price.", signed(away * 100.0, 1)));
        }
    }
    let rate = q.contract.funding.0;
    if let (Some(t), Some(fx)) = (filled, fx.filter(|fx| fx.crosses && rate.abs() >= 0.0005)) {
        notes.push(format!(
            "Funding {}% settles at {} UTC, inside the hold: {} ({}R).",
            signed(rate * 100.0, 3),
            hhmm(q.contract.next_funding_at.0 as i64),
            usd(fx.usd),
            signed(fx.usd / -t.usd.stop, 2)
        ));
    }
    Plan {
        free,
        size,
        missing,
        t: ticket,
        stops,
        notes,
        fx,
        close_label: close_at.filter(|_| running).map(|close| format!("{} UTC", hhmm(close))),
    }
}
