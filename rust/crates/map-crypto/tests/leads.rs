//! Study A on made-up markets whose truth is known. No market data is read here.

use std::{
    collections::HashMap,
    sync::{Arc, Mutex, MutexGuard, PoisonError},
};

use facts::{
    Table,
    inputs::{Hourly, Inputs, RawCoin},
};
use lab_core::day::{DAY, Day, HOUR};
use map_core::{
    Answer, Compared, Description, Question, Register, Rows, Study, Work, answer, compare_fully,
    numbers::Rng,
    study::{fits, leaks},
};
use map_crypto::leads::{
    ASKED, Asked, BASE, Contracts, Later, Leads, Name, Pair, Place, Source, Trick,
    market::{Bounce, FROM, MINUTE, Market, Needs, SECOND, SHUT, breaks},
    measure::{Eye, trade},
};
use outcomes::{Bar, Bars, Missing, Plan, Side};
use rayon::prelude::*;
use store::map::Candle;

/// The made-up data covers these days only. The rest of the four years is lost, as when a download isn't finished.
const BEGINS: i64 = Day::of(2020, 8, 25).start();
const ENDS: i64 = Day::of(2021, 5, 10).start();

const LOST: Candle = Candle {
    open: f32::NAN,
    high: f32::NAN,
    low: f32::NAN,
    close: f32::NAN,
    dollars: f32::NAN,
    trades: f32::NAN,
    dollars_bought: f32::NAN,
    coins: f32::NAN,
    coins_bought: f32::NAN,
};
const QUIET: Candle = Candle {
    dollars: 0.0,
    trades: 0.0,
    dollars_bought: 0.0,
    coins: 0.0,
    coins_bought: 0.0,
    ..LOST
};

fn candle(open: f64, close: f64, half_spread: f64, dollars: f64, rng: &mut Rng) -> Candle {
    let mut print = |price: f64| {
        price
            * if rng.draw() < 0.5 {
                1.0 - half_spread
            } else {
                1.0 + half_spread
            }
    };
    let (o, c) = (print(open), print(close));
    let middle = (open * close).sqrt();
    let coins = dollars / middle;
    Candle {
        open: o as f32,
        high: o.max(c) as f32,
        low: o.min(c) as f32,
        close: c as f32,
        dollars: dollars as f32,
        trades: 4.0,
        dollars_bought: (coins / 2.0 * middle * (1.0 + half_spread)) as f32,
        coins: coins as f32,
        coins_bought: (coins / 2.0) as f32,
    }
}

/// How the markets hang together.
#[derive(Clone, Copy)]
struct Truth {
    /// Seconds or minutes until the follower takes over the leader's move, and which share of it. 0 and 1: one hidden price for both.
    lag: usize,
    share: f64,
    /// Scatter of the follower's own moves, in bp a step. The leader's is 1.
    own: f64,
    /// How often the follower trades.
    trades: f64,
    /// Half of the gap between bid and ask, in bp.
    half_spread: f64,
    seed: u64,
}

const LEAD: Truth = Truth {
    lag: 10,
    share: 0.3,
    own: 1.0,
    trades: 1.0,
    half_spread: 0.0,
    seed: 0,
};
/// Nothing leads. Both show one price, the follower trades in a third of the seconds.
const ONE_PRICE: Truth = Truth {
    lag: 0,
    share: 1.0,
    own: 0.0,
    trades: 0.3,
    half_spread: 1.0,
    seed: 0,
};

struct Made {
    truth: Truth,
    /// Names of the leading markets. All others follow.
    leaders: Vec<Name>,
    contracts: Arc<Contracts>,
    built: Mutex<HashMap<Built, Arc<Market>>>,
}

type Built = (Name, Needs, (i64, i64));

/// Four years of seconds take half a gigabyte a market: one such test at a time.
static LARGE: Mutex<()> = Mutex::new(());

fn alone() -> MutexGuard<'static, ()> {
    LARGE.lock().unwrap_or_else(PoisonError::into_inner)
}

/// The leader's moves in bp, one a step, over the made-up days.
fn leader_moves(step: i64, seed: u64) -> Vec<f32> {
    let steps = ((ENDS - BEGINS) / step) as usize;
    let day = (DAY / step) as usize;
    let one = |d: usize| {
        let mut rng = Rng::new((seed << 32) + 77 + d as u64);
        (0..day).map(move |_| rng.normal() as f32).collect::<Vec<_>>()
    };
    (0..steps / day).into_par_iter().flat_map_iter(one).collect()
}

