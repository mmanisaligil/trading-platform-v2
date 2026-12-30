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
//! Only what T19 reads is kept: opens, closes, dollar volume and funding. The JavaScript panel also has highs, lows,
//! buyers' volume and the premium; the first theory that needs one adds it here.

use std::collections::HashMap;

use jsnum::Seeded;
use lab_core::{
    clock::{Change, World, factor, removed},
    day::{Day, HOUR},
    sealed::Market,
};
use rayon::prelude::*;
use store::Crypto;

use crate::not_coins::is_coin;

const HOUR0: i64 = Day::of(2019, 9, 1).start() / HOUR;
/// Hours without a trade that make a halt.
const HALT: usize = 24;

/// Prices and volumes are single precision, as in the JavaScript. Hour i of a coin is hour `first` + i.
#[derive(Clone, Debug)]
pub struct Coin {
    pub sym: String,
    pub first: i64,
    pub o: Vec<f32>,
    pub c: Vec<f32>,
    pub volume: Vec<f32>,
    /// Funding rates settled at the start of each hour. One longer than the others: the last hour can end with one.
    paid: Vec<f64>,
    /// Running total of the volume: hours 0 to i - 1.
    volumes: Vec<f64>,
    /// Funding paid by one coin (not one dollar) up to and including the start of hour i: rate times price then.
    bill: Vec<f64>,
}

impl Coin {
    /// `paid` must be one longer than the other lists.
    pub fn new(sym: String, first: i64, o: Vec<f32>, c: Vec<f32>, volume: Vec<f32>, paid: Vec<f64>) -> Self {
        let n = o.len();
        assert!(
            c.len() == n && volume.len() == n && paid.len() == n + 1,
            "lists of different length"
        );
        let mut coin = Self {
            sym,
            first,
            o,
            c,
            volume,
            paid,
            volumes: vec![0.0; n + 1],
            bill: vec![0.0; n + 1],
        };
        for i in 0..n {
            coin.volumes[i + 1] = coin.volumes[i] + jsnum::or(coin.volume[i].into(), 0.0);
        }
        let mut bill = 0.0;
        for i in 0..=n {
            let rate = coin.paid[i];
            let price = match coin.o.get(i) {
                Some(&open) if open > 0.0 => open.into(),
                _ if rate != 0.0 => coin.last_close(i),
                _ => 0.0,
            };
            bill = jsnum::or(bill, 0.0) + if rate == 0.0 { 0.0 } else { rate * price };
            coin.bill[i] = bill;
        }
        coin
    }

    /// Hours from its first trade to its last.
    pub fn hours(&self) -> usize {
        self.o.len()
    }

    /// The last close before hour i; not a number when there is none.
    fn last_close(&self, i: usize) -> f64 {
        self.c[..i]
            .iter()
            .rev()
            .find(|&&c| c > 0.0)
            .map_or(f64::NAN, |&c| c.into())
    }

    /// The hour `h`, counted from the coin's first one.
    fn place(&self, h: i64) -> Option<usize> {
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

    /// The panel as it stood at `now`.
    pub fn at(&self, now: i64) -> PanelView<'_> {
        assert!(
            now < Market::Crypto.sealed_from(),
            "asked for a moment inside the sealed period"
        );
        PanelView {
            panel: self,
            hour: now.div_euclid(HOUR) - HOUR0,
        }
    }

    /// What one unit long returned from the opening of one hour to the opening of a later one, after funding.
    pub fn held(&self, sym: &str, from: i64, to: i64) -> Option<f64> {
        let coin = &self.coins[*self.places.get(sym)?];
        let (a, b) = (coin.place(from / HOUR - HOUR0)?, coin.place(to / HOUR - HOUR0)?);
        let entry = f64::from(*coin.o.get(a).filter(|&&o| o > 0.0)?);
        let last = b.min(coin.hours());
        let exit = match coin.o.get(b) {
            Some(&open) if open > 0.0 => open.into(),
            _ => coin.last_close(last),
        };
        (exit > 0.0).then(|| exit / entry - 1.0 - (coin.bill[last] - coin.bill[a]) / entry)
    }

