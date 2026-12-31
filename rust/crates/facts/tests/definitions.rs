//! Each definition of docs/research/map/QUESTIONS.md computed a second time, the slow way, straight from made-up rows.

mod common;

use common::{DAY, HOUR, made_up};
use facts::{Table, inputs::Inputs};

/// The slow way for one coin that trades in every hour, so that entry i of its rows is hour i.
struct Slow<'a> {
    inputs: &'a Inputs,
    k: usize,
}

fn mean(x: &[f64]) -> f64 {
    x.iter().sum::<f64>() / x.len() as f64
}

fn sd(x: &[f64]) -> f64 {
    let m = mean(x);
    (x.iter().map(|v| (v - m) * (v - m)).sum::<f64>() / (x.len() as f64 - 1.0)).sqrt()
}

/// "In units" for a level: without its average, and cut at ±5.
fn level(x: f64, before: &[f64]) -> f64 {
    ((x - mean(before)) / sd(before)).clamp(-5.0, 5.0)
}

/// `f` at the 720 moments that end `span` hours before m, m - span included.
fn month(m: usize, span: usize, f: impl Fn(usize) -> f64) -> Vec<f64> {
    (m - span - 719..=m - span).map(f).collect()
}

fn lower(before: &[f64], x: f64) -> f64 {
    before
        .iter()
        .map(|&b| {
            if b < x {
                1.0
            } else if b == x {
                0.5
            } else {
                0.0
            }
        })
        .sum::<f64>()
        / before.len() as f64
}

impl Slow<'_> {
    fn close(&self, i: usize) -> f64 {
        self.inputs.coins[self.k].futures[i].c.into()
    }
    fn moved(&self, m: usize, hours: usize) -> f64 {
        (self.close(m - 1) / self.close(m - 1 - hours)).ln() * 1e4
    }
    fn dollars(&self, a: usize, b: usize) -> f64 {
        self.inputs.coins[self.k].futures[a..b]
            .iter()
            .map(|r| f64::from(r.dollars))
            .sum()
    }
    fn demand(&self, spot: bool, m: usize, hours: usize) -> f64 {
        let coin = &self.inputs.coins[self.k];
        let rows = if spot { &coin.spot } else { &coin.futures };
        let pressed: f64 = rows[m - hours..m]
            .iter()
            .map(|r| 2.0 * f64::from(r.bought) - f64::from(r.dollars))
            .sum();
        let usual: f64 = rows[m - hours - 720..m - hours]
            .iter()
            .map(|r| f64::from(r.dollars))
            .sum::<f64>()
            / 720.0;
        pressed / (usual * hours as f64)
    }
    fn volatility(&self, m: usize, hours: usize) -> f64 {
        mean(
            &(m - hours + 1..=m)
                .map(|m| self.moved(m, 1).powi(2))
                .collect::<Vec<_>>(),
        )
        .sqrt()
    }
    /// Least squares in two steps: first Ether after Bitcoin, then the coin after both parts.
    fn shares(&self, m: usize) -> [f64; 3] {
        let of = |k| {
            let slow = Slow { inputs: self.inputs, k };
            (m - 1439..=m).map(|m| slow.moved(m, 1)).collect::<Vec<_>>()
        };
        let (y, a, b) = (of(self.k), of(0), of(1));
        let slope = |x: &[f64], y: &[f64]| {
            let (mx, my) = (mean(x), mean(y));
            let top: f64 = x.iter().zip(y).map(|(x, y)| (x - mx) * (y - my)).sum();
            top / x.iter().map(|x| (x - mx).powi(2)).sum::<f64>()
        };
        let follows = slope(&a, &b);
        let own: Vec<f64> = b.iter().zip(&a).map(|(b, x)| b - follows * x).collect();
        let ether = slope(&own, &y);
        let left: Vec<f64> = y.iter().zip(&b).map(|(y, b)| y - ether * b).collect();
        let bitcoin = slope(&a, &left);
        [mean(&y) - bitcoin * mean(&a) - ether * mean(&b), bitcoin, ether]
    }
    fn rest(&self, m: usize, hours: usize) -> f64 {
        let [own, bitcoin, ether] = self.shares(m);
        let of = |k| Slow { inputs: self.inputs, k }.moved(m, hours);
        self.moved(m, hours) - own * hours as f64 - bitcoin * of(0) - ether * of(1)
    }
}

struct World {
    inputs: Inputs,
    table: Table,
}

