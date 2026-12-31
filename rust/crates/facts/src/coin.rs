//! One coin, hour by hour, and what can be measured on it alone. Every function gives a moment list ([`crate::series`]).
//!
//! **Nothing here knows how a coin's story goes on.** A quiet hour is a quiet hour; that it was the beginning of a halt or
//! the end of the coin is known a day later, and only then its facts end. The older panels of the lab cut such hours out from the
//! first one on.

use lab_core::day::HOUR;

use crate::{
    inputs::{Gap, Hourly, RawCoin, Settled, Single},
    series::{MONTH, MOST, TWO_MONTHS, Totals, moments},
};

/// A last price older than this is no price any more.
const FRESH: usize = 24;
const BP: f64 = 10_000.0;

/// Entry i is hour `first` + i of the table, up to the table's end. All of these are bar lists.
#[derive(Clone, Debug, Default)]
pub struct Coin {
    pub name: String,
    pub first: usize,
    /// The last price at the end of the hour, at most a day old.
    price: Vec<f32>,
    high: Vec<f32>,
    low: Vec<f32>,
    /// Logarithmic move against the price an hour before, in bp. 0 in an hour without a trade.
    moved: Vec<f32>,
    trades: Vec<f32>,
    dollars: Vec<f32>,
    /// Dollars bought at market minus dollars sold.
    pressed: Vec<f32>,
    spot_dollars: Vec<f32>,
    spot_pressed: Vec<f32>,
    /// The spot market's last price of an hour with a trade.
    spot_price: Vec<f32>,
    premium: Vec<f32>,
    /// Number of open contracts, and accounts long ÷ accounts short, at the end of the hour.
    contracts: Vec<f32>,
    ratio: Vec<f32>,
    /// Dollars of open orders within 1% of the price, and the share of a loss that was back.
    below: Vec<f32>,
    above: Vec<f32>,
    back: Vec<f32>,
    /// In US dollars.
    coinbase: Vec<f32>,
    forced: Vec<f32>,
    funding: Vec<Settled>,
}

/// Which market's buyers.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum At {
    Futures,
    Spot,
}

/// Open orders below the price, above it, or both.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Orders {
    Below,
    Above,
    Both,
}

/// The coins of a contract. A contract that comes back after more than six hours without a trade at less than 60% or more than 1.67
/// times its old price was relisted in new units: from then on it is another coin, `NAME#2`, with its own age. That is
/// known with its first bar.
pub(crate) fn coins(raw: &RawCoin, from: i64, hours: usize) -> Vec<Coin> {
    let base = (from / HOUR) as i32;
    let mut starts = Vec::new();
    let mut last: Option<&Hourly> = None;
    for bar in raw.futures.iter().filter(|b| b.trades > 0.0) {
        let new_units =
            last.is_some_and(|old| bar.hour - old.hour > 6 && (f64::from(bar.o) / f64::from(old.c)).ln().abs() > 0.5);
        if last.is_none() || new_units {
            starts.push(bar.hour);
        }
        last = Some(bar);
    }
    let end = base + hours as i32;
    let one = |(k, &start): (usize, &i32)| {
        let stop = starts.get(k + 1).copied().unwrap_or(end);
        let name = if k == 0 {
            raw.name.clone()
        } else {
            format!("{}#{}", raw.name, k + 1)
        };
        Coin::new(name, raw, base, start, stop, end)
    };
    starts.iter().enumerate().map(one).collect()
}

