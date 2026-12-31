//! The descriptions on made-up markets: each table shows what was put in.

use std::sync::Arc;

use facts::inputs::{Hourly, RawCoin};
use lab_core::day::{Day, HOUR};
use map_core::Description;
use map_crypto::events::{Sheet, market::Source, told};

use crate::made_up::{Given, Kind, Truth};

fn truth(kind: Kind, days: i64, marked: f64, others: f64, span: usize) -> Truth {
    Truth {
        kind,
        from: Day::of(2020, 9, 1),
        days,
        seed: 11,
        marked,
        others,
        span,
    }
}

fn sheets(id: &str, given: Given) -> Vec<Sheet> {
    let source: Arc<dyn Source> = Arc::new(given);
    let all = told(&source);
    let one = all.iter().find(|t| t.id() == id).expect("a description");
    // The words stand before the tables, and every table is written.
    let text = one.text().expect("a text");
    let sheets = one.sheets().expect("tables");
    assert!(sheets.iter().all(|s| text.contains(&s.title)), "{text}");
    println!("{text}");
    sheets
}

fn near(is: f64, wanted: f64, by: f64) {
    assert!((is - wanted).abs() <= by, "{is} instead of {wanted} ± {by}");
}

#[test]
fn candle_a_goes_on_and_candle_b_comes_back() {
    let market = truth(Kind::Hourly, 420, 120.0, -120.0, 4);
    let all = sheets("C-candles", Given::new(market.inputs()));
    let (a, b) = (&all[0], &all[1]);
    // Half of the large moves go on and half come back.
    near(a.get("large move", "gain"), 0.0, 30.0);
    assert!(a.get("large move", "against equal moves").is_nan());
    near(a.get("and spot and futures demand", "gain"), 120.0, 30.0);
    near(a.get("and spot and futures demand", "against equal moves"), 240.0, 40.0);
    near(b.get("and futures demand without spot", "gain"), 120.0, 30.0);
    near(b.get("and contracts closed", "gain"), 120.0, 30.0);
    let events = |row: &str| b.get(row, "events");
    assert!(events("large move") > events("and futures demand without spot"));
    assert!(events("and futures demand without spot") > events("and contracts closed"));
}

#[test]
fn forced_sales_are_found_when_contracts_and_sellers_tell_them() {
    let given = |told: bool| {
        let mut inputs = truth(Kind::Forced, 420, 0.0, 0.0, 1).inputs();
        for coin in inputs.coins.iter_mut().filter(|_| told) {
            let large: Vec<i32> = coin.forced.iter().filter(|f| f.x > 1e5).map(|f| f.hour).collect();
            for hour in large {
                coin.held
                    .iter_mut()
                    .filter(|h| h.hour >= hour)
                    .for_each(|h| h.contracts *= 0.9);
                let bar = coin.futures.iter_mut().find(|b| b.hour == hour).expect("a bar");
                bar.bought = 0.05 * bar.dollars;
            }
        }
        sheets("C-forced-sales", Given::new(inputs)).remove(0)
    };
    let (with, without) = (given(true), given(false));
    assert!(with.get("all", "found") > 0.7, "{}", with.get("all", "found"));
    assert!(without.get("all", "found") < 0.2, "{}", without.get("all", "found"));
    near(without.get("all", "alike: both"), 0.0, 0.1);
    assert!(with.get("all", "alike: contracts") > without.get("all", "alike: contracts"));
}

#[test]
fn real_forced_sales_mark_the_same_hours_as_falls_together() {
    let market = truth(Kind::Together, 1050, -120.0, 0.0, 4);
    let sheet = sheets("E05-liquidations", Given::new(market.inputs())).remove(0);
    for row in [
        "five coins with a wave of forced sales",
        "five coins that fall together, the same days",
    ] {
        assert!(sheet.get(row, "days") >= 10.0, "{row}: {} days", sheet.get(row, "days"));
        let (gain, better) = (sheet.get(row, "±"), sheet.get(row, "± of that"));
        assert!(gain < 40.0 && better < 40.0);
        near(sheet.get(row, "gain"), 120.0, 2.5 * gain);
        near(sheet.get(row, "against equal moves"), 120.0, 2.5 * better);
    }
}

#[test]
fn a_real_hedge_takes_the_market_away_and_costs_something() {
    let market = truth(Kind::Crash, 750, -250.0, -250.0, 24);
    let sheet = sheets("E-hedged", Given::new(market.inputs())).remove(0);
    let get = |column: &str| sheet.get("E02", column);
    near(get("hedged"), 250.0, 90.0);
    near(get("net"), get("hedged") - get("funding paid") - get("costs"), 1e-6);
    assert!(get("costs") > 5.0);
    near(get("Bitcoin's share before"), 0.5, 0.6);
    assert!(get("Ether's share before") > 0.1);
    assert!(
        get("after").abs() < 0.3 && get("after it").abs() < 0.3,
        "{} and {}",
        get("after"),
        get("after it")
    );
}

