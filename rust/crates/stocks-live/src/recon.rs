//! Stock Recon: every ticker of the universe with its contract, its US price and what $10 at 3x buys. After
//! `reconRow` and `reconAnswer` in `src/ui/stocks/in-js.js`.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use us_session::{Now, Session, State, session_at};

use crate::{
    calendar::TradingDay,
    instruments::Perp,
    read::{ALPACA, Raw, Unreadable, date_parse, json, truthy},
    sizing::{Size, plan_size},
    universe::UNIVERSE,
};

/// What the rows need from a ticker's snapshot. The page keeps it and sends it back with the next question.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Snap {
    pub last: Option<f64>,
    pub last_at: Option<f64>,
    pub prev_close: Option<f64>,
    pub day_at: Option<f64>,
    pub day_close: Option<f64>,
}

pub type Tape = BTreeMap<String, Snap>;

/// Reads Alpaca's snapshots. A ticker that Alpaca doesn't know is left out.
pub fn tape(snapshots: &str) -> Result<Tape, Unreadable> {
    #[derive(Deserialize)]
    struct Trade {
        p: Option<f64>,
        t: Option<Raw>,
    }
    #[derive(Deserialize)]
    struct Bar {
        c: Option<f64>,
        t: Option<Raw>,
    }
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Row {
        latest_trade: Option<Trade>,
        daily_bar: Option<Bar>,
        prev_daily_bar: Option<Bar>,
    }
    /// An empty text counts as missing, any other text that is no time as NaN.
    fn time(raw: Option<&Raw>) -> Option<f64> {
        match raw? {
            Raw::Text(text) if text.is_empty() => None,
            Raw::Text(text) => Some(date_parse(text)),
            _ => Some(f64::NAN),
        }
    }
    let rows: BTreeMap<String, Option<Row>> = json(snapshots, ALPACA)?;
    Ok(rows
        .into_iter()
        .filter_map(|(ticker, row)| {
            let row = row?;
            let (trade, day) = (row.latest_trade.as_ref(), row.daily_bar.as_ref());
            let snap = Snap {
                last: trade.and_then(|t| t.p),
                last_at: time(trade.and_then(|t| t.t.as_ref())),
                prev_close: row.prev_daily_bar.and_then(|b| b.c),
                day_at: time(day.and_then(|b| b.t.as_ref())),
                day_close: day.and_then(|b| b.c),
            };
            Some((ticker, snap))
        })
        .collect())
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Row {
    pub ticker: &'static str,
    pub perp: &'static str,
    pub rank: usize,
    pub price: Option<f64>,
    pub ref_close: Option<f64>,
    pub day_pct: Option<f64>,
    pub stock_last: Option<f64>,
    pub stock_at: Option<f64>,
    pub basis_bp: Option<f64>,
    pub spread_bp: Option<f64>,
    pub funding: Option<f64>,
    pub quote_vol: Option<f64>,
    pub size: Option<Size>,
}

const HALF_DAY_MS: i64 = 12 * 3_600_000;

/// The close a move is measured from. While a session runs, and after it, that is the day before's. Overnight, at
/// weekends and before the open it is the last finished session's.
fn reference_close(snap: &Snap, now: Option<&Now>) -> Option<f64> {
    let running = now.is_some_and(|now| {
        matches!(now.state, State::Regular | State::Post)
            && now
                .day
                .zip(snap.day_at)
                .is_some_and(|(day, at)| at >= (day.pre_open - HALF_DAY_MS) as f64)
    });
    if running {
        snap.prev_close
    } else {
        snap.day_close.or(snap.prev_close)
    }
}

fn row(rank: usize, perp: Option<&Perp>, snap: Option<&Snap>, now: Option<&Now>) -> Row {
    let (ticker, name) = UNIVERSE[rank - 1];
    let price = perp.and_then(|p| p.price);
    let reference = snap.and_then(|s| reference_close(s, now));
    let change = |from: Option<f64>, scale: f64| Some((truthy(price)? / truthy(from)? - 1.0) * scale);
    let (bid, ask) = (perp.and_then(|p| truthy(p.bid)), perp.and_then(|p| truthy(p.ask)));
    let mid = truthy(bid.zip(ask).map(|(bid, ask)| (bid + ask) / 2.0));
    let last = snap.and_then(|s| s.last);
    Row {
        ticker,
        perp: name,
        rank,
        price,
        ref_close: reference,
        day_pct: change(reference, 100.0),
        stock_last: last,
        stock_at: snap.and_then(|s| s.last_at),
        basis_bp: change(last, 1e4),
        spread_bp: bid.zip(ask).zip(mid).map(|((bid, ask), mid)| (ask - bid) / mid * 1e4),
        funding: perp.and_then(|p| p.funding),
        quote_vol: perp.and_then(|p| p.quote_vol),
        size: perp
            .zip(truthy(price))
            .map(|(p, price)| plan_size(price, p.step_size, p.min_notional)),
    }
}

/// What the page asks with: what it holds from before, if anything.
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Question {
    pub days: Option<Vec<TradingDay>>,
    pub tape: Option<Tape>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Recon {
    pub at: i64,
    /// None when the contracts couldn't be read.
    pub rows: Option<Vec<Row>>,
    /// The new tape, or the old one when Alpaca couldn't be read.
    pub tape: Option<Tape>,
    pub perps_error: Option<String>,
    pub tape_error: Option<String>,
}

/// `perps` and `tape` are the two readings, or why there is none. Each can fail on its own.
pub fn recon(
    question: Question,
    perps: Result<BTreeMap<String, Perp>, String>,
    tape: Result<Tape, String>,
    at: i64,
) -> Recon {
    let days: Option<Vec<Session>> = question.days.map(|days| days.into_iter().map(Session::from).collect());
    let now = days.as_ref().map(|days| session_at(at, days));
    let (tape, tape_error) = match tape {
        Ok(tape) => (Some(tape), None),
        Err(why) => (question.tape, Some(why)),
    };
    let (rows, perps_error) = match perps {
        Ok(perps) => {
            let rows = (1..=UNIVERSE.len()).map(|rank| {
                let (ticker, name) = UNIVERSE[rank - 1];
                let snap = tape.as_ref().and_then(|tape| tape.get(ticker));
                row(rank, perps.get(name), snap, now.as_ref())
            });
            (Some(rows.collect()), None)
        }
        Err(why) => (None, Some(why)),
    };
    Recon {
        at,
        rows,
        tape,
        perps_error,
        tape_error,
    }
}