impl Made {
    fn new(truth: Truth, leaders: &[Name]) -> Self {
        Self {
            truth,
            leaders: leaders.to_vec(),
            contracts: Arc::new(Vec::new()),
            built: Mutex::default(),
        }
    }

    fn step(name: &Name) -> i64 {
        match name.place {
            Place::FuturesSeconds | Place::SpotSeconds => SECOND,
            _ => MINUTE,
        }
    }

    /// Day after day, because all seconds together would fill the memory.
    fn days(&self, name: &Name, mut each: impl FnMut(i64, Vec<Candle>)) {
        let step = Self::step(name);
        let moves = leader_moves(step, self.truth.seed);
        let leads = self.leaders.contains(name);
        let mut rng = Rng::new(name.id() ^ self.truth.seed);
        let Truth {
            lag,
            share,
            own,
            trades,
            half_spread,
            ..
        } = self.truth;
        let mut price: f64 = 100.0;
        let width = (DAY / step) as usize;
        for d in 0..moves.len() / width {
            let mut one = |i: usize| {
                let before = price;
                let moved = if leads {
                    f64::from(moves[i])
                } else {
                    let taken = i.checked_sub(lag).map_or(0.0, |i| f64::from(moves[i]));
                    share * taken + own * rng.normal()
                };
                price *= 1.0 + moved * 1e-4;
                if !leads && rng.draw() >= trades {
                    return QUIET;
                }
                candle(before, price, half_spread * 1e-4, 1000.0 * (1.0 + rng.draw()), &mut rng)
            };
            let rows = (d * width..(d + 1) * width).map(&mut one).collect();
            each(BEGINS + d as i64 * DAY, rows);
        }
    }

    fn build(&self, name: &Name, needs: Needs, (from, to): (i64, i64)) -> Market {
        let step = Self::step(name);
        let mut market = Market::empty(name.id(), step, from, to, needs);
        let sessions = self.sessions().unwrap();
        let closed = |t: i64| name.place == Place::Fund && !sessions.iter().any(|s| s.0 <= t && t < s.1);
        let borders: Vec<i64> = (from + DAY..to).step_by(DAY as usize).collect();
        let mut stretches = market.stretches(&borders);
        let mut bounces = Bounce::default();
        self.days(name, |day, mut rows| {
            let Some(stretch) = usize::try_from((day - from).div_euclid(DAY))
                .ok()
                .and_then(|d| stretches.get_mut(d))
            else {
                return;
            };
            for (i, row) in rows.iter_mut().enumerate() {
                if closed(day + i as i64 * step) {
                    *row = QUIET;
                }
            }
            bounces.add(&stretch.fill(&rows, step));
        });
        drop(stretches);
        market.bounced(2021, &bounces);
        market
    }
}

impl Source for Made {
    fn market(&self, name: &Name, needs: Needs, days: (i64, i64)) -> Result<Arc<Market>, String> {
        let mut built = self.built.lock().unwrap();
        let market = built
            .entry((name.clone(), needs, days))
            .or_insert_with(|| Arc::new(self.build(name, needs, days)));
        Ok(market.clone())
    }

    fn contracts(&self) -> Result<Arc<Contracts>, String> {
        Ok(self.contracts.clone())
    }

    /// Monday to Friday, 14:30 to 21:00 UTC; every fourth Friday closes at 18:00.
    fn sessions(&self) -> Result<Arc<Vec<(i64, i64)>>, String> {
        let days = (0..(ENDS - BEGINS) / DAY).map(|d| Day::at(BEGINS + d * DAY));
        let open = |d: &Day| !d.is_weekend();
        let all = days.filter(open).enumerate().map(|(i, d)| {
            let close = if i % 20 == 19 { 18 } else { 21 };
            (d.start() + 14 * HOUR + 30 * MINUTE, d.start() + close * HOUR)
        });
        Ok(Arc::new(all.collect()))
    }

    fn words(&self, _: &[Name]) -> String {
        "made up".into()
    }
}

fn asked(id: &str) -> Asked {
    *ASKED.iter().find(|a| a.id == id).expect("asked")
}

