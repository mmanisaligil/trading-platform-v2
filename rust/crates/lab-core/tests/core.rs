//! The core checks of `test/lab-core.test.js`: change the future, pure noise, planted signal. The fourth one, known
//! results, is in `known.rs`.

use jsnum::Seeded;
use lab_core::{
    account::{Order, Rules, funding_paid, run_account},
    clock::{Change, Row, Series, World},
    day::{DAY, Day},
    judge::{Bet, How, Terms, by_date, mean_test, merge_overlaps, verdict},
    run::{Info, Outcome, Pick, Theory, leak_check},
    sealed::{Market, Period, Periods},
};

/// Returns with calm and wild stretches and some very wild days.
fn noise(rand: &mut Seeded, n: usize, scale: f64) -> Vec<f64> {
    let mut vol = 1.0;
    let mut day = || {
        let z = (-2.0 * jsnum::log(1.0 - rand.draw())).sqrt() * (std::f64::consts::TAU * rand.draw()).cos();
        vol = 0.94 * vol + 0.06 * z * z;
        scale * z * (0.3 + 0.7 * vol).sqrt() * if rand.draw() < 0.02 { 4.0 } else { 1.0 }
    };
    (0..n).map(|_| day()).collect()
}

fn bet(t: i64, side: f64, ret: f64, cost: f64) -> Bet {
    Bet {
        t,
        key: "X".into(),
        side,
        ret,
        cost,
        start: t,
        end: t,
        skill: None,
    }
}

// ── change the future ──

#[derive(Clone, Copy, Debug, PartialEq)]
struct Price {
    known: i64,
    c: f64,
}

impl Row for Price {
    fn known(&self) -> i64 {
        self.known
    }
    fn scaled(&self, factor: &mut dyn FnMut() -> f64) -> Self {
        Self {
            c: self.c * factor(),
            ..*self
        }
    }
    fn moved(&self, by: i64) -> Self {
        Self {
            known: self.known + by,
            ..*self
        }
    }
}

struct Prices(Series<Price>);

impl World for Prices {
    fn with_future(&self, cut: i64, change: Change, rand: &mut Seeded) -> Self {
        Self(self.0.with_future(cut, change, rand))
    }
}

fn prices(days: i64) -> Prices {
    let mut c = 100.0;
    let mut row = |(i, r): (i64, f64)| {
        c *= 1.0 + r;
        Price { known: i * DAY, c }
    };
    let returns = noise(&mut Seeded::new(3), days as usize, 0.01);
    Prices(Series::new(Market::Stocks, (1..).zip(returns).map(&mut row).collect()))
}

/// Ways of deciding on day t, one of them honest.
#[derive(Clone, Copy, PartialEq)]
enum Rule {
    /// Ten days up or down.
    Honest,
    /// Bets by the next day's change.
    Tomorrow,
    /// Knows whether the next day goes up, but bets the same amount either way.
    TomorrowUpOrDown,
    /// Compares with the average of all prices, later ones included.
    WholeAverage,
    /// Bets three days before the last trading day of a month, taken from the finished list.
    LastDays,
    /// Bets on every day with a price on the next two days.
    NoHoliday,
    /// Honest at first, and knows the next day's price in the last fifth of the period.
    TomorrowAtTheEnd,
    /// Honest itself, but it is compared with a rule that knows the next day's price.
    PeekingRival,
}

impl Theory for Rule {
    type Data = ();
    type World = Prices;
    type More = ();

    fn info(&self) -> Info {
        let find = Period {
            from: 0,
            to: 2000 * DAY,
        };
        let periods = Periods { find, confirm: None };
        Info {
            id: "X",
            round: 0,
            title: "",
            market: Market::Stocks,
            periods,
            block: 1,
            two_sided: false,
        }
    }

    fn load(&self, _: &()) -> Result<Prices, String> {
        Ok(prices(1500))
    }

    fn moments(&self, world: &Prices) -> Vec<i64> {
        let days: Vec<i64> = world.0.finished().iter().map(|p| p.known).collect();
        let month = |i: usize| Day::at(days[i]).month();
        let wanted = |i: &usize| *self != Rule::LastDays || month(i + 2) != month(i + 3);
        (20..days.len() - 3).filter(wanted).map(|i| days[i]).collect()
    }

