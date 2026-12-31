//! A made-up market whose truth is known: what goes with a large move, and what comes after it.

use facts::inputs::{Deep, Gap, Held, Hourly, Inputs, RawCoin, Settled, Single};
use lab_core::day::{DAY, Day, HOUR};
use map_core::numbers::Rng;
use map_crypto::events::market::Source;
use store::map::{FundBar, Hours};

/// Own noise of a coin and noise of the leaders in an hour, bp.
const OWN: f64 = 60.0;
const LEADER: f64 = 50.0;

/// What happens in this market besides noise.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Kind {
    /// Single hours with a large move of the coin itself. Half of them are marked: bought on both markets, open contracts fall, and
    /// the book was thin before. The others are bought with futures only.
    Hourly,
    /// The same for whole days, from midnight to midnight. Marked: spot demand and open contracts go with it.
    Daily,
    /// Moves as large as those of a day, within one hour.
    Crash,
    /// As `Hourly` without the marks, and hours in which seven coins fall together. Those are the marked ones.
    Together,
    /// Falls on the first day of each month. Marked: longs were closed by force.
    Forced,
    /// Contracts that begin to settle every four hours instead of eight, and go back after twenty days.
    Early,
}

#[derive(Clone, Copy, Debug)]
pub struct Truth {
    pub kind: Kind,
    pub from: Day,
    pub days: i64,
    pub seed: u64,
    /// What the coin itself does over the next `span` hours, in the direction of the move: bp after marked ones and after others.
    pub marked: f64,
    pub others: f64,
    pub span: usize,
}

const COINS: usize = 16;

/// One coin's hours: its own part of the move, and what else is seen.
struct Story {
    own: Vec<f64>,
    futures: Vec<f64>,
    spot: Vec<f64>,
    contracts: Vec<f64>,
    thin: Vec<bool>,
    forced: Vec<f64>,
}

impl Truth {
    /// How likely the falls of an hour are, together or forced. More often on the free days, so that a few of them are enough.
    fn chance(&self, h: usize) -> f64 {
        let first_day = Day::at(self.from.start() + h as i64 * HOUR).parts().2 == 1;
        match self.kind {
            Kind::Forced if first_day => 0.12,
            Kind::Forced => 0.0,
            _ if first_day => 0.08,
            _ => 0.008,
        }
    }

    fn story(&self, k: usize, together: &[bool]) -> Story {
        let n = (self.days * 24) as usize;
        let rng = &mut Rng::new(self.seed * 1000 + k as u64);
        let mut s = Story {
            own: (0..n).map(|_| OWN * rng.normal()).collect(),
            futures: (0..n).map(|_| rng.draw() - 0.5).collect(),
            spot: (0..n).map(|_| rng.draw() - 0.5).collect(),
            contracts: (0..n).map(|_| 0.01 * (rng.draw() - 0.5)).collect(),
            thin: vec![false; n],
            forced: (0..n).map(|_| 1e3 * rng.draw()).collect(),
        };
        // Nobody can earn anything by waiting for falls that only go one way: the other hours make up for them.
        let falls = |h: usize| match self.kind {
            Kind::Forced => true,
            Kind::Together => (h + k).is_multiple_of(2),
            _ => false,
        };
        (0..n)
            .filter(|&h| falls(h))
            .for_each(|h| s.own[h] += self.chance(h) * 5.5 * OWN);
        let after = |own: &mut [f64], from: usize, way: f64, marked: bool| {
            let bp = way * if marked { self.marked } else { self.others } / self.span as f64;
            own.iter_mut().skip(from).take(self.span).for_each(|x| *x += bp);
        };
        for h in 0..n {
            let (rare, half, up) = (rng.draw(), rng.draw() < 0.5, rng.draw() < 0.5);
            let (large, way) = (4.0 + 3.0 * rng.draw(), if up { 1.0 } else { -1.0 });
            match self.kind {
                Kind::Hourly if rare < 0.01 => {
                    s.own[h] = way * large * OWN;
                    s.futures[h] = 0.9 * way;
                    s.spot[h] = if half { 0.9 * way } else { -0.3 * way };
                    if half {
                        s.contracts[h] = -0.06;
                        s.thin[h.saturating_sub(1)] = true;
                    }
                    after(&mut s.own, h + 1, way, half);
                }
                Kind::Together if together[h] && (h + k).is_multiple_of(2) => {
                    s.own[h] = -large * OWN;
                    s.forced[h] = 1e6 * (1.0 + rng.draw());
                    after(&mut s.own, h + 1, -1.0, true);
                }
                Kind::Together if rare < 0.01 && !together[h] => {
                    s.own[h] = way * large * OWN;
                    after(&mut s.own, h + 1, way, false);
                }
                Kind::Daily if h % 24 == 0 && rare < 0.08 => {
                    // 20% up or 20% down over the day. Equal steps both ways would make a holder rich, as the steps add up.
                    let step = 1e4 * ((1.0 + 0.2 * way).powf(1.0 / 24.0) - 1.0);
                    for i in h..(h + 24).min(n) {
                        s.own[i] += step;
                        if half {
                            s.spot[i] += 0.4 * way;
                            s.contracts[i] += 0.004;
                        } else {
                            s.contracts[i] -= 0.004;
                        }
                    }
                    after(&mut s.own, h + 24, way, half);
                }
                Kind::Crash if rare < 0.003 => {
                    s.own[h] = 30.0 * way * OWN;
                    after(&mut s.own, h + 1, way, half);
                }
                Kind::Forced if rare < self.chance(h) => {
                    s.own[h] = -large * OWN;
                    if half {
                        s.forced[h] = 1e6 * (1.0 + rng.draw());
                    }
                    after(&mut s.own, h + 1, -1.0, half);
                }
                _ => {}
            }
        }
        s
    }

