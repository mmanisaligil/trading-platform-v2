//! Daily bars of every listed US stock, after `lab/stocks/panel.js`, also of those that were bought or went
//! bankrupt, so a rule meets the stocks of its own day.
//!
//! A company that changed its ticker is listed under both, sometimes with different split and dividend adjustments.
//! Two tickers with the same dollar volume and the same shape of the last five bars are one company, and only the
//! first counts. Session i is known at its close, and a view can only read sessions that have closed.

use std::collections::HashMap;

use jsnum::Seeded;
use lab_core::{
    clock::{Change, Future, World},
    day::{DAY, Day, HOUR},
    sealed::Market,
};
use macro_data::{Session, calendar};
use rayon::prelude::*;
use store::Stocks;

use crate::not_stocks::is_fund;

/// Sessions that the average dollar volume covers.
const WINDOW: usize = 60;

/// One number per session of the calendar; not a number where the stock has no bar.
#[derive(Clone, Debug, Default)]
pub struct Stock {
    pub sym: String,
    pub o: Vec<f64>,
    pub h: Vec<f64>,
    pub l: Vec<f64>,
    pub c: Vec<f64>,
    pub v: Vec<f64>,
    /// Average dollar volume of the last 60 sessions, all of them present.
    pub dv: Vec<f64>,
}

impl Stock {
    fn each(&self, change: impl Fn(&[f64]) -> Vec<f64>) -> Self {
        let [o, h, l, c, v, dv] = [&self.o, &self.h, &self.l, &self.c, &self.v, &self.dv].map(|x| change(x));
        Self {
            sym: self.sym.clone(),
            o,
            h,
            l,
            c,
            v,
            dv,
        }
    }
}

pub struct StockPanel {
    pub days: Vec<Session>,
    pub stocks: Vec<Stock>,
    places: HashMap<String, usize>,
}

impl StockPanel {
    pub fn new(days: Vec<Session>, stocks: Vec<Stock>) -> Self {
        let places = stocks.iter().enumerate().map(|(i, s)| (s.sym.clone(), i)).collect();
        Self { days, stocks, places }
    }

    /// Keeps the stocks that were among the `top` by dollar volume on at least one day.
    pub(crate) fn load(from: &Stocks, top: usize) -> Result<Self, String> {
        let days = calendar(from)?;
        let dates = days.iter().enumerate().map(|(i, d)| Ok((d.date.parse()?, i)));
        let place: HashMap<Day, usize> = dates.collect::<Result<_, String>>()?;
        let titles = from.titles()?;
        let title = |sym: &str| titles.get(sym).map_or("", String::as_str);
        let tickers: Vec<String> = from.tickers()?.into_iter().filter(|t| !is_fund(t, title(t))).collect();
        let read = tickers
            .into_par_iter()
            .map(|sym| read(from, sym, &place))
            .collect::<Result<Vec<_>, _>>()?;
        let mut all: Vec<Stock> = read.into_iter().flatten().collect();

        // Which stocks count on each day. The days don't depend on each other, so they are worked out side by side.
        let chosen: Vec<Chosen> = (WINDOW..days.len())
            .into_par_iter()
            .map(|i| choose(&all, i, top))
            .collect();
        let mut order = Vec::new(); // in the order in which they first counted
        let mut seen = vec![false; all.len()];
        for (i, Chosen { keep, twins }) in (WINDOW..).zip(chosen) {
            for s in twins {
                all[s].dv[i] = f64::NAN;
            }
            for s in keep {
                if !std::mem::replace(&mut seen[s], true) {
                    order.push(s);
                }
            }
        }
        let stocks = order.into_iter().map(|s| std::mem::take(&mut all[s])).collect();
        Ok(Self::new(days, stocks))
    }

    /// Where a stock is in `stocks`.
    pub fn place(&self, sym: &str) -> Option<usize> {
        self.places.get(sym).copied()
    }

    /// The panel as it stood at `now`.
    pub fn at(&self, now: i64) -> StockView<'_> {
        assert!(
            now < Market::Stocks.sealed_from(),
            "asked for a moment inside the sealed period"
        );
        StockView {
            panel: self,
            known: self.days.partition_point(|d| d.close <= now),
        }
    }
}

/// A stock with at least one day of 60 full sessions behind it; none for the others, which can never count.
fn read(from: &Stocks, sym: String, place: &HashMap<Day, usize>) -> Result<Option<Stock>, String> {
    let session = |t: i64| place.get(&Day::at(t + 12 * HOUR)).copied();
    let Some(dollars) = from.dollars(&sym)? else {
        return Ok(None);
    }; // it never averaged $5 million a day
    let missing = || vec![f64::NAN; place.len()];
    let mut day = missing();
    for (t, x) in dollars {
        if let Some(i) = session(t) {
            day[i] = x;
        }
    }
    let mut dv = missing();
    let (mut sum, mut have) = (0.0, 0);
    for i in 0..day.len() {
        if day[i] > 0.0 {
            sum += day[i];
            have += 1;
        }
        if i >= WINDOW && day[i - WINDOW] > 0.0 {
            sum -= day[i - WINDOW];
            have -= 1;
        }
        if have == WINDOW {
            dv[i] = sum / WINDOW as f64;
        }
    }
    if dv.iter().all(|x| x.is_nan()) {
        return Ok(None);
    }
    let bars = from.daily(&sym)?.unwrap_or_default();
    if bars.len() <= WINDOW {
        return Ok(None);
    }
    let mut stock = Stock {
        sym,
        o: missing(),
        h: missing(),
        l: missing(),
        c: missing(),
        v: missing(),
        dv,
    };
    for b in bars {
        if let Some(i) = session(b.t) {
            (stock.o[i], stock.h[i], stock.l[i], stock.c[i], stock.v[i]) = (b.o, b.h, b.l, b.c, b.v);
        }
    }
    Ok(Some(stock))
}