impl Coin {
    fn new(name: String, raw: &RawCoin, base: i32, start: i32, stop: i32, end: i32) -> Self {
        let n = (end - start) as usize;
        let empty = || vec![f32::NAN; n];
        let mut coin = Self {
            name,
            first: (start - base) as usize,
            price: empty(),
            high: empty(),
            low: empty(),
            moved: empty(),
            trades: empty(),
            dollars: empty(),
            pressed: empty(),
            spot_dollars: empty(),
            spot_pressed: empty(),
            spot_price: empty(),
            premium: empty(),
            contracts: empty(),
            ratio: empty(),
            below: empty(),
            above: empty(),
            back: empty(),
            coinbase: empty(),
            forced: empty(),
            funding: Vec::new(),
        };
        let mine = |hour: i32| (start..stop).contains(&hour).then(|| (hour - start) as usize);
        for bar in &raw.futures {
            let Some(i) = mine(bar.hour) else { continue };
            coin.trades[i] = bar.trades;
            coin.dollars[i] = bar.dollars;
            coin.pressed[i] = 2.0 * bar.bought - bar.dollars;
            if bar.trades > 0.0 {
                (coin.price[i], coin.high[i], coin.low[i]) = (bar.c, bar.h, bar.l);
            }
        }
        for bar in &raw.spot {
            let Some(i) = mine(bar.hour) else { continue };
            coin.spot_dollars[i] = bar.dollars;
            coin.spot_pressed[i] = 2.0 * bar.bought - bar.dollars;
            if bar.trades > 0.0 {
                coin.spot_price[i] = bar.c;
            }
        }
        for &Gap { hour, c } in &raw.premium {
            let Some(i) = mine(hour) else { continue };
            coin.premium[i] = (f64::from(c) * BP) as f32;
        }
        for held in &raw.held {
            let Some(i) = mine(held.hour) else { continue };
            (coin.contracts[i], coin.ratio[i]) = (held.contracts, held.ratio);
        }
        for deep in &raw.depth {
            let Some(i) = mine(deep.hour) else { continue };
            (coin.below[i], coin.above[i], coin.back[i]) = (deep.below, deep.above, deep.back);
        }
        for (from, to) in [(&raw.coinbase, &mut coin.coinbase), (&raw.forced, &mut coin.forced)] {
            for &Single { hour, x } in from {
                if let Some(i) = mine(hour) {
                    to[i] = x;
                }
            }
        }
        let from = i64::from(start) * HOUR;
        let to = i64::from(stop) * HOUR;
        coin.funding = raw
            .funding
            .iter()
            .filter(|s| from <= s.t && s.t < to)
            .copied()
            .collect();
        // Carry the last price through quiet hours, for a day.
        let mut last: Option<(usize, f32)> = None;
        for i in 0..n {
            let before = last.filter(|(at, _)| i - at <= FRESH).map(|(_, price)| price);
            if coin.price[i].is_nan() {
                if let Some((at, price)) = last
                    && i - at < FRESH
                {
                    coin.price[i] = price;
                    if !coin.trades[i].is_nan() {
                        coin.moved[i] = 0.0;
                    }
                }
            } else {
                if let Some(before) = before {
                    coin.moved[i] = ((f64::from(coin.price[i]) / f64::from(before)).ln() * BP) as f32;
                }
                last = Some((i, coin.price[i]));
            }
        }
        coin
    }

    /// Hours from its first trade to the end of the table.
    pub fn len(&self) -> usize {
        self.price.len()
    }

    pub fn is_empty(&self) -> bool {
        self.price.is_empty()
    }

    /// Is there a price at moment `m`, at most a day old?
    pub fn known(&self, m: usize) -> bool {
        m > 0 && !self.price[m - 1].is_nan()
    }

    /// Only moments at which the coin still trades have facts.
    fn each(&self, mut f: impl FnMut(usize) -> Option<f64>) -> Vec<f32> {
        moments(self.len(), |m| if self.known(m) { f(m) } else { None })
    }

    /// Logarithmic move over the last hours, in bp.
    pub fn moves(&self, hours: usize) -> Vec<f32> {
        self.each(|m| {
            let before = f64::from(self.price[(m - 1).checked_sub(hours)?]);
            Some((f64::from(self.price[m - 1]) / before).ln() * BP)
        })
    }

    /// Root of the average squared hourly move, in bp, over `hours` that ended `ago` hours before.
    pub fn volatility(&self, hours: usize, ago: usize) -> Vec<f32> {
        let moved = Totals::of(&self.moved);
        self.each(|m| moved.size(m.checked_sub(ago)?, hours))
    }

    /// Average of `hours` over the plain average of the month before them, as a logarithm.
    fn usual(&self, list: &[f32], hours: usize) -> Vec<f32> {
        let totals = Totals::of(list);
        self.each(|m| {
            let usual = totals.mean(m.checked_sub(hours)?, MONTH)?;
            let ratio = totals.mean(m, hours)? / usual;
            (usual > 0.0 && ratio > 0.0).then(|| ratio.ln())
        })
    }

    pub fn volume(&self, hours: usize) -> Vec<f32> {
        self.usual(&self.dollars, hours)
    }

    pub fn trade_count(&self, hours: usize) -> Vec<f32> {
        self.usual(&self.trades, hours)
    }

