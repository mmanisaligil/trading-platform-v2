//! E07: the first half hour of the first session after a company's results. Does what the market, the sector and the size don't
//! explain of it go on until the close, compared with equal half hours of stocks without results?
//!
//! - **Which stocks:** the 550 busiest by dollar volume over the 60 sessions before, a list known the evening before. Stocks that
//!   died later are in it. Each company counts once a morning, with its busiest share class.
//! - **Results:** Form 8-K with item 2.02 at the moment the SEC accepted it, amendments left out, and one that follows another of
//!   the same company within 30 days as well. Its session is the first that **opens** after that moment, so a filing during a
//!   session belongs to the next one.
//! - **Rest:** the logarithmic move from the first price to the last one before 10:00, minus what a least-squares fit over that
//!   morning's other stocks without new results gives for the same share of the market's moves, sector and size. The rest of the
//!   way to the close is fitted in the same way, with the same shares, sector and size: they are fixed at the decision.
//! - **Share of the market:** least squares on SPY over the 60 sessions before. **Size:** logarithm of the average dollar volume of
//!   these sessions. **Sector:** the sector fund a stock went along with most closely over up to 250 sessions, after taking SPY
//!   out of both; worked out on the stock's first morning of each month, from the sessions before it.
//! - **In units:** divided by the standard deviation of the stock's own rests over the 30 sessions before.
//! - **Equals:** see [`EQUALS`], [`NEAR`], [`NEAR_IN_SIZE`] and [`MOST_USES`].

use std::{
    collections::{BTreeMap, BTreeSet, HashMap},
    fmt::Write,
};

use lab_core::day::{DAY, HOUR};
use map_core::{Point, Trade};
use rayon::prelude::*;

use crate::market::{HALF_HOUR, Listed, Market, moved, scatter};

/// Each event is compared with the average of this many earlier half hours.
pub const EQUALS: usize = 5;
/// An equal may differ by this much at most in the stock's volatility and in the market's half hour. Both are in units: the
/// market's own, and the scatter that the logarithm of the volatility had between all stocks and mornings before the first scored
/// year.
pub const NEAR: f64 = 1.0;
/// The size of the rest, in the stock's own units, may differ by half a unit, or by this share of a large one. Without the share
/// the strongest reactions would have no equals at all, and they are what the question is about.
pub const NEAR_IN_SIZE: (f64, f64) = (0.5, 0.25);
/// One half hour serves as an equal this often at most. Distant events that share an equal depend on each other, and the judge
/// can't see that.
pub const MOST_USES: usize = 3;

const FIRST_SCORED: i32 = 2018;
const APART: i64 = 30 * DAY;
/// Sessions behind the market's share, the size and the volatility.
const SHARE: usize = 60;
const UNIT: usize = 30;
const FEWEST_UNIT: usize = 20;
const SECTOR: usize = 250;
/// A sector with fewer other stocks on a morning explains nothing.
const FEWEST_PEERS: usize = 5;

/// One stock's half hour.
#[derive(Clone, Copy, Debug)]
pub struct Half {
    pub company: u32,
    pub also: u32,
    pub stock: u32,
    /// Its place on the list of the busiest, from 0.
    pub place: usize,
    /// Not in bp but logarithms, as all moves here.
    pub rest: f64,
    /// The same in the stock's own units.
    pub units: f64,
    /// Logarithm of the standard deviation of its daily moves over the 30 sessions before.
    pub volatility: f64,
    /// The rest from the first price after the half hour to the close. Not a number when either price is missing.
    pub until_close: f64,
}

/// Facts that are known before the opening.
#[derive(Clone, Copy)]
struct Known {
    share: f64,
    size: f64,
    sector: usize,
    volatility: f64,
}

/// The sessions whose first half hour comes after results, with the companies.
pub struct Results {
    /// Counted as events.
    events: Vec<BTreeSet<u32>>,
    /// All of them, those soon after another one included.
    any: Vec<BTreeSet<u32>>,
}

