//! T29's orders on made-up coins, as in `test/lab-dips.test.js`.

use jsnum::Seeded;
use lab_crypto::{
    dips::{Fill, dips},
    panel::{Bars, Coin, Funding},
};

/// A coin that stands at 100 with trades in every hour.
fn flat(hours: usize) -> Bars {
    let all = |x: f32| vec![x; hours];
    Bars {
        o: all(100.0),
        l: all(100.0),
        c: all(100.0),
        volume: all(1.0),
        trades: all(9.0),
    }
}

fn coin(bars: Bars, funding: &[(usize, f64)]) -> Coin {
    let mut paid: Funding = vec![None; bars.o.len() + 1];
    for &(hour, rate) in funding {
        paid[hour] = Some(rate);
    }
    Coin::new("X".into(), 0, bars, paid)
}

/// The fills of the first `hours` hours.
fn fills(bars: Bars, hours: usize) -> Vec<Fill> {
    dips(&coin(bars, &[]), 0, hours, 0).fills
}

fn only(fills: &[Fill]) -> Fill {
    assert_eq!(fills.len(), 1, "{fills:?}");
    fills[0]
}

fn is(fill: Fill, bought: usize, sold: usize, ret: f64) {
    assert_eq!((fill.bought, fill.sold), (bought, sold));
    assert!((fill.ret - ret).abs() < 1e-12, "{} is not {ret}", fill.ret);
}

#[test]
fn an_order_fills_only_when_the_price_goes_through_it_and_at_its_own_price() {
    let mut bars = flat(30);
    bars.l[5] = 90.0; // touched, not gone through
    assert_eq!(fills(bars.clone(), 24), []);
    (bars.l[5], bars.o[10]) = (80.0, 96.0); // far through: still bought at 90
    let all = dips(&coin(bars, &[]), 0, 24, 0);
    is(only(&all.fills), 5, 10, 96.0 / 90.0 - 1.0);
    assert_eq!(all.free, 10);
}

#[test]
fn no_new_order_while_the_coin_is_held_not_even_over_midnight() {
    let mut bars = flat(80);
    for hour in [5, 6, 9, 10, 23, 26, 40] {
        bars.l[hour] = 80.0;
    }
    bars.trades[39] = 0.0; // and none after an hour without trades
    let coin = coin(bars, &[]);
    let bought = |from, free| -> Vec<usize> { dips(&coin, from, 24, free).fills.iter().map(|f| f.bought).collect() };
    assert_eq!(bought(0, 0), [5, 10, 23]);
    assert!(bought(24, dips(&coin, 0, 24, 0).free).is_empty());
    assert_eq!(bought(24, 0), [26]);
}

#[test]
fn a_coin_that_never_trades_again_is_sold_at_its_last_price() {
    let mut dead = flat(8);
    (dead.l[6], dead.c[7]) = (80.0, 50.0);
    is(only(&fills(dead, 24)), 6, 8, 50.0 / 90.0 - 1.0);
}

/// `quiet` hours from hour 9 on without trades, then a price of 70.
fn halted(quiet: usize) -> Fill {
    let mut bars = flat(400);
    (bars.l[5], bars.c[8]) = (80.0, 60.0);
    bars.trades[9..9 + quiet].fill(0.0);
    bars.o[9 + quiet..].fill(70.0);
    only(&fills(bars, 24))
}

/// It is due at hour 10. A day later it counts as settled, unless it trades again in that very hour.
#[test]
fn a_halted_coin_is_held_until_it_trades_again_for_at_most_a_day() {
    is(halted(5), 5, 14, 70.0 / 90.0 - 1.0);
    is(halted(25), 5, 34, 70.0 / 90.0 - 1.0);
    is(halted(26), 5, 34, 60.0 / 90.0 - 1.0);
    is(halted(291), 5, 34, 60.0 / 90.0 - 1.0);
}

#[test]
fn funding_is_paid_from_the_hour_after_the_fill_to_the_sale() {
    let mut bars = flat(30);
    bars.l[5] = 80.0;
    let coin = coin(bars, &[(5, 0.07), (8, 0.02), (16, 0.5)]);
    is(only(&dips(&coin, 0, 24, 0).fills), 5, 10, 98.0 / 90.0 - 1.0);
}

#[test]
fn nothing_depends_on_a_later_hour_than_the_sale() {
    let mut rand = Seeded::new(5);
    let mut bars = flat(200);
    let mut price = 10.0;
    for i in 0..200 {
        let next = price * (1.0 + 0.06 * (rand.draw() - 0.5));
        let low = f64::min(price, next) * (1.0 - 0.12 * rand.draw());
        (bars.o[i], bars.l[i], bars.c[i]) = (price as f32, low as f32, next as f32);
        price = next;
    }
    let all = fills(bars.clone(), 200);
    assert!(all.len() > 5);
    for cut in [50, 100, 150] {
        let mut other = bars.clone();
        for i in cut + 1..200 {
            for field in [&mut other.o, &mut other.l, &mut other.c] {
                field[i] *= (0.5 + rand.draw()) as f32;
            }
            if rand.draw() < 0.3 {
                other.trades[i] = 0.0;
            }
        }
        let until = |fills: Vec<Fill>| fills.into_iter().filter(|f| f.sold <= cut).collect::<Vec<_>>();
        assert_eq!(until(fills(other, 200)), until(all.clone()));
    }
}
