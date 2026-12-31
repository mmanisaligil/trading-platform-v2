use map_core::{Answer, Future, Register, Study, answer, study::leaks};

use super::*;
use crate::{
    made_up_market::{Plan, company, has_results},
    market::{Filing, MINUTE, SECTORS},
};

fn question() -> map_core::Question {
    let text = include_str!("../../../../docs/research/map/register/E07.json");
    Register::parse(text).unwrap().question("E07").unwrap().clone()
}

fn asked(plan: Plan) -> (Answer, Vec<Event>) {
    let (events, _) = events(&plan.market());
    (
        answer(&map_core::study::points(&trades(&events)), &question()).unwrap(),
        events,
    )
}

/// The average size of the first half hour's own move after results, in bp.
fn usual(events: &[Event]) -> f64 {
    events.iter().map(|e| 1e4 * e.half.rest.abs()).sum::<f64>() / events.len() as f64
}

#[test]
fn a_rest_that_goes_on_after_results_is_found_with_its_size() {
    let plan = Plan {
        after_results: 0.3,
        ..Plan::default()
    };
    let (found, events) = asked(plan);
    let planted = 0.3 * usual(&events);
    assert!(found.p < 1e-4, "{found:?}");
    assert!(
        (found.mean / planted - 1.0).abs() < 0.2,
        "{} instead of {planted}",
        found.mean
    );
    assert!((alone(&events) / planted - 1.0).abs() < 0.2);
}

#[test]
fn a_rest_that_comes_back_is_found_with_its_sign() {
    let plan = Plan {
        after_results: -0.3,
        ..Plan::default()
    };
    let (found, events) = asked(plan);
    assert!(found.mean < -0.24 * usual(&events) && found.p > 0.99, "{found:?}");
}

#[test]
fn without_an_effect_nothing_is_found() {
    for seed in [2, 3] {
        let (found, _) = asked(Plan {
            seed,
            ..Plan::default()
        });
        assert!(found.p > 0.01 && found.mean.abs() < 3.0 * found.error, "{found:?}");
    }
}

/// What every half hour does isn't an effect of results, and the equals take it off.
#[test]
fn what_all_mornings_share_is_no_finding() {
    let plan = Plan {
        after_results: 0.3,
        otherwise: 0.3,
        ..Plan::default()
    };
    let (found, events) = asked(plan);
    assert!(alone(&events) > 0.24 * usual(&events));
    assert!(found.p > 0.01 && found.mean.abs() < 0.03 * usual(&events), "{found:?}");
}

#[test]
fn events_are_sessions_after_results_and_each_company_counts_once() {
    let market = Plan::default().market();
    let (events, _) = events(&market);
    assert!(events.len() > 2000, "{}", events.len());
    let mut seen = BTreeSet::new();
    for e in &events {
        assert!(has_results(e.half.company, e.session) && e.half.company > 0);
        assert!(seen.insert((e.session, e.half.company)));
        assert_ne!(e.half.stock, 1, "the smaller share class");
        let s = &market.sessions[e.session];
        assert_eq!(e.t, s.open + 30 * MINUTE);
        assert!(
            e.entered >= e.t && e.entered < e.end && e.end == s.close,
            "entry before the decision"
        );
    }
}

#[test]
fn equals_are_earlier_near_and_without_results() {
    let market = Plan::default().market();
    let (events, _) = events(&market);
    let mut uses: BTreeMap<(usize, u32), usize> = BTreeMap::new();
    for e in &events {
        assert_eq!(e.equals.len(), EQUALS);
        for q in &e.equals {
            assert!(market.sessions[q.session].close < e.t && q.session + 2 <= e.session);
            let c = company(q.stock as usize);
            assert!(c > 0, "nobody knows whether this one had results");
            assert!((q.session - 1..=q.session + 1).all(|s| !has_results(c, s)));
            let size = NEAR_IN_SIZE.0.max(NEAR_IN_SIZE.1 * e.half.units.abs());
            assert!(q.off[0].abs() <= size && q.off[1].abs() <= NEAR && q.off[2].abs() <= NEAR);
            *uses.entry((q.session, q.stock)).or_default() += 1;
        }
    }
    assert!(uses.values().all(|&n| n <= MOST_USES));
}

