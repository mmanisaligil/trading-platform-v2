//! The questions themselves, one entry each: base facts, new facts, outcome, coins, moments, folds and learner.
//!
//! The words are those of docs/research/map/QUESTIONS.md. Where they leave something open, the plain reading is written here
//! beside the entry, and all of them are listed in docs/research/map/models-data.md.

use std::sync::LazyLock;

use facts::columns;
use map_core::{Learner, Measure};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Span {
    H4,
    D1,
    W1,
}

impl Span {
    pub fn hours(self) -> usize {
        match self {
            Span::H4 => 4,
            Span::D1 => 24,
            Span::W1 => 168,
        }
    }

    /// As the register writes it.
    pub fn text(self) -> &'static str {
        match self {
            Span::H4 => "4h",
            Span::D1 => "1d",
            Span::W1 => "1w",
        }
    }

    /// As the columns of the table write it.
    pub fn tag(self) -> &'static str {
        match self {
            Span::W1 => "7d",
            other => other.text(),
        }
    }
}

/// Whose rows. All of them only while they are among the 50 busy ones.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Who {
    Ether,
    /// Bitcoin and Ether.
    Leaders,
    Busy,
    /// The busy ones without Bitcoin and Ether whose contract is at least 130 days old: the coins of the questions with all facts.
    Grown,
    /// One row for each moment. Averages are over the busy coins without Bitcoin and Ether.
    Market,
}

/// A contract is grown after so many days (`facts::full_years`).
pub const GROWN: f32 = 130.0;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Folds {
    Whole,
    /// From December 2021 on, scored by half-years.
    Late,
    /// From 2021 on.
    From2021,
}

impl Folds {
    /// Its name in the register.
    pub fn name(self) -> &'static str {
        match self {
            Folds::Whole => "crypto",
            Folds::Late => "crypto-late",
            Folds::From2021 => "crypto-from-2021",
        }
    }

    /// First and last day of learning and of scoring, ends not included.
    pub fn days(self) -> &'static [[&'static str; 4]] {
        match self {
            Folds::Whole => &[
                ["2020-01-01", "2021-01-01", "2021-01-01", "2022-01-01"],
                ["2020-01-01", "2022-01-01", "2022-01-01", "2023-01-01"],
                ["2020-01-01", "2023-01-01", "2023-01-01", "2024-01-01"],
            ],
            Folds::Late => &[
                ["2021-12-01", "2022-07-01", "2022-07-01", "2023-01-01"],
                ["2021-12-01", "2023-01-01", "2023-01-01", "2023-07-01"],
                ["2021-12-01", "2023-07-01", "2023-07-01", "2024-01-01"],
            ],
            Folds::From2021 => &[
                ["2021-01-01", "2022-01-01", "2022-01-01", "2023-01-01"],
                ["2021-01-01", "2023-01-01", "2023-01-01", "2024-01-01"],
            ],
        }
    }

    pub const ALL: [Folds; 3] = [Folds::Whole, Folds::Late, Folds::From2021];
}

/// What came after the decision.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum After {
    /// The coin's move over the span, bp, entered at the first price after the decision.
    Move,
    /// The coin's volatility over the span.
    Volatility,
    /// The spread between the coins over the span.
    Spread,
    /// 1 if the volatility over the span is in the top fifth of the 90 days before the decision.
    VolatilityTop,
    /// 1 if it is in the middle three fifths.
    VolatilityMiddle,
    /// 1 if the spread between the coins is in the top fifth.
    SpreadTop,
    /// 1 if the price falls by more than one unit.
    Fall,
    /// 1 if it moves by more than one unit, up or down.
    Large,
    /// The results of two trades: study I does the rest.
    Trades,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum How {
    Adds(Learner),
    TreesBeatLine,
    /// Study I.
    BestTenth,
}