impl World {
    fn new() -> Self {
        let inputs = made_up(16, 140);
        Self {
            table: Table::build(&inputs),
            inputs,
        }
    }

    fn check(&self, name: &str, k: usize, m: usize, wanted: f64) {
        let coin = self.table.coin(&self.inputs.coins[k].name).unwrap();
        let got = f64::from(self.table.fact(name).unwrap_or_else(|| panic!("no {name}"))[self.table.at(coin, m)]);
        let close = (got - wanted).abs() <= 2e-3 * wanted.abs().max(0.05);
        assert!(close, "{name}, coin {k}, hour {m}: {got} and {wanted}");
    }
}

/// Coins 5 and up trade in every hour.
const COINS: [usize; 3] = [6, 9, 15];
const MOMENTS: [usize; 3] = [100 * 24, 110 * 24 + 5, 139 * 24 + 23];

#[test]
fn moves_units_and_volatility() {
    let world = World::new();
    for k in COINS {
        let slow = Slow {
            inputs: &world.inputs,
            k,
        };
        for m in MOMENTS {
            for (tag, hours) in [("1h", 1), ("4h", 4), ("1d", 24), ("7d", 168)] {
                let moved = slow.moved(m, hours);
                world.check(&format!("move-{tag}"), k, m, moved);
                let before = month(m, hours, |m| slow.moved(m, hours));
                world.check(&format!("move-{tag}-units"), k, m, moved / sd(&before));
                world.check(&format!("unit-{tag}"), k, m, sd(&month(m, 0, |m| slow.moved(m, hours))));
            }
            world.check("volatility-1d", k, m, slow.volatility(m, 24));
            world.check("volatility-30d", k, m, slow.volatility(m, 720));
            let day = |m: usize| slow.volatility(m, 24);
            world.check("volatility-1d-units", k, m, level(day(m), &month(m, 24, day)));
            let ended = |m: usize| slow.volatility(m - 1, 24);
            let units = level(ended(m), &month(m, 24, ended));
            world.check("volatility-before-1h-units", k, m, units);
            world.check("volatility-before-1h", k, m, slow.volatility(m - 1, 24));
            world.check(
                "volatility-change-1d",
                k,
                m,
                (slow.volatility(m, 24) / slow.volatility(m - 24, 24)).ln(),
            );
            let highs = &world.inputs.coins[k].futures[m - 481..m - 1];
            let top = highs.iter().map(|r| f64::from(r.h)).fold(0.0, f64::max);
            world.check("from-high-20d", k, m, (slow.close(m - 1) / top).ln() * 1e4);
            let prices: Vec<f64> = (m - 24 - 2159..=m - 24).map(|m| slow.close(m - 1)).collect();
            world.check("price-place-90d", k, m, lower(&prices, slow.close(m - 1)));
        }
    }
}

#[test]
fn trading_and_demand() {
    let world = World::new();
    for k in COINS {
        let slow = Slow {
            inputs: &world.inputs,
            k,
        };
        for m in MOMENTS {
            for (tag, hours) in [("1h", 1), ("1d", 24), ("7d", 168)] {
                let usual = slow.dollars(m - hours - 720, m - hours) / 720.0;
                world.check(
                    &format!("volume-{tag}"),
                    k,
                    m,
                    (slow.dollars(m - hours, m) / hours as f64 / usual).ln(),
                );
                for (market, spot) in [("futures", false), ("spot", true)] {
                    let demand = slow.demand(spot, m, hours);
                    world.check(&format!("{market}-demand-{tag}"), k, m, demand);
                    if hours < 100 {
                        let before = month(m, hours, |m| slow.demand(spot, m, hours));
                        world.check(&format!("{market}-demand-{tag}-place"), k, m, lower(&before, demand));
                    }
                }
            }
            world.check("dollars-30d", k, m, (slow.dollars(m - 720, m) / 30.0).log10());
            let coin = &world.inputs.coins[k];
            let ahead = |m: usize| {
                let spot = f64::from(coin.spot[m - 1].c) / f64::from(coin.spot[m - 2].c);
                slow.moved(m, 1) - spot.ln() * 1e4
            };
            world.check("futures-ahead-1h", k, m, ahead(m));
            world.check("futures-ahead-1h-units", k, m, ahead(m) / sd(&month(m, 1, ahead)));
        }
    }
}

