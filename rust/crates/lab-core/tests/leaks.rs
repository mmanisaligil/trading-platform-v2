//! The leak check: change the future, and nothing decided before may change.
//!
//! Up to the sixth cut it finds exactly what `leakCheck` finds in Node, moment by moment (`rust/oracle/core.mjs`). The
//! repairs of 30 December 2026 are here too, as in `test/lab-repairs.test.js`, and so is what only Rust checks.

#[path = "../../../oracle/saved.rs"]
mod saved;

use std::{collections::BTreeMap, sync::LazyLock};

use jsnum::Seeded;
use lab_core::{
    clock::{Change, Future, Row, Series, World},
    day::{DAY, Day, HOUR},
    judge::Judge,
    run::{Info, Leak, Outcome, Pick, Theory, What, future_leaks, leak_check},
    sealed::{Market, Period, Periods},
};
use serde_json::Value;

static NODE: LazyLock<Value> = LazyLock::new(|| serde_json::from_str(include_str!("core.json")).unwrap());

/// A Monday.
const FROM: i64 = Day::of(2010, 1, 4).start();
const PERIOD: Period = Period {
    from: FROM + 60 * DAY,
    to: FROM + 1900 * DAY,
};
const LAST: i64 = Market::Stocks.sealed_from() - 1;

/// A price with its volume, or a yield.
#[derive(Clone, Debug, PartialEq)]
struct Figures {
    known: i64,
    values: Vec<f64>,
}

impl Row for Figures {
    fn known(&self) -> i64 {
        self.known
    }
    fn scaled(&self, factor: &mut dyn FnMut() -> f64) -> Self {
        Self {
            known: self.known,
            values: self.values.iter().map(|x| x * factor()).collect(),
        }
    }
    fn moved(&self, by: i64) -> Self {
        Self {
            known: self.known + by,
            values: self.values.clone(),
        }
    }
}

struct Markets {
    prices: Series<Figures>,
    yields: Series<Figures>,
    /// When the price of each day will come, published a year in advance.
    calendar: Vec<i64>,
}

/// The same prices in a world whose dates JavaScript leaves alone, like its big price tables.
struct FixedDates(Markets);

impl World for FixedDates {
    const DATES_IN_JAVASCRIPT: bool = false;

    fn next(&self, cut: i64) -> Option<i64> {
        self.0.next(cut)
    }
    fn with_future(&self, future: &mut Future) -> Self {
        Self(self.0.with_future(future))
    }
}

struct OnFixedDates(Rule);

impl Theory for OnFixedDates {
    type Data = ();
    type World = FixedDates;
    type More = f64;

    fn info(&self) -> Info {
        self.0.info()
    }
    fn load(&self, _: &()) -> Result<FixedDates, String> {
        Ok(FixedDates(markets()))
    }
    fn moments(&self, world: &FixedDates) -> Vec<i64> {
        self.0.moments(&world.0)
    }
    fn decide(&self, world: &FixedDates, moments: &[i64]) -> Vec<Vec<Pick<f64>>> {
        self.0.decide(&world.0, moments)
    }
    fn outcome(&self, _: &FixedDates, _: i64, _: &Pick<f64>) -> Option<Outcome> {
        None
    }
}

impl World for Markets {
    fn next(&self, cut: i64) -> Option<i64> {
        self.prices.next(cut).into_iter().chain(self.yields.next(cut)).min()
    }
    fn with_future(&self, future: &mut Future) -> Self {
        Self {
            prices: self.prices.with_future(future),
            yields: self.yields.with_future(future),
            calendar: self.calendar.clone(),
        }
    }
}

/// The same as in Node: a price every weekday, and every other weekday a yield that is known in the morning.
fn markets() -> Markets {
    let mut rand = Seeded::new(9);
    let (mut prices, mut yields) = (Vec::new(), Vec::new());
    let mut c = 100.0;
    for i in (0..2100).filter(|i| i % 7 < 5) {
        let t = FROM + i * DAY;
        c *= 1.0 + (rand.draw() - 0.5) * 0.02;
        prices.push(Figures {
            known: t + 21 * HOUR,
            values: vec![c, (rand.draw() * 1000.0).floor()],
        });
        if i % 2 == 1 {
            yields.push(Figures {
                known: t + 8 * HOUR,
                values: vec![3.0 + rand.draw()],
            });
        }
    }
    Markets {
        calendar: prices.iter().map(Row::known).collect(),
        prices: Series::new(Market::Stocks, prices),
        yields: Series::new(Market::Stocks, yields),
    }
}

static MARKETS: LazyLock<Markets> = LazyLock::new(markets);

/// Ways of deciding. The first six are also in `core.mjs`.
#[derive(Clone, Copy, PartialEq)]
enum Rule {
    Honest,
    NextPrice,
    /// Knows whether the next price is higher, but says the same whatever the size.
    HigherOrLower,
    NextYield,
    NextSession,
    /// Bets three days before the last one of a month, counted back over the finished prices: T27's fault.
    MonthEnds,
    /// The same on the calendar that was published in advance.
    PlannedMonthEnds,
    /// Honest at first, and knows the next price in the last fiftieth of the period.
    NextPriceAtTheEnd,
    /// Honest itself, but compared with a rule that knows the next price.
    PeekingRival,
    /// Decides nothing in the first period.
    Silent,
}