    /// Trading over `hours` that ended an hour before, against the month before those.
    pub fn volume_before(&self, hours: usize) -> Vec<f32> {
        crate::series::earlier(&self.volume(hours), 1)
    }

    /// Dollars a trade against the usual.
    pub fn trade_size(&self, hours: usize) -> Vec<f32> {
        crate::series::minus(&self.volume(hours), &self.trade_count(hours))
    }

    /// (2 × bought at market − traded) ÷ traded, over `hours` that ended `ago` hours before: 1 when everything was bought.
    pub fn one_sided(&self, hours: usize, ago: usize) -> Vec<f32> {
        let (pressed, dollars) = (Totals::of(&self.pressed), Totals::of(&self.dollars));
        self.each(|m| {
            let end = m.checked_sub(ago)?;
            let traded = dollars.mean(end, hours)?;
            (traded > 0.0).then_some(pressed.mean(end, hours)? / traded)
        })
    }

    /// The smallest of that in the last `hours` single hours, when all of them lean to one side. Zero when they don't.
    pub fn one_sided_each(&self, hours: usize) -> Vec<f32> {
        let one = self.one_sided(1, 0);
        self.each(|m| {
            let last = &one[(m + 1).checked_sub(hours)?..=m];
            if last.iter().any(|x| x.is_nan()) {
                return None;
            }
            let (low, high) = last.iter().fold((1.0_f32, -1.0_f32), |(a, b), &x| (a.min(x), b.max(x)));
            Some(f64::from(low.max(0.0) + high.min(0.0)))
        })
    }

    /// Of the last seven days, the share on which more was bought than sold in the hour of the day that begins now.
    pub fn same_hour_bought(&self) -> Vec<f32> {
        self.each(|m| {
            let days = (1..=7).map(|d| Some(self.pressed[m.checked_sub(24 * d)?]));
            let days = days.collect::<Option<Vec<f32>>>()?;
            let known = !days.iter().any(|x| x.is_nan());
            known.then(|| days.iter().filter(|&&x| x > 0.0).count() as f64 / 7.0)
        })
    }

    /// Bp of the week's move, without its sign, for each million dollars traded in it.
    pub fn week_per_dollar(&self) -> Vec<f32> {
        let (moves, dollars) = (self.moves(168), Totals::of(&self.dollars));
        self.each(|m| {
            let traded = dollars.mean(m, 168)? * 168.0;
            (traded > 0.0).then(|| f64::from(moves[m]).abs() / traded * 1e6)
        })
    }

    /// Bp of the last price against the highest of itself and the prices at the same hour 1 to 12 weeks before.
    pub fn from_weekly_high(&self) -> Vec<f32> {
        self.each(|m| {
            let weeks = (0..=12).map(|w| Some(self.price[(m - 1).checked_sub(168 * w)?]));
            let top = weeks
                .collect::<Option<Vec<f32>>>()?
                .into_iter()
                .fold(f32::NAN, f32::max);
            Some((f64::from(self.price[m - 1]) / f64::from(top)).ln() * BP)
        })
    }

    /// Highest over lowest price of the last hour, bp.
    pub fn range(&self) -> Vec<f32> {
        self.each(|m| Some((f64::from(self.high[m - 1]) / f64::from(self.low[m - 1])).ln() * BP))
    }

    /// Bp from the last price to the nearest number with two digits that aren't zero, such as 43,000 or 0.52. Above zero: the
    /// round price is higher.
    pub fn round_price(&self) -> Vec<f32> {
        self.each(|m| {
            let price = f64::from(self.price[m - 1]);
            let step = 10_f64.powf(price.log10().floor() - 1.0);
            let round = (price / step).round() * step;
            (!price.is_nan()).then(|| (round / price).ln() * BP)
        })
    }

    /// (2 × bought at market − traded) ÷ usual trading over as many hours.
    pub fn demand(&self, at: At, hours: usize) -> Vec<f32> {
        let (pressed, dollars) = match at {
            At::Futures => (&self.pressed, &self.dollars),
            At::Spot => (&self.spot_pressed, &self.spot_dollars),
        };
        let (pressed, dollars) = (Totals::of(pressed), Totals::of(dollars));
        self.each(|m| {
            let usual = dollars.mean(m.checked_sub(hours)?, MONTH)?;
            (usual > 0.0).then_some(pressed.mean(m, hours)? / usual)
        })
    }