    /// The moment at which an hour of the panel begins.
    pub fn moment(hour: i64) -> i64 {
        (HOUR0 + hour) * HOUR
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
    let missing = || vec![f32::NAN; n];
    let (mut o, mut c, mut volume, mut trades) = (missing(), missing(), missing(), missing());
    for [t, open, _, _, close, dollars, count, _] in rows {
        let i = (hour(t) - first) as usize;
        (o[i], c[i], volume[i], trades[i]) = (open as f32, close as f32, dollars as f32, count as f32);
    }
    let mut paid = vec![0.0; n + 1];
    for [t, rate, _] in from.funding(contract)? {
        let i = jsnum::round(t / HOUR as f64) as i64 - HOUR0 - first;
        if let Some(sum) = usize::try_from(i).ok().and_then(|i| paid.get_mut(i)) {
            *sum += rate;
        }
    }

    // Cut the flat tail after the last trade, and blank halts of a day or more.
    let traded = |i: usize| trades[i] > 0.0;
    let n = (0..n).rposition(traded).map_or(0, |i| i + 1);
    let mut i = 0;
    while i < n {
        let quiet = (i..n).take_while(|&k| !traded(k)).count();
        if quiet >= HALT {
            for field in [&mut o, &mut c, &mut volume] {
                field[i..i + quiet].fill(f32::NAN);
            }
        }
        i += quiet.max(1);
    }

    // A jump after a gap of more than six hours means new units.
    let mut cuts = vec![0];
    let mut last: Option<usize> = None;
    for i in 0..n {
        if c[i] > 0.0 {
            if let Some(last) = last
                && i - last > 6
                && jsnum::log(f64::from(o[i]) / f64::from(c[last])).abs() > 0.5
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
        let cut = |x: &[f32]| x[from..to].to_vec();
        Coin::new(
            sym,
            first + from as i64,
            cut(&o),
            cut(&c),
            cut(&volume),
            paid[from..=to].to_vec(),
        )
    };
    Ok(cuts.windows(2).enumerate().map(part).collect())
}

impl World for Panel {
    /// In the future with other dates a third of the coins stop trading within two days of the cut, a third are
    /// halted for thirty hours, and for the rest every later bar comes an hour later.
    fn with_future(&self, cut: i64, change: Change, rand: &mut Seeded) -> Self {
        let hour = cut.div_euclid(HOUR) - HOUR0;
        let other = |coin: &Coin| {
            let n = coin.hours();
            let from = (hour - coin.first).clamp(0, n as i64) as usize;
            let mut c = coin.clone();
            match change {
                Change::Values => {
                    for field in [&mut c.o, &mut c.c, &mut c.volume] {
                        field[from..]
                            .iter_mut()
                            .for_each(|x| *x = (f64::from(*x) * factor(rand)) as f32);
                    }
                    c.paid
                        .iter_mut()
                        .skip(from + 1)
                        .for_each(|x| *x = *x * factor(rand) + 0.0001);
                }
                Change::Dates if from == n => {}
                Change::Dates => {
                    let start = (from + rand.index(48)).min(n);
                    if removed(rand) {
                        for field in [&mut c.o, &mut c.c, &mut c.volume] {
                            field.truncate(start);
                        }
                        c.paid.truncate(start + 1);
                    } else if rand.draw() < 0.5 {
                        for field in [&mut c.o, &mut c.c, &mut c.volume] {
                            field[start..(start + 30).min(n)].fill(f32::NAN);
                        }
                    } else {
                        for field in [&mut c.o, &mut c.c, &mut c.volume] {
                            field.insert(from, f32::NAN);
                        }
                        c.paid.insert(from + 1, 0.0);
                    }
                }
            }
            Coin::new(c.sym, c.first, c.o, c.c, c.volume, c.paid)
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
                .is_some_and(|i| i >= age && c.c.get(i).is_some_and(|&close| close > 0.0))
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
}