impl Results {
    /// `ahead` is 0. A test sets it to 1 and gets filings a session too early.
    fn new(market: &Market, ahead: usize) -> Self {
        let mut times: BTreeMap<u32, Vec<i64>> = BTreeMap::new();
        for f in &market.filings {
            times.entry(f.company).or_default().push(f.accepted);
        }
        let sessions = market.sessions.len();
        let mut all = Self {
            events: vec![BTreeSet::new(); sessions],
            any: vec![BTreeSet::new(); sessions],
        };
        for (company, mut times) in times {
            times.sort_unstable();
            for (k, &t) in times.iter().enumerate() {
                let session = market.next_opening(t);
                // Before the first session there is nothing, so the filings of 2015 only space the later ones.
                if session >= sessions || t < market.sessions[0].open - DAY || session < ahead {
                    continue;
                }
                all.any[session - ahead].insert(company);
                if k == 0 || t - times[k - 1] >= APART {
                    all.events[session - ahead].insert(company);
                }
            }
        }
        all
    }

    fn fresh(&self, session: usize, half: (u32, u32)) -> bool {
        let of = &self.any[session];
        of.contains(&half.0) || of.contains(&half.1)
    }

    /// Results on this session or on one beside it: the news can be out before the filing.
    fn near(&self, session: usize, half: (u32, u32)) -> bool {
        (session.saturating_sub(1)..=(session + 1).min(self.any.len() - 1)).any(|s| self.fresh(s, half))
    }
}

/// Which sector fund goes along with these moves most closely, once SPY is taken out of both.
fn sector(stock: &[f64], index: &[f64], funds: &[Vec<f64>], sessions: std::ops::Range<usize>) -> Option<usize> {
    let mut best: Option<(f64, usize)> = None;
    for (k, fund) in funds.iter().enumerate() {
        let (mut n, mut s) = (0.0, [0.0; 9]);
        for i in sessions.clone() {
            let (x, y, m) = (stock[i], fund[i], index[i]);
            if x.is_finite() && y.is_finite() && m.is_finite() {
                n += 1.0;
                for (s, v) in s.iter_mut().zip([x, y, m, x * x, y * y, m * m, x * y, x * m, y * m]) {
                    *s += v;
                }
            }
        }
        if n < SHARE as f64 - 10.0 {
            continue;
        }
        let of = |both: f64, a: f64, b: f64| both / n - a * b / n / n;
        let [x, y, m, xx, yy, mm, xy, xm, ym] = s;
        let (xx, yy, mm) = (of(xx, x, x), of(yy, y, y), of(mm, m, m));
        let (xy, xm, ym) = (of(xy, x, y), of(xm, x, m), of(ym, y, m));
        let left = (xx - xm * xm / mm) * (yy - ym * ym / mm);
        let along = (xy - xm * ym / mm) / left.sqrt();
        if along.is_finite() && best.is_none_or(|b| along > b.0) {
            best = Some((along, k));
        }
    }
    best.map(|b| b.1)
}

