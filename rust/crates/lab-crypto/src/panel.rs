//! Hourly history of every USDT coin contract that ever traded on Binance, delisted ones included, after
//! `lab/crypto/panel.js`. A view at a moment can only look back.
//!
//! Hours are counted from 1 September 2019. Bar h covers [h, h+1) and is known at h+1, so at hour H the newest
//! known bar is H - 1. A coin lives from its first to its last hour with a trade: Binance keeps printing flat bars
//! and funding after that, and they are cut off. A day without trades is a halt. A coin that stops trading is closed
//! at its last price. A contract that comes back after a halt at less than 60% or more than 1.67 times the old price
//! was relisted in new units: it becomes a new contract (BNXUSDT#2) with its own age.
//!
//! **One look ahead, kept from the JavaScript:** a halt or a last trade is taken out from its first quiet hour on,
//! although nobody knows for a day that it is one. Coins vanish a few hours early. The leak check changes the finished
//! panel and can't see it. For T19 it means 8 bets fewer in 5,418; a new theory shouldn't inherit it.
//!
//! Only what T19 and T29 read is kept: opens, lows, closes, dollar volume, trades and funding. The JavaScript panel also
//! has highs, buyers' volume and the premium; the first theory that needs one adds it here.

use std::collections::HashMap;

use lab_core::{
    clock::{Change, Future, World},
    day::{Day, HOUR},
    sealed::Market,
};
use rayon::prelude::*;
use store::Crypto;

use crate::not_coins::is_coin;

const HOUR0: i64 = Day::of(2019, 9, 1).start() / HOUR;
/// Hours without a trade that make a halt.
const HALT: usize = 24;

/// What happened in each hour of a coin; not a number while it was halted. Prices and volumes are single precision, as in
/// the JavaScript.
#[derive(Clone, Debug, Default)]
pub struct Bars {
    pub o: Vec<f32>,
    pub l: Vec<f32>,
    pub c: Vec<f32>,
    /// In dollars.
    pub volume: Vec<f32>,
    pub trades: Vec<f32>,
}

impl Bars {
    fn each(&mut self, change: impl FnMut(&mut Vec<f32>)) {
        [
            &mut self.o,
            &mut self.l,
            &mut self.c,
            &mut self.volume,
            &mut self.trades,
        ]
        .into_iter()
        .for_each(change);
    }
}

/// What was settled at the start of each hour. One longer than the bars: the last hour can end with a settlement.
#[derive(Clone, Debug)]
pub struct Funding {
    /// The rates of that hour, added up.
    pub rate: Vec<f64>,
    /// Does the exchange have a record of that hour? A rate can be zero.
    pub record: Vec<bool>,
}

impl Funding {
    pub fn none(hours: usize) -> Self {
        Self {
            rate: vec![0.0; hours + 1],
            record: vec![false; hours + 1],
        }
    }

    pub fn add(&mut self, hour: usize, rate: f64) {
        self.rate[hour] += rate;
        self.record[hour] = true;
    }
}

/// Hour i of a coin is hour `first` + i.
#[derive(Clone, Debug)]
pub struct Coin {
    pub sym: String,
    pub first: i64,
    pub bars: Bars,
    paid: Funding,
    /// Running total of the volume: hours 0 to i - 1.
    volumes: Vec<f64>,
    /// Funding paid by one coin (not one dollar) up to and including the start of hour i: rate times price then.
    bill: Vec<f64>,
}

impl Coin {
    pub fn new(sym: String, first: i64, mut bars: Bars, paid: Funding) -> Self {
        let n = bars.o.len();
        bars.each(|x| assert_eq!(x.len(), n, "lists of different length"));
        assert_eq!(
            (paid.rate.len(), paid.record.len()),
            (n + 1, n + 1),
            "lists of different length"
        );
        let mut coin = Self {
            sym,
            first,
            bars,
            paid,
            volumes: vec![0.0; n + 1],
            bill: vec![0.0; n + 1],
        };
        for i in 0..n {
            coin.volumes[i + 1] = coin.volumes[i] + jsnum::or(coin.bars.volume[i].into(), 0.0);
        }
        let mut bill = 0.0;
        for i in 0..=n {
            let rate = coin.paid.rate[i];
            let price = match coin.bars.o.get(i) {
                Some(&open) if open > 0.0 => open.into(),
                _ if rate != 0.0 => coin.last_close(i),
                _ => 0.0,
            };
            bill = jsnum::or(bill, 0.0) + if rate == 0.0 { 0.0 } else { rate * price };
            coin.bill[i] = bill;
        }
        coin
    }

    pub fn bill(&self) -> &[f64] {
        &self.bill
    }

    /// Hours from its first trade to its last.
    pub fn hours(&self) -> usize {
        self.bars.o.len()
    }

    /// The last close before hour i; not a number when there is none.
    fn last_close(&self, i: usize) -> f64 {
        self.bars.c[..i]
            .iter()
            .rev()
            .find(|&&c| c > 0.0)
            .map_or(f64::NAN, |&c| c.into())
    }

