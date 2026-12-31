//! Made-up coins, and another future for real or made-up inputs.
#![allow(dead_code)] // each test file uses its own part

use facts::inputs::{Deep, Gap, Held, Hourly, Inputs, RawCoin, Settled, Single};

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
        let (mut holders, mut contracts) = (Rand(1000 + k as u64), 1e6);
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
                let mut own = bar(spot, spot * b, 50.0);
                own.c *= 1.0 + 0.002 * holders.draw() as f32;
                raw.spot.push(own);
            } else if k != 4 {
                raw.futures.push(bar(0.0, 0.0, 0.0)); // Binance goes on printing flat bars
            }
            raw.premium.push(Gap {
                hour,
                c: ((rand.draw() - 0.5) * 0.001) as f32,
            });
            contracts *= 1.0 + (holders.draw() - 0.5) * 0.03;
            raw.held.push(Held {
                hour,
                contracts: contracts as f32,
                ratio: (1.0 + holders.draw()) as f32,
            });
            raw.depth.push(Deep {
                hour,
                below: (1e6 * (1.0 + holders.draw())) as f32,
                above: (1e6 * (1.0 + holders.draw())) as f32,
                back: holders.draw() as f32,
            });
            raw.coinbase.push(Single {
                hour,
                x: (price * (1.0 + 0.002 * holders.draw())) as f32,
            });
            raw.forced.push(Single {
                hour,
                x: (1e4 * holders.draw()) as f32,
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
        coin.held.retain(|b| known(b.hour) || change != Change::Cut);
        for b in coin.held.iter_mut().filter(|b| !known(b.hour)) {
            match change {
                Change::Values => {
                    b.contracts *= (0.5 + rand.draw()) as f32;
                    b.ratio *= (0.5 + rand.draw()) as f32;
                }
                Change::Later => b.hour += 1,
                _ => {}
            }
        }
        coin.held.retain(|b| b.hour < last);
        coin.depth.retain(|b| known(b.hour) || change != Change::Cut);
        for b in coin.depth.iter_mut().filter(|b| !known(b.hour)) {
            match change {
                Change::Values => {
                    for x in [&mut b.below, &mut b.above, &mut b.back] {
                        *x *= (0.5 + rand.draw()) as f32;
                    }
                }
                Change::Later => b.hour += 1,
                _ => {}
            }
        }
        coin.depth.retain(|b| b.hour < last);
        for list in [&mut coin.coinbase, &mut coin.forced] {
            list.retain(|b| known(b.hour) || change != Change::Cut);
            for b in list.iter_mut().filter(|b| !known(b.hour)) {
                match change {
                    Change::Values => b.x = b.x * (0.5 + rand.draw()) as f32 + 1.0,
                    Change::Later => b.hour += 1,
                    _ => {}
                }
            }
            list.retain(|b| b.hour < last);
        }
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