/// What each listed stock is known by before each opening. The outer list goes by session, the inner one by place on the list.
fn known(market: &Market) -> Vec<Vec<Option<Known>>> {
    let sessions = market.sessions.len();
    let moves = |close: &[f64]| -> Vec<f64> {
        (0..sessions)
            .map(|i| {
                if i == 0 {
                    f64::NAN
                } else {
                    moved(close[i - 1], close[i])
                }
            })
            .collect()
    };
    let index = moves(&market.index.close);
    let funds: Vec<Vec<f64>> = market.sectors.iter().map(|f| moves(f)).collect();
    let month = |i: usize| &market.sessions[i].date[..7];

    let mut places: Vec<Vec<(usize, usize)>> = vec![Vec::new(); market.stocks.len()];
    for (i, list) in market.lists.iter().enumerate() {
        for (place, l) in list.iter().enumerate() {
            places[l.stock as usize].push((i, place));
        }
    }
    let found: Vec<Vec<(usize, usize, Known)>> = (market.stocks.par_iter().zip(places))
        .map(|(stock, places)| {
            let own = moves(&stock.close);
            let mut now: Option<(&str, Option<usize>)> = None;
            let mut all = Vec::new();
            for (i, place) in places {
                if i < SHARE {
                    continue;
                }
                if now.is_none_or(|n| n.0 != month(i)) {
                    // Only the unbroken stretch before this morning: behind a gap there may be another company.
                    let gap = (1..i).rev().take(SECTOR).take_while(|&k| own[k].is_finite()).count();
                    now = Some((month(i), sector(&own, &index, &funds, i - gap..i)));
                }
                let before = i - SHARE + 1..i;
                let pairs: Vec<(f64, f64)> = (before.clone())
                    .map(|k| (index[k], own[k]))
                    .filter(|(m, x)| m.is_finite() && x.is_finite())
                    .collect();
                let volatility = scatter(own[i - UNIT..i].iter().copied(), FEWEST_UNIT);
                let dollars = &stock.dollars[i - SHARE..i];
                let average = dollars.iter().filter(|d| d.is_finite()).sum::<f64>() / SHARE as f64;
                let (Some(sector), Some((_, volatility))) = (now.and_then(|n| n.1), volatility) else {
                    continue;
                };
                if pairs.len() < SHARE - 10 || average <= 0.0 {
                    continue;
                }
                let n = pairs.len() as f64;
                let (m, x) = pairs.iter().fold((0.0, 0.0), |s, p| (s.0 + p.0 / n, s.1 + p.1 / n));
                let (both, square) = pairs.iter().fold((0.0, 0.0), |s, p| {
                    (s.0 + (p.0 - m) * (p.1 - x), s.1 + (p.0 - m) * (p.0 - m))
                });
                let facts = Known {
                    share: both / square,
                    size: average.ln(),
                    sector,
                    volatility: volatility.ln(),
                };
                if facts.share.is_finite() {
                    all.push((i, place, facts));
                }
            }
            all
        })
        .collect();
    let mut known: Vec<Vec<Option<Known>>> = market.lists.iter().map(|l| vec![None; l.len()]).collect();
    for (i, place, facts) in found.into_iter().flatten() {
        known[i][place] = Some(facts);
    }
    known
}

/// One number for each sector, one for the market's share and one for the size, by least squares.
struct Fit(Vec<f64>);

impl Fit {
    fn of(k: &Known, weights: &[f64], centre: (f64, f64)) -> f64 {
        let n = weights.len();
        weights[k.sector] + weights[n - 2] * (k.share - centre.0) + weights[n - 1] * (k.size - centre.1)
    }

    fn new(rows: &[(Known, f64)], sectors: usize, centre: (f64, f64)) -> Self {
        let n = sectors + 2;
        let mut a = vec![vec![0.0; n + 1]; n];
        for (k, y) in rows {
            let x = [
                (k.sector, 1.0),
                (n - 2, k.share - centre.0),
                (n - 1, k.size - centre.1),
                (n, *y),
            ];
            for (i, p) in &x[..3] {
                for (j, q) in &x {
                    a[*i][*j] += p * q;
                }
            }
        }
        // So little that it only keeps a sector without stocks from dividing by zero.
        for (i, row) in a.iter_mut().enumerate() {
            row[i] += 1e-9;
        }
        for i in 0..n {
            let (above, below) = a.split_at_mut(i + 1);
            let pivot = &above[i];
            for row in below {
                let f = row[i] / pivot[i];
                for c in i..=n {
                    row[c] -= f * pivot[c];
                }
            }
        }
        let mut weights = vec![0.0; n];
        for i in (0..n).rev() {
            weights[i] = (i + 1..n).fold(a[i][n], |s, c| s - a[i][c] * weights[c]) / a[i][i];
        }
        Self(weights)
    }
}