    /// The coin's own market's share of all its trading.
    pub fn spot_share(&self, hours: usize) -> Vec<f32> {
        let (spot, futures) = (Totals::of(&self.spot_dollars), Totals::of(&self.dollars));
        self.each(|m| {
            let (spot, futures) = (spot.mean(m, hours)?, futures.mean(m, hours)?);
            (spot + futures > 0.0).then_some(spot / (spot + futures))
        })
    }

    /// The contract's move minus the spot market's, bp. Only when both traded in the hours at both ends: an old price would look like
    /// a market that follows.
    pub fn ahead_of_spot(&self, hours: usize) -> Vec<f32> {
        let traded = |i: usize| self.trades[i] > 0.0;
        self.each(|m| {
            let (now, then) = (m - 1, (m - 1).checked_sub(hours)?);
            let step = |price: &[f32]| (f64::from(price[now]) / f64::from(price[then])).ln() * BP;
            (traded(now) && traded(then)).then(|| step(&self.price) - step(&self.spot_price))
        })
    }

    /// Average dollars a day, as a power of ten.
    pub fn size(&self) -> Vec<f32> {
        let dollars = Totals::of(&self.dollars);
        self.each(|m| {
            Some(dollars.mean(m, MONTH)? * 24.0)
                .filter(|&x| x > 0.0)
                .map(f64::log10)
        })
    }

    /// Dollars traded in the month before `m`, whatever is known of it, if there was a trade in the day before.
    pub(crate) fn month(&self, m: usize) -> Option<f64> {
        let m = m.min(self.len());
        let known = self.dollars[m.saturating_sub(MONTH)..m].iter().filter(|x| !x.is_nan());
        self.known(m).then(|| known.map(|&x| f64::from(x)).sum())
    }

    /// Bp of hourly moves for each million dollars traded, as a logarithm.
    pub fn move_per_dollar(&self, hours: usize) -> Vec<f32> {
        let sizes: Vec<f32> = self.moved.iter().map(|x| x.abs()).collect();
        let (sizes, dollars) = (Totals::of(&sizes), Totals::of(&self.dollars));
        self.each(|m| {
            let ratio = sizes.mean(m, hours)? / dollars.mean(m, hours)? * 1e6;
            (ratio > 0.0 && ratio.is_finite()).then(|| ratio.ln())
        })
    }

    /// Bp of the last price above (or below) the highest price of `hours` that ended an hour before. Above zero is a breakout.
    pub fn from_high(&self, hours: usize) -> Vec<f32> {
        let high = highest(&self.high, hours);
        self.each(|m| {
            let top = f64::from(high[m - 1]);
            Some((f64::from(self.price[m - 1]) / top).ln() * BP)
        })
    }

    /// The largest move over a day that ended at one of the last 30 daily marks.
    pub fn best_day(&self) -> Vec<f32> {
        let day = self.moves(24);
        self.each(|m| {
            let days = (0..30).map(|d| Some(f64::from(day[m.checked_sub(24 * d)?])));
            days.collect::<Option<Vec<_>>>()?
                .into_iter()
                .reduce(|a, b| if a >= b || a.is_nan() { a } else { b })
        })
    }

    /// The last price in bp of itself a while ago isn't comparable between coins, so only its place is used.
    pub fn price(&self) -> Vec<f32> {
        self.each(|m| Some(self.price[m - 1].into()))
    }

    /// Days since its first trade in the archive, which begins on 1 January 2020.
    pub fn age(&self) -> Vec<f32> {
        self.each(|m| Some(m as f64 / 24.0))
    }

    /// Average gap to the coin over the last closes, in bp.
    pub fn premium(&self, hours: usize) -> Vec<f32> {
        let premium = Totals::of(&self.premium);
        self.each(|m| premium.mean(m, hours))
    }

    /// Number of open contracts. Only its changes and its place can be compared between coins.
    pub fn open_interest(&self) -> Vec<f32> {
        self.each(|m| Some(self.contracts[m - 1].into()))
    }

