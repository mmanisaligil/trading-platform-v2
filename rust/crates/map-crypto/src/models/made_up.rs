//! Made-up markets with a known answer, for the tests: the four years of the map, hour by hour, with coins that die, are halted, come
//! back in new units, begin late and stand still for hours. It stands here and not beside the tests because they are compiled without
//! optimization.

use facts::inputs::{Gap, Held, Hourly, Inputs, RawCoin, Settled, Single};
use lab_core::day::{DAY, Day, HOUR};
use map_core::numbers::Rng;

/// What comes after what, and how strongly. Everything not named here is noise.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Plant {
    Nothing,
    /// Each hour moves by so many bp for each unit of the spot demand of the four hours before.
    Demand(f64),
    /// ... for each scatter of the last premium.
    Premium(f64),
    /// So many bp up an hour while the premium is far from zero, on either side, and down while it is near.
    PremiumBent(f64),
    /// ... for each scatter of the change of open interest over four hours.
    Interest(f64),
    /// ... for each scatter of Coinbase's gap, Bitcoin and Ether only.
    Coinbase(f64),
    /// ... for each scatter of Ether's spot demand of a day, Ether only.
    EtherDemand(f64),
    /// So many bp up an hour in Ether when it has moved far from Bitcoin in a week, in either direction, and down when it hasn't.
    EtherBent(f64),
    /// A day's volatility grows by this logarithm for each unit by which the logarithm of a coin's volume rose over three days.
    Volume(f64),
    /// The same for the size of that change, without its sign.
    VolumeBent(f64),
    /// A day's own scatter of all coins grows by this logarithm when the share of rising coins has grown by one over three days.
    Breadth(f64),
    /// Three states of volatility. Leaving the calm and the middle one gets likelier when volume has risen.
    Regimes,
    /// After a premium above zero a coin mostly rises a little and sometimes falls a lot; after one below zero the other way round.
    /// Decided every fourth hour.
    Skew,
}

/// How many coins. Bitcoin and Ether are the first two.
pub const COINS: usize = 16;
const START: i64 = Day::of(2020, 1, 1).start();
const DAYS: usize = 1461;
const HOURS: usize = DAYS * 24;

/// The coin that dies, the one that is halted and comes back in new units, the one that begins late and often stands still.
pub const DEAD: usize = 5;
pub const BACK: usize = 6;
pub const QUIET: usize = 7;
/// Scatter of the premium, as a share.
const GAP: f64 = 0.0004;

pub fn name(k: usize) -> String {
    match k {
        0 => "BTCUSDT".into(),
        1 => "ETHUSDT".into(),
        k => format!("C{k:02}USDT"),
    }
}

/// Is there a trade in this hour?
fn trades(k: usize, hour: usize) -> bool {
    match k {
        DEAD => hour < HOURS * 5 / 8,
        BACK => !(HOURS / 2..HOURS / 2 + 60).contains(&hour),
        // Every eleventh hour nobody trades.
        QUIET => hour > 300 * 24 && hour % 11 != 3,
        _ => true,
    }
}

struct Maker {
    rng: Rng,
    raw: RawCoin,
    /// Logarithm of the price in bp, at the end of each hour.
    path: Vec<f64>,
    gap: f64,
    coinbase: f64,
    contracts: Vec<f64>,
    /// Of each hour: dollars bought minus sold on the spot market, over its usual trading.
    pressed: Vec<f64>,
    /// Logarithm of a day's volume, and its volatility.
    volume: Vec<f64>,
    wild: f64,
    state: usize,
    skewed: f64,
}

impl Maker {
    fn new(k: usize, seed: u64) -> Self {
        Self {
            rng: Rng::new(seed.wrapping_mul(1000) + k as u64),
            raw: RawCoin {
                name: name(k),
                ..RawCoin::default()
            },
            path: Vec::with_capacity(HOURS),
            gap: 0.0,
            coinbase: 0.0,
            contracts: vec![0.0],
            pressed: Vec::with_capacity(HOURS),
            volume: Vec::new(),
            wild: 0.0,
            state: 0,
            skewed: 0.0,
        }
    }

    /// How much volume rose over the last three days, without the day that begins now.
    fn risen(&self) -> f64 {
        let n = self.volume.len();
        if n < 5 {
            0.0
        } else {
            self.volume[n - 2] - self.volume[n - 5]
        }
    }