/// Every stock's half hour of one session, still without units.
fn session(market: &Market, i: usize, known: &[Option<Known>], results: &Results) -> Vec<Half> {
    let list = &market.lists[i];
    let half = |l: &Listed| moved(l.first, l.ten);
    let later = |l: &Listed| moved(l.entry, market.stocks[l.stock as usize].traded[i]);
    // The others: nothing new from them, and each company once. Of a stock without a known company nobody can say whether it has
    // results, so it explains nothing here.
    let mut seen = BTreeSet::new();
    let peers: Vec<(Known, &Listed)> = (list.iter().zip(known))
        .filter(|(l, _)| l.company > 0 && seen.insert(l.company))
        .filter(|(l, _)| !results.fresh(i, (l.company, l.also)))
        .filter_map(|(l, k)| Some(((*k)?, l)))
        .filter(|(_, l)| half(l).is_finite())
        .collect();
    if peers.is_empty() {
        return Vec::new();
    }
    let sectors = market.sectors.len();
    let mut count = vec![0; sectors];
    for (k, _) in &peers {
        count[k.sector] += 1;
    }
    let n = peers.len() as f64;
    let centre = (peers.iter()).fold((0.0, 0.0), |c, (k, _)| (c.0 + k.share / n, c.1 + k.size / n));
    let fit = |f: &dyn Fn(&Listed) -> f64| {
        let rows: Vec<(Known, f64)> = (peers.iter())
            .map(|(k, l)| (*k, f(l)))
            .filter(|r| r.1.is_finite())
            .collect();
        Fit::new(&rows, sectors, centre).0
    };
    let (first, last) = (fit(&half), fit(&later));
    (list.iter().zip(known).enumerate())
        .filter_map(|(place, (l, k))| {
            let k = (*k)?;
            let rest = half(l) - Fit::of(&k, &first, centre);
            (count[k.sector] >= FEWEST_PEERS && rest.is_finite()).then(|| Half {
                company: l.company,
                also: l.also,
                stock: l.stock,
                place,
                rest,
                units: f64::NAN,
                volatility: k.volatility,
                until_close: later(l) - Fit::of(&k, &last, centre),
            })
        })
        .collect()
}

/// Every half hour that has units, by session.
fn halves(market: &Market, results: &Results) -> Vec<Vec<Half>> {
    let known = known(market);
    let mut all: Vec<Vec<Half>> = (0..market.sessions.len())
        .into_par_iter()
        .map(|i| session(market, i, &known[i], results))
        .collect();
    let mut before: Vec<Vec<(usize, f64)>> = vec![Vec::new(); market.stocks.len()];
    for (i, list) in all.iter_mut().enumerate() {
        for h in list.iter_mut() {
            let of = &mut before[h.stock as usize];
            let last = of.iter().rev().take_while(|r| r.0 + UNIT >= i).map(|r| r.1);
            if let Some((_, unit)) = scatter(last, FEWEST_UNIT) {
                h.units = h.rest / unit;
            }
            of.push((i, h.rest));
        }
        list.retain(|h| h.units.is_finite());
    }
    all
}

/// The market's half hour in its own units.
fn market_half(market: &Market) -> Vec<f64> {
    let moves: Vec<f64> = (market.sessions.iter().zip(&market.index.bars))
        .map(|(s, bars)| {
            let at = |t: i64| bars.iter().find(|b| b.0 == t);
            match (at(s.open), at(s.open + HALF_HOUR * 5 / 6)) {
                (Some(first), Some(last)) => moved(first.1, last.2),
                _ => f64::NAN,
            }
        })
        .collect();
    (0..moves.len())
        .map(
            |i| match scatter(moves[i.saturating_sub(UNIT)..i].iter().copied(), FEWEST_UNIT) {
                Some((_, unit)) => moves[i] / unit,
                None => f64::NAN,
            },
        )
        .collect()
}

/// A half hour as it is compared: size of the rest, the stock's volatility, the market's move in the direction of the rest.
type Place = [f64; 3];

/// An earlier half hour without results.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Equal {
    pub session: usize,
    pub stock: u32,
    /// Its rest until the close, in the direction of its first half hour.
    pub went_on: f64,
    /// Its three measures minus the event's.
    pub off: Place,
}

/// One session after results, with its equals.
#[derive(Clone, Debug)]
pub struct Event {
    pub session: usize,
    /// The decision.
    pub t: i64,
    /// When the five minutes began in which the first price after it came.
    pub entered: i64,
    pub end: i64,
    pub half: Half,
    pub equals: Vec<Equal>,
}

impl Event {
    /// Its own rest until the close in the direction of the first half hour, in bp.
    pub fn alone(&self) -> f64 {
        1e4 * self.half.until_close * self.half.rest.signum()
    }

    /// The same minus the average of its equals.
    pub fn better(&self) -> f64 {
        let equals = self.equals.iter().map(|e| e.went_on).sum::<f64>() / self.equals.len() as f64;
        self.alone() - 1e4 * equals
    }
}