    fn decide(&self, world: &Prices, moments: &[i64]) -> Vec<Vec<Pick<()>>> {
        let all = world.0.finished();
        let average = all.iter().map(|p| p.c).sum::<f64>() / all.len() as f64;
        let sign = |up: bool| if up { 1.0 } else { -1.0 };
        let side = |t: i64| {
            let known = world.0.at(t);
            let now = known[known.len() - 1].c;
            let tomorrow = || world.0.at(t + DAY).last().unwrap().c / now - 1.0;
            match self {
                Rule::TomorrowAtTheEnd if t > 1200 * DAY => tomorrow(),
                Rule::Tomorrow => tomorrow(),
                Rule::TomorrowUpOrDown => sign(tomorrow() > 0.0),
                Rule::Honest | Rule::LastDays | Rule::TomorrowAtTheEnd | Rule::PeekingRival => {
                    sign(now > known[known.len() - 11].c)
                }
                Rule::WholeAverage => sign(now > average),
                Rule::NoHoliday => sign(world.0.at(t + 2 * DAY).len() == known.len() + 2),
            }
        };
        moments
            .iter()
            .map(|&t| {
                vec![Pick {
                    key: "X".into(),
                    side: side(t),
                    more: (),
                }]
            })
            .collect()
    }

    fn rival(&self, world: &Prices, moments: &[i64]) -> Option<Vec<Vec<Pick<()>>>> {
        (*self == Rule::PeekingRival).then(|| Rule::Tomorrow.decide(world, moments))
    }

    fn outcome(&self, _: &Prices, _: i64, _: &Pick<()>) -> Option<Outcome> {
        None
    }
}

fn caught_by(rule: Rule) -> [bool; 2] {
    let leaks = leak_check(&rule, &rule.load(&()).unwrap());
    assert!(
        leaks.iter().all(|l| l.t <= l.cut),
        "a decision after the cut may change"
    );
    [Change::Values, Change::Dates].map(|change| leaks.iter().any(|l| l.change == change))
}

#[test]
fn an_honest_rule_passes() {
    assert_eq!(caught_by(Rule::Honest), [false, false]);
}

#[test]
fn a_price_known_too_early_is_caught() {
    assert!(caught_by(Rule::WholeAverage)[0]);
}

/// The JavaScript lab of `0b1165a` checks sixty moments and not the cuts themselves, so it can miss a look of one day.
#[test]
fn a_look_of_a_single_day_is_caught() {
    assert!(caught_by(Rule::Tomorrow)[0]);
}

/// At one cut the other price leaves such a bet as it was about half the time. Only the four cuts together catch it.
#[test]
fn a_look_of_a_single_day_is_caught_when_the_bet_is_only_up_or_down() {
    assert!(caught_by(Rule::TomorrowUpOrDown)[0]);
}

/// The JavaScript lab of `0b1165a` compares no decision of the last 30% of the period.
#[test]
fn a_look_ahead_late_in_the_period_is_caught() {
    assert!(caught_by(Rule::TomorrowAtTheEnd)[0]);
}

#[test]
fn a_rival_that_looks_ahead_is_caught() {
    assert!(caught_by(Rule::PeekingRival)[0]);
}

/// T27's fault: only the other future with other dates shows it.
#[test]
fn a_calendar_known_too_early_is_caught_by_the_dates_alone() {
    let moments = Rule::LastDays.moments(&prices(1500));
    assert!(moments.len() > 40);
    assert_eq!(caught_by(Rule::LastDays), [false, true]);
    assert_eq!(caught_by(Rule::NoHoliday), [false, true]);
}

#[test]
fn the_other_future_has_the_same_past() {
    let world = prices(300);
    let cut = 60 * DAY;
    for change in [Change::Values, Change::Dates] {
        let other = world.with_future(cut, change, &mut Seeded::new(5));
        assert_eq!(other.0.at(cut), world.0.at(cut));
        let later = |w: &Prices| w.0.finished()[60..].to_vec();
        assert_ne!(later(&other), later(&world));
        if change == Change::Dates {
            let share = later(&other).len() as f64 / 240.0;
            assert!(
                (0.55..0.78).contains(&share),
                "a third of the days should be gone, {share} are left"
            );
        } else {
            assert_eq!(later(&other).len(), 240);
        }
    }
}

// ── the clock ──

#[test]
fn a_view_holds_what_was_known() {
    let row = |known, c| Price { known, c };
    let s = Series::new(Market::Stocks, vec![row(5, 2.0), row(1, 1.0), row(9, 9.0)]);
    assert_eq!(s.at(4), [row(1, 1.0)]);
    assert_eq!(s.at(5).last(), Some(&row(5, 2.0)));
    assert!(s.at(0).is_empty());
    assert_eq!(s.tail(5, 2).unwrap().len(), 2);
    assert!(s.tail(5, 3).is_none());
}