#[test]
fn the_rest_after_bitcoin_and_ether() {
    let world = World::new();
    for k in COINS {
        let slow = Slow {
            inputs: &world.inputs,
            k,
        };
        for m in MOMENTS {
            let [own, bitcoin, ether] = slow.shares(m);
            world.check("share-own", k, m, own);
            world.check("share-bitcoin", k, m, bitcoin);
            world.check("share-ether", k, m, ether);
            assert!(
                (bitcoin - 0.3).abs() < 0.2 && (ether - 0.1 * k as f64).abs() < 0.2,
                "the planted shares"
            );
            world.check("rest-1h", k, m, slow.rest(m, 1));
            world.check("rest-1d", k, m, slow.rest(m, 24));
        }
    }
    let slow = Slow {
        inputs: &world.inputs,
        k: 6,
    };
    let m = MOMENTS[1];
    let before = month(m, 1, |m| slow.rest(m, 1));
    world.check("rest-1h-units", 6, m, slow.rest(m, 1) / sd(&before));
    let (bitcoin, ether) = (
        world.table.coin("BTCUSDT").unwrap(),
        world.table.coin("ETHUSDT").unwrap(),
    );
    let rest = world.table.fact("rest-1h").unwrap();
    assert!(rest[world.table.at(bitcoin, m)].is_nan() && !rest[world.table.at(ether, m)].is_nan());
    assert!(world.table.fact("share-ether").unwrap()[world.table.at(ether, m)].is_nan());
}

#[test]
fn premium_and_funding() {
    let world = World::new();
    for k in COINS {
        let coin = &world.inputs.coins[k];
        for m in MOMENTS {
            let gap = |m: usize| f64::from(coin.premium[m - 1].c) * 1e4;
            world.check("premium", k, m, gap(m));
            world.check("premium-units", k, m, level(gap(m), &month(m, 1, gap)));
            world.check("premium-change-4h", k, m, gap(m) - gap(m - 4));
            let now = world.table.hours[m];
            let settled: Vec<(i64, f64)> = coin
                .funding
                .iter()
                .filter(|s| s.t < now)
                .map(|s| (s.t, f64::from(s.rate) * 1e4))
                .collect();
            let (last, before) = settled.split_last().unwrap();
            world.check("funding", k, m, last.1);
            world.check(
                "funding-7d",
                k,
                m,
                settled.iter().filter(|s| s.0 >= now - 7 * DAY).map(|s| s.1).sum(),
            );
            let recent = before.iter().filter(|s| s.0 >= last.0 - 30 * DAY - HOUR).map(|s| s.1);
            let recent: Vec<f64> = recent.collect();
            world.check("funding-change", k, m, last.1 - mean(&recent));
            world.check("funding-units", k, m, level(last.1, &recent));
            world.check("funding-hours", k, m, 8.0);
            assert_eq!(
                world.table.known("funding", world.table.coin(&coin.name).unwrap(), m),
                Some(last.0)
            );
        }
        // At eight o'clock the settlement of eight o'clock isn't known, whether it is stamped at 8:00:00.000 or later.
        let (m, slot) = (100 * 24 + 8, (100 * 24 + 8) / 8 - 1);
        world.check("funding", k, m, f64::from(coin.funding[slot].rate) * 1e4);
        world.check("funding", k, m + 1, f64::from(coin.funding[slot + 1].rate) * 1e4);
    }
}

/// A rate that stood almost still and then jumps would be hundreds of units. It is five, to either side.
#[test]
fn a_level_is_cut_at_five_units() {
    let mut inputs = made_up(12, 140);
    let m = MOMENTS[1];
    let now = (i64::from(inputs.coins[6].futures[0].hour) + m as i64) * HOUR;
    for (k, sign) in [(6, 1.0), (7, -1.0)] {
        let coin = &mut inputs.coins[k];
        let last = coin.funding.iter().rposition(|s| s.t < now).unwrap();
        for (i, s) in coin.funding.iter_mut().enumerate() {
            s.rate = 1e-4 + 1e-7 * (i % 2) as f32;
        }
        coin.funding[last].rate = sign * 0.01;
        coin.premium[m - 1].c = sign * 0.05;
    }
    let world = World {
        table: Table::build(&inputs),
        inputs,
    };
    for (k, wanted) in [(6, 5.0), (7, -5.0)] {
        for name in ["funding-units", "premium-units", "crowded-longs"] {
            world.check(name, k, m, wanted);
        }
    }
}