/// Why results lead to no event, and how many.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Left {
    /// The size of each rest that has fewer than [`EQUALS`] equals, in units.
    pub too_few_equals: Vec<f64>,
    /// Nothing traded between 10:00 and 10:10, or there is no closing price.
    pub no_outcome: usize,
}

/// The earlier half hours, found by their three measures.
#[derive(Default)]
struct Pool {
    /// Measures and number of those in each cell.
    cells: HashMap<[i32; 3], Vec<(Place, usize)>>,
    /// Session, stock, went on, uses.
    all: Vec<(usize, u32, f64, usize)>,
}

/// Width of a cell. It changes the speed only.
const CELL: f64 = 0.25;

impl Pool {
    fn cell(at: Place) -> [i32; 3] {
        at.map(|x| (x / CELL).floor() as i32)
    }

    fn add(&mut self, session: usize, h: &Half, at: Place) {
        self.cells.entry(Self::cell(at)).or_default().push((at, self.all.len()));
        self.all.push((session, h.stock, h.until_close * h.rest.signum(), 0));
    }

    /// The nearest that may still be used, the earlier one of two at the same distance. None when there are too few.
    fn nearest(&mut self, at: Place) -> Vec<Equal> {
        let reach = [NEAR_IN_SIZE.0.max(NEAR_IN_SIZE.1 * at[0]), NEAR, NEAR];
        let [from, to] = [-1.0, 1.0].map(|way| Self::cell([0, 1, 2].map(|k| at[k] + way * reach[k])));
        let mut cells: Vec<(f64, &Vec<(Place, usize)>)> = Vec::new();
        for x in from[0]..=to[0] {
            for y in from[1]..=to[1] {
                for z in from[2]..=to[2] {
                    let Some(of) = self.cells.get(&[x, y, z]) else { continue };
                    // The shortest way into this cell.
                    let way = [(x, at[0]), (y, at[1]), (z, at[2])].map(|(cell, x)| {
                        let low = f64::from(cell) * CELL;
                        (low - x).max(x - low - CELL).max(0.0).powi(2)
                    });
                    cells.push((way.iter().sum(), of));
                }
            }
        }
        cells.sort_by(|a, b| a.0.total_cmp(&b.0));
        let mut best: Vec<(f64, usize, Place)> = Vec::with_capacity(EQUALS + 1);
        for (way, of) in cells {
            // A hair of room, because the way is rounded.
            if best.len() == EQUALS && way > best[EQUALS - 1].0 + 1e-9 {
                break;
            }
            for &(of, i) in of {
                let off = [of[0] - at[0], of[1] - at[1], of[2] - at[2]];
                let far = off.iter().map(|d| d * d).sum::<f64>();
                let better = |b: &(f64, usize, Place)| (far, i) < (b.0, b.1);
                let wanted = best.len() < EQUALS || better(&best[EQUALS - 1]);
                if wanted && self.all[i].3 < MOST_USES && off.iter().zip(reach).all(|(d, most)| d.abs() <= most) {
                    let k = best.iter().position(better).unwrap_or(best.len());
                    best.insert(k, (far, i, off));
                    best.truncate(EQUALS);
                }
            }
        }
        if best.len() < EQUALS {
            return Vec::new();
        }
        (best.into_iter())
            .map(|(_, i, off)| {
                let (session, stock, went_on, uses) = &mut self.all[i];
                *uses += 1;
                Equal {
                    session: *session,
                    stock: *stock,
                    went_on: *went_on,
                    off,
                }
            })
            .collect()
    }
}

/// All events of the scored years, in order of time.
pub fn events(market: &Market) -> (Vec<Event>, Left) {
    shifted(market, 0)
}