    fn day(&mut self, plant: Plant) {
        let last = self.volume.last().copied().unwrap_or(0.0);
        let next = 0.6 * last + 0.4 * self.rng.normal();
        self.volume.push(next);
        let risen = self.risen();
        self.wild = 0.6 * self.wild + 0.15 * self.rng.normal();
        self.wild += match plant {
            Plant::Volume(g) => g * risen,
            Plant::VolumeBent(g) => g * (risen.abs() - 0.5),
            _ => 0.0,
        };
        if plant == Plant::Regimes {
            let leave = 1.0 / (1.0 + (2.5 - 3.0 * risen).exp());
            let (stay, draw) = (1.0 - leave, self.rng.draw());
            self.state = match self.state {
                0 if draw > stay => 1,
                1 if draw > stay => 2,
                1 if draw < 0.15 => 0,
                2 if draw < 0.25 => 1,
                other => other,
            };
            self.wild = [-0.7, 0.0, 0.9][self.state] + 0.1 * self.rng.normal();
        }
    }

    fn sum(&self, hours: usize) -> f64 {
        self.pressed[self.pressed.len().saturating_sub(hours)..]
            .iter()
            .sum::<f64>()
            / hours as f64
    }

    /// What is planted for the hour that begins now, from what is known now.
    fn drift(&mut self, k: usize, hour: usize, plant: Plant, bitcoin: &[f64]) -> f64 {
        let far = |x: f64, far: f64, by: f64| if x.abs() > far { by } else { -by };
        match plant {
            Plant::Demand(b) => b * self.sum(4),
            Plant::Premium(b) => b * self.gap / GAP,
            Plant::PremiumBent(b) => far(self.gap / GAP, 0.67, b),
            Plant::Interest(b) => {
                let n = self.contracts.len();
                b * (self.contracts[n - 1] - self.contracts[n.saturating_sub(5)]) / 0.02
            }
            Plant::Coinbase(b) if k < 2 => b * self.coinbase,
            Plant::EtherDemand(b) if k == 1 => b * self.sum(24) / 0.2 * 24_f64.sqrt(),
            Plant::EtherBent(b) if k == 1 && hour > 170 => {
                let week = |path: &[f64]| path[hour - 1] - path[hour - 169];
                far(week(&self.path) - week(bitcoin), 300.0, b)
            }
            Plant::Skew => {
                if hour.is_multiple_of(4) {
                    let small = self.rng.draw() < 0.7;
                    // A fall of 600 bp is beyond one unit, so the stop makes it smaller, but it stays the larger part.
                    let rare = if small { 25.0 } else { -150.0 };
                    self.skewed = if self.gap > 0.0 { rare } else { -rare };
                }
                self.skewed
            }
            _ => 0.0,
        }
    }