/// The question on a made-up market in which its leaders lead.
fn study(id: &str, truth: Truth) -> Leads {
    let asked = asked(id);
    let name = Name::new;
    let leaders = match asked.pair {
        Pair::BitcoinEther => vec![name(Place::FuturesSeconds, "BTCUSDT")],
        Pair::EtherBitcoin => vec![name(Place::FuturesSeconds, "ETHUSDT")],
        Pair::FuturesSpot => ["BTCUSDT", "ETHUSDT"].map(|c| name(Place::FuturesSeconds, c)).to_vec(),
        Pair::BothCoins => ["BTCUSDT", "ETHUSDT"].map(|c| name(Place::FuturesMinutes, c)).to_vec(),
        Pair::QqqBitcoin => vec![name(Place::Fund, "QQQ")],
        Pair::CoinbaseBinance => ["BTC-USD", "ETH-USD"].map(|c| name(Place::Coinbase, c)).to_vec(),
    };
    let mut made = Made::new(truth, &leaders);
    if asked.pair == Pair::BothCoins {
        made.contracts = Arc::new(contracts());
    }
    Leads::new(asked, Arc::new(made))
}

/// Bitcoin, Ether and 24 coins. Each trades more in some months than in others, so the 20 busiest change.
fn contracts() -> Contracts {
    let first = (BEGINS / HOUR) as i32;
    let one = |k: usize| {
        let name = match k {
            0 => "BTCUSDT".to_owned(),
            1 => "ETHUSDT".to_owned(),
            _ => format!("COIN{k:02}USDT"),
        };
        let mut rng = Rng::new(k as u64);
        let bars = (0..((ENDS - BEGINS) / HOUR) as i32).map(|h| Hourly {
            hour: first + h,
            o: 1.0,
            h: 1.0,
            l: 1.0,
            c: 1.0,
            dollars: (100.0 + 60.0 * f64::sin(f64::from(h) / 700.0 + k as f64) + 10.0 * rng.draw()) as f32,
            trades: 5.0,
            bought: 10.0,
        });
        (name, bars.collect())
    };
    (0..26).map(one).collect()
}

fn rows(study: &Leads) -> Rows {
    study.rows(None, 0).expect("rows")
}

fn judged(study: &Leads, rows: &Rows) -> (Question, Compared, Answer) {
    let question = study.asked.question();
    let all = compare_fully(
        &rows.view(),
        &question.folds,
        question.model().expect("a model"),
        &question,
    );
    let answer = answer(&all.points, &question).expect("an answer");
    (question, all, answer)
}

/// Bp of the outcome for one unit of the new fact, over all whole rows.
fn slope(rows: &Rows) -> f64 {
    let view = rows.view();
    let whole = view
        .iter()
        .filter(|r| r.y.is_finite() && r.base.iter().chain(r.new).all(|v| v.is_finite()));
    let (mut n, mut x, mut y, mut xx, mut xy) = (0.0, 0.0, 0.0, 0.0, 0.0);
    for r in whole {
        let (a, b) = (f64::from(r.new[0]), f64::from(r.y));
        n += 1.0;
        x += a;
        y += b;
        xx += a * a;
        xy += a * b;
    }
    assert!(n > 1000.0, "only {n} whole rows");
    (xy / n - x / n * y / n) / (xx / n - (x / n).powi(2))
}

/// The study's own checks and the leak check of `map ask`.
fn sound(study: &Leads) -> Rows {
    let question = study.asked.question();
    let work = study.work(None).unwrap();
    fits(study, &question, &work).unwrap();
    // After the made-up data ends nothing can change, and the check says so. In front of its end it has to be silent.
    let mut found = leaks(study, &question, &work).unwrap();
    let cut = |l: &str| l.split_whitespace().find_map(|w| w.parse::<i64>().ok());
    found.retain(|l| !(l.starts_with("nothing at all") && cut(l).is_some_and(|t| t >= ENDS)));
    assert_eq!(found, Vec::<String>::new());
    let Work::Rows(rows) = work else { panic!("rows") };
    rows
}

#[test]
fn bitcoin_leads_ether_by_ten_seconds() {
    let _one = alone();
    let study = study("A01", LEAD);
    let rows = sound(&study);
    // Of the ten seconds that the leader's move takes, nine still lie ahead at the entry.
    let expected = 0.3 * 0.9 * 10f64.sqrt();
    let found = slope(&rows);
    assert!((found / expected - 1.0).abs() < 0.05, "{found} instead of {expected}");
    let (_, compared, answer) = judged(&study, &rows);
    assert_eq!(compared.direction, Some(1));
    assert!(answer.p < 1e-3 && answer.mean > 0.0, "{answer:?}");
}