fn shifted(market: &Market, ahead: usize) -> (Vec<Event>, Left) {
    let results = Results::new(market, ahead);
    let halves = halves(market, &results);
    let of_market = market_half(market);
    let first_scored = (0..halves.len()).find(|&i| market.year(i) >= FIRST_SCORED);
    let first_scored = first_scored.unwrap_or(halves.len());
    let unit = scatter(halves[..first_scored].iter().flatten().map(|h| h.volatility), 2).map_or(f64::NAN, |s| s.1);
    let place = |i: usize, h: &Half| [h.units.abs(), h.volatility / unit, of_market[i] * h.rest.signum()];
    let mut pools = [Pool::default(), Pool::default()];
    let side = |h: &Half| usize::from(h.rest > 0.0);
    let (mut events, mut left) = (Vec::new(), Left::default());
    for i in 0..halves.len() {
        // A half hour joins two sessions later: its outcome is over then, and the filings of the day after it are known.
        if let Some(j) = i.checked_sub(2) {
            let mut seen = BTreeSet::new();
            for h in &halves[j] {
                let at = place(j, h);
                let whole = h.until_close.is_finite() && at.iter().all(|x| x.is_finite());
                if h.company > 0 && seen.insert(h.company) && whole && !results.near(j, (h.company, h.also)) {
                    pools[side(h)].add(j, h, at);
                }
            }
        }
        if i < first_scored {
            continue;
        }
        let mut seen = BTreeSet::new();
        for h in &halves[i] {
            // One share class for each company, the busiest one with a half hour.
            if !results.events[i].contains(&h.company) || !seen.insert(h.company) || h.rest == 0.0 {
                continue;
            }
            let at = place(i, h);
            let equals = if at.iter().all(|x| x.is_finite()) {
                pools[side(h)].nearest(at)
            } else {
                Vec::new()
            };
            if equals.is_empty() {
                left.too_few_equals.push(h.units.abs());
            } else if !h.until_close.is_finite() {
                // Noticed after the equals were chosen, so that no later price decides who gets which.
                left.no_outcome += 1;
            } else {
                let s = &market.sessions[i];
                events.push(Event {
                    session: i,
                    t: s.open + HALF_HOUR,
                    entered: market.lists[i][h.place].entered,
                    end: s.close,
                    half: *h,
                    equals,
                });
            }
        }
    }
    (events, left)
}

/// What was decided: the side, and of each equal its session, its share and its result, which was over by then.
pub fn trades(events: &[Event]) -> Vec<Trade> {
    (events.iter())
        .map(|e| Trade {
            point: Point {
                t: e.t,
                end: e.end,
                key: e.half.company,
                better: e.better(),
            },
            decided: std::iter::once(e.half.rest.signum())
                .chain((e.equals.iter()).flat_map(|q| [q.session as f64, f64::from(q.stock), q.went_on]))
                .collect(),
        })
        .collect()
}

/// The average of all moments, each the average of its events: what the trade gives without taking the equals off.
pub fn alone(events: &[Event]) -> f64 {
    let days: Vec<f64> = (events.chunk_by(|a, b| a.t == b.t))
        .map(|of| of.iter().map(Event::alone).sum::<f64>() / of.len() as f64)
        .collect();
    days.iter().sum::<f64>() / days.len() as f64
}

/// Half the distance between bid and ask as daily prices show it (Abdi and Ranaldo, 2017): how far a close lies from the middles
/// of the days beside it. In bp of the price, over the 60 sessions before. Quotes of these years aren't on disk.
fn spread(market: &Market, i: usize, stock: u32) -> f64 {
    let s = &market.stocks[stock as usize];
    let middle = |k: usize| f64::midpoint(s.high[k].ln(), s.low[k].ln());
    let products: Vec<f64> = (i - SHARE..i - 1)
        .map(|k| (s.close[k].ln() - middle(k)) * (s.close[k].ln() - middle(k + 1)))
        .filter(|x| x.is_finite())
        .collect();
    let average = products.iter().sum::<f64>() / products.len() as f64;
    1e4 * average.max(0.0).sqrt()
}