    /// The hour `h`, counted from the coin's first one.
    pub(crate) fn place(&self, h: i64) -> Option<usize> {
        usize::try_from(h - self.first).ok()
    }
}

pub struct Panel {
    pub coins: Vec<Coin>,
    places: HashMap<String, usize>,
    /// The last moment at which any price is known.
    pub until: i64,
}

impl Panel {
    pub fn new(coins: Vec<Coin>) -> Self {
        let places = coins.iter().enumerate().map(|(i, c)| (c.sym.clone(), i)).collect();
        let end = coins.iter().map(|c| c.first + c.hours() as i64).max().unwrap_or(0);
        Self {
            coins,
            places,
            until: (HOUR0 + end) * HOUR,
        }
    }

    pub(crate) fn load(from: &Crypto) -> Result<Self, String> {
        let contracts: Vec<String> = from.contracts()?.into_iter().filter(|c| is_coin(c)).collect();
        let read = contracts
            .into_par_iter()
            .map(|c| read(from, &c))
            .collect::<Result<Vec<_>, _>>()?;
        Ok(Self::new(read.into_iter().flatten().collect()))
    }

    pub fn coin(&self, sym: &str) -> Option<&Coin> {
        Some(&self.coins[*self.places.get(sym)?])
    }

    /// The panel as it stood at `now`.
    pub fn at(&self, now: i64) -> PanelView<'_> {
        assert!(
            now < Market::Crypto.sealed_from(),
            "asked for a moment inside the sealed period"
        );
        PanelView {
            panel: self,
            hour: Self::hour(now),
        }
    }

    /// What one unit long returned from the opening of one hour to the opening of a later one, after funding.
    pub fn held(&self, sym: &str, from: i64, to: i64) -> Option<f64> {
        let coin = self.coin(sym)?;
        let (a, b) = (coin.place(Self::hour(from))?, coin.place(Self::hour(to))?);
        let entry = f64::from(*coin.bars.o.get(a).filter(|&&o| o > 0.0)?);
        let last = b.min(coin.hours());
        let exit = match coin.bars.o.get(b) {
            Some(&open) if open > 0.0 => open.into(),
            _ => coin.last_close(last),
        };
        (exit > 0.0).then(|| exit / entry - 1.0 - (coin.bill[last] - coin.bill[a]) / entry)
    }

    /// The moment at which an hour of the panel begins.
    pub fn moment(hour: i64) -> i64 {
        (HOUR0 + hour) * HOUR
    }

    /// The hour of the panel that a moment lies in.
    pub fn hour(t: i64) -> i64 {
        t.div_euclid(HOUR) - HOUR0
    }
}

fn read(from: &Crypto, contract: &str) -> Result<Vec<Coin>, String> {
    let rows = from.hours(contract)?;
    let (Some(start), Some(end)) = (rows.first(), rows.last()) else {
        return Ok(Vec::new());
    };
    let hour = |t: f64| t as i64 / HOUR - HOUR0;
    let first = hour(start[0]);
    let n = (hour(end[0]) - first + 1) as usize;
    let mut bars = Bars::default();
    bars.each(|x| x.resize(n, f32::NAN));
    for [t, open, _, low, close, dollars, count, _] in rows {
        let i = (hour(t) - first) as usize;
        (bars.o[i], bars.l[i], bars.c[i]) = (open as f32, low as f32, close as f32);
        (bars.volume[i], bars.trades[i]) = (dollars as f32, count as f32);
    }
    let mut paid = Funding::none(n);
    for [t, rate, _] in from.funding(contract)? {
        let i = jsnum::round(t / HOUR as f64) as i64 - HOUR0 - first;
        if let Some(i) = usize::try_from(i).ok().filter(|&i| i <= n) {
            paid.add(i, rate);
        }
    }

    // Cut the flat tail after the last trade, and blank halts of a day or more.
    let traded: Vec<bool> = bars.trades.iter().map(|&count| count > 0.0).collect();
    let n = traded.iter().rposition(|&yes| yes).map_or(0, |i| i + 1);
    let mut i = 0;
    while i < n {
        let quiet = (i..n).take_while(|&k| !traded[k]).count();
        if quiet >= HALT {
            bars.each(|x| x[i..i + quiet].fill(f32::NAN));
        }
        i += quiet.max(1);
    }

    // A jump after a gap of more than six hours means new units.
    let mut cuts = vec![0];
    let mut last: Option<usize> = None;
    for i in 0..n {
        if bars.c[i] > 0.0 {
            if let Some(last) = last
                && i - last > 6
                && jsnum::log(f64::from(bars.o[i]) / f64::from(bars.c[last])).abs() > 0.5
            {
                cuts.push(i);
            }
            last = (i > 0).then_some(i);
        }
    }
    cuts.push(n);
    let part = |(k, range): (usize, &[usize])| {
        let (from, to) = (range[0], range[1]);
        let sym = if k == 0 {
            contract.to_owned()
        } else {
            format!("{contract}#{}", k + 1)
        };
        let mut part = bars.clone();
        part.each(|x| {
            x.truncate(to);
            x.drain(..from);
        });
        let paid = Funding {
            rate: paid.rate[from..=to].to_vec(),
            record: paid.record[from..=to].to_vec(),
        };
        Coin::new(sym, first + from as i64, part, paid)
    };
    Ok(cuts.windows(2).enumerate().map(part).collect())
}