    fn hour(&mut self, k: usize, hour: usize, moved: f64) {
        let before = self.path.last().copied().unwrap_or(0.0);
        let alive = trades(k, hour);
        // Halted: the price stands still. The first price after it is that of the new units.
        let now = if alive { before + moved } else { before };
        self.path.push(now);
        let units = if k == BACK && hour >= HOURS / 2 { 10.0 } else { 1.0 };
        let price = |path: f64| 100.0 * units * (k + 1) as f64 * (path / 1e4).exp();
        let (o, c) = (price(before), price(now));
        let busy = self.volume.last().copied().unwrap_or(0.0).exp();
        let dollars = 1e6 * (COINS + 4 - k) as f64 * busy * (0.3 * self.rng.normal()).exp();
        let number = (hour as i64 + START / HOUR) as i32;
        let share = 0.2 * self.rng.normal().clamp(-3.0, 3.0);
        let beyond = 3.0 * self.rng.draw();
        let bar = |dollars: f64, share: f64| Hourly {
            hour: number,
            o: o as f32,
            h: (o.max(c) * (1.0 + beyond / 1e4)) as f32,
            l: (o.min(c) * (1.0 - beyond / 1e4)) as f32,
            c: c as f32,
            dollars: dollars as f32,
            trades: (dollars / 1e3) as f32,
            bought: (dollars * (0.5 + share / 2.0)) as f32,
        };
        let other = 0.2 * self.rng.normal().clamp(-3.0, 3.0);
        let spot = 0.4 * dollars;
        if alive {
            self.raw.futures.push(bar(dollars, share));
            // The spot market closes a little beside the contract.
            let beside = 1.0 + 2.0 * self.rng.normal() / 1e4;
            self.raw.spot.push(Hourly {
                c: (c * beside) as f32,
                ..bar(spot, other)
            });
            self.pressed.push(other);
        } else {
            self.raw.futures.push(Hourly {
                dollars: 0.0,
                trades: 0.0,
                bought: 0.0,
                h: o as f32,
                l: o as f32,
                c: o as f32,
                ..bar(0.0, 0.0)
            });
            self.pressed.push(0.0);
        }
        self.gap = 0.95 * self.gap + GAP * (1.0_f64 - 0.95 * 0.95).sqrt() * self.rng.normal();
        self.raw.premium.push(Gap {
            hour: number,
            c: self.gap as f32,
        });
        let last = *self.contracts.last().expect("a first one");
        self.contracts.push(0.999 * last + 0.01 * self.rng.normal());
        self.raw.held.push(Held {
            hour: number,
            contracts: (1e6 * self.contracts[self.contracts.len() - 1].exp()) as f32,
            ratio: (1.0 + 0.1 * self.rng.normal()) as f32,
        });
        if k < 2 {
            self.coinbase = 0.95 * self.coinbase + (1.0_f64 - 0.95 * 0.95).sqrt() * self.rng.normal();
            self.raw.coinbase.push(Single {
                hour: number,
                x: (c * (1.0 + 5.0 * self.coinbase / 1e4)) as f32,
            });
        }
        if hour.is_multiple_of(8) {
            self.raw.funding.push(Settled {
                t: START + hour as i64 * HOUR + (hour % 3) as i64 * 2,
                rate: (1e-4 * self.rng.normal()) as f32,
            });
        }
    }
}

/// A market of [`COINS`] coins over the four years of the map.
pub fn market(plant: Plant, seed: u64) -> Inputs {
    let mut rng = Rng::new(seed);
    let mut coins: Vec<Maker> = (0..COINS).map(|k| Maker::new(k, seed)).collect();
    // The share of the coins that rose on each day.
    let mut rising: Vec<f64> = Vec::new();
    let mut apart = 0.0;
    for hour in 0..HOURS {
        if hour.is_multiple_of(24) {
            if hour >= 24 {
                let rose = |c: &&Maker| c.path[hour - 1] > if hour > 24 { c.path[hour - 25] } else { 0.0 };
                rising.push(coins[2..].iter().filter(rose).count() as f64 / (COINS - 2) as f64);
            }
            apart = match (plant, &rising[..]) {
                (Plant::Breadth(g), [.., then, _, _, now]) => g * (now - then),
                _ => 0.0,
            };
            coins.iter_mut().for_each(|c| c.day(plant));
        }
        let all = 30.0 * rng.normal();
        for k in 0..COINS {
            let (before, rest) = coins.split_at_mut(k);
            let coin = &mut rest[0];
            let bitcoin: &[f64] = before.first().map_or(&[], |b| &b.path);
            let drift = coin.drift(k, hour, plant, bitcoin);
            let own = if k == 0 { 20.0 } else { 45.0 };
            // Under a skewed market the four hours of a block hide in little else.
            let own = if plant == Plant::Skew { 0.3 * own } else { own };
            let all = if plant == Plant::Skew { 0.3 * all } else { all };
            let scatter = own * (coin.wild + if k < 2 { 0.0 } else { apart }).exp();
            let noise = scatter * coin.rng.normal();
            // Bitcoin's volatility must not hide that of the coins.
            let wild = coin.wild.exp();
            coin.hour(k, hour, all * wild + noise + drift);
        }
    }
    let mut raw: Vec<RawCoin> = coins.into_iter().map(|c| c.raw).collect();
    // Before its first trade a coin has no bars at all, and a dead one keeps its flat ones.
    let first = (START / HOUR) as i32 + 300 * 24;
    raw[QUIET].futures.retain(|b| b.hour > first);
    raw.sort_by(|a, b| a.name.cmp(&b.name));
    Inputs {
        from: START,
        to: START + DAYS as i64 * DAY,
        coins: raw,
    }
}