    /// Logarithmic change of that number over the last hours, in bp. Not known when any hour from one end to the other is missing:
    /// around Binance's outages the number was partly summed or frozen, and a change across that isn't one.
    pub fn open_interest_change(&self, hours: usize) -> Vec<f32> {
        let mut whole = 0; // hours in a row up to the last one
        let mut runs = vec![0; self.len() + 1];
        for (i, x) in self.contracts.iter().enumerate() {
            whole = if x.is_nan() { 0 } else { whole + 1 };
            runs[i + 1] = whole;
        }
        self.each(|m| {
            let before = f64::from(self.contracts[(m - 1).checked_sub(hours)?]);
            (runs[m] > hours).then(|| (f64::from(self.contracts[m - 1]) / before).ln() * BP)
        })
    }

    /// Coinbase's price in US dollars over Binance's spot price in USDT, bp. The price of USDT itself is in it.
    pub fn coinbase_gap(&self) -> Vec<f32> {
        self.each(|m| Some((f64::from(self.coinbase[m - 1]) / f64::from(self.spot_price[m - 1])).ln() * BP))
    }

    /// Coinbase's own move, bp.
    pub fn coinbase_moves(&self, hours: usize) -> Vec<f32> {
        self.each(|m| {
            let before = f64::from(self.coinbase[(m - 1).checked_sub(hours)?]);
            Some((f64::from(self.coinbase[m - 1]) / before).ln() * BP)
        })
    }

    /// Dollars of open orders within 1% on one side or on both.
    pub fn depth(&self, side: Orders) -> Vec<f32> {
        self.each(|m| {
            let (below, above) = (f64::from(self.below[m - 1]), f64::from(self.above[m - 1]));
            Some(match side {
                Orders::Below => below,
                Orders::Above => above,
                Orders::Both => below + above,
            })
        })
    }

    /// The same over its average in the month before the last hour, as a logarithm.
    pub fn depth_against_usual(&self, side: Orders) -> Vec<f32> {
        let depth = self.depth(side);
        let totals = Totals::of(&depth);
        // The value of moment m stands at entry m, so the 720 before it end there.
        self.each(|m| Some((f64::from(depth[m]) / totals.mean(m, MONTH)?).ln()))
    }

    /// Share of the depth lost in the hour's largest loss within a minute that was back ten minutes later.
    pub fn depth_back(&self) -> Vec<f32> {
        self.each(|m| Some(self.back[m - 1].into()))
    }

    /// Dollars of longs closed by force in the last hour over the usual trading of an hour.
    pub fn forced_sales(&self) -> Vec<f32> {
        let dollars = Totals::of(&self.dollars);
        self.each(|m| {
            let usual = dollars.mean(m - 1, MONTH)?;
            (usual > 0.0).then_some(f64::from(self.forced[m - 1]) / usual)
        })
    }

    /// Accounts long ÷ accounts short.
    pub fn long_short(&self) -> Vec<f32> {
        self.each(|m| Some(self.ratio[m - 1].into()))
    }

    /// For each moment how many settlements were known: those stamped before it.
    pub(crate) fn settled(&self, start: i64) -> Vec<usize> {
        let at = |m: usize| start + (self.first + m) as i64 * HOUR;
        (0..self.len())
            .map(|m| self.funding.partition_point(|s| s.t < at(m)))
            .collect()
    }

    pub(crate) fn settlement(&self, k: usize) -> Settled {
        self.funding[k]
    }

    /// `f` gets the settlements known so far, the newest last, and the moment.
    fn with_funding(&self, start: i64, f: impl Fn(&[Settled], i64) -> Option<f64>) -> Vec<f32> {
        let settled = self.settled(start);
        self.each(|m| f(&self.funding[..settled[m]], start + (self.first + m) as i64 * HOUR))
    }

    /// The same for facts that only change with a settlement: computed once for each.
    fn at_settlements(&self, start: i64, f: impl Fn(&[Settled]) -> Option<f64>) -> Vec<f32> {
        let last = std::cell::Cell::new((usize::MAX, None));
        self.with_funding(start, |s, now| {
            fresh(s, now)?;
            if last.get().0 != s.len() {
                last.set((s.len(), f(s)));
            }
            last.get().1
        })
    }

    /// The last settled rate for eight hours, in bp.
    pub fn funding(&self, start: i64) -> Vec<f32> {
        self.with_funding(start, |s, now| {
            fresh(s, now)?.last().map(|_| per_eight(s, s.len() - 1))?
        })
    }

