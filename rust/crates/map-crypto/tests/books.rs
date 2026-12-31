//! C13 and C14 on made-up free days whose answer is known.

mod common;

use std::sync::Arc;

use common::{earns, found_leaks, judge, question, slope, with_folds};
use lab_core::day::{DAY, Day};
use map_core::{Fold, Question, Study, Work, numbers::Rng};
use map_crypto::{
    books::{Asked, Books, Cell, CoinDay, Source, Trick, World, flow_facts, imbalance, reduce},
    near::{MINUTE, Minutes, SECOND},
};
use store::map::{BookRow, Candle, Flow};

const PART: &str = include_str!("../../../../docs/research/map/register/C-books.json");
const FROM: Day = Day::of(2020, 6, 1);
/// Every second day is free: 60 to learn from, 80 to score.
const LONG: i64 = 280;
/// Scatter of a minute, bp.
const NOISE: f64 = 10.0;

struct Made(Arc<World>);

impl Source for Made {
    fn world(&self) -> Result<Arc<World>, String> {
        Ok(self.0.clone())
    }
}

fn asked(id: &str) -> Question {
    let border = FROM.plus(120).start();
    let folds = vec![Fold {
        learn: (FROM.start(), border),
        score: (border, FROM.start() + LONG * DAY),
    }];
    with_folds(question(PART, id), folds, 24)
}

fn cell(added: f64, back: f64, traded: f64, size: f64) -> Cell {
    let (bought, sold) = (500.0 + 50.0 * traded, 500.0 - 50.0 * traded);
    Cell {
        bids_added: 1000.0 + 100.0 * added,
        asks_added: 1000.0 - 100.0 * added,
        asks_taken: bought + 400.0 + 40.0 * back,
        bids_taken: sold + 400.0 - 40.0 * back,
        bought,
        sold,
        bids: 100.0 + 10.0 * size,
        asks: 100.0 - 10.0 * size,
        in_time: true,
    }
}

/// Prices walk at random, and in the minute after a signal of one scatter they move `effects` bp more: orders added, taken back, trades,
/// sizes. The stream gets coarser from day to day, which must not matter.
fn world(effects: [f64; 4]) -> Arc<dyn Source> {
    let before = 31;
    let minutes = ((before + LONG) * 1440) as usize;
    let mut coins = Vec::new();
    for coin in 0..2u64 {
        let mut rng = Rng::new(7 + coin);
        let mut now: f64 = 9.0;
        let mut closes = Vec::with_capacity(minutes);
        let mut days = Vec::new();
        let mut signal = [0.0; 4];
        for m in 0..minutes {
            let (day, minute) = (m / 1440, m % 1440);
            let free = day as i64 >= before && (day as i64 - before) % 2 == 0;
            let known: f64 = signal.iter().zip(effects).map(|(z, e)| z * e).sum();
            let moved = (known + NOISE * rng.normal()) / 10_000.0;
            signal = [0.0; 4];
            if free {
                if minute == 0 {
                    days.push(CoinDay {
                        cells: Vec::with_capacity(1440),
                        opens: Vec::with_capacity(86_400),
                    });
                }
                let today = days.last_mut().unwrap();
                today
                    .opens
                    .extend((0..60).map(|s| (now + moved * f64::from(s) / 60.0).exp() as f32));
                signal = std::array::from_fn(|_| rng.normal());
                let coarser = 1.0 / (1.0 + day as f64 / 50.0);
                let c = cell(signal[0], signal[1], signal[2], signal[3]);
                today.cells.push(Cell {
                    bids_added: c.bids_added * coarser,
                    asks_added: c.asks_added * coarser,
                    ..c
                });
            }
            now += moved;
            closes.push(now.exp() as f32);
        }
        let all = Minutes {
            from: FROM.start() - before * DAY,
            open: closes.clone(),
            dollars: closes
                .iter()
                .map(|_| (1e6 * (0.3 * rng.normal()).exp()) as f32)
                .collect(),
            close: closes,
        };
        coins.push((days, all));
    }
    let (ether_days, ether) = coins.pop().unwrap();
    let (bitcoin_days, bitcoin) = coins.pop().unwrap();
    let days = (bitcoin_days.into_iter().zip(ether_days).enumerate())
        .map(|(i, (b, e))| (FROM.plus(2 * i as i32), [b, e]))
        .collect();
    Arc::new(Made(Arc::new(World {
        days,
        minutes: [bitcoin, ether],
        words: "made up".into(),
    })))
}