#[test]
fn the_sealed_period_stops_the_program() {
    let seal = Market::Stocks.sealed_from();
    let row = |known| Price { known, c: 1.0 };
    let s = Series::new(Market::Stocks, vec![row(seal - 1)]);
    assert_eq!(s.at(seal - 1).len(), 1);
    std::panic::catch_unwind(|| s.at(seal).len()).unwrap_err();
    std::panic::catch_unwind(|| Series::new(Market::Stocks, vec![row(seal)])).unwrap_err();
    Series::new(Market::Crypto, vec![row(seal)]);
}

// ── pure noise ──

#[test]
fn noise_passes_one_look_in_twenty_and_never_all_three() {
    let mut rand = Seeded::new(11);
    const THEORIES: usize = 400;
    let (mut first, mut all) = (0, 0);
    for k in 0..THEORIES {
        let r = noise(&mut rand, 700, 0.01);
        let look = 1 + k % 20;
        let side = |i: usize| if jsnum::sum(&r[i - look..i]) < 0.0 { -1.0 } else { 1.0 };
        let bets: Vec<Bet> = (look..r.len() - 1).map(|i| bet(i as i64, side(i), r[i], 0.0)).collect();
        let (find, confirm) = bets.split_at(400 - look);
        let v = verdict(
            find,
            Some(confirm),
            &Terms {
                resamples: 400,
                ..Terms::new(20, 1, 10, false)
            },
        );
        first += usize::from(v.find.pass);
        all += usize::from(v.pass);
    }
    let rate = first as f64 / THEORIES as f64;
    assert!(
        (0.02..0.085).contains(&rate),
        "false alarms in the first period: {rate}"
    );
    assert!(all <= 2, "{all} theories made of noise cleared everything");
}

#[test]
fn few_dates_raise_no_more_false_alarms() {
    let mut rand = Seeded::new(21);
    let how = How {
        resamples: 800,
        ..How::default()
    };
    let hits = (0..600)
        .filter(|_| mean_test(&noise(&mut rand, 60, 0.01), &how).p <= 0.05)
        .count();
    assert!((12..48).contains(&hits), "{hits} of 600");
}

// ── planted signal ──

#[test]
fn a_planted_signal_is_found_at_its_size() {
    let mut rand = Seeded::new(31);
    let r = noise(&mut rand, 3000, 0.01);
    let mut plant = |(t, r): (i64, f64)| {
        let side = if rand.draw() < 0.5 { -1.0 } else { 1.0 };
        bet(t, side, r + side * 0.003, 0.001)
    };
    let bets: Vec<Bet> = (0..).zip(r).map(&mut plant).collect();
    let v = verdict(&bets[..1800], Some(&bets[1800..]), &Terms::new(10, 2, 5, false));
    assert!(v.pass);
    let pooled = v.pooled.unwrap();
    assert!(
        (pooled.gross.mean - 0.003).abs() < 2.5 * pooled.gross.se,
        "{:?}",
        pooled.gross
    );
    assert!((pooled.gross.mean - pooled.net.mean - 0.001).abs() < 1e-12);
}

// ── the judge and the account in small ──

#[test]
fn names_on_one_date_count_once_and_a_loser_never_passes() {
    let rows = by_date(&[
        bet(1, 1.0, 0.02, 0.001),
        bet(1, -1.0, 0.04, 0.001),
        bet(2, 0.0, 1.0, 0.0),
    ]);
    assert_eq!(rows.len(), 1);
    assert!((rows[0].gross + 0.01).abs() < 1e-12 && (rows[0].net + 0.011).abs() < 1e-12);
    std::panic::catch_unwind(|| by_date(&[bet(1, f64::NAN, 0.0, 0.0)])).unwrap_err();
    let losers: Vec<Bet> = (0..200)
        .map(|t| bet(t, 1.0, -0.01 + (t % 3) as f64 * 0.001, 0.0))
        .collect();
    assert!(!verdict(&losers, None, &Terms::new(1, 1, 1, true)).find.pass);
}

#[test]
fn holds_that_overlap_become_one_date() {
    let hold = |t, start, end| Bet {
        start,
        end,
        ..bet(t, 1.0, 0.0, 0.0)
    };
    let merged = merge_overlaps(vec![hold(1, 1, 5), hold(3, 3, 8), hold(7, 8, 9), hold(8, 9, 10)]);
    assert_eq!(merged.iter().map(|b| b.t).collect::<Vec<_>>(), [1, 1, 7, 8]);
}