    /// What a holder paid over the last days, in bp.
    pub fn funding_paid(&self, start: i64, days: i64) -> Vec<f32> {
        self.with_funding(start, |s, now| {
            let paid = fresh(s, now)?
                .iter()
                .rev()
                .take_while(|s| s.t >= now - days * 24 * HOUR);
            let long_enough = s[0].t <= now - days * 24 * HOUR + 12 * HOUR;
            long_enough.then(|| paid.map(|s| f64::from(s.rate) * BP).sum())
        })
    }

    /// The last rate against the settlements of the month before it: average and standard deviation.
    fn funding_month(&self, start: i64, f: impl Fn(f64, f64, f64) -> Option<f64>) -> Vec<f32> {
        self.at_settlements(start, |s| {
            let last = s.len() - 1;
            let from = s.partition_point(|x| x.t < s[last].t - 30 * 24 * HOUR - HOUR);
            if from == 0 && s[0].t > s[last].t - 29 * 24 * HOUR {
                return None;
            }
            let before: Vec<f32> = (from..last).filter_map(|k| per_eight(s, k)).map(|x| x as f32).collect();
            let totals = Totals::of(&before);
            let n = before.len();
            f(
                per_eight(s, last)?,
                totals.mean(n, n)?,
                totals.scatter(n, n).unwrap_or(f64::NAN),
            )
        })
    }

    /// The last rate minus the average of the month before it.
    pub fn funding_change(&self, start: i64) -> Vec<f32> {
        self.funding_month(start, |last, mean, _| Some(last - mean))
    }

    /// The same over the standard deviation of that month, cut as every level in units.
    pub fn funding_units(&self, start: i64) -> Vec<f32> {
        self.funding_month(start, |last, mean, unit| {
            Some(((last - mean) / unit).clamp(-MOST, MOST))
        })
    }

    /// Hours between the last two settlements.
    pub fn funding_hours(&self, start: i64) -> Vec<f32> {
        self.with_funding(start, |s, now| fresh(s, now).and_then(|s| gap(s, s.len() - 1)))
    }

    /// The middle distance of settlements in the month before the last one.
    pub fn funding_hours_usual(&self, start: i64) -> Vec<f32> {
        self.at_settlements(start, |s| {
            let last = s.len() - 1;
            let from = s.partition_point(|x| x.t < s[last].t - 30 * 24 * HOUR);
            let mut gaps: Vec<f64> = (from..last).filter_map(|k| gap(s, k)).collect();
            gaps.sort_by(f64::total_cmp);
            gaps.get(gaps.len() / 2).copied()
        })
    }

    /// Hours since the last settlement.
    pub fn funding_age(&self, start: i64) -> Vec<f32> {
        self.with_funding(start, |s, now| {
            Some((now - fresh(s, now)?.last()?.t) as f64 / HOUR as f64)
        })
    }

    /// The bars list of hourly moves, at the table's hours `from..from + width`. For the shares of the market.
    fn moved_at(&self, hour: usize) -> f32 {
        let i = hour.checked_sub(self.first);
        i.and_then(|i| self.moved.get(i)).copied().unwrap_or(f32::NAN)
    }

    pub fn follows(&self, leaders: &[&Coin]) -> Shares {
        Shares::of(self, leaders)
    }
}

/// Settlements, when the last one isn't older than a day.
fn fresh(s: &[Settled], now: i64) -> Option<&[Settled]> {
    (now - s.last()?.t <= 24 * HOUR).then_some(s)
}

/// Full hours since the settlement before this one.
fn gap(s: &[Settled], k: usize) -> Option<f64> {
    let gap = s[k].t - s[k.checked_sub(1)?].t;
    Some((gap + HOUR / 2).div_euclid(HOUR) as f64)
}

/// A rate as if it had been for eight hours, in bp.
fn per_eight(s: &[Settled], k: usize) -> Option<f64> {
    let hours = gap(s, k)?;
    (1.0..=8.0)
        .contains(&hours)
        .then(|| f64::from(s[k].rate) * BP * 8.0 / hours)
}

/// Entry i: the highest of the `width` entries that end before i. NAN when too few are known.
fn highest(list: &[f32], width: usize) -> Vec<f32> {
    let known = Totals::of(
        &list
            .iter()
            .map(|x| if x.is_nan() { f32::NAN } else { 0.0 })
            .collect::<Vec<_>>(),
    );
    let mut falling: std::collections::VecDeque<usize> = std::collections::VecDeque::new();
    let mut top = Vec::with_capacity(list.len());
    for i in 0..list.len() {
        while falling.front().is_some_and(|&k| k + width < i) {
            falling.pop_front();
        }
        let high = falling.front().map_or(f32::NAN, |&k| list[k]);
        top.push(if known.mean(i, width).is_some() { high } else { f32::NAN });
        if !list[i].is_nan() {
            while falling.back().is_some_and(|&k| list[k] <= list[i]) {
                falling.pop_back();
            }
            falling.push_back(i);
        }
    }
    top
}

