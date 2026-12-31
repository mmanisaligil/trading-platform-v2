//! Made-up coins, and another future for real or made-up inputs.
#![allow(dead_code)] // each test file uses its own part

use facts::{
    Table,
    inputs::{Gap, Hourly, Inputs, RawCoin, Settled},
};

pub const HOUR: i64 = 3_600_000;
pub const DAY: i64 = 24 * HOUR;

/// Even numbers from 0 to 1, always the same ones.
pub struct Rand(pub u64);

impl Rand {
    pub fn draw(&mut self) -> f64 {
        self.0 = self
            .0
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        (self.0 >> 33) as f64 / (1_u64 << 31) as f64
    }
    pub fn below(&mut self, n: usize) -> usize {
        (self.draw() * n as f64) as usize
    }
}

/// `coins` coins over so many days from 2021-01-01 on. The first two are Bitcoin and Ether, the others follow them. The third one
/// dies, the fourth is halted for two days and comes back in new units, the fifth is quiet for ten hours and begins later.
pub fn made_up(coins: usize, days: i64) -> Inputs {
    let from = 1_609_459_200_000;
    let hours = (days * 24) as usize;
    let first = (from / HOUR) as i32;
    let mut rand = Rand(1);
    let market: Vec<[f64; 2]> = (0..hours)
        .map(|_| {
            let bitcoin = (rand.draw() - 0.5) * 0.02;
            [bitcoin, 0.8 * bitcoin + (rand.draw() - 0.5) * 0.01]
        })
        .collect();
    let coin = |k: usize| {
        let name = match k {
            0 => "BTCUSDT".to_owned(),
            1 => "ETHUSDT".to_owned(),
            k => format!("C{k:02}USDT"),
        };
        let mut raw = RawCoin {
            name,
            ..RawCoin::default()
        };
        let mut price = 100.0 * (k + 1) as f64;
        for (i, m) in market.iter().enumerate() {
            let alive = match k {
                2 => i < hours * 3 / 4,
                3 => !(hours / 2..hours / 2 + 48).contains(&i),
                4 => i > 200 && !(1000..1010).contains(&i),
                _ => true,
            };
            if k == 3 && i == hours / 2 {
                price *= 10.0;
            }
            let step = match k {
                0 => m[0],
                1 => m[1],
                k => 0.3 * m[0] + 0.1 * k as f64 * m[1] + (rand.draw() - 0.5) * 0.02,
            };
            let o = price;
            if alive {
                price *= 1.0 + step;
            }
            let hour = first + i as i32;
            let dollars = 1e6 * (0.5 + rand.draw()) * (30 - k) as f64;
            let bar = |dollars: f64, bought: f64, trades: f64| Hourly {
                hour,
                o: o as f32,
                h: (o.max(price) * (1.0 + 0.001 * trades.min(1.0))) as f32,
                l: (o.min(price) * (1.0 - 0.001 * trades.min(1.0))) as f32,
                c: price as f32,
                dollars: dollars as f32,
                trades: trades as f32,
                bought: bought as f32,
            };
            let (spot, a, b) = (dollars * 0.4 * (0.5 + rand.draw()), rand.draw(), rand.draw());
            if alive {
                raw.futures
                    .push(bar(dollars, dollars * a, (100.0 * (1.0 + rand.draw())).floor()));
                raw.spot.push(bar(spot, spot * b, 50.0));
            } else if k != 4 {
                raw.futures.push(bar(0.0, 0.0, 0.0)); // Binance goes on printing flat bars
            }
            raw.premium.push(Gap {
                hour,
                c: ((rand.draw() - 0.5) * 0.001) as f32,
            });
            if i % 8 == 0 {
                raw.funding.push(Settled {
                    t: i64::from(hour) * HOUR + (i % 3) as i64 * 2,
                    rate: ((rand.draw() - 0.3) * 0.0005) as f32,
                });
            }
        }
        raw
    };
    Inputs {
        from,
        to: from + days * DAY,
        coins: (0..coins).map(coin).collect(),
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Change {
    /// Every number is another one, and some hours have no trade.
    Values,
    /// Nothing comes any more.
    Cut,
    /// Everything comes an hour later.
    Later,
    /// A third of the coins stop trading within two days, a third are halted for thirty hours and come back at a tenth of the price.
    Halts,
}

pub const CHANGES: [Change; 4] = [Change::Values, Change::Cut, Change::Later, Change::Halts];

/// The same past, and another future from `cut` on.
pub fn other(inputs: &Inputs, cut: i64, change: Change, rand: &mut Rand) -> Inputs {
    let last = (inputs.to / HOUR) as i32;
    let known = |hour: i32| (i64::from(hour) + 1) * HOUR <= cut;
    let mut out = inputs.clone();
    for coin in &mut out.coins {
        let from = (cut / HOUR) as i32;
        let (kind, start) = (rand.below(3), from + rand.below(48) as i32);
        let mut bars = |rows: &mut Vec<Hourly>| {
            let mut new = Vec::with_capacity(rows.len());
            for &old in rows.iter() {
                let mut b = old;
                if known(b.hour) {
                    new.push(b);
                    continue;
                }
                match change {
                    Change::Cut => continue,
                    Change::Later => b.hour += 1,
                    Change::Values => {
                        for x in [&mut b.o, &mut b.h, &mut b.l, &mut b.c, &mut b.dollars, &mut b.trades] {
                            *x *= (0.5 + rand.draw()) as f32;
                        }
                        b.bought = b.dollars * rand.draw() as f32;
                        if rand.draw() < 0.05 {
                            (b.trades, b.dollars, b.bought) = (0.0, 0.0, 0.0);
                        }
                    }
                    Change::Halts if b.hour >= start => match kind {
                        0 => (b.trades, b.dollars, b.bought) = (0.0, 0.0, 0.0),
                        1 if b.hour < start + 30 => continue,
                        1 => [&mut b.o, &mut b.h, &mut b.l, &mut b.c]
                            .into_iter()
                            .for_each(|x| *x /= 10.0),
                        _ => {}
                    },
                    Change::Halts => {}
                }
                if b.hour < last {
                    new.push(b);
                }
            }
            *rows = new;
        };
        bars(&mut coin.futures);
        bars(&mut coin.spot);
        coin.premium.retain(|g| known(g.hour) || change != Change::Cut);
        for g in coin.premium.iter_mut().filter(|g| !known(g.hour)) {
            match change {
                Change::Values => g.c = g.c * (0.5 + rand.draw()) as f32 + 0.0001,
                Change::Later => g.hour += 1,
                _ => {}
            }
        }
        coin.premium.retain(|g| g.hour < last);
        // A settlement stamped at the very moment of the cut isn't known at it.
        coin.funding.retain(|s| s.t < cut || change != Change::Cut);
        for s in coin.funding.iter_mut().filter(|s| s.t >= cut) {
            match change {
                Change::Values => s.rate = s.rate * (0.5 + rand.draw()) as f32 + 0.0001,
                Change::Later => s.t += HOUR,
                _ => {}
            }
        }
        coin.funding.retain(|s| s.t < inputs.to);
    }
    out
}

/// What the comparison of two futures found, one entry for each fact of the table and a last one for the list of busy coins.
#[derive(Clone, Debug, Default)]
pub struct Found {
    /// Rows up to the cut that differ, the first few in words.
    pub leaks: Vec<String>,
    /// Facts with a row after the cut that differs.
    pub moved: Vec<String>,
}

fn same(a: f32, b: f32) -> bool {
    a.to_bits() == b.to_bits() || (a.is_nan() && b.is_nan())
}

/// Compares every row of both tables, coin by coin and by name: a coin that only one of them has must not be known in the
/// other's past.
pub fn compare(a: &Table, b: &Table, cut: i64) -> Found {
    let n = a.hours.len();
    assert_eq!(a.hours, b.hours);
    let past = a.hours.partition_point(|&t| t <= cut);
    let mut names: Vec<&String> = a.coins.iter().chain(&b.coins).collect();
    names.sort();
    names.dedup();
    let pairs: Vec<(&String, Option<usize>, Option<usize>)> =
        names.iter().map(|name| (*name, a.coin(name), b.coin(name))).collect();
    let mut found = Found::default();
    let mut look = |fact: &str, x: &dyn Fn(usize, usize) -> f32, y: &dyn Fn(usize, usize) -> f32| {
        let mut moved = false;
        for &(name, i, j) in &pairs {
            let at = |which: Option<usize>, get: &dyn Fn(usize, usize) -> f32, h| which.map_or(f32::NAN, |c| get(c, h));
            for h in 0..n {
                let (p, q) = (at(i, x, h), at(j, y, h));
                if same(p, q) {
                    continue;
                }
                if h < past {
                    found.leaks.push(format!(
                        "{fact}, {name}, {} hours before the cut: {p} or {q}",
                        past - 1 - h
                    ));
                    break;
                }
                moved = true;
                break;
            }
        }
        if moved {
            found.moved.push(fact.to_owned());
        }
    };
    for fact in a.facts() {
        let (x, y) = (a.compute(&fact.name).unwrap(), b.compute(&fact.name).unwrap());
        look(&fact.name, &|c, h| x[a.at(c, h)], &|c, h| y[b.at(c, h)]);
    }
    let place = |t: &Table, c, h| t.place(c, h).map_or(f32::NAN, |p| p as f32);
    look("the busy coins", &|c, h| place(a, c, h), &|c, h| place(b, c, h));
    found
}