impl Rule {
    /// What the bet depends on.
    fn sees(self, world: &Markets, now: i64) -> f64 {
        let last = |series: &Series<Figures>, t: i64| series.at(t).last().unwrap().values[0];
        let next = || last(&world.prices, now + DAY);
        let honest = || {
            let rows = world.prices.tail(now, 11).unwrap();
            rows[10].values[0] / rows[0].values[0] - 1.0 + last(&world.yields, now)
        };
        match self {
            Rule::NextPrice => next(),
            Rule::NextPriceAtTheEnd if now > PERIOD.to - 40 * DAY => next(),
            Rule::HigherOrLower => (last(&world.prices, now + 4 * DAY) - last(&world.prices, now)).signum(),
            Rule::NextYield => honest() + last(&world.yields, now + 12 * HOUR),
            Rule::NextSession => world.prices.next(now).map_or(0.0, |t| t as f64),
            _ => honest(),
        }
    }

    fn decisions(self, world: &Markets, moments: &[i64]) -> Vec<Vec<Pick<f64>>> {
        let pick = |&t: &i64| Pick {
            key: "X".into(),
            side: 1.0,
            more: self.sees(world, t),
        };
        moments.iter().map(|t| vec![pick(t)]).collect()
    }
}

impl Theory for Rule {
    type Data = ();
    type World = Markets;
    type More = f64;

    fn info(&self) -> Info {
        Info {
            id: "X",
            round: 0,
            title: "",
            market: Market::Stocks,
            periods: Periods {
                find: PERIOD,
                confirm: None,
            },
            block: 1,
            two_sided: false,
            judge: Judge::Today,
        }
    }

    fn load(&self, _: &()) -> Result<Markets, String> {
        unreachable!("the tests share one")
    }

    fn moments(&self, world: &Markets) -> Vec<i64> {
        let finished: Vec<i64> = world.prices.at(LAST).iter().map(Row::known).collect();
        let days = if *self == Rule::PlannedMonthEnds {
            &world.calendar
        } else {
            &finished
        };
        let month = |i: usize| Day::at(days[i]).month();
        match self {
            Rule::MonthEnds | Rule::PlannedMonthEnds => (21..days.len() - 1)
                .filter(|&i| month(i) != month(i + 1))
                .map(|i| days[i - 3])
                .collect(),
            Rule::Silent => days.iter().copied().filter(|&t| t >= PERIOD.to).collect(),
            _ => days[20..].to_vec(),
        }
    }

    fn decide(&self, world: &Markets, moments: &[i64]) -> Vec<Vec<Pick<f64>>> {
        self.decisions(world, moments)
    }

    fn rival(&self, world: &Markets, moments: &[i64]) -> Option<Vec<Vec<Pick<f64>>>> {
        (*self == Rule::PeekingRival).then(|| Rule::NextPrice.decisions(world, moments))
    }

    fn outcome(&self, _: &Markets, _: i64, _: &Pick<f64>) -> Option<Outcome> {
        None
    }
}

fn check(rule: Rule) -> Vec<Leak> {
    let leaks = leak_check(&rule, &MARKETS);
    let early = leaks.iter().all(|l| l.t <= l.cut);
    assert!(early, "a decision after the cut may change");
    leaks
}

/// The last decision of the period is a cut that only Rust makes.
fn last_cut(rule: Rule) -> i64 {
    let moments = rule.moments(&MARKETS);
    moments.into_iter().rfind(|&t| PERIOD.contains(t)).unwrap()
}

/// In which ways it leaks, without repeats.
fn ways(leaks: &[Leak]) -> Vec<&'static str> {
    let mut ways: Vec<&str> = leaks.iter().map(Leak::how).collect();
    ways.sort_unstable();
    ways.dedup();
    ways
}