/// Moves the price by a factor from the end of an hour on.
fn shift(bars: &mut [Hourly], hour: i32, by: f32) {
    for b in bars.iter_mut().filter(|b| b.hour >= hour) {
        if b.hour > hour {
            (b.o, b.h, b.l) = (b.o * by, b.h * by, b.l * by);
        }
        b.c *= by;
        (b.h, b.l) = (b.h.max(b.c), b.l.min(b.c));
    }
}

fn quiet(days: i64) -> Truth {
    // No large moves of its own.
    truth(Kind::Early, days, 0.0, 0.0, 4)
}

#[test]
fn waves_are_hours_in_which_five_coins_are_filled() {
    let mut inputs = quiet(200).inputs();
    let first = inputs.coins[0].futures[0].hour;
    let mut dive = |coin: usize, hour: i32| {
        let bar = &mut inputs.coins[coin].futures[hour as usize];
        assert_eq!(bar.hour, first + hour);
        bar.l = bar.o * 0.85;
    };
    for i in 0..10 {
        (2..8).for_each(|coin| dive(coin, 1500 + 200 * i));
        dive(9, 1600 + 200 * i);
        // Too young by then.
        dive(9, 200 + 10 * i);
    }
    let sheet = sheets("G-waves", Given::new(inputs)).remove(0);
    let get = |column: &str| sheet.get("all", column);
    assert_eq!(
        (get("waves"), get("fills in waves"), get("other fills")),
        (10.0, 60.0, 10.0)
    );
    // Bought at 90% of the old price, sold at about the old price.
    near(get("rebound"), 1111.0, 60.0);
    near(get("their rebound"), 1111.0, 150.0);
    near(get("net of all"), 1111.0 - get("funding paid") - get("costs"), 100.0);
    let quarters: f64 = sheet.rows.iter().filter(|r| r.0 != "all").map(|r| r.1[1]).sum();
    assert_eq!(quarters, 60.0);
}

#[test]
fn a_gap_that_closes_before_a_payment_is_told_from_one_that_stays() {
    let mut inputs = quiet(300).inputs();
    let first = inputs.coins[0].futures[0].hour;
    let coin: &mut RawCoin = &mut inputs.coins[6];
    let settled: Vec<i32> = (coin.funding.iter()).map(|s| (s.t / HOUR) as i32 - first).collect();
    for i in (30..settled.len() - 2).step_by(5) {
        let (last, next) = (settled[i], settled[i + 1]);
        // 1.2% below the coin for the whole time, and up by 1% in its last hour.
        (last..next).for_each(|h| coin.premium[h as usize].c = -0.012);
        shift(&mut coin.futures, first + next - 1, 1.01);
        coin.funding[i + 1].rate = -0.012;
    }
    let all = sheets("G-gaps", Given::new(inputs));
    let (who, same, legs) = (&all[0], &all[2], &all[3]);
    assert!(who.get("all", "events") > 100.0);
    assert_eq!((who.get("all", "coins"), who.get("2022", "events")), (1.0, 0.0));
    near(who.get("all", "estimated payment"), -120.0, 1.0);
    near(same.get("1 to 2%, payment", "gap closed"), 100.0, 5.0);
    near(same.get("1 to 2%, none", "gap closed"), 0.0, 5.0);
    let get = |column: &str| legs.get("contract bought, coin sold", column);
    near(get("both legs"), 100.0, 5.0);
    near(get("an hour longer, payment kept"), 220.0, 6.0);
    near(
        get("left for the loan, best way"),
        get("an hour longer, payment kept") - get("four fees and spreads"),
        1e-6,
    );
    assert!(get("only the coin sold: average").abs() < 40.0 && get("its worst tenth") < -100.0);
}

#[test]
fn a_large_hour_that_leaves_shows_at_its_own_age_only() {
    let mut inputs = quiet(420).inputs();
    let first = inputs.coins[0].futures[0].hour;
    for (k, coin) in inputs.coins.iter_mut().enumerate().skip(2) {
        for (i, hour) in (800 + 7 * k as i32..420 * 24 - 60).step_by(96).enumerate() {
            let up = i % 2 == 0;
            shift(&mut coin.futures, first + hour, if up { 1.14 } else { 0.86 });
            // The hour that begins 24 hours later goes against it by 1%.
            shift(&mut coin.futures, first + hour + 24, if up { 0.99 } else { 1.01 });
        }
    }
    let all = sheets("G-fading", Given::new(inputs));
    for sheet in &all {
        let get = |column: &str| sheet.get("all", column);
        assert!(get("events") > 800.0, "{}", get("events"));
        near(get("24 h"), 100.0, 15.0);
        for age in ["22 h", "23 h", "25 h", "26 h"] {
            near(get(age), 0.0, 15.0);
        }
        assert!(get("costs") > 5.0);
        assert_eq!(sheet.rows.len(), 4, "three half-years and all");
    }
}