impl World for Panel {
    const DATES_IN_JAVASCRIPT: bool = false;

    /// Every hour brings a bar.
    fn next(&self, cut: i64) -> Option<i64> {
        Some(cut + HOUR)
    }

    /// Coins trade every day, so other dates mean something else here. `Removed`: a third of the coins stop trading within
    /// two days of the cut and a third are halted for thirty hours. `Moved`: every later bar comes an hour later.
    ///
    /// The values change as in the JavaScript, number by number. It also draws for the three lists that aren't kept here.
    fn with_future(&self, future: &mut Future) -> Self {
        let hour = Self::hour(future.cut);
        let other = |coin: &Coin| {
            let n = coin.hours();
            let from = (hour - coin.first).clamp(0, n as i64) as usize;
            let mut c = coin.clone();
            let paid = &mut c.paid;
            match future.change {
                Change::Values => {
                    let Bars {
                        o,
                        l,
                        c,
                        volume,
                        trades,
                    } = &mut c.bars;
                    let (highs, bought, premium) = (None, None, None);
                    for mut list in [
                        Some(o),
                        highs,
                        Some(l),
                        Some(c),
                        Some(volume),
                        Some(trades),
                        bought,
                        premium,
                    ] {
                        for i in from..n {
                            let factor = future.factor();
                            if let Some(x) = &mut list {
                                x[i] = (f64::from(x[i]) * factor) as f32;
                            }
                        }
                    }
                    let later = paid.rate.iter_mut().skip(from + 1);
                    later.for_each(|x| *x = *x * future.factor() + 0.0001);
                }
                _ if from == n => {}
                Change::Removed => {
                    let start = (from + future.rand.index(48)).min(n);
                    match future.rand.index(3) {
                        0 => {
                            c.bars.each(|x| x.truncate(start));
                            paid.rate.truncate(start + 1);
                            paid.record.truncate(start + 1);
                        }
                        1 => c.bars.each(|x| x[start..(start + 30).min(n)].fill(f32::NAN)),
                        _ => {}
                    }
                }
                Change::Moved => {
                    c.bars.each(|x| x.insert(from, f32::NAN));
                    paid.rate.insert(from + 1, 0.0);
                    paid.record.insert(from + 1, false);
                }
            }
            Coin::new(c.sym, c.first, c.bars, c.paid)
        };
        Self::new(self.coins.iter().map(other).collect())
    }
}

/// Every `ago` is a number of hours back from now.
#[derive(Clone, Copy)]
pub struct PanelView<'a> {
    panel: &'a Panel,
    hour: i64,
}

impl<'a> PanelView<'a> {
    fn back(&self, hours: usize) -> i64 {
        self.hour - i64::try_from(hours).expect("a number of hours")
    }

    /// Coins that traded in the last hour and have at least `age` hours of history before it.
    pub fn live(&self, age: usize) -> impl Iterator<Item = &'a Coin> {
        let last = self.hour - 1;
        let lives = move |c: &&Coin| {
            c.place(last)
                .is_some_and(|i| i >= age && c.bars.c.get(i).is_some_and(|&close| close > 0.0))
        };
        self.panel.coins.iter().filter(lives)
    }

    /// The last price known `ago` hours before now; not a number before the coin's first trade and after its last.
    pub fn price(&self, coin: &Coin, ago: usize) -> f64 {
        match coin.place(self.back(ago) - 1) {
            Some(i) if i < coin.hours() => coin.last_close(i + 1),
            _ => f64::NAN,
        }
    }

    pub fn change(&self, coin: &Coin, hours: usize, ago: usize) -> f64 {
        self.price(coin, ago) / self.price(coin, ago + hours) - 1.0
    }

    /// Dollar volume of the last `hours`.
    pub fn volume(&self, coin: &Coin, hours: usize) -> f64 {
        let total = |h: i64| coin.volumes[(h - coin.first).clamp(0, coin.hours() as i64) as usize];
        total(self.hour) - total(self.back(hours))
    }

    /// Hours since the last known funding record; none when there was no record. A settlement of this very hour isn't
    /// known yet: it is stamped a few milliseconds later.
    pub fn funding_age(&self, coin: &Coin) -> Option<usize> {
        let end = coin.place(self.back(1))?.min(coin.hours());
        coin.paid.record[..=end].iter().rev().position(|&yes| yes)
    }
}