/// The facts of T11 and of round 22 that nothing else in the table holds.
#[test]
fn facts_of_the_old_rounds() {
    let world = World::new();
    for k in COINS {
        let slow = Slow {
            inputs: &world.inputs,
            k,
        };
        let rows = &world.inputs.coins[k].futures;
        let bought = |a: usize, b: usize| rows[a..b].iter().map(|r| f64::from(r.bought)).sum::<f64>();
        let sided = |a: usize, b: usize| 2.0 * bought(a, b) / slow.dollars(a, b) - 1.0;
        for m in (MOMENTS[0]..MOMENTS[2]).step_by(131) {
            world.check("one-sided-1h", k, m, sided(m - 1, m));
            world.check("one-sided-7d", k, m, sided(m - 168, m));
            world.check("one-sided-3h-before-1h", k, m, sided(m - 4, m - 1));
            let three = [3, 2, 1].map(|ago| sided(m - ago, m - ago + 1));
            let least = three.iter().map(|x| x.abs()).fold(1.0, f64::min);
            let all = |sign: f64| three.iter().all(|x| x * sign > 0.0);
            let wanted = if all(1.0) {
                least
            } else if all(-1.0) {
                -least
            } else {
                0.0
            };
            world.check("one-sided-3h", k, m, wanted);
            let per_million = slow.moved(m, 168).abs() / (slow.dollars(m - 168, m) / 1e6);
            world.check("week-move-per-dollar", k, m, per_million);
            let top = (0..=12).map(|w| slow.close(m - 1 - 168 * w)).fold(0.0, f64::max);
            world.check("from-weekly-high-12w", k, m, (slow.close(m - 1) / top).ln() * 1e4);
            let size = |a: usize, b: usize| {
                let trades: f64 = rows[a..b].iter().map(|r| f64::from(r.trades)).sum();
                slow.dollars(a, b) / trades
            };
            world.check("trade-size-3h", k, m, (size(m - 3, m) / size(m - 723, m - 3)).ln());
            let usual = slow.dollars(m - 724, m - 4) / 720.0;
            let wanted = (slow.dollars(m - 4, m - 1) / 3.0 / usual).ln();
            world.check("volume-3h-before-1h", k, m, wanted);
            let hour = &rows[m - 1];
            world.check("range-1h", k, m, (f64::from(hour.h) / f64::from(hour.l)).ln() * 1e4);
            let days = (1..=7).filter(|d| sided(m - 24 * d, m - 24 * d + 1) > 0.0).count();
            world.check("same-hour-bought-7d", k, m, days as f64 / 7.0);
            // The nearest of all numbers with two leading digits, by looking at each.
            let price = slow.close(m - 1);
            let all = (-3..6).flat_map(|zeros| (10..=99).map(move |two| f64::from(two) * 10_f64.powi(zeros)));
            let round = all
                .min_by(|a, b| (a - price).abs().total_cmp(&(b - price).abs()))
                .unwrap();
            let got = world.table.fact("round-price").unwrap()[world
                .table
                .at(world.table.coin(&world.inputs.coins[k].name).unwrap(), m)];
            assert!(
                (f64::from(got) - (round / price).ln() * 1e4).abs() < 0.01,
                "{price}: {got}"
            );
        }
    }
    let (table, m) = (&world.table, MOMENTS[1]);
    let sided = table.fact("one-sided-1h").unwrap();
    let others =
        (0..table.coins.len()).filter(|&c| table.busy(c, m) && !["BTCUSDT", "ETHUSDT"].contains(&&*table.coins[c]));
    let signs: Vec<f64> = others
        .map(|c| f64::from(u8::from(sided[table.at(c, m)] > 0.0)))
        .collect();
    world.check("coins-bought-1h", 6, m, mean(&signs));
}

/// London's clocks went forward on 2021-03-28.
#[test]
fn the_hour_of_londons_price() {
    let world = World::new();
    let table = &world.table;
    let list = table.fact("london-price-hour").unwrap();
    for (day, wanted) in [(1, 16), (31 + 28 + 26, 16), (31 + 28 + 27, 15), (120, 15)] {
        for hour in 0..24 {
            let got = list[table.at(table.coin("BTCUSDT").unwrap(), day * 24 + hour)];
            assert_eq!(got == 1.0, hour == wanted, "day {day}, hour {hour}");
        }
    }
}