/// The described entry: E07 by trading volume and by spread. **It holds results,** so it may only run on real prices once the
/// register is frozen.
pub fn table(market: &Market) -> String {
    let (events, _) = events(market);
    let mut text = String::from(
        "Volume: place among the 550 busiest that morning. Spread: a third of that morning's list each, estimated from the daily prices \
         of the 60 sessions before. The error is counted by day.\n\n\
         | Group | Events | Days | Goes on until the close, bp | More than its equals, bp | Error |\n|---|---:|---:|---:|---:|---:|\n",
    );
    let mut thirds: HashMap<usize, [f64; 2]> = HashMap::new();
    let of_spread: Vec<usize> = (events.iter())
        .map(|e| {
            let borders = thirds.entry(e.session).or_insert_with(|| {
                let mut all: Vec<f64> = (market.lists[e.session].iter())
                    .map(|l| spread(market, e.session, l.stock))
                    .filter(|x| x.is_finite())
                    .collect();
                all.sort_by(f64::total_cmp);
                [all[all.len() / 3], all[all.len() * 2 / 3]]
            });
            let own = spread(market, e.session, e.half.stock);
            borders.iter().filter(|&&b| own >= b).count()
        })
        .collect();
    let volume = |e: &Event| [100, 250].iter().filter(|&&b| e.half.place >= b).count();
    let mut row = |name: &str, keep: &dyn Fn(usize) -> bool| {
        let of: Vec<&Event> = (0..events.len()).filter(|&k| keep(k)).map(|k| &events[k]).collect();
        let day = |e: &Event| e.session as i64;
        let better = crate::errors::mean(of.iter().map(|e| (day(e), e.better())));
        let alone = crate::errors::mean(of.iter().map(|e| (day(e), e.alone())));
        let _ = writeln!(
            text,
            "| {name} | {} | {} | {:.1} | {:.1} | {:.1} |",
            of.len(),
            better.groups,
            alone.mean,
            better.mean,
            better.error
        );
    };
    row("All", &|_| true);
    for (k, name) in ["Volume: places 1 to 100", "101 to 250", "251 to 550"]
        .iter()
        .enumerate()
    {
        row(name, &|i| volume(&events[i]) == k);
    }
    for (k, name) in ["Spread: narrow", "middle", "wide"].iter().enumerate() {
        row(name, &|i| of_spread[i] == k);
    }
    text
}