    /// When a contract settles, with the rate: every eight hours, and from time to time every four.
    fn settlements(&self, k: usize, own: &mut [f64]) -> Vec<Settled> {
        let rng = &mut Rng::new(self.seed * 1000 + 500 + k as u64);
        let mut all = Vec::new();
        let (mut hour, end) = (0, self.days * 24);
        while hour < end {
            let day = hour / 24 + 3 * k as i64;
            let often = self.kind == Kind::Early && day % 45 >= 25;
            let way = if (day / 45 + k as i64) % 2 == 0 { 1.0 } else { -1.0 };
            let first = often && (hour - 1) / 24 + 3 * (k as i64) < day && day % 45 == 25;
            all.push(Settled {
                t: self.from.start() + hour * HOUR + 3,
                rate: (way * 3e-4 * (0.5 + rng.draw())) as f32,
            });
            if first {
                // Known an hour later. The next settlement is the first one that comes sooner.
                let from = hour as usize + 5;
                let bp = -way * self.marked / self.span as f64;
                own.iter_mut().skip(from).take(self.span).for_each(|x| *x += bp);
            }
            hour += if often { 4 } else { 8 };
        }
        all
    }

    pub fn inputs(&self) -> Inputs {
        let n = (self.days * 24) as usize;
        let rng = &mut Rng::new(self.seed);
        let first = (self.from.start() / HOUR) as i32;
        let bitcoin: Vec<f64> = (0..n).map(|_| LEADER * rng.normal()).collect();
        let ether: Vec<f64> = bitcoin.iter().map(|b| 0.9 * b + 0.8 * LEADER * rng.normal()).collect();
        let together: Vec<bool> = (0..n).map(|h| rng.draw() < self.chance(h)).collect();
        let coin = |k: usize| {
            let mut story = self.story(k, &together);
            let funding = self.settlements(k, &mut story.own);
            let noise = &mut Rng::new(self.seed * 1000 + 700 + k as u64);
            let mut raw = RawCoin {
                name: match k {
                    0 => "BTCUSDT".into(),
                    1 => "ETHUSDT".into(),
                    k => format!("C{k:02}USDT"),
                },
                funding,
                ..RawCoin::default()
            };
            let (mut price, mut contracts) = (100.0_f64, 1e6_f64);
            for h in 0..n {
                let hour = first + h as i32;
                let bp = match k {
                    0 => bitcoin[h],
                    1 => ether[h],
                    k => 0.5 * bitcoin[h] + 0.05 * k as f64 * ether[h] + story.own[h],
                };
                let open = price;
                // Steps in simple returns: with steps in logs every holder would gain half the variance, 20 bp a day here.
                price *= 1.0 + bp / 1e4;
                let bar = |usual: f64, demand: f64, noise: &mut Rng| Hourly {
                    hour,
                    o: open as f32,
                    h: open.max(price) as f32,
                    l: open.min(price) as f32,
                    c: price as f32,
                    dollars: (usual * (0.9 + 0.2 * noise.draw())) as f32,
                    trades: 100.0,
                    bought: (usual * (1.0 + demand.clamp(-0.9, 0.9)) / 2.0) as f32,
                };
                let usual = 1e7 * (30 - k) as f64;
                raw.futures.push(bar(usual, story.futures[h], noise));
                raw.spot.push(bar(0.4 * usual, story.spot[h], noise));
                raw.premium.push(Gap {
                    hour,
                    c: (1e-3 * (noise.draw() - 0.5)) as f32,
                });
                contracts *= story.contracts[h].exp();
                raw.held.push(Held {
                    hour,
                    contracts: contracts as f32,
                    ratio: 1.0,
                });
                let depth = 1e6 * if story.thin[h] { 0.3 } else { 0.9 + 0.2 * noise.draw() };
                raw.depth.push(Deep {
                    hour,
                    below: depth as f32,
                    above: depth as f32,
                    back: 0.5,
                });
                if Day::at(i64::from(hour) * HOUR).parts().2 == 1 {
                    raw.forced.push(Single {
                        hour,
                        x: story.forced[h] as f32,
                    });
                }
            }
            raw
        };
        Inputs {
            from: self.from.start(),
            to: self.from.start() + self.days * DAY,
            coins: (0..COINS).map(coin).collect(),
        }
    }
}