#[test]
fn open_interest_and_crowded_longs() {
    let world = World::new();
    for k in COINS {
        let coin = &world.inputs.coins[k];
        let held = |m: usize| coin.held[m - 1];
        let change =
            |m: usize, hours: usize| (f64::from(held(m).contracts) / f64::from(held(m - hours).contracts)).ln() * 1e4;
        for m in MOMENTS {
            for (tag, hours) in [("1h", 1), ("4h", 4), ("1d", 24)] {
                world.check(&format!("open-interest-change-{tag}"), k, m, change(m, hours));
                let before = month(m, hours, |m| change(m, hours));
                let place = lower(&before, change(m, hours));
                world.check(&format!("open-interest-change-{tag}-place"), k, m, place);
            }
            let ratio = |m: usize| f64::from(held(m).ratio);
            let units = level(ratio(m), &month(m, 1, ratio));
            world.check("long-short", k, m, ratio(m));
            world.check("long-short-units", k, m, units);
            let at = |name: &str| {
                let row = world.table.at(world.table.coin(&coin.name).unwrap(), m);
                f64::from(world.table.fact(name).unwrap()[row])
            };
            let crowded = (at("funding-units") + at("premium-units")) / 2.0;
            world.check("crowded-longs", k, m, crowded);
        }
        let place = |m: usize| {
            let before: Vec<f64> = (m - 24 - 2159..=m - 24).map(|m| held(m).contracts.into()).collect();
            lower(&before, held(m).contracts.into())
        };
        let m = MOMENTS[1];
        world.check("open-interest-place-90d", k, m, place(m));
        world.check("open-interest-change-3d", k, m, place(m) - place(m - 72));
    }
}

#[test]
fn coinbase_depth_and_forced_sales() {
    let world = World::new();
    for k in COINS {
        let coin = &world.inputs.coins[k];
        let slow = Slow {
            inputs: &world.inputs,
            k,
        };
        let gap = |m: usize| (f64::from(coin.coinbase[m - 1].x) / f64::from(coin.spot[m - 1].c)).ln() * 1e4;
        let moved = |m: usize| (f64::from(coin.coinbase[m - 1].x) / f64::from(coin.coinbase[m - 2].x)).ln() * 1e4;
        let [below, above] = [0, 1].map(|side| {
            move |m: usize| {
                let deep = coin.depth[m - 1];
                f64::from(if side == 0 { deep.below } else { deep.above })
            }
        });
        let both = |m: usize| below(m) + above(m);
        for m in MOMENTS {
            world.check("coinbase-gap", k, m, gap(m));
            world.check("coinbase-gap-change-4h", k, m, gap(m) - gap(m - 4));
            world.check("coinbase-move-1h-units", k, m, moved(m) / sd(&month(m, 1, moved)));
            world.check("depth-below", k, m, (below(m) / mean(&month(m, 1, below))).ln());
            world.check("depth-above", k, m, (above(m) / mean(&month(m, 1, above))).ln());
            world.check("depth-below-change-1h", k, m, (below(m) / below(m - 1)).ln());
            world.check("depth-above-change-1h", k, m, (above(m) / above(m - 1)).ln());
            let before = lower(&month(m - 1, 1, both), both(m - 1));
            world.check("depth-before-1h-place", k, m, before);
            world.check("depth-back-10m", k, m, coin.depth[m - 1].back.into());
            let usual = slow.dollars(m - 721, m - 1) / 720.0;
            world.check("forced-sales-1h", k, m, f64::from(coin.forced[m - 1].x) / usual);
        }
    }
}

/// Around Binance's outages open interest is missing, and then so is every change with such an hour at either end or between.
#[test]
fn a_hole_in_open_interest_breaks_every_change_across_it() {
    let mut inputs = made_up(12, 140);
    let (from, to) = (115 * 24, 115 * 24 + 30); // hours that begin then are missing
    for (i, held) in inputs.coins[6].held.iter_mut().enumerate() {
        if (from..to).contains(&i) {
            held.contracts = f32::NAN;
        }
    }
    // For the source a missing row and an empty one are the same.
    let mut without = inputs.clone();
    without.coins[6].held.retain(|h| !h.contracts.is_nan());
    for table in [Table::build(&inputs), Table::build(&without)] {
        let coin = table.coin("C06USDT").unwrap();
        for (name, hours) in [
            ("open-interest-change-1h", 1),
            ("open-interest-change-4h", 4),
            ("open-interest-change-1d", 24),
            ("open-interest-change-1d-place", 24),
            ("open-interest-change-3d", 72),
        ] {
            let list = table.fact(name).unwrap();
            for m in from - 100..to + 200 {
                // At moment m the change goes from the end of hour m - 1 - hours to the end of hour m - 1.
                let across = m > from && m - 1 - hours < to;
                assert_eq!(list[table.at(coin, m)].is_nan(), across, "{name}, {m}");
            }
        }
        let place = table.fact("open-interest-place-90d").unwrap();
        for m in from - 100..to + 200 {
            assert_eq!(place[table.at(coin, m)].is_nan(), m > from && m <= to, "{m}");
        }
        assert!(!table.fact("crowded-longs").unwrap()[table.at(coin, from + 5)].is_nan());
    }
}