/// The stocks that count on one day, busiest first, and the second tickers found on the way.
struct Chosen {
    keep: Vec<usize>,
    twins: Vec<usize>,
}

fn choose(all: &[Stock], i: usize, top: usize) -> Chosen {
    let mut busy: Vec<(usize, f64)> = all
        .iter()
        .enumerate()
        .map(|(s, stock)| (s, stock.dv[i]))
        .filter(|x| x.1 > 0.0)
        .collect();
    busy.sort_by(|a, b| b.1.total_cmp(&a.1).then_with(|| all[a.0].sym.cmp(&all[b.0].sym)));
    let mut chosen = Chosen {
        keep: Vec::new(),
        twins: Vec::new(),
    };
    for k in 0..busy.len() {
        if chosen.keep.len() == top {
            break;
        }
        let (stock, own) = busy[k];
        // A second ticker loses its volume. As in the JavaScript, the search upwards also stops at it.
        let mut near = busy[..k].iter().rev().take_while(|b| b.1 < 1.003 * own);
        if near.any(|b| same_bars(&all[b.0], &all[stock], i)) {
            busy[k].1 = f64::NAN;
            chosen.twins.push(stock);
        } else {
            chosen.keep.push(stock);
        }
    }
    chosen
}

/// The last five bars have the same shape, whatever the adjustment.
fn same_bars(a: &Stock, b: &Stock, i: usize) -> bool {
    let near = |x: f64, y: f64| jsnum::log(x / y).abs() < 0.003;
    (i - 4..=i).all(|k| near(a.c[k] / a.o[k], b.c[k] / b.o[k]) && near(a.h[k] / a.l[k], b.h[k] / b.l[k]))
}

/// The exchange announces its sessions, so a date counts as known a day before it opens.
fn announced(d: &Session) -> i64 {
    d.open - DAY
}

impl World for StockPanel {
    fn next(&self, cut: i64) -> Option<i64> {
        self.days.iter().map(announced).find(|&t| t > cut)
    }

    fn with_future(&self, future: &mut Future) -> Self {
        let cut = future.cut;
        match future.change {
            Change::Values => {
                let from = self.days.partition_point(|d| d.close <= cut);
                let scaled = |stock: &Stock, seed: u32| {
                    let rand = std::cell::RefCell::new(Seeded::new(seed));
                    stock.each(|x| {
                        let mut x = x.to_vec();
                        x[from..].iter_mut().for_each(|x| *x *= 0.5 + rand.borrow_mut().draw());
                        x
                    })
                };
                let seed = |_| 1 + future.rand.index(1 << 30) as u32;
                let seeds: Vec<u32> = self.stocks.iter().map(seed).collect();
                let stocks = self
                    .stocks
                    .par_iter()
                    .zip(seeds)
                    .map(|(stock, seed)| scaled(stock, seed))
                    .collect();
                Self::new(self.days.clone(), stocks)
            }
            Change::Removed => {
                let stays = |d: &Session| announced(d) <= cut || !future.removes(announced(d));
                let kept: Vec<bool> = self.days.iter().map(stays).collect();
                fn only<T: Clone>(all: &[T], kept: &[bool]) -> Vec<T> {
                    let pairs = all.iter().zip(kept);
                    pairs.filter(|x| *x.1).map(|x| x.0.clone()).collect()
                }
                let stocks = self.stocks.par_iter().map(|s| s.each(|x| only(x, &kept))).collect();
                Self::new(only(&self.days, &kept), stocks)
            }
            Change::Moved => {
                let moved = |d: &Session| {
                    let by = if announced(d) > cut { DAY } else { 0 };
                    let date = Day::at(d.date.parse::<Day>().expect("a date from the calendar").start() + by);
                    Session {
                        date: date.to_string(),
                        pre_open: d.pre_open + by,
                        open: d.open + by,
                        close: d.close + by,
                        post_close: d.post_close + by,
                        early_close: d.early_close,
                    }
                };
                Self::new(self.days.iter().map(moved).collect(), self.stocks.clone())
            }
        }
    }
}

/// Sessions 0 to `known` - 1 have closed.
#[derive(Clone, Copy)]
pub struct StockView<'a> {
    panel: &'a StockPanel,
    pub known: usize,
}

impl<'a> StockView<'a> {
    /// The last n values of a field, oldest first. None when the stock has a gap in them.
    pub fn tail(&self, field: &'a [f64], n: usize) -> Option<&'a [f64]> {
        let values = &field[self.known.checked_sub(n)?..self.known];
        values.iter().all(|&x| x > 0.0).then_some(values)
    }

    /// The `top` stocks by average dollar volume of the last 60 sessions, busiest first, as places in `stocks`.
    pub fn liquid(&self, top: usize) -> Vec<usize> {
        let Some(i) = self.known.checked_sub(1) else {
            return Vec::new();
        };
        let volume = |s: usize| self.panel.stocks[s].dv[i];
        let mut busy: Vec<usize> = (0..self.panel.stocks.len()).filter(|&s| volume(s) > 0.0).collect();
        busy.sort_by(|&a, &b| volume(b).total_cmp(&volume(a)));
        busy.truncate(top);
        busy
    }

    pub fn stock(&self, place: usize) -> &'a Stock {
        &self.panel.stocks[place]
    }
}