pub struct Ask {
    pub id: &'static str,
    pub asks: &'static str,
    pub how: How,
    pub span: Span,
    pub who: Who,
    pub after: After,
    pub folds: Folds,
    /// Hours between two decisions.
    pub every: usize,
    pub least: usize,
    pub base: Vec<String>,
    pub new: Vec<String>,
}

impl Ask {
    pub fn study(&self) -> char {
        self.id.chars().next().expect("an id")
    }

    pub fn measure(&self) -> Measure {
        match self.after {
            After::Move | After::Trades => Measure::Gain,
            After::Volatility | After::Spread => Measure::Risk,
            _ => Measure::Chance,
        }
    }

    /// Every fact, the base first.
    pub fn facts(&self) -> impl Iterator<Item = &String> {
        self.base.iter().chain(&self.new)
    }
}

fn names(list: &[&str]) -> Vec<String> {
    list.iter().map(|&s| s.to_owned()).collect()
}

fn joined(lists: &[&[String]]) -> Vec<String> {
    lists.concat()
}

/// The base facts of docs/MAP-DESIGN.md: last move over the span, over a day and a week, volatility, Bitcoin's and Ether's move
/// over the span, trading volume against usual, hour of the day. At midnight the hour is always the same number; it stays in,
/// and no model can do anything with it.
fn plain(span: Span) -> Vec<String> {
    let tag = span.tag();
    let mut base = Vec::new();
    if span == Span::H4 {
        base.push("move-4h".into());
    }
    base.extend(names(&["move-1d", "move-7d", "volatility-1d"]));
    base.extend([
        format!("bitcoin-move-{tag}"),
        format!("ether-move-{tag}"),
        format!("volume-{tag}"),
    ]);
    base.extend(names(&["hour-sine", "hour-cosine"]));
    base
}

/// In Ether's own rows its move stands there already.
fn plain_of_ether(span: Span) -> Vec<String> {
    let mut base = plain(span);
    base.retain(|name| !name.starts_with("ether-"));
    base
}

/// The five conditions of study B for Ether. Bitcoin's volume is that of the last hour or day: the table has no other below a day.
fn conditions(span: Span) -> Vec<String> {
    let volume = if span == Span::H4 { "1h" } else { "1d" };
    let mut five = names(&[
        "bitcoin-from-high-20d",
        "ether-bitcoin-7d",
        "ether-spot-demand-1d",
        "ether-crowded-longs",
    ]);
    five.insert(1, format!("bitcoin-volume-{volume}"));
    five
}

/// Each coin's own conditions, and how easily it trades. For a day its volume is in the base already.
fn own_conditions(span: Span) -> Vec<String> {
    let mut own = names(&[
        "from-high-20d",
        "against-bitcoin-7d",
        "spot-demand-1d",
        "crowded-longs",
        "move-per-dollar-7d",
        "dollars-30d",
    ]);
    if span == Span::H4 {
        own.insert(1, "volume-1h".into());
    }
    own
}

fn demand(tag: &str) -> Vec<String> {
    vec![format!("spot-demand-{tag}"), format!("futures-demand-{tag}")]
}

/// What study C asks about, by the columns of docs/research/map/TABLE.md. The two that only find equal moves
/// (`volatility-before-1h-units`, `bitcoin-move-1h-units`) aren't among them.
const OF_STUDY_C: [&str; 27] = [
    "rest-1h-units",
    "spot-demand-1h-place",
    "futures-demand-1h-place",
    "spot-demand-4h",
    "futures-demand-4h",
    "spot-demand-1d",
    "futures-demand-1d",
    "spot-demand-3d",
    "futures-demand-3d",
    "spot-demand-7d",
    "futures-demand-7d",
    "open-interest-change-4h",
    "open-interest-change-1d",
    "premium",
    "premium-change-4h",
    "premium-change-1d",
    "premium-units",
    "coinbase-gap",
    "coinbase-gap-change-1h",
    "coinbase-gap-change-4h",
    "coinbase-gap-change-1d",
    "depth-below",
    "depth-above",
    "depth-below-change-1h",
    "depth-above-change-1h",
    "depth-back-10m",
    "forced-sales-1h",
];