#[test]
fn a_lead_against_the_follower_goes_the_other_way() {
    let _one = alone();
    let study = study("A08", Truth { share: -0.3, ..LEAD });
    let rows = rows(&study);
    let (_, compared, answer) = judged(&study, &rows);
    // The gain is there, but the register expects the same direction, so gate 2 refuses it.
    assert!(slope(&rows) < 0.0 && answer.mean > 0.0);
    assert_eq!(compared.direction, Some(-1));
}

/// The most important test: one price, one of the two markets just trades less often.
#[test]
fn an_old_price_is_no_follower() {
    let _one = alone();
    // Three markets together, because one alone can be bad luck: market 0 gave A01 a p of 0.005, and 24 others showed that nothing was
    // behind it (`old_prices_in_many_markets`).
    for (id, error) in [("A01", 0.025), ("A02", 0.013)] {
        let (mut gain, mut lead) = (0.0, 0.0);
        for seed in 0..3 {
            let study = study(id, Truth { seed, ..ONE_PRICE });
            let honest = rows(&study);
            let (_, _, answer) = judged(&study, &honest);
            gain += answer.mean / answer.error / 3.0;
            lead += slope(&honest) / 3.0;
        }
        assert!(gain.abs() < 3.0 * 1.2 / 3f64.sqrt(), "{id}: {gain} errors");
        // Bp for a move of one unit, which is 3 bp (ten seconds) and 8 bp (a minute).
        assert!(lead.abs() < 3.0 * error / 3f64.sqrt(), "{id}: {lead}");
    }
    // The same market with the mistake in it: now the leader "leads". (Not in A01: there a price older than a second is left out
    // already.)
    let mut wrong = study("A02", ONE_PRICE);
    wrong.trick = Trick {
        old_price: true,
        ..Trick::default()
    };
    let rows = rows(&wrong);
    let (_, compared, answer) = judged(&wrong, &rows);
    println!("{:?} {answer:?}", compared.direction);
    assert!(answer.p < 1e-3 && answer.mean > 0.0, "{answer:?}");
    assert!(slope(&rows) > 0.15, "{}", slope(&rows));
}

/// The same on 24 other markets each. Their p-values have to be spread evenly, or a bias is hidden in the way of measuring.
/// Takes minutes: `cargo test -p map-crypto --test leads -- --ignored --nocapture`.
#[test]
#[ignore = "takes minutes"]
fn old_prices_in_many_markets() {
    let _one = alone();
    for id in ["A01", "A02"] {
        let mut errors = Vec::new();
        for seed in 1..=24 {
            let study = study(id, Truth { seed, ..ONE_PRICE });
            let rows = rows(&study);
            let (_, _, answer) = judged(&study, &rows);
            println!(
                "{id} {seed}: p {:.3}, {:.2} errors, slope {:+.4}",
                answer.p,
                answer.mean / answer.error,
                slope(&rows)
            );
            errors.push(answer.mean / answer.error);
        }
        let n = errors.len() as f64;
        let mean = errors.iter().sum::<f64>() / n;
        println!("{id}: {mean:.2} errors on average");
        assert!(mean.abs() < 3.0 * 1.2 / n.sqrt(), "{id}: {mean}");
    }
}

#[test]
fn a_fact_one_step_later_is_a_leak() {
    let _one = alone();
    let mut study = study("A02", LEAD);
    study.trick = Trick {
        ahead: MINUTE,
        ..Trick::default()
    };
    let work = study.work(None).unwrap();
    let found = leaks(&study, &study.asked.question(), &work).unwrap();
    assert!(found.iter().any(|l| l.starts_with("a fact")), "{found:?}");
}

#[test]
fn futures_lead_spot_for_both_coins() {
    let _one = alone();
    let study = study("A16", Truth { lag: 60, ..LEAD });
    let rows = sound(&study);
    let keys: std::collections::BTreeSet<u32> = rows.view().iter().map(|r| r.key).collect();
    assert_eq!(keys.into_iter().collect::<Vec<_>>(), [0, 1]);
    let (_, compared, answer) = judged(&study, &rows);
    assert_eq!(compared.direction, Some(1));
    assert!(answer.p < 1e-3 && answer.mean > 0.0, "{answer:?}");
}