#[test]
fn busy_coins_and_what_they_do_together() {
    let world = World::new();
    let table = &world.table;
    let m = 120 * 24 + 13;
    let midnight = 120 * 24;
    let mut sums: Vec<(f64, &str)> = Vec::new();
    for coin in &world.inputs.coins {
        let from = table.hours[midnight - 720] / HOUR;
        let to = table.hours[midnight] / HOUR;
        let rows = coin.futures.iter().filter(|r| (from..to).contains(&i64::from(r.hour)));
        let recent = rows.clone().any(|r| i64::from(r.hour) >= to - 24 && r.trades > 0.0);
        if recent {
            sums.push((rows.map(|r| f64::from(r.dollars)).sum(), &coin.name));
        }
    }
    sums.sort_by(|a, b| b.0.total_cmp(&a.0));
    assert_eq!(sums.len(), 15, "the third coin died after 105 days");
    for (place, (_, name)) in sums.iter().enumerate() {
        let coin = table.coin(name).or_else(|| table.coin(&format!("{name}#2"))).unwrap();
        // The one that came back in new units is a coin of its own, but by now it has its 30 days too.
        let coin = table.coin(&format!("{name}#2")).unwrap_or(coin);
        for hour in [midnight, m, midnight + 23] {
            assert_eq!(table.place(coin, hour), Some(place), "{name}");
        }
    }
    let others = |hours: usize| -> Vec<f64> {
        let list = table.fact(if hours == 24 { "move-1d" } else { "move-4h" }).unwrap();
        let coins =
            (0..table.coins.len()).filter(|&c| table.busy(c, m) && !["BTCUSDT", "ETHUSDT"].contains(&&*table.coins[c]));
        coins.map(|c| list[table.at(c, m)].into()).collect()
    };
    let moves = others(24);
    assert_eq!(moves.len(), 13);
    world.check(
        "coins-rising-1d",
        6,
        m,
        moves.iter().filter(|x| **x > 0.0).count() as f64 / 13.0,
    );
    world.check("coins-spread-1d", 6, m, sd(&moves));
    world.check("coins-move-4h", 9, m, mean(&others(4)));
    let bitcoin = Slow {
        inputs: &world.inputs,
        k: 0,
    };
    world.check("bitcoin-ahead-1d", 9, m, bitcoin.moved(m, 24) - mean(&moves));
    assert_eq!(table.first_twenty(m).len(), 13);
}

/// No fact knows a halt or a death before it is one, and none outlives it by more than a day.
#[test]
fn halts_and_deaths() {
    let world = World::new();
    let table = &world.table;
    let n = table.hours.len();
    let moves = table.fact("move-1h").unwrap();
    let known = |name: &str, h: usize| !moves[table.at(table.coin(name).unwrap(), h)].is_nan();
    let dies = n * 3 / 4;
    assert!(known("C02USDT", dies) && known("C02USDT", dies + 23) && !known("C02USDT", dies + 24));
    let halt = n / 2;
    assert!(known("C03USDT", halt + 23) && !known("C03USDT", halt + 24));
    assert!(
        !known("C03USDT#2", halt + 49) && known("C03USDT#2", halt + 50),
        "a new coin has no move in its first hour"
    );
    let hour = table.fact("hour-of-day").unwrap();
    assert!(
        hour[table.at(table.coin("C03USDT#2").unwrap(), halt)].is_nan(),
        "not born yet"
    );
    assert!(table.coin("C04USDT#2").is_none(), "ten quiet hours aren't new units");
    let busy = |h: usize| table.busy(table.coin("C02USDT").unwrap(), h);
    assert!(busy(dies) && busy(dies.next_multiple_of(24) + 24 - 1));
    assert!(!busy(dies.next_multiple_of(24) + 24));
}