/// All names with full years, by the rule of the table.
pub fn full_years() -> Vec<String> {
    let facts = columns::all().into_iter().filter(|f| f.full_years());
    facts.map(|f| f.name).collect()
}

fn study_c() -> Vec<String> {
    let full = full_years();
    names(&OF_STUDY_C)
        .into_iter()
        .filter(|name| full.contains(name))
        .collect()
}

/// T11's fourteen facts. It gave its model their ranks among the coins of the moment.
const T11: [&str; 14] = [
    "move-1d",
    "move-7d",
    "move-28d",
    "move-56d-before-7d",
    "unit-1d",
    "best-day-30d",
    "funding-7d",
    "premium-7d",
    "dollars-30d",
    "volume-7d",
    "one-sided-7d",
    "age-days",
    "week-move-per-dollar",
    "from-weekly-high-12w",
];

const ROUND_22: [&str; 15] = [
    "one-sided-3h",
    "trade-size-3h",
    "trade-count-1h",
    "trade-size-1h",
    "one-sided-1h",
    "round-price",
    "range-1h",
    "same-hour-bought-7d",
    "coins-bought-1h",
    "volume-1h",
    "volume-3h-before-1h",
    "one-sided-3h-before-1h",
    "weekday",
    "hour-of-day",
    "london-price-hour",
];

/// Base and new facts of study Z. The base holds T11's facts as values and as ranks, so that nothing T11 knew counts as new.
fn all_together(span: Span) -> (Vec<String>, Vec<String>) {
    let mut base = plain(span);
    for name in T11.iter().chain(&ROUND_22) {
        if !base.iter().any(|b| b == name) {
            base.push((*name).to_owned());
        }
    }
    base.extend(T11.iter().map(|name| format!("rank({name})")));
    let new = full_years().into_iter().filter(|name| !base.contains(name)).collect();
    (base, new)
}

fn state(what: &str) -> String {
    format!("{what}-place-90d")
}

fn change(what: &str) -> String {
    format!("{what}-change-3d")
}

/// The usual forecast of volatility.
fn usual() -> Vec<String> {
    names(&["volatility-1d", "volatility-7d", "volatility-30d"])
}

/// The same for the spread between coins, and its own place today.
fn usual_spread() -> Vec<String> {
    names(&[
        "coins-spread-1d",
        "coins-spread-1d-week",
        "coins-spread-1d-month",
        "coins-spread-1d-place-90d",
    ])
}

/// Base: the usual forecast and today's state. New: the changes, and each change times the state of the same measurement.
/// `of_coins` are averaged over the coins for a question about the market.
fn regimes(forecast: Vec<String>, whats: &[&str], averaged: &[&str]) -> (Vec<String>, Vec<String>) {
    let over = |list: &[&str], f: fn(&str) -> String| -> Vec<String> { list.iter().map(|w| f(w)).collect() };
    let average = |list: Vec<String>| -> Vec<String> { list.iter().map(|n| format!("average({n})")).collect() };
    let states = joined(&[&average(over(averaged, state)), &over(whats, state)]);
    let changes = joined(&[&average(over(averaged, change)), &over(whats, change)]);
    let products: Vec<String> = changes.iter().zip(&states).map(|(c, s)| format!("{c} * {s}")).collect();
    (joined(&[&forecast, &states]), joined(&[&changes, &products]))
}

const OF_COINS: [&str; 3] = ["volatility-1d", "volume-1d", "move-per-dollar-1d"];
const OF_MARKET: [&str; 2] = ["bitcoin-price", "coins-rising-1d"];

/// What the two models of [`super::hidden`] and [`super::breaks`] say.
pub const WILD: [&str; 2] = ["regime-middle-tomorrow", "regime-wild-tomorrow"];
pub const BREAK: &str = "break-within-3d";

/// Every question of this module, in the order of QUESTIONS.md.
pub static ALL: LazyLock<Vec<Ask>> = LazyLock::new(all);