#[test]
fn both_lead_the_twenty_coins() {
    let study = study("A20", Truth { lag: 15, ..LEAD });
    let rows = sound(&study);
    // Twenty coins at each moment, and not always the same ones.
    let view = rows.view();
    let mut by_moment = std::collections::BTreeMap::<i64, Vec<u32>>::new();
    view.iter().for_each(|r| by_moment.entry(r.t).or_default().push(r.key));
    let busy = by_moment.range(BEGINS + 2 * DAY..ENDS - DAY);
    assert!(
        busy.clone()
            .all(|(_, keys)| keys.len() == 20 && keys.iter().all(|&k| k > 1))
    );
    let mut sets: Vec<&Vec<u32>> = busy.map(|b| b.1).collect();
    sets.dedup();
    assert!(sets.len() > 3, "{}", sets.len());
    let (_, compared, answer) = judged(&study, &rows);
    assert_eq!(compared.direction, Some(1));
    assert!(answer.p < 1e-3 && answer.mean > 0.0, "{answer:?}");
}

#[test]
fn qqq_leads_in_regular_hours_only() {
    let study = study("A26", Truth { lag: 15, ..LEAD });
    let rows = sound(&study);
    let sessions = study.source.sessions().unwrap();
    for r in rows.view() {
        let inside = |s: &&(i64, i64)| s.0 + 16 * MINUTE <= r.t && r.t + 15 * MINUTE <= s.1;
        assert!(sessions.iter().any(|s| inside(&s)), "{}", r.t);
    }
    assert!(slope(&rows) > 0.0);
    let (_, compared, answer) = judged(&study, &rows);
    assert_eq!(compared.direction, Some(1));
    assert!(answer.p < 1e-3, "{answer:?}");
}

#[test]
fn coinbase_starts_in_2021() {
    let study = study("A29", Truth { lag: 15, ..LEAD });
    let rows = sound(&study);
    assert!(rows.view().iter().all(|r| r.t >= Day::of(2021, 1, 1).start()));
    assert!(slope(&rows) > 0.0);
    assert_eq!(study.asked.question().folds.len(), 2);
}

/// Every question: rows by the clock, entries after the decision, ends that leave room for the leak check.
#[test]
fn every_row_ends_a_full_span_after_its_decision() {
    let _one = alone();
    for id in ["A01", "A03", "A07", "A14", "A18", "A24", "A27", "A28"] {
        let study = study(id, Truth { trades: 0.8, ..LEAD });
        let rows = rows(&study);
        let mut whole = 0;
        for r in rows.view() {
            let shortest = r.t + study.asked.delay() + study.asked.span;
            assert!(r.end > shortest && r.end <= SHUT, "{id} at {}", r.t);
            assert!(r.t % study.asked.grid() == 0);
            whole += usize::from(r.y.is_finite() && r.new[0].is_finite() && r.base.iter().all(|v| v.is_finite()));
        }
        assert!(whole > 100, "{id}: {whole} whole rows of {}", rows.len());
    }
}

/// Without `sees`: a market that ends at the cut gives the same facts until then.
#[test]
fn the_facts_need_nothing_that_comes_later() {
    let _one = alone();
    struct Ended(Made, i64);
    impl Source for Ended {
        fn market(&self, name: &Name, needs: Needs, days: (i64, i64)) -> Result<Arc<Market>, String> {
            let mut market = (*self.0.market(name, needs, days)?).clone();
            for track in [&mut market.tens, &mut market.minutes].into_iter().flatten() {
                let keep = ((self.1 - track.from) / track.step) as usize;
                track.last[keep..].fill(-1.0);
                track.dollars[keep..].fill(f32::NAN);
            }
            if let Some(opens) = &mut market.opens {
                opens.price[((self.1 - opens.from) / opens.step) as usize..].fill(-1.0);
            }
            Ok(Arc::new(market))
        }
        fn contracts(&self) -> Result<Arc<Contracts>, String> {
            self.0.contracts()
        }
        fn sessions(&self) -> Result<Arc<Vec<(i64, i64)>>, String> {
            self.0.sessions()
        }
        fn words(&self, names: &[Name]) -> String {
            self.0.words(names)
        }
    }
    let cut = Day::of(2021, 3, 3).start() + 7 * HOUR;
    for id in ["A01", "A04", "A05"] {
        let whole = study(id, LEAD);
        let leaders = [Name::new(Place::FuturesSeconds, "BTCUSDT")];
        let ended = Leads::new(whole.asked, Arc::new(Ended(Made::new(LEAD, &leaders), cut)));
        let (a, b) = (rows(&whole), rows(&ended));
        let bits = |rows: &Rows| -> Vec<(i64, Vec<u32>)> {
            (rows.view().iter())
                .filter(|r| r.t <= cut)
                .map(|r| (r.t, r.base.iter().chain(r.new).map(|v| v.to_bits()).collect()))
                .collect()
        };
        assert!(bits(&a) == bits(&b), "{id}");
        assert!(b.view().iter().all(|r| r.end <= cut || r.y.is_nan()));
    }
}

