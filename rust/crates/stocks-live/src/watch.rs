//! Stock Watchdog: what one ticker's session says, after `src/ui/stocks/watch-view.js` and `watchView` in
//! `src/ui/stocks/in-js.js`.

use jsnum::{max, min, to_fixed, to_text};
use serde::Serialize;
use us_session::Session;

use crate::{
    days::{Bars, Day, build_days},
    read::{Unreadable, iso},
    strategies::{
        Code, MAX_STOP_ATR, MIN_COVERAGE, SLOT_MS, Signal, TRIALS, Targets, Trial, min_stop_pct, targets, too_thin,
    },
    verdicts::{Status, Verdict, verdict},
};

/// Per market fill (docs/STOCKS-P2-SPEC.md, section 3).
const SLIPPAGE: f64 = 0.0003;
/// 15 sessions, with room for holidays.
const HISTORY_MS: i64 = 32 * 86_400_000;
/// The market E2 compares with.
pub const MARKET: &str = "SPY";

/// The first and last date of the calendar this screen needs.
pub fn calendar_range(now: i64) -> (String, String) {
    let date = |ms| iso(ms)[..10].to_owned();
    (date(now - HISTORY_MS), date(now))
}

/// The sessions that have opened by now. The last one is shown.
pub fn opened(mut sessions: Vec<Session>, now: i64) -> Result<Vec<Session>, Unreadable> {
    sessions.truncate(sessions.iter().rposition(|d| d.open <= now).map_or(0, |i| i + 1));
    if sessions.is_empty() {
        return Err(Unreadable("the US calendar has no session to show"));
    }
    Ok(sessions)
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum SetupState {
    /// Every rule passed.
    Setup,
    Vetoed,
    /// Still possible.
    Waiting,
    /// Its window passed without a trigger.
    Over,
    /// Too many bars are missing to say.
    Thin,
}

#[derive(Clone, Debug, Serialize)]
pub struct Rule {
    pub id: &'static str,
    pub label: &'static str,
    pub ok: bool,
    pub value: String,
}

#[derive(Clone, Debug, Serialize)]
pub struct Setup {
    pub code: Code,
    pub label: &'static str,
    pub until: f64,
    pub state: SetupState,
    pub sig: Option<Signal>,
    pub rules: Vec<Rule>,
    pub levels: Option<Targets>,
    pub at: Option<f64>,
    pub verdict: Verdict,
}

#[derive(Clone, Debug, Serialize)]
pub struct Level {
    pub id: &'static str,
    pub label: &'static str,
    pub price: f64,
}

/// The line on top of the screen.
#[derive(Clone, Debug, Serialize)]
pub struct Answer {
    pub kind: &'static str,
    pub head: String,
    pub detail: String,
}

/// What the page draws. A missing bar is null.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Chart {
    pub date: String,
    pub open: i64,
    pub n: usize,
    pub o: Vec<f64>,
    pub h: Vec<f64>,
    pub l: Vec<f64>,
    pub c: Vec<f64>,
    pub v: Vec<f64>,
    pub prev_close: f64,
    pub atr: f64,
}

#[derive(Clone, Debug, Serialize)]
pub struct Watch {
    pub ticker: String,
    pub at: i64,
    pub running: bool,
    /// None without 15 sessions of bars.
    pub day: Option<Chart>,
    pub last: Option<f64>,
    pub setups: Vec<Setup>,
    pub levels: Vec<Level>,
    pub answer: Option<Answer>,
}

struct Coverage {
    have: usize,
    need: usize,
    thin: bool,
}

/// Bars present and expected up to a slot. Below the tested coverage, "no trigger" can't be claimed.
fn coverage(day: &Day, slot: isize) -> Coverage {
    let slot = slot.min(day.c.len() as isize - 1);
    let Ok(i) = usize::try_from(slot) else {
        return Coverage {
            have: 0,
            need: 0,
            thin: false,
        };
    };
    let (need, missing) = (i + 1, day.stats.missing[i]);
    Coverage {
        have: need - missing,
        need,
        thin: too_thin(missing, need),
    }
}