#[test]
fn without_a_price_at_the_entry_there_is_no_event() {
    let mut market = Plan::default().market();
    let before = events(&market).0;
    let gone = &before[before.len() / 2];
    let (session, stock) = (gone.session, gone.half.stock);
    let listed = (market.lists[session].iter_mut()).find(|l| l.stock == stock).unwrap();
    listed.entry = f64::NAN;
    assert!(
        listed.ten.is_finite(),
        "the price before the decision is still there, and doesn't take its place"
    );
    let after = events(&market).0;
    assert!(!after.iter().any(|e| (e.session, e.half.stock) == (session, stock)));
    assert!(after.iter().all(|e| e.better().is_finite()));
}

/// The judge's leak check doesn't cover the equals of events, so this one does.
#[test]
fn another_future_changes_neither_events_nor_their_equals() {
    let market = Plan::default().market();
    let (before, _) = events(&market);
    for (k, gone) in [(200, false), (1200, true), (2000, false)] {
        let cut = before[k].t;
        let (then, _) = events(&market.after(Some(&Future::new(cut, gone, 7))));
        let until = |all: &[Event]| -> Vec<(i64, u32, Vec<Equal>)> {
            // With nothing after the cut, its own session has no close and so no outcome.
            (all.iter().filter(|e| e.t < cut))
                .map(|e| (e.t, e.half.stock, e.equals.clone()))
                .collect()
        };
        assert_eq!(until(&before), until(&then), "cut at {cut}, gone: {gone}");
        assert!(until(&before).len() > 100);
        let own = |all: &[Event]| {
            all.iter()
                .filter(|e| e.t == cut)
                .map(|e| e.equals.clone())
                .collect::<Vec<_>>()
        };
        if !gone {
            assert_eq!(own(&before), own(&then), "the equals of the event at the cut");
        }
        assert!(
            before.iter().map(Event::better).ne(then.iter().map(Event::better)),
            "nothing changed at all"
        );
    }
}

struct Shifted(Market, usize);

impl Study for Shifted {
    fn id(&self) -> &str {
        "E07"
    }

    fn work(&self, future: Option<&Future>) -> Result<map_core::Work, String> {
        Ok(map_core::Work::Trades(trades(
            &shifted(&self.0.after(future), self.1).0,
        )))
    }

    fn data(&self) -> String {
        "made up".into()
    }
}

#[test]
fn the_leak_check_is_silent_and_notices_filings_seen_a_session_early() {
    for (ahead, leaking) in [(0, false), (1, true)] {
        let study = Shifted(Plan::default().market(), ahead);
        let work = study.work(None).unwrap();
        let found = leaks(&study, &work).unwrap();
        assert_eq!(!found.is_empty(), leaking, "{ahead}: {found:?}");
    }
}

#[test]
fn a_filing_belongs_to_the_first_session_that_opens_after_it() {
    let mut market = Plan {
        stocks: 3,
        ..Plan::default()
    }
    .market();
    let (day, before) = (market.sessions[100].clone(), market.sessions[99].clone());
    for (accepted, session) in [
        (day.open - 1, 100),
        (day.open, 101), // at the bell it is too late for that opening
        (day.open + 10 * MINUTE, 101),
        (day.close - MINUTE, 101),
        (day.close + MINUTE, 101),
        (before.close + MINUTE, 100),
    ] {
        market.filings = vec![Filing { company: 1, accepted }];
        let results = Results::new(&market, 0);
        let on: Vec<usize> = (0..market.sessions.len())
            .filter(|&i| results.events[i].contains(&1))
            .collect();
        assert_eq!(on, [session], "accepted {} ms after the opening", accepted - day.open);
    }
}

#[test]
fn a_filing_within_30_days_of_another_is_no_event_but_no_equal_either() {
    let mut market = Plan {
        stocks: 3,
        ..Plan::default()
    }
    .market();
    let at = |i: usize| market.sessions[i].open - MINUTE;
    // The third comes 28 days after the second, which was dropped itself.
    let filings: Vec<Filing> = [100, 110, 130, 160]
        .map(|i| Filing {
            company: 1,
            accepted: at(i),
        })
        .to_vec();
    market.filings = filings;
    let results = Results::new(&market, 0);
    let on = |of: &[BTreeSet<u32>]| (0..of.len()).filter(|&i| of[i].contains(&1)).collect::<Vec<_>>();
    assert_eq!(on(&results.events), [100, 160]);
    assert_eq!(on(&results.any), [100, 110, 130, 160]);
    assert!(results.near(109, (1, 0)) && results.near(111, (0, 1)) && !results.near(112, (1, 0)));
}