#[test]
fn the_same_leaks_as_in_node() {
    let rules = [
        ("honest", Rule::Honest),
        ("the price of the next day", Rule::NextPrice),
        ("whether the next price is higher", Rule::HigherOrLower),
        ("the next yield", Rule::NextYield),
        ("when the next session is", Rule::NextSession),
        ("counts back from the end of the month", Rule::MonthEnds),
    ];
    assert_eq!(NODE["leaks"].as_object().unwrap().len(), rules.len() + 1);
    for (name, rule) in rules {
        assert_eq!(
            rule.moments(&MARKETS).len() as u64,
            NODE["leaks"][name]["moments"],
            "{name}"
        );
        compare(name, &check(rule), last_cut(rule));
    }

    // Only JavaScript's part: the values. This rule is caught or not depending on the random numbers.
    let theory = OnFixedDates(Rule::HigherOrLower);
    let mut leaks = leak_check(&theory, &theory.load(&()).unwrap());
    leaks.retain(|l| l.change == Change::Values);
    compare("the same where dates stay fixed", &leaks, last_cut(theory.0));

    fn compare(name: &str, leaks: &[Leak], extra: i64) {
        let node = &NODE["leaks"][name];
        let ours: Vec<&Leak> = leaks.iter().filter(|l| l.cut != extra).collect();
        let text: Vec<String> = ours.iter().map(|l| format!("{} {} {}", l.cut, l.t, l.how())).collect();
        let first: Vec<&String> = text.iter().take(3).collect();
        assert_eq!(serde_json::json!(first), node["first"], "{name}");
        let mut kinds: BTreeMap<&str, u64> = BTreeMap::new();
        ours.iter().for_each(|l| *kinds.entry(l.how()).or_default() += 1);
        assert_eq!(serde_json::json!(kinds), node["kinds"], "{name}");
        assert_eq!(saved::lines(&text), node["hash"], "{name}");
    }
}

// ── the repairs ──

#[test]
fn counting_back_over_finished_prices_is_caught_by_the_dates_alone() {
    assert_eq!(ways(&check(Rule::MonthEnds)), ["moment moved", "moment removed"]);
}

#[test]
fn a_calendar_published_in_advance_passes() {
    assert!(Rule::PlannedMonthEnds.moments(&MARKETS).len() > 60);
    assert_eq!(check(Rule::PlannedMonthEnds), []);
}

/// The next session may disappear or come later, but its values don't matter.
#[test]
fn asking_when_the_next_session_is_gets_caught() {
    let t = MARKETS.calendar[500];
    let leaks = future_leaks(&Rule::NextSession, &*MARKETS, &[t], &[t], &mut Seeded::new(1));
    assert_eq!(leaks.iter().map(Leak::how).collect::<Vec<_>>(), ["removed", "moved"]);
}

#[test]
fn the_other_future_has_the_same_past_and_one_calendar_for_all() {
    let cut = MARKETS.calendar[500] + HOUR;
    let other = |change| MARKETS.with_future(&mut Future::of(&*MARKETS, cut, change, &mut Seeded::new(3)));
    let later = |series: &Series<Figures>| {
        let rows = series.finished();
        rows[rows.partition_point(|r| r.known <= cut)..].to_vec()
    };
    let days = |series: &Series<Figures>| later(series).iter().map(|r| Day::at(r.known)).collect::<Vec<_>>();
    let both = |w: &Markets| [w.prices.at(cut).to_vec(), w.yields.at(cut).to_vec()];
    for change in [Change::Values, Change::Removed, Change::Moved] {
        assert_eq!(both(&other(change)), both(&MARKETS), "{change:?}");
    }

    let values = other(Change::Values);
    assert_eq!(days(&values.prices), days(&MARKETS.prices));
    let pairs = later(&values.prices).into_iter().zip(later(&MARKETS.prices));
    assert!(pairs.into_iter().all(|(a, b)| a.values[0] != b.values[0]));

    // A day is missing in both series or in none. The first one after the cut always is.
    let removed = other(Change::Removed);
    let (prices, yields) = (days(&removed.prices), days(&removed.yields));
    let (all_prices, all_yields) = (days(&MARKETS.prices), days(&MARKETS.yields));
    assert!(!prices.contains(&all_prices[0]) && all_yields[0] >= all_prices[0]);
    assert!(all_yields.iter().all(|d| prices.contains(d) == yields.contains(d)));
    let gone = 1.0 - prices.len() as f64 / all_prices.len() as f64;
    assert!((0.05..0.15).contains(&gone), "{gone} of the days are gone");

    let moved = other(Change::Moved);
    let a_day_later: Vec<Day> = all_prices.iter().map(|d| d.plus(1)).collect();
    assert_eq!(days(&moved.prices), a_day_later);
    let (then, now) = (later(&MARKETS.prices), later(&moved.prices));
    assert!(then.iter().zip(&now).all(|(a, b)| a.values == b.values));
}

// ── what only Rust checks ──

/// After its sixth cut the JavaScript check looks at nothing: that is the last twelfth of the period.
#[test]
fn a_look_ahead_at_the_end_of_the_period_is_caught() {
    let leaks = check(Rule::NextPriceAtTheEnd);
    assert_eq!(ways(&leaks), ["moved", "removed", "values"]);
    assert!(leaks.iter().all(|l| l.cut == last_cut(Rule::NextPriceAtTheEnd)));
}

#[test]
fn a_rival_that_looks_ahead_is_caught() {
    let leaks = check(Rule::PeekingRival);
    assert!(!leaks.is_empty() && leaks.iter().all(|l| l.what == What::Rival));
}

#[test]
fn a_theory_without_a_decision_in_its_first_period_cannot_be_checked() {
    std::panic::catch_unwind(|| leak_check(&Rule::Silent, &MARKETS)).unwrap_err();
}