/// The rules a signal was held against, each with its number.
fn rules(trial: &Trial, signal: &Signal, day: &Day) -> Vec<Rule> {
    let risk = (signal.close - signal.stop).abs();
    let ok = |id: &str| !signal.vetoes.contains(&id);
    let mut rules = vec![
        Rule {
            id: "volume",
            label: "Volume",
            ok: ok("volume"),
            value: format!(
                "{}× usual, needs {}×",
                to_fixed(signal.rel_vol, 1),
                to_fixed(trial.min_rel_vol, 1)
            ),
        },
        Rule {
            id: "too-tight",
            label: "Room for costs",
            ok: ok("too-tight"),
            value: format!(
                "stop {}% away, needs {}%",
                to_fixed(risk / signal.close * 100.0, 2),
                to_fixed(min_stop_pct(SLIPPAGE) * 100.0, 2)
            ),
        },
        Rule {
            id: "too-wide",
            label: "Stop within reach",
            ok: ok("too-wide"),
            value: format!(
                "{} ATR, at most {}",
                to_fixed(risk / day.atr, 2),
                to_fixed(MAX_STOP_ATR, 1)
            ),
        },
    ];
    if trial.code == Code::E3 {
        let held = ok("gap-given-back");
        let value = if held {
            "less than half given back"
        } else {
            "more than half given back"
        };
        rules.push(Rule {
            id: "gap-given-back",
            label: "Gap held",
            ok: held,
            value: value.to_owned(),
        });
    }
    rules
}

fn setup(trial: &Trial, day: &Day, market: Option<&Day>) -> Setup {
    let last = trial.last_slot(day);
    let signal = trial.find(day, SLIPPAGE, market);
    let state = match &signal {
        Some(signal) if signal.vetoes.is_empty() => SetupState::Setup,
        Some(_) => SetupState::Vetoed,
        None if coverage(day, last).thin || (trial.code == Code::E2 && market.is_none()) => SetupState::Thin,
        None if day.c.len() as isize > last => SetupState::Over,
        None => SetupState::Waiting,
    };
    let end_of = |slot: f64| day.open as f64 + (slot + 1.0) * SLOT_MS;
    Setup {
        code: trial.code,
        label: trial.label,
        until: end_of(last as f64),
        state,
        rules: signal.as_ref().map_or(Vec::new(), |signal| rules(trial, signal, day)),
        levels: signal.as_ref().map(targets),
        at: signal.as_ref().map(|signal| end_of(signal.slot as f64)),
        sig: signal,
        verdict: verdict(trial.code),
    }
}

/// Reference prices of the day, highest first.
fn levels(day: &Day) -> Vec<Level> {
    // The opening range exists once its three bars have closed.
    let range = |a: &[f64], pick: fn(f64, f64) -> f64| {
        let first = a.get(..3).unwrap_or(&[]).iter().copied().filter(|x| x.is_finite());
        first.reduce(pick).unwrap_or(f64::NAN)
    };
    let mut levels: Vec<Level> = [
        ("prev-high", "Previous high", day.prev_high),
        ("prev-close", "Previous close", day.prev_close),
        ("prev-low", "Previous low", day.prev_low),
        ("range-high", "Opening range high", range(&day.h, max)),
        ("range-low", "Opening range low", range(&day.l, min)),
        ("vwap", "VWAP", day.stats.vwap.last().copied().unwrap_or(f64::NAN)),
    ]
    .into_iter()
    .filter(|(.., price)| price.is_finite())
    .map(|(id, label, price)| Level { id, label, price })
    .collect();
    levels.sort_by(|a, b| jsnum::ascending(&b.price, &a.price));
    levels
}

fn name(code: Code) -> &'static str {
    match code {
        Code::E1 => "opening-range breakout",
        Code::E2 => "relative-strength pullback",
        Code::E3 => "gap continuation",
    }
}