/// At full hours the same words mean the same numbers as in the table of facts.
#[test]
fn facts_agree_with_the_table() {
    let _one = alone();
    let made = Made::new(LEAD, &[Name::new(Place::FuturesSeconds, "BTCUSDT")]);
    let hourly = |contract: &str| -> RawCoin {
        let mut futures = Vec::new();
        let bar = |(t, r): (i64, &[Candle])| Hourly {
            hour: (t / HOUR) as i32,
            o: r[0].open,
            h: r.iter().map(|c| c.high).fold(0.0, f32::max),
            l: r.iter().map(|c| c.low).fold(f32::MAX, f32::min),
            c: r[r.len() - 1].close,
            dollars: r.iter().map(|c| f64::from(c.dollars)).sum::<f64>() as f32,
            trades: 1.0,
            bought: 0.0,
        };
        made.days(&Name::new(Place::FuturesSeconds, contract), |day, rows| {
            let hours = (0..24).map(|h| day + h * HOUR);
            futures.extend(hours.zip(rows.chunks(3600)).map(bar));
        });
        RawCoin {
            name: contract.into(),
            futures,
            ..RawCoin::default()
        }
    };
    let table = Table::build(&Inputs {
        from: BEGINS,
        to: ENDS,
        coins: ["BTCUSDT", "ETHUSDT"].map(hourly).to_vec(),
    });
    let ether = table.coin("ETHUSDT").unwrap();
    for (id, span) in [("A04", "1h"), ("A05", "4h"), ("A06", "1d"), ("A07", "7d")] {
        let study = study(id, LEAD);
        let columns = [
            format!("move-{span}-units"),
            "volatility-1d".into(),
            format!("volume-{span}"),
            "hour-sine".into(),
            "hour-cosine".into(),
            format!("bitcoin-move-{span}-units"),
        ];
        let columns = columns.map(|c| table.compute(&c).unwrap_or_else(|| panic!("no column {c}")));
        let (mut compared, mut unknown) = (0, 0);
        for r in rows(&study).view() {
            let Some(hour) = table.hour(r.t) else { continue };
            let mine: Vec<f32> = r.base.iter().chain(r.new).copied().collect();
            if mine.iter().any(|v| !v.is_finite()) {
                continue;
            }
            compared += 1;
            for (j, column) in columns.iter().enumerate() {
                let its = column[table.at(ether, hour)];
                unknown += usize::from(its.is_nan());
                if its.is_nan() {
                    continue;
                }
                assert!(
                    (mine[j] - its).abs() <= 2e-3 * its.abs().max(0.05),
                    "{id}, fact {j} at {}: {} or {its}",
                    r.t,
                    mine[j]
                );
            }
        }
        // The table wants a coin to be 30 days old, the study has nine tenths of the 30 days three days earlier.
        assert!(compared > 4500 && unknown < 4 * 72, "{id}: {compared}, {unknown}");
    }
}

/// A market by the minute out of rows, for trades. It begins with the map's years.
fn minutes(rows: &[Candle], until: i64) -> Market {
    let days = (rows.len() as i64 * MINUTE).div_euclid(DAY) * DAY;
    let needs = Needs {
        tens: false,
        opens: true,
    };
    let mut market = Market::empty(1, MINUTE, FROM, FROM + days, needs);
    market.stretches(&[])[0].fill(rows, MINUTE);
    market.breaks = breaks(rows, FROM, MINUTE);
    market.opens.as_mut().unwrap().until = until;
    market
}