/// Inputs that are there already, or none.
pub struct Given {
    pub inputs: Inputs,
    pub funds: [Vec<FundBar>; 2],
}

impl Given {
    pub fn new(inputs: Inputs) -> Self {
        Self {
            inputs,
            funds: Default::default(),
        }
    }
}

impl Source for Given {
    fn inputs(&self) -> Result<Inputs, String> {
        Ok(self.inputs.clone())
    }

    fn hours(&self, contract: &str) -> Result<Vec<Hourly>, String> {
        let coin = self.inputs.coins.iter().find(|c| c.name == contract);
        Ok(coin.expect("made up").futures.clone())
    }

    fn fund(&self, ticker: &str) -> Result<Vec<FundBar>, String> {
        Ok(self.funds[usize::from(ticker != "QQQ")].clone())
    }

    fn words(&self) -> String {
        "made up".into()
    }
}

/// Ether hangs on Bitcoin, Nasdaq and the dollar, and `back` of its rest of an hour comes back in the next one. The funds trade on
/// weekdays from 14:30 to 21:00 UTC. In the third minute after every full hour and in a quarter of the others the dollar has no trade.
pub fn session_market(from: Day, days: i64, back: f64, seed: u64) -> Given {
    let rng = &mut Rng::new(seed);
    let n = (days * 24) as usize;
    let first = (from.start() / HOUR) as i32;
    let (mut funds, mut last) = ([Vec::new(), Vec::new()], [300.0_f64, 25.0]);
    let (mut prices, mut rest) = ([40_000.0_f64, 3000.0], 0.0);
    let mut rows: [Vec<Hourly>; 2] = Default::default();
    for h in 0..n {
        let t = from.start() + h as i64 * HOUR;
        let weekday = !Day::at(t).is_weekend();
        let mut moved = [0.0; 2];
        for minute in 0..60 {
            let at = t + minute * 60_000;
            let of_day = at.rem_euclid(DAY) / 60_000;
            if !weekday || !(870..1260).contains(&of_day) {
                continue;
            }
            for (k, scatter) in [4.0, 1.5].into_iter().enumerate() {
                let bp = scatter * rng.normal();
                moved[k] += bp;
                let open = last[k];
                last[k] *= (bp / 1e4).exp();
                if k == 1 && (minute == 2 || rng.draw() < 0.25) {
                    continue;
                }
                funds[k].push(FundBar {
                    t: at,
                    known: at + 60_000,
                    open,
                    high: open.max(last[k]),
                    low: open.min(last[k]),
                    close: last[k],
                    shares: 100.0,
                    trades: 10.0,
                    hours: Hours::Regular,
                });
            }
        }
        let bitcoin = LEADER * rng.normal();
        rest = -back * rest + 30.0 * rng.normal();
        let ether = 1.1 * bitcoin + 0.8 * moved[0] - 1.5 * moved[1] + rest;
        for (k, bp) in [bitcoin, ether].into_iter().enumerate() {
            let open = prices[k];
            prices[k] *= (bp / 1e4).exp();
            rows[k].push(Hourly {
                hour: first + h as i32,
                o: open as f32,
                h: open.max(prices[k]) as f32,
                l: open.min(prices[k]) as f32,
                c: prices[k] as f32,
                dollars: 1e8,
                trades: 1000.0,
                bought: 5e7,
            });
        }
    }
    let coins = ["BTCUSDT", "ETHUSDT"]
        .into_iter()
        .zip(rows)
        .map(|(name, futures)| RawCoin {
            name: name.into(),
            futures,
            ..RawCoin::default()
        });
    let inputs = Inputs {
        from: from.start(),
        to: from.start() + days * DAY,
        coins: coins.collect(),
    };
    Given { inputs, funds }
}