fn answer(ticker: &str, setups: &[Setup], running: bool, cover: &Coverage) -> Answer {
    let of = |state: SetupState| setups.iter().filter(|s| s.state == state).collect::<Vec<_>>();
    let list = |setups: &[&Setup]| {
        let one = |s: &&Setup| {
            let dir = s.sig.as_ref().map_or("", |sig| sig.dir.text()).to_lowercase();
            format!("{} {dir}", name(s.code))
        };
        setups.iter().map(one).collect::<Vec<_>>().join(", ")
    };
    let say = |kind, head: String, detail: String| Answer { kind, head, detail };

    let found = of(SetupState::Setup);
    if !found.is_empty() {
        let in_paper: Vec<&Setup> = found
            .iter()
            .copied()
            .filter(|s| s.verdict.status == Status::Paper)
            .collect();
        if !in_paper.is_empty() {
            return say(
                "signal",
                format!("{ticker}: {}", list(&in_paper)),
                "This candidate is in the forward paper book.".to_owned(),
            );
        }
        let mut texts: Vec<&str> = Vec::new();
        for setup in &found {
            if !texts.contains(&setup.verdict.text) {
                texts.push(setup.verdict.text);
            }
        }
        return say(
            "refused",
            format!("{ticker}: {}, not a signal", list(&found)),
            texts.join(" "),
        );
    }
    let thin = of(SetupState::Thin);
    if !thin.is_empty() {
        let detail = if cover.thin {
            format!(
                "The free IEX feed has {} of the {} bars so far. A setup needs {}%.",
                cover.have,
                cover.need,
                to_text(MIN_COVERAGE * 100.0)
            )
        } else {
            let names: Vec<&str> = thin.iter().map(|s| name(s.code)).collect();
            format!("Not enough bars to read {}.", names.join(" or "))
        };
        return say("refused", format!("{ticker}: can't be judged"), detail);
    }
    let vetoed = of(SetupState::Vetoed);
    if !vetoed.is_empty() {
        return say(
            "plain",
            format!("{ticker}: no setup"),
            format!("Refused by its own rules: {}.", list(&vetoed)),
        );
    }
    if running && !of(SetupState::Waiting).is_empty() {
        return say(
            "plain",
            format!("{ticker}: no setup yet"),
            "Nothing has triggered so far.".to_owned(),
        );
    }
    let detail = if running {
        "Every entry window has passed."
    } else {
        "Nothing triggered in this session."
    };
    say("plain", format!("{ticker}: no setup"), detail.to_owned())
}

/// `sessions` end with the one to show ([`opened`]), and `bars` hold the ticker and [`MARKET`].
pub fn watch(ticker: &str, sessions: &[Session], bars: &Bars, now: i64) -> Watch {
    let read = |ticker: &str| {
        let day = build_days(bars.of(ticker), sessions).pop().flatten()?;
        Some(day.until(now))
    };
    let day = read(ticker);
    let running = sessions.last().is_some_and(|session| now < session.close);
    let mut watch = Watch {
        ticker: ticker.to_owned(),
        at: now,
        running,
        day: None,
        last: None,
        setups: Vec::new(),
        levels: Vec::new(),
        answer: None,
    };
    let Some(day) = day else { return watch };
    let market = read(MARKET);
    watch.setups = TRIALS.iter().map(|t| setup(t, &day, market.as_ref())).collect();
    watch.levels = levels(&day);
    watch.last = day.c.iter().rfind(|c| c.is_finite()).copied();
    let cover = coverage(&day, day.c.len() as isize - 1);
    watch.answer = Some(answer(ticker, &watch.setups, running, &cover));
    watch.day = Some(Chart {
        date: day.date,
        open: day.open,
        n: day.n,
        o: day.o,
        h: day.h,
        l: day.l,
        c: day.c,
        v: day.v,
        prev_close: day.prev_close,
        atr: day.atr,
    });
    watch
}