/// How a coin follows Bitcoin and Ether: least squares over the hourly moves of the 60 days before each moment, with an
/// intercept. NAN when it can't be told.
pub struct Shares {
    /// Bp an hour.
    pub own: Vec<f32>,
    pub leader: Vec<Vec<f32>>,
    /// The share of its hourly moves that the leaders explain.
    pub explained: Vec<f32>,
}

impl Shares {
    fn of(coin: &Coin, leaders: &[&Coin]) -> Self {
        let n = coin.len();
        let k = leaders.len();
        assert!((1..=2).contains(&k), "one leader or two");
        // Running totals of y, y², xi, xi·xj and xi·y over the hours in which all of them are known.
        let mut sums = vec![[0.0_f64; 9]; n + 1];
        for i in 0..n {
            let mut row = sums[i];
            let y = f64::from(coin.moved[i]);
            let a = f64::from(leaders[0].moved_at(coin.first + i));
            let b = leaders.get(1).map_or(0.0, |l| f64::from(l.moved_at(coin.first + i)));
            if !(y + a + b).is_nan() {
                let add = [1.0, y, a, b, y * y, a * a, b * b, a * b, a * y];
                (0..9).for_each(|j| row[j] += add[j]);
            }
            sums[i + 1] = row;
        }
        let mut with_b = vec![0.0_f64; n + 1];
        for i in 0..n {
            let b = leaders.get(1).map_or(0.0, |l| f64::from(l.moved_at(coin.first + i)));
            let product = b * f64::from(coin.moved[i]) + 0.0 * f64::from(leaders[0].moved_at(coin.first + i));
            with_b[i + 1] = with_b[i] + if product.is_nan() { 0.0 } else { product };
        }
        let mut shares = Self {
            own: vec![f32::NAN; n],
            leader: vec![vec![f32::NAN; n]; k],
            explained: vec![f32::NAN; n],
        };
        for m in TWO_MONTHS..n {
            let from = m - TWO_MONTHS;
            let s: [f64; 9] = std::array::from_fn(|j| sums[m][j] - sums[from][j]);
            let by = with_b[m] - with_b[from];
            let count = s[0];
            if !coin.known(m) || count < 0.9 * TWO_MONTHS as f64 {
                continue;
            }
            let (y, a, b) = (s[1] / count, s[2] / count, s[3] / count);
            let (yy, aa, bb) = (s[4] / count - y * y, s[5] / count - a * a, s[6] / count - b * b);
            let (ab, ay, by) = (s[7] / count - a * b, s[8] / count - a * y, by / count - b * y);
            let (first, second) = if k == 1 {
                if aa <= 0.0 {
                    continue;
                }
                (ay / aa, 0.0)
            } else {
                let det = aa * bb - ab * ab;
                if det <= 1e-6 * aa * bb {
                    continue; // the two leaders moved as one
                }
                ((ay * bb - by * ab) / det, (by * aa - ay * ab) / det)
            };
            shares.own[m] = (y - first * a - second * b) as f32;
            shares.leader[0][m] = first as f32;
            if k == 2 {
                shares.leader[1][m] = second as f32;
            }
            if yy > 0.0 {
                shares.explained[m] = ((first * ay + second * by) / yy) as f32;
            }
        }
        shares
    }

    /// The move over the last hours that the leaders and the intercept leave over, in bp. `leaders` are their moves over the
    /// same hours, in the coin's own moments.
    pub fn rest(&self, moves: &[f32], leaders: &[Vec<f32>], hours: usize) -> Vec<f32> {
        let one = |m: usize| {
            let explained: f64 = (self.leader.iter().zip(leaders))
                .map(|(share, moves)| f64::from(share[m]) * f64::from(moves[m]))
                .sum();
            (f64::from(moves[m]) - hours as f64 * f64::from(self.own[m]) - explained) as f32
        };
        (0..moves.len()).map(one).collect()
    }
}