#[test]
fn each_flow_is_found_with_its_sign_and_size() {
    let source = world([3.0, 0.0, -2.0, 0.0]);
    let study = Books::new(Asked::Flow, source.clone());
    let work = study.work(None).unwrap();
    // One scatter of the signal is 0.1 of the usual amount in each of the three facts.
    for (fact, effect) in [3.0, 0.0, -2.0].into_iter().enumerate() {
        let found = slope(&work, fact) * 0.1;
        assert!(
            (found - effect).abs() < 0.15,
            "fact {fact}: {found} instead of {effect}"
        );
    }
    let judged = judge(&study, &asked("C13"));
    assert!(judged.answer.p < 0.001, "{:?}", judged.answer);
    // The average of two coins' gains. Both signals together have a scatter of the root of 9 + 4.
    let expected = earns(13f64.sqrt());
    let ratio = judged.answer.mean / expected;
    assert!(
        (0.8..1.2).contains(&ratio),
        "{} instead of {expected}",
        judged.answer.mean
    );
    // The plain imbalance has nothing to do with it.
    let other = judge(&Books::new(Asked::Imbalance, source), &asked("C14"));
    assert!(other.answer.p > 0.01, "{:?}", other.answer.p);
}

#[test]
fn orders_taken_back_push_the_price_away_from_them() {
    let work = Books::new(Asked::Flow, world([0.0, 2.0, 0.0, 0.0])).work(None).unwrap();
    assert!((slope(&work, 1) * 0.1 - 2.0).abs() < 0.15);
}

#[test]
fn the_plain_imbalance_is_found() {
    let source = world([0.0, 0.0, 0.0, 2.0]);
    let judged = judge(&Books::new(Asked::Imbalance, source.clone()), &asked("C14"));
    assert!(judged.answer.p < 0.001);
    assert_eq!(judged.compared.unwrap().direction, Some(1));
    let ratio = judged.answer.mean / earns(2.0);
    assert!((0.8..1.2).contains(&ratio), "{ratio}");
    let other = judge(&Books::new(Asked::Flow, source), &asked("C13"));
    assert!(other.answer.p > 0.01, "{}", other.answer.p);
}

#[test]
fn nothing_is_found_where_nothing_is_and_no_leak() {
    let source = world([0.0; 4]);
    for (which, id) in [(Asked::Flow, "C13"), (Asked::Imbalance, "C14")] {
        let mut study = Books::new(which, source.clone());
        let q = asked(id);
        let judged = judge(&study, &q);
        assert!(judged.answer.p > 0.01, "{id}: {}", judged.answer.p);
        assert_eq!(judged.answer.days, 80);
        assert_eq!(found_leaks(&study, &q), Vec::<String>::new());
        study.trick = Trick::NextMinute;
        assert!(found_leaks(&study, &q).iter().any(|l| l.contains("a fact")), "{id}");
    }
}

/// The free days as the calendar has them. The judge wants 60 learning days: see C-books-data.md.
#[test]
fn the_real_calendar_has_enough_days_to_score_and_few_to_learn_from() {
    let q = question(PART, "C13");
    let mut days = vec![Day::of(2020, 2, 1)];
    while days.len() < 47 {
        days.push(days[days.len() - 1].plus(31).month());
    }
    let inside = |(from, to): (i64, i64)| days.iter().filter(|d| from <= d.start() && d.start() < to).count();
    let counts: Vec<_> = q.folds.iter().map(|f| (inside(f.learn), inside(f.score))).collect();
    assert_eq!(counts, [(11, 12), (23, 12), (35, 12)]);
    assert_eq!((q.least, q.least_days), (24, 24));
}