fn priced(prices: impl IntoIterator<Item = Option<f64>>) -> Vec<Candle> {
    let mut rng = Rng::new(3);
    let one = |p: Option<f64>| p.map_or(QUIET, |p| candle(p, p * 1.0001, 0.0, 1000.0, &mut rng));
    prices.into_iter().map(one).collect()
}

/// The same results as `outcomes`, which walks through every bar and is too slow for millions of weeks.
#[test]
fn trades_agree_with_the_common_outcomes() {
    let mut rng = Rng::new(5);
    let mut price = 100.0;
    // 30 days, two thirds of the minutes with a trade, and a halt of five hours.
    let rows = priced((0..30 * 1440).map(|i| {
        price *= 1.0 + 1e-3 * rng.normal();
        (rng.draw() < 0.66 && !(20_000..20_300).contains(&i)).then_some(price)
    }));
    let market = minutes(&rows, SHUT);
    let bar = |(i, r): (usize, &Candle)| Bar {
        t: FROM + i as i64 * MINUTE,
        o: f64::from(r.open),
        h: f64::from(r.high),
        l: f64::from(r.low),
        c: f64::from(r.close),
    };
    let traded = rows
        .iter()
        .enumerate()
        .filter(|(_, r)| r.trades > 0.0)
        .map(bar)
        .collect();
    let bars = Bars::new(MINUTE, FROM + 30 * DAY, traded);
    let mut same = 0;
    for span in [MINUTE, 15 * MINUTE, HOUR, 4 * HOUR, DAY] {
        for t in (FROM..FROM + 27 * DAY).step_by(7 * MINUTE as usize) {
            let mine = trade(Eye(None), &market, t, span, span.min(HOUR));
            let plan = Plan {
                patience_ms: span.min(HOUR),
                ..Plan::hold(Side::Long, span)
            };
            match (mine, outcomes::outcome(&bars, t, &plan)) {
                (Some(mine), Ok(its)) => {
                    assert_eq!(mine.entered, its.entered_at);
                    assert!((mine.gain - f64::from(its.ret)).abs() < 1e-3, "{mine:?} or {its:?}");
                    same += 1;
                }
                (None, Err(Missing::NoPrice)) => {}
                (mine, its) => panic!("{mine:?} or {its:?} at {t}"),
            }
        }
    }
    assert!(same > 20_000, "{same}");
}

#[test]
fn a_dead_coin_is_worth_its_last_price() {
    // It falls to half its price and never trades again after two days.
    let rows = priced((0..2 * 1440).map(|i| Some(if i < 2000 { 100.0 } else { 50.0 })));
    let market = minutes(&rows, FROM + 2 * DAY);
    let result = trade(Eye(None), &market, FROM + DAY, 7 * DAY, HOUR).unwrap();
    assert!((result.gain + 4999.5).abs() < 0.1, "{result:?}");
    // Known only once a day has gone by without a trade.
    assert_eq!(result.end, FROM + 9 * DAY);
    // Nobody can buy it any more.
    assert_eq!(trade(Eye(None), &market, FROM + 2 * DAY, DAY, HOUR), None);
    // And where the data ends too early nobody knows.
    let unknown = minutes(&rows, SHUT);
    assert_eq!(trade(Eye(None), &unknown, FROM + DAY, 7 * DAY, HOUR), None);
}

#[test]
fn new_units_are_no_gain() {
    // A day of silence, then a hundredth of the price.
    let price = |i: i64| match i {
        0..2000 => Some(100.0),
        2000..3440 => None,
        _ => Some(1.0),
    };
    let market = minutes(&priced((0..5 * 1440).map(price)), SHUT);
    assert_eq!(market.breaks, [FROM + 3440 * MINUTE]);
    let result = trade(Eye(None), &market, FROM + DAY, DAY, HOUR).unwrap();
    assert!(result.gain.abs() < 2.0, "{result:?}");
}

#[test]
fn the_bounce_is_found_from_trades() {
    let truth = Truth {
        half_spread: 1.5,
        ..LEAD
    };
    let needs = Needs {
        tens: false,
        opens: false,
    };
    let made = Made::new(truth, &[]);
    let market = made.build(
        &Name::new(Place::FuturesMinutes, "ETHUSDT"),
        needs,
        (BEGINS, BEGINS + 60 * DAY),
    );
    let (_, bounce) = market.bounce[0];
    assert!((bounce.apart_bp() - 3.0).abs() < 0.05, "{}", bounce.apart_bp());
    let roll = bounce.roll_bp().unwrap();
    assert!((roll - 3.0).abs() < 0.2, "{roll}");
}