/// The fit finds the market's, the sector's and the size's part again, so what is left is the stock's own.
#[test]
fn the_rest_is_the_move_without_market_sector_and_size() {
    let mut rng = map_core::numbers::Rng::new(5);
    let part = |k: &Known| 0.01 * k.share - 0.002 * k.size + [0.003, -0.004][k.sector];
    let rows: Vec<(Known, f64)> = (0..200)
        .map(|i| {
            let k = Known {
                share: 1.0 + 0.3 * rng.normal(),
                size: 18.0 + rng.normal(),
                sector: i % 2,
                volatility: 0.0,
            };
            (k, part(&k))
        })
        .collect();
    let centre = (1.0, 18.0);
    let fit = Fit::new(&rows, 2, centre);
    for (k, y) in &rows {
        assert!((Fit::of(k, &fit.0, centre) - y).abs() < 1e-9);
    }
}

#[test]
fn each_stock_goes_to_the_sector_it_moves_with() {
    let market = Plan {
        stocks: 66,
        ..Plan::default()
    }
    .market();
    let known = known(&market);
    let last = known.last().unwrap();
    let right = (0..66)
        .filter(|&n| last[n].unwrap().sector == n % SECTORS.len())
        .count();
    assert!(right >= 60, "{right} of 66");
    for (n, k) in last.iter().enumerate() {
        let share = 0.6 + 0.8 * (n % 7) as f64 / 6.0;
        assert!((k.unwrap().share - share).abs() < 0.6, "stock {n}");
    }
}

/// Behind a gap in its prices there may be another company.
#[test]
fn nothing_is_learned_from_before_a_gap() {
    let mut market = Plan {
        stocks: 40,
        ..Plan::default()
    }
    .market();
    market.stocks[5].close[1000] = f64::NAN;
    // The list of the busiest wants 60 full sessions, so the stock isn't on it for as long.
    for list in &mut market.lists[1000..=1060] {
        list.retain(|l| l.stock != 5);
    }
    let place = |i: usize| market.lists[i].iter().position(|l| l.stock == 5);
    let places: Vec<Option<usize>> = (0..market.lists.len()).map(place).collect();
    for (i, x) in market.stocks[5].close[..1000].iter_mut().enumerate() {
        *x = 1.0 + (i % 2) as f64;
    }
    let before = known(&market);
    market.stocks[5].close[..1000].fill(3.0);
    let after = known(&market);
    let facts = |all: &[Vec<Option<Known>>], i: usize| {
        let known = all[i][places[i].unwrap()];
        known.map(|k| (k.sector, k.share.to_bits(), k.volatility.to_bits()))
    };
    assert!((1061..1500).all(|i| facts(&before, i).is_some() && facts(&before, i) == facts(&after, i)));
}

#[test]
fn the_table_counts_every_event_once_by_volume_and_by_spread() {
    let market = Plan {
        after_results: 0.3,
        ..Plan::default()
    }
    .market();
    let text = table(&market);
    let counts: Vec<usize> = (text.lines().filter(|l| l.starts_with("| ")).skip(1))
        .map(|l| l.split('|').nth(2).unwrap().trim().parse().unwrap())
        .collect();
    assert_eq!(counts.len(), 7, "{text}");
    assert_eq!(counts[1..4].iter().sum::<usize>(), counts[0]);
    assert_eq!(counts[4..].iter().sum::<usize>(), counts[0]);
    let better: f64 = text
        .lines()
        .find(|l| l.starts_with("| All"))
        .unwrap()
        .split('|')
        .nth(5)
        .unwrap()
        .trim()
        .parse()
        .unwrap();
    assert!(better > 15.0, "{text}");
}

#[test]
fn the_spread_is_estimated_from_daily_prices() {
    let mut market = Plan {
        stocks: 1,
        ..Plan::default()
    }
    .market();
    // The price stands still at 100 and the close is at the bid or the ask, 20 bp away from it.
    let stock = &mut market.stocks[0];
    for i in 0..stock.close.len() {
        stock.close[i] = 100.0 * if i % 2 == 0 { 1.002 } else { 0.998 };
        (stock.high[i], stock.low[i]) = (100.2, 99.8);
    }
    assert!(
        (spread(&market, 200, 0) - 20.0).abs() < 0.1,
        "{}",
        spread(&market, 200, 0)
    );
}