fn row(t: i64, late: i64, five: [f32; 4], sizes: (f32, f32)) -> BookRow {
    let [bids_added, bids_taken, asks_added, asks_taken] = five;
    let flow = Flow {
        bids_added,
        bids_taken,
        asks_added,
        asks_taken,
    };
    BookRow {
        t,
        known: t + 100 + late,
        asks: [(101.0, sizes.1); 5],
        bids: [(100.0, sizes.0); 5],
        best: flow,
        five: flow,
        changes: 1.0,
    }
}

/// One change at the beginning of every second, and trades of 3 coins bought and 1 sold in every second.
fn a_day() -> (Vec<BookRow>, Vec<Candle>) {
    let book = (0..86_400)
        .map(|s| row(FROM.start() + s * SECOND, 20, [5.0, 3.0, 4.0, 6.0], (2.0, 1.0)))
        .collect();
    let candle = Candle {
        open: 100.0,
        high: 100.0,
        low: 100.0,
        close: 100.0,
        dollars: 400.0,
        trades: 2.0,
        dollars_bought: 300.0,
        coins: 4.0,
        coins_bought: 3.0,
    };
    (book, vec![candle; 86_400])
}

#[test]
fn a_minute_holds_what_became_known_in_it() {
    let start = FROM.start();
    let (mut book, trades) = a_day();
    let day = reduce(start, &book, &trades);
    let c = day.cells[600];
    assert_eq!(
        (c.bids_added, c.asks_taken, c.bought, c.sold),
        (300.0, 360.0, 180.0, 60.0)
    );
    assert_eq!((c.bids, c.asks, c.in_time), (10.0, 5.0, true));
    // Added: (5-4)/(5+4). Taken back: asks 6-3, bids 3-1, so (3-2)/(3+2). Trades: (3-1)/4.
    let facts = flow_facts(&day.cells)[600];
    for (fact, by_hand) in facts.into_iter().zip([1.0 / 9.0, 0.2, 0.5]) {
        assert!((fact - by_hand).abs() < 1e-9, "{facts:?}");
    }
    assert!((imbalance(&c) - 1.0 / 3.0).abs() < 1e-9);

    // The message of 10:00:59 arrives at 10:01:29: it is in the minute after, and that one is late.
    let place = 600 * 60 + 59;
    book[place] = row(book[place].t, 30 * SECOND, [50.0, 3.0, 4.0, 6.0], (2.0, 1.0));
    let day = reduce(start, &book, &trades);
    assert_eq!((day.cells[600].bids_added, day.cells[601].bids_added), (295.0, 350.0));
    assert!(day.cells[600].in_time && !day.cells[601].in_time && day.cells[602].in_time);
    assert!(flow_facts(&day.cells)[601][0].is_nan() && imbalance(&day.cells[601]).is_nan());
    // Its book is older than the ones that were there.
    assert_eq!(day.cells[601].bids, 10.0);

    // Known at the full minute belongs to the minute that ends there, a millisecond later doesn't.
    let last = book[60 * 60 - 1].t;
    for (late, first, second) in [(900, 300.0, 300.0), (901, 295.0, 305.0)] {
        let (mut book, _) = a_day();
        book[60 * 60 - 1] = row(last, late, [5.0, 3.0, 4.0, 6.0], (2.0, 1.0));
        let day = reduce(start, &book, &trades);
        assert_eq!((day.cells[59].bids_added, day.cells[60].bids_added), (first, second));
    }
}