pub fn ask(id: &str) -> &'static Ask {
    ALL.iter()
        .find(|a| a.id == id)
        .unwrap_or_else(|| panic!("no question {id}"))
}

fn all() -> Vec<Ask> {
    use {After::*, Learner::*, Span::*, Who::*};
    let mut list = Vec::new();
    // Id, words, how, span, who, after, base, new.
    let mut add = |id, asks, how, span, who, after, (base, new): (Vec<String>, Vec<String>)| {
        list.push(Ask {
            id,
            asks,
            how,
            span,
            who,
            after,
            folds: Folds::Whole,
            every: if span == H4 { 1 } else { 24 },
            least: if span == W1 { 100 } else { 200 },
            base,
            new,
        });
    };
    let line = How::Adds(Line);
    let trees = How::Adds(Trees);

    for (id, span) in [("B01", H4), ("B02", D1)] {
        let asks = "Do the five conditions improve the line's forecast of Ether?";
        add(
            id,
            asks,
            line,
            span,
            Ether,
            Move,
            (plain_of_ether(span), conditions(span)),
        );
    }
    for (id, span) in [("B03", H4), ("B04", D1)] {
        let asks = "Do trees with the same facts beat the line? (The five conditions, for Ether)";
        add(
            id,
            asks,
            How::TreesBeatLine,
            span,
            Ether,
            Move,
            (plain_of_ether(span), conditions(span)),
        );
    }
    for (id, span) in [("B05", H4), ("B06", D1)] {
        let asks =
            "The same on the 50 coins, with each coin's own conditions and trading liquidity: do trees beat the line?";
        add(
            id,
            asks,
            How::TreesBeatLine,
            span,
            Busy,
            Move,
            (plain(span), own_conditions(span)),
        );
    }
    for (id, span) in [("C03", H4), ("C04", D1)] {
        let asks = "All hours, line: do spot demand and futures demand add to the base?";
        add(id, asks, line, span, Busy, Move, (plain(span), demand(span.tag())));
    }
    for (id, span) in [("C05", H4), ("C06", D1)] {
        let asks = "Does the change of open interest add to those? From December 2021, learning until June 2022 and then on all \
                    earlier months, scored by half-years";
        let new = vec![format!("open-interest-change-{}", span.tag())];
        add(
            id,
            asks,
            line,
            span,
            Busy,
            Move,
            (joined(&[&plain(span), &demand(span.tag())]), new),
        );
    }
    for (id, span) in [("C07", H4), ("C08", D1)] {
        let asks = "Do the premium and its change add to the base?";
        let new = vec!["premium".into(), format!("premium-change-{}", span.tag())];
        add(id, asks, line, span, Busy, Move, (plain(span), new));
    }
    let asks = "Demand added up over 1, 3 and 7 days: does it add to the base?";
    let new = joined(&[&demand("1d"), &demand("3d"), &demand("7d")]);
    add("C09", asks, line, D1, Busy, Move, (plain(D1), new));
    let asks = "Bitcoin and Ether: does Coinbase's price against Binance's (US spot demand) add to the base? From 2021. It is \
                dollars against USDT, so moves of USDT itself are in it";
    let new = names(&["coinbase-gap", "coinbase-gap-change-4h"]);
    add("C10", asks, line, H4, Leaders, Move, (plain(H4), new));
    for (id, span) in [("C16", H4), ("C17", D1)] {
        let asks = "All facts of study C with full years, trees: do they add to the base?";
        add(id, asks, trees, span, Grown, Move, (plain(span), study_c()));
    }

    let calm = ["volatility-1d", "volume-1d"];
    for (id, span) in [("D01", D1), ("D02", W1)] {
        let asks = "Calm and thin (volatility and trading volume low, volume still falling): does knowing the change add to \
                    today's state alone, for volatility in the top fifth of the 90 days before?";
        add(id, asks, line, span, Busy, VolatilityTop, regimes(usual(), &calm, &[]));
    }
    let held = ["price", "open-interest"];
    for (id, span) in [("D03", D1), ("D04", W1)] {
        let asks = "Price rising while open interest falls: does knowing the change add to today's state alone, for a fall of more \
                    than one unit?";
        add(id, asks, line, span, Busy, Fall, regimes(usual(), &held, &[]));
    }
    for (id, span) in [("D05", D1), ("D06", W1)] {
        let asks = "Price falling while open interest rises: does knowing the change add to today's state alone, for a move of more \
                    than one unit, up or down?";
        add(id, asks, line, span, Busy, Large, regimes(usual(), &held, &[]));
    }
    for (id, span) in [("D07", D1), ("D08", W1)] {
        let asks = "Wild, while trading volume and the size of moves per dollar traded improve: does knowing the change add to \
                    today's state alone, for volatility back in the middle three fifths?";
        add(
            id,
            asks,
            line,
            span,
            Busy,
            VolatilityMiddle,
            regimes(usual(), &OF_COINS, &[]),
        );
    }
    for (id, span) in [("D09", D1), ("D10", W1)] {
        let asks = "Bitcoin strong while fewer coins rise: does knowing the change add to today's state alone, for the spread \
                    between coins (standard deviation of their moves) in its top fifth?";
        add(
            id,
            asks,
            line,
            span,
            Market,
            SpreadTop,
            regimes(usual_spread(), &OF_MARKET, &[]),
        );
    }
    let coins = || regimes(usual(), &[OF_COINS.as_slice(), &OF_MARKET].concat(), &[]);
    let asks =
        "All of these changes together, 50 coins: do they add to today's state alone, for tomorrow's volatility?";
    add("D13", asks, line, D1, Busy, Volatility, coins());
    let asks =
        "All of these changes together: do they add to today's state alone, for tomorrow's spread between coins?";
    add(
        "D14",
        asks,
        line,
        D1,
        Market,
        Spread,
        regimes(usual_spread(), &OF_MARKET, &OF_COINS),
    );
    let known = || {
        let (base, new) = coins();
        joined(&[&base, &new])
    };
    let asks = "Added to D13's facts: probabilities of a hidden Markov model with three states and changing transition chances, \
                from the past only. Do they improve the forecast of tomorrow's volatility?";
    add("D15", asks, line, D1, Busy, Volatility, (known(), names(&WILD)));
    let asks = "Added to D13's facts: the probability of a break point, updated by Bayes' rule each day. Does it improve the \
                forecast of tomorrow's volatility?";
    add("D16", asks, line, D1, Busy, Volatility, (known(), names(&[BREAK])));
    let asks = "D13's facts, tomorrow's volatility: do trees beat the line?";
    add("D17", asks, How::TreesBeatLine, D1, Busy, Volatility, coins());

    for (id, span) in [("I01", H4), ("I02", D1)] {
        let asks = "Same facts (all full-year facts), same moments, same trees. One learns \"up or down\", the other the result of a \
                    trade with a stop at one unit and a target at two. Does the second choose trades with a better result than the \
                    first?";
        add(
            id,
            asks,
            How::BestTenth,
            span,
            Grown,
            Trades,
            (full_years(), Vec::new()),
        );
    }
    for (id, span) in [("Z01", H4), ("Z02", D1)] {
        let asks = "Trees with all full-year facts of every study, whether they were found useful or not: do they add to the base, \
                    which holds round 22's and T11's facts for this question?";
        add(id, asks, trees, span, Grown, Move, all_together(span));
    }

    for a in &mut list {
        match a.id {
            "C05" | "C06" | "D03" | "D05" => a.folds = Folds::Late,
            "D04" | "D06" => (a.folds, a.least) = (Folds::Late, 60),
            "C10" => a.folds = Folds::From2021,
            // 1.3 million rows with 175 facts don't fit into memory, let alone the copies of the leak check and the models.
            "I01" | "Z01" => a.every = 4,
            _ => {}
        }
    }
    list
}