#[test]
fn resamples_that_miss_the_only_bad_day_count_as_extreme() {
    let x = [vec![0.01; 19], vec![-0.18]].concat();
    assert!(
        mean_test(
            &x,
            &How {
                resamples: 4000,
                ..How::default()
            }
        )
        .p > 0.3
    );
}

fn order(key: &str, placed: f64, released: f64, ret: f64, rank: f64) -> Order {
    Order {
        key: key.into(),
        placed,
        released,
        filled: true,
        ret,
        notional: None,
        rank,
    }
}

#[test]
fn a_resting_order_holds_its_slot() {
    let rules = Rules {
        start: 50.0,
        slots: 5,
        notional: 30.0,
        margin: 10.0,
        one_per_key: true,
    };
    let never = Order {
        filled: false,
        ..order("BTC", 0.0, 6.0, 0.0, 0.0)
    };
    let a = run_account(
        &[
            never,
            order("BTC", 3.0, 9.0, 0.1, 0.0),
            order("BTC", 6.0, 8.0, 0.1, 0.0),
        ],
        &rules,
    )
    .unwrap();
    assert_eq!((a.unfilled, a.busy, a.taken, a.end), (1, 1, 1, 53.0));
}

#[test]
fn slots_margin_and_arrival() {
    let rules = Rules {
        start: 20.0,
        slots: 2,
        notional: 30.0,
        margin: 10.0,
        one_per_key: false,
    };
    let run = |orders: &[Order]| run_account(orders, &rules);
    let full = run(&[
        order("a", 0.0, 5.0, 0.0, 1.0),
        order("b", 0.0, 5.0, 0.0, 3.0),
        order("c", 0.0, 5.0, 0.0, 2.0),
    ])
    .unwrap();
    assert_eq!((full.trades, full.no_slot), (vec![1, 2], 1));
    let poor = run(&[
        order("a", 0.0, 1.0, -0.5, 0.0),
        order("b", 2.0, 9.0, 0.0, 0.0),
        order("c", 3.0, 9.0, 0.0, 0.0),
    ])
    .unwrap();
    assert_eq!((poor.taken, poor.no_margin), (1, 2)); // $5 left
    let freed = run(&[
        order("a", 0.0, 5.0, 0.0, 0.0),
        order("b", 0.0, 5.0, 0.0, 0.0),
        order("c", 5.0, 6.0, 0.0, 0.0),
    ])
    .unwrap();
    assert_eq!(freed.taken, 3);
    assert!(run(&[order("a", 5.0, 1.0, 0.0, 0.0)]).is_err());
}

/// JavaScript takes -0 and 0 for the same moment, so the rank decides.
#[test]
fn a_negative_zero_is_no_earlier_moment() {
    let rules = Rules {
        start: 50.0,
        slots: 1,
        notional: 10.0,
        margin: 0.0,
        one_per_key: false,
    };
    let a = run_account(
        &[order("a", -0.0, 1.0, -0.1, 0.0), order("b", 0.0, 1.0, 0.1, 1.0)],
        &rules,
    )
    .unwrap();
    assert_eq!((a.trades, a.end), (vec![1], 51.0));
}

#[test]
fn funding_is_charged_once_per_settlement() {
    let rows = [(8, 0.001), (16, 0.002), (24, -0.001)];
    assert_eq!(funding_paid(&rows, 1.0, 8, 16), 0.002);
    assert_eq!(funding_paid(&rows, -1.0, 0, 8), -0.001);
    assert_eq!(funding_paid(&rows, 1.0, 16, 16), 0.0);
}

// ── dates ──

#[test]
fn dates_are_the_calendars() {
    assert_eq!(Day::of(1970, 1, 1).start(), 0);
    assert_eq!(Day::of(2025, 1, 1).start(), 1_735_689_600_000); // Date.UTC(2025, 0, 1)
    assert_eq!("2024-02-29".parse::<Day>().unwrap().plus(1).to_string(), "2024-03-01");
    assert!("2023-02-29".parse::<Day>().is_err());
    assert!("2023-2-9".parse::<Day>().is_err());
    let (mut day, end) = (Day::of(1899, 12, 31), Day::of(2101, 1, 1));
    while day < end {
        let (y, m, d) = day.parts();
        assert_eq!(Day::of(y, m, d), day);
        assert_eq!(day.month(), Day::of(y, m, 1));
        day = day.plus(1);
    }
    assert_eq!(Day::of(2024, 12, 6).next_weekday(), Day::of(2024, 12, 9)); // Friday to Monday
}