/// What there is, without a look at any price after ten o'clock except whether it exists.
pub fn count(market: &Market) -> String {
    let mut text = String::new();
    let results = Results::new(market, 0);
    let mut table: BTreeMap<i32, [usize; 12]> = BTreeMap::new();
    let mut listed_companies: Vec<BTreeSet<u32>> = Vec::new();
    let (mut stocks, mut without, mut later) = (0, BTreeMap::<u32, usize>::new(), 0);
    for list in &market.lists {
        listed_companies.push(list.iter().map(|l| l.company).collect());
        for l in list {
            stocks += 1;
            if l.company == 0 {
                *without.entry(l.stock).or_default() += 1;
            }
            later += usize::from(l.also > 0);
        }
    }
    for f in &market.filings {
        let i = market.next_opening(f.accepted);
        if i >= market.sessions.len() || f.accepted < market.sessions[0].open - DAY {
            continue;
        }
        let row = table.entry(market.year(i)).or_default();
        row[0] += 1;
        if !listed_companies[i].contains(&f.company) {
            continue;
        }
        row[1] += 1;
        // Of the listed: accepted while a session was open, before the opening of its day, or after a close.
        let s = &market.sessions[i];
        let during = i > 0 && f.accepted < market.sessions[i - 1].close;
        let same_day = s.open - f.accepted < 9 * HOUR;
        row[if during {
            3
        } else if same_day {
            2
        } else {
            4
        }] += 1;
        row[5] += usize::from(!results.events[i].contains(&f.company));
    }
    let halves = halves(market, &results);
    for (i, list) in market.lists.iter().enumerate() {
        let mut seen = BTreeSet::new();
        for l in list
            .iter()
            .filter(|l| results.events[i].contains(&l.company) && seen.insert(l.company))
        {
            let row = table.entry(market.year(i)).or_default();
            row[6] += 1;
            row[7] += usize::from(!(l.first > 0.0 && l.ten > 0.0));
            row[8] += usize::from(halves[i].iter().any(|h| h.stock == l.stock));
        }
    }
    let (events, left) = events(market);
    let mut days: BTreeMap<i32, BTreeSet<usize>> = BTreeMap::new();
    for e in &events {
        table.entry(market.year(e.session)).or_default()[9] += 1;
        days.entry(market.year(e.session)).or_default().insert(e.session);
    }
    let _ = writeln!(
        text,
        "| Year | Filings | of listed companies | before the opening | during a session | after a close | within 30 days of another | \
         Mornings after results | first or last price missing | with a rest in units | Events | Days |\n\
         |---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|"
    );
    for (year, r) in &table {
        let days = days.get(year).map_or(0, BTreeSet::len);
        let _ = writeln!(
            text,
            "| {year} | {} | {} | {} | {} | {} | {} | {} | {} | {} | {} | {days} |",
            r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9]
        );
    }
    let _ = writeln!(
        text,
        "\nLeft out from 2018 on: {} with fewer than {EQUALS} equals, {} without a price from 10:00 to 10:10 or at the close",
        left.too_few_equals.len(),
        left.no_outcome
    );
    let _ = writeln!(
        text,
        "\n| Size of the rest, units | Events | Left out for want of equals | Equals minus event, units |\n|---|---:|---:|---:|"
    );
    for (from, to) in [
        (0.0, 1.0),
        (1.0, 2.0),
        (2.0, 3.0),
        (3.0, 4.0),
        (4.0, 6.0),
        (6.0, f64::INFINITY),
    ] {
        let inside = |x: f64| from <= x && x < to;
        let of: Vec<&Event> = events.iter().filter(|e| inside(e.half.units.abs())).collect();
        let _ = writeln!(
            text,
            "| {from} to {to} | {} | {} | {:.2} |",
            of.len(),
            left.too_few_equals.iter().filter(|&&x| inside(x)).count(),
            of.iter().flat_map(|e| &e.equals).map(|e| e.off[0]).sum::<f64>() / (of.len() * EQUALS) as f64
        );
    }
    let pool: usize = (halves.iter().enumerate())
        .map(|(i, l)| {
            l.iter()
                .filter(|h| h.company > 0 && !results.near(i, (h.company, h.also)))
                .count()
        })
        .sum();
    let _ = writeln!(text, "Half hours without results in all years: {pool}");
    let mut missing: Vec<(usize, &str)> = (without.iter())
        .map(|(s, n)| (*n, market.stocks[*s as usize].sym.as_str()))
        .collect();
    missing.sort_by(|a, b| b.cmp(a));
    let _ = writeln!(
        text,
        "Stocks on a morning's list: {stocks}. Without a known company: {} ({} tickers). With a second company lately: {later}",
        missing.iter().map(|m| m.0).sum::<usize>(),
        missing.len()
    );
    let first: Vec<&str> = missing.iter().take(60).map(|m| m.1).collect();
    let _ = writeln!(text, "Most often without: {}", first.join(" "));
    // How equal the equals are: facts of the half hour alone.
    let equals: Vec<&Equal> = events.iter().flat_map(|e| &e.equals).collect();
    let n = equals.len() as f64;
    for (k, name) in ["size of the rest", "volatility", "market's move"].iter().enumerate() {
        let mean = equals.iter().map(|e| e.off[k]).sum::<f64>() / n;
        let away = equals.iter().map(|e| e.off[k].abs()).sum::<f64>() / n;
        let _ = writeln!(
            text,
            "Equals minus event, {name}: {mean:.3} on average, {away:.3} without the sign"
        );
    }
    let mut uses: HashMap<(usize, u32), usize> = HashMap::new();
    for e in &equals {
        *uses.entry((e.session, e.stock)).or_default() += 1;
    }
    let times = |n: usize| uses.values().filter(|&&u| u == n).count();
    let _ = writeln!(
        text,
        "Half hours that serve as equals: {} once, {} twice, {} three times",
        times(1),
        times(2),
        times(3)
    );
    let mut sizes: Vec<f64> = events.iter().map(|e| e.half.units.abs()).collect();
    let _ = writeln!(
        text,
        "Size of the rest after results, in units: middle {:.2}, 90% below {:.2}",
        crate::errors::quantile(&mut sizes, 0.5),
        crate::errors::quantile(&mut sizes, 0.9)
    );
    let mut ages: Vec<f64> = (events.iter())
        .flat_map(|e| e.equals.iter().map(|q| (e.session - q.session) as f64))
        .collect();
    let _ = writeln!(
        text,
        "Sessions between an event and its equals: middle {}, 90% below {}",
        crate::errors::quantile(&mut ages, 0.5),
        crate::errors::quantile(&mut ages, 0.9)
    );
    text
}

#[cfg(test)]
#[path = "results_tests.rs"]
mod tests;