#[test]
fn an_old_book_and_a_silence_are_not_known() {
    let start = FROM.start();
    let (book, trades) = a_day();
    // Nothing from 12:00:30 to 12:10, and the first change after it can't say what was added.
    let quiet: Vec<BookRow> = (book.into_iter().enumerate())
        .filter(|(s, _)| !(12 * 3600 + 30..12 * 3600 + 600).contains(s))
        .map(|(s, r)| match s {
            43_800 => row(r.t, 20, [f32::NAN; 4], (2.0, 1.0)),
            _ => r,
        })
        .collect();
    let day = reduce(start, &quiet, &trades);
    let facts = flow_facts(&day.cells);
    assert!(facts[720..=730].iter().all(|f| f[0].is_nan()));
    assert!(imbalance(&day.cells[725]).is_nan());
    assert!(!facts[719][0].is_nan() && !facts[731][0].is_nan() && !imbalance(&day.cells[730]).is_nan());
}

/// The leak check sees finished minutes only. So here the raw messages after a moment change.
#[test]
fn minutes_do_not_know_later_messages() {
    let start = FROM.start();
    let mut rng = Rng::new(3);
    let (mut book, mut trades) = a_day();
    for r in &mut book {
        let late = if rng.draw() < 0.01 {
            40_000.0 * rng.draw()
        } else {
            200.0 * rng.draw()
        };
        *r = row(r.t, late as i64, [5.0, 3.0, 4.0, 6.0], (2.0, 1.0));
    }
    let was = reduce(start, &book, &trades);
    let cut = start + 700 * MINUTE;
    for r in book.iter_mut().filter(|r| r.known > cut) {
        *r = BookRow {
            known: r.known,
            ..row(r.t, 0, [9.0, 9.0, 1.0, 1.0], (7.0, 1.0))
        };
    }
    for second in &mut trades[700 * 60..] {
        second.coins = 50.0;
    }
    let is = reduce(start, &book, &trades);
    assert_eq!(was.cells[..700], is.cells[..700]);
    assert_ne!(was.cells[700], is.cells[700]);
}

#[test]
fn entry_is_the_first_trade_after_the_decision_and_never_an_old_price() {
    let q = asked("C14");
    let (book, trades) = a_day();
    let at = 600 * 60;
    let outcome = |change: &dyn Fn(&mut Vec<f32>)| {
        let mut day = reduce(FROM.start(), &book, &trades);
        change(&mut day.opens);
        let minutes = Minutes {
            from: FROM.start() - 31 * DAY,
            open: vec![100.0; 32 * 1440],
            close: vec![100.0; 32 * 1440],
            dollars: vec![1.0; 32 * 1440],
        };
        let world = World {
            days: vec![(FROM, [day.clone(), day])],
            minutes: [minutes.clone(), minutes],
            words: String::new(),
        };
        let study = Books::new(Asked::Imbalance, Arc::new(Made(Arc::new(world))));
        let work = study.work(None).unwrap();
        map_core::study::fits(&study, &q, &work).unwrap();
        let Work::Rows(rows) = work else { panic!() };
        let view = rows.view();
        assert_eq!(view.len(), 2 * 1378);
        let t = FROM.start() + 600 * MINUTE;
        let r = view.iter().find(|r| r.t == t && r.key == 0).unwrap();
        (r.end - t, r.y)
    };
    assert_eq!(outcome(&|_| {}), (61 * SECOND, 0.0));
    // A price right before the decision doesn't count, the one at it does.
    assert_eq!(outcome(&|o| o[at - 1] = 50.0), (61 * SECOND, 0.0));
    assert_eq!(outcome(&|o| o[at] = 50.0).1, 10_000.0);
    // Without trades for ten seconds it is bought ten seconds later, for a full minute from there.
    let quiet = |o: &mut Vec<f32>| {
        o[at..at + 10].fill(f32::NAN);
        o[at + 70] = 101.0;
    };
    let (end, gain) = outcome(&quiet);
    assert_eq!(end, 71 * SECOND);
    assert!((gain - 100.0).abs() < 0.01, "{gain}");
    // Nothing in the whole minute: no trade.
    assert!(outcome(&|o| o[at..at + 60].fill(f32::NAN)).1.is_nan());
}