/// The decisions taken favour no second, no minute and no hour.
#[test]
fn thinning_is_even() {
    for id in ["A01", "A15", "A19"] {
        let study = study(id, LEAD);
        let all = study.moments(&[(FROM, SHUT)], 0, None);
        let within = |width: i64, step: i64| {
            let mut counts = vec![0usize; (width / step) as usize];
            all.iter()
                .for_each(|t| counts[(t.rem_euclid(width) / step) as usize] += 1);
            let (low, high) = (counts.iter().min().unwrap(), counts.iter().max().unwrap());
            assert!(
                *low > 0 && (*high - *low) as f64 <= 0.02 * *high as f64 + 1.0,
                "{id}: {low} to {high}"
            );
        };
        within(DAY, HOUR);
        within(HOUR, MINUTE);
        within(7 * DAY, DAY);
        if study.asked.span < MINUTE {
            within(MINUTE, 10 * SECOND);
        }
    }
}

/// The register's part says exactly what the program does.
#[test]
fn the_register_fits_the_studies() {
    let text = include_str!("../../../../docs/research/map/register/A.json");
    let register = Register::parse(text).unwrap();
    assert_eq!(register.questions.len(), 30);
    for (written, asked) in register.questions.iter().zip(ASKED) {
        let built = asked.question();
        let written = Question {
            asks: String::new(),
            who: String::new(),
            moments: String::new(),
            outcome: String::new(),
            ..written.clone()
        };
        assert_eq!(written, built);
        let every = register.question(asked.id).unwrap().moments.contains("th of them");
        assert_eq!(every, asked.every > 1, "{}: thinning isn't hidden", asked.id);
    }
    let names: Vec<&str> = register.described.iter().map(|d| d.id.as_str()).collect();
    assert_eq!(names, ASKED.map(|a| format!("{}-later", a.id)));
    assert_eq!(BASE.len(), 5);
}

#[test]
fn later_entries_are_described_without_a_p() {
    let _one = alone();
    let leads = study("A03", Truth { lag: 900, ..LEAD });
    let text = Later::new(leads).text().unwrap();
    for part in [
        "| as asked |",
        "| 5 seconds later |",
        "| 30 seconds later |",
        "| Ether | 2021 |",
    ] {
        assert!(text.contains(part), "{part} in {text}");
    }
    assert!(!text.contains("p =") && !text.contains("p-value"), "{text}");
}

/// A fault of `map_core::compare_fully` that this study would suffer from; not repaired here, because the judge has another owner. When
/// leader and follower move almost alike, the model without the leader still holds full positions, however little it knows. Then
/// "with minus without" follows the sign of that noise, and the direction of a true lead comes out as -1 about every second time.
/// The gain and its p aren't touched. The sign of the learned weight of the new fact would be right.
#[test]
#[ignore = "fails until map-core takes the direction from the weight of the new fact"]
fn the_direction_of_a_lead_between_twins() {
    let mut question = asked("A02").question();
    (question.base, question.new) = (vec!["own".into()], vec!["leader".into()]);
    let mut directions = Vec::new();
    for seed in 0..20 {
        let mut rng = Rng::new(1000 + seed);
        let mut rows = Rows::new(1, 1);
        for t in (FROM..SHUT).step_by(HOUR as usize) {
            let own = rng.normal();
            // The leader did the same and a little more, and the follower makes up for it.
            let more = 0.2 * rng.normal();
            rows.push(map_core::Row {
                t,
                end: t + MINUTE,
                key: 0,
                base: &[own as f32],
                new: &[(own + more) as f32],
                y: (more + rng.normal()) as f32,
            });
        }
        let model = question.model().unwrap();
        let all = compare_fully(&rows.view(), &question.folds, model, &question);
        let answer = answer(&all.points, &question).unwrap();
        assert!(answer.p < 1e-4 && answer.mean > 0.0, "{answer:?}");
        directions.push(all.direction.unwrap());
    }
    println!("{directions:?}");
    assert!(directions.iter().all(|&d| d == 1), "{directions:?}");
}
