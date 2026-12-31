//! F01 to F03: what Bitcoin and Ether do after inflation comes out above or below its forecast (docs/research/map/QUESTIONS.md).
//!
//! - **The surprise** is the first published change of consumer prices from the month before, minus the Cleveland Fed's last forecast for the same month
//!   that was known before the release. Neither was ever revised in these files.
//! - **Every decision is five minutes after the release,** and the outcome begins with the first price after it. So the first five minutes are in no
//!   outcome.
//! - **F01 and F02 learn nothing.** They bet on a fall after a figure above the forecast and on a rise after one below it.
//! - **F03 learns** the usual volatility forecast from the ordinary weekdays of 2020 at the same time in New York and from all earlier releases, with the
//!   judge's own line. From the first scored year on only releases have rows, so that a scored date is a release.

use std::{
    collections::{BTreeMap, BTreeSet},
    fmt::Write,
    sync::{Arc, OnceLock},
};

use facts::{
    Table,
    inputs::{Gap, Inputs, RawCoin, Settled},
};
use lab_core::{
    day::{DAY, Day, HOUR},
    sealed::Market,
};
use macro_data::new_york;
use map_core::{Cost, Description, Future, Point, Row, Rows, Study, Work};
use store::map::Inflation;

use crate::near::{
    BP, COINS, Eye, FROM, Field, MINUTE, Minutes, SHUT, at_market, data, finite, hourly, other_hour, trade,
};

/// From the release to the decision.
pub const WAIT: i64 = 5 * MINUTE;
const SPAN: i64 = 4 * HOUR;
/// Releases that only serve as comparison for the later ones.
pub const EARLIER: usize = 8;
/// From here on only releases have rows in F03.
const SCORED: i64 = Day::of(2021, 1, 1).start();
/// Consumer prices from the month before, seasonally adjusted: the headline figure.
const KIND: &str = "cpi";
/// Bitcoin futures at the CME.
const FUTURES: &str = "133741";

/// One release, with every forecast for its month.
#[derive(Clone, Debug, PartialEq)]
pub struct Release {
    pub at: i64,
    pub percent: f64,
    /// When each became known, and the forecast. In order.
    pub forecasts: Vec<(i64, f64)>,
}

/// Futures positions of leveraged funds, from their publication on.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Funds {
    pub known: i64,
    pub long: f64,
    pub short: f64,
    pub open_interest: f64,
}

pub struct World {
    pub releases: Vec<Release>,
    /// Bitcoin first, here and below.
    pub minutes: [Minutes; 2],
    /// Hourly bars, premium and funding of the two contracts.
    pub inputs: Inputs,
    pub funds: Vec<Funds>,
    /// Where it comes from.
    pub words: String,
}

pub trait Source: Send + Sync {
    fn world(&self) -> Result<Arc<World>, String>;
}

#[derive(Default)]
pub struct Disk(OnceLock<Result<Arc<World>, String>>);

impl Source for Disk {
    fn world(&self) -> Result<Arc<World>, String> {
        self.0.get_or_init(|| read().map(Arc::new)).clone()
    }
}

/// Puts each figure together with the forecasts for its month.
pub fn releases(published: &[Inflation], forecasts: &[Inflation]) -> Vec<Release> {
    let mut by_month: BTreeMap<i64, Vec<(i64, f64)>> = BTreeMap::new();
    for f in forecasts.iter().filter(|f| f.kind == KIND) {
        by_month.entry(f.month.start()).or_default().push((f.known, f.percent));
    }
    let mut all: Vec<Release> = (published.iter())
        .filter(|p| p.kind == KIND && FROM <= p.known && p.known + WAIT < SHUT)
        .map(|p| {
            let mut forecasts = by_month.get(&p.month.start()).cloned().unwrap_or_default();
            forecasts.sort_by_key(|f| f.0);
            Release {
                at: p.known,
                percent: p.percent,
                forecasts,
            }
        })
        .collect();
    all.sort_by_key(|r| r.at);
    all
}

fn read() -> Result<World, String> {
    let data = data()?;
    let (crypto, map) = (data.open_crypto(), data.open_map());
    let releases = releases(
        &map.first_inflation(Market::Crypto)?,
        &map.inflation_forecasts(Market::Crypto)?,
    );
    let one = |name: &str| -> Result<RawCoin, String> {
        let premium = map
            .premium(name)?
            .ok_or_else(|| format!("{name} has no premium by the minute"))?;
        let last = premium
            .rows()
            .iter()
            .enumerate()
            .filter(|(i, r)| premium.known(*i) % HOUR == 0 && !r.close.is_nan());
        let gaps = last.map(|(i, r)| Gap {
            hour: (premium.known(i) / HOUR) as i32 - 1,
            c: r.close,
        });
        let funding = crypto.funding(name)?;
        let settled = funding.iter().map(|r| Settled {
            t: r[0] as i64,
            rate: r[1] as f32,
        });
        Ok(RawCoin {
            name: name.to_owned(),
            futures: hourly(&crypto.hours(name)?, FROM),
            premium: gaps.collect(),
            funding: settled.filter(|s| FROM <= s.t && s.t < SHUT).collect(),
            ..RawCoin::default()
        })
    };
    let inputs = Inputs {
        from: FROM,
        to: SHUT,
        coins: COINS.iter().map(|c| one(c)).collect::<Result<_, _>>()?,
    };
    let funds = (map.positions(Market::Crypto)?.iter())
        .filter(|p| p.contract == FUTURES)
        .filter_map(|p| {
            p.funds.map(|(long, short)| Funds {
                known: p.known,
                long,
                short,
                open_interest: p.open_interest,
            })
        })
        .collect();
    let words = format!(
        "{} releases of consumer prices as first published (ALFRED), daily forecasts of the Cleveland Fed (data/map/macro); minutes of Bitcoin's and \
         Ether's contracts (data/map/futures-1m) and their hourly bars (data/vision/1h)",
        releases.len()
    );
    Ok(World {
        releases,
        minutes: [Minutes::read(&map, COINS[0])?, Minutes::read(&map, COINS[1])?],
        inputs,
        funds,
        words,
    })
}

/// What was known five minutes after a release.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Event {
    pub at: i64,
    /// Figure minus forecast, in percentage points.
    pub surprise: f64,
    /// Average move of Bitcoin and Ether from the last price before the release to the last one five minutes after it, bp.
    pub reaction: f64,
}

impl Event {
    pub fn decision(&self) -> i64 {
        self.at + WAIT
    }

    /// +1: a rise is expected, -1: a fall. 0 without a surprise.
    pub fn direction(&self) -> f64 {
        if self.surprise == 0.0 {
            0.0
        } else {
            -self.surprise.signum()
        }
    }

    /// How large the first five minutes were for the size of the surprise.
    fn for_its_size(&self) -> f64 {
        self.reaction.abs() / self.surprise.abs()
    }
}

/// Average logarithmic move of both coins between two moments, bp.
fn moved(eye: Eye, world: &World, from: i64, to: i64) -> f64 {
    let one = |coin: usize| {
        let price = |t| world.minutes[coin].price(eye, coin, t);
        (price(to) / price(from)).ln() * BP
    };
    (one(0) + one(1)) / 2.0
}

/// Releases with figure and forecast.
pub fn events(eye: Eye, world: &World) -> Vec<Event> {
    let one = |r: &Release| {
        let &(known, forecast) = r.forecasts.iter().rev().find(|f| f.0 < r.at)?;
        let surprise =
            eye.number(0, Field::Published, r.at, r.percent) - eye.number(0, Field::Forecast, known, forecast);
        (!surprise.is_nan()).then(|| Event {
            at: r.at,
            surprise,
            reaction: moved(eye, world, r.at, r.at + WAIT),
        })
    };
    world.releases.iter().filter_map(one).collect()
}

/// The middle one, or the average of the two middle ones.
fn middle(values: &[f64]) -> f64 {
    let mut sorted = values.to_vec();
    sorted.sort_by(f64::total_cmp);
    let n = sorted.len();
    (sorted[(n - 1) / 2] + sorted[n / 2]) / 2.0
}

/// For each value the middle of the known ones before it. None for the first eight, and where the value itself isn't known.
pub fn middle_before(values: &[f64]) -> Vec<Option<f64>> {
    let mut earlier = Vec::new();
    let one = |&x: &f64| {
        if x.is_nan() {
            return None;
        }
        let before = (earlier.len() >= EARLIER).then(|| middle(&earlier));
        earlier.push(x);
        before
    };
    values.iter().map(one).collect()
}

/// Is each value below the middle of the ones before it?
pub fn below_earlier(values: &[f64]) -> Vec<Option<bool>> {
    let before = middle_before(values);
    values
        .iter()
        .zip(before)
        .map(|(x, before)| before.map(|m| *x < m))
        .collect()
}

/// How F02 takes the releases whose first five minutes weren't small.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Others {
    /// They aren't asked about: only small ones are dates.
    LeftOut,
    /// They are the comparison: the same bet, counted against the small ones. Then every release after the eighth is a date.
    Compared,
}

/// This is how the words of the register are read. About half of the 40 releases are small, so 30 dates are out of reach. `Others::Compared`
/// reaches 40, but it asks something else: whether small ones go on MORE than the others.
const F02_READS: Others = Others::LeftOut;

/// F01 and F02.
pub struct Fall {
    /// None: F01, every release.
    small: Option<Others>,
    /// From the release to the decision. Only the tests change it, for a decision that knows too much.
    pub wait: i64,
    source: Arc<dyn Source>,
}

impl Fall {
    pub fn all(source: Arc<dyn Source>) -> Self {
        Self {
            small: None,
            wait: WAIT,
            source,
        }
    }

    pub fn small(others: Others, source: Arc<dyn Source>) -> Self {
        Self {
            small: Some(others),
            ..Self::all(source)
        }
    }

    /// Decisions, and what counts for each: the direction of its bet, and whether it belongs to the small ones (+1) or the others (-1).
    pub fn chosen(&self, eye: Eye, world: &World) -> Vec<(Event, f64)> {
        let all = events(eye, world);
        let ratios: Vec<f64> = all.iter().map(Event::for_its_size).collect();
        let small = below_earlier(&ratios);
        let counts = |small: Option<bool>| match (self.small, small) {
            (None, _) | (Some(_), Some(true)) => Some(1.0),
            (Some(Others::Compared), Some(false)) => Some(-1.0),
            _ => None,
        };
        all.into_iter()
            .zip(small)
            .filter(|(e, _)| e.direction() != 0.0)
            .filter_map(|(e, small)| Some((e, counts(small)?)))
            .collect()
    }

    /// Each point, and whether it belongs to the releases that are asked about.
    fn points(&self, future: Option<&Future>) -> Result<Vec<(Point, bool)>, String> {
        let world = self.source.world()?;
        let eye = Eye(future);
        let mut points = Vec::new();
        for (event, counts) in self.chosen(eye, &world) {
            let t = event.at + self.wait;
            for (coin, minutes) in world.minutes.iter().enumerate() {
                let bars = minutes.bars(eye, coin, t, t + SPAN + 2 * HOUR);
                if let Some(trade) = trade(&bars, t, SPAN, HOUR) {
                    let point = Point {
                        t,
                        end: trade.end,
                        key: key(coin, counts * event.direction()),
                        better: counts * event.direction() * trade.gain,
                    };
                    points.push((point, counts > 0.0));
                }
            }
        }
        Ok(points)
    }
}

/// Coin and side of the bet. The leak check compares the moments and keys of finished points and nothing else of them, so a side that was
/// chosen with a later figure would go unnoticed if it weren't in the key.
pub fn key(coin: usize, side: f64) -> u32 {
    coin as u32 * 2 + u32::from(side < 0.0)
}

impl Study for Fall {
    fn id(&self) -> &str {
        if self.small.is_none() { "F01" } else { "F02" }
    }

    fn work(&self, future: Option<&Future>) -> Result<Work, String> {
        let points = self.points(future)?;
        Ok(Work::Points(points.into_iter().map(|p| p.0).collect()))
    }

    fn cost(&self) -> Option<Cost> {
        // The bet itself, without the comparison. Both coins are always there, so the average over points is the one over releases.
        let points = self.points(None).ok()?;
        let asked: Vec<f64> = points.iter().filter(|p| p.1).map(|p| p.0.better).collect();
        let alone = (!asked.is_empty()).then(|| asked.iter().sum::<f64>() / asked.len() as f64);
        Some(at_market(COINS[0], None, alone))
    }

    fn data(&self) -> String {
        self.source.world().map_or_else(|why| why, |world| world.words.clone())
    }
}

pub const BASE: [&str; 4] = ["volatility-1d", "volatility-7d", "volatility-30d", "release-day"];
pub const SIZE: [&str; 1] = ["surprise-size"];

/// F03.
pub struct Rest {
    /// As in [`Fall`].
    pub wait: i64,
    source: Arc<dyn Source>,
}

impl Rest {
    pub fn new(source: Arc<dyn Source>) -> Self {
        Self { wait: WAIT, source }
    }
}

/// The two coins as another future has them, for the table of facts.
fn seen(eye: Eye, inputs: &Inputs) -> Inputs {
    let one = |(k, c): (usize, &RawCoin)| RawCoin {
        name: c.name.clone(),
        futures: c.futures.iter().filter_map(|b| other_hour(eye, k, b)).collect(),
        ..RawCoin::default()
    };
    Inputs {
        from: inputs.from,
        to: inputs.to,
        coins: inputs.coins.iter().enumerate().map(one).collect(),
    }
}

/// Root of the squared one-minute moves from `t` to midnight UTC for each hour of it, bp. Release days are an hour longer in summer, so
/// the sum alone couldn't be compared.
fn rest_of_day(eye: Eye, world: &World, coin: usize, t: i64) -> (i64, f64) {
    let midnight = Day::at(t).start() + DAY;
    let bars = world.minutes[coin].bars(eye, coin, t, midnight);
    let rows = bars.rows();
    if rows.len() as i64 * 10 * MINUTE < (midnight - t) * 9 {
        return (midnight, f64::NAN);
    }
    let (mut before, mut squares) = (rows[0].o, 0.0);
    for bar in rows {
        squares += (bar.c / before).ln().powi(2);
        before = bar.c;
    }
    let hours = (midnight - t) as f64 / HOUR as f64;
    (midnight, (squares / hours).sqrt() * BP)
}

impl Study for Rest {
    fn id(&self) -> &str {
        "F03"
    }

    fn facts(&self) -> (Vec<String>, Vec<String>) {
        (BASE.map(String::from).to_vec(), SIZE.map(String::from).to_vec())
    }

    fn work(&self, future: Option<&Future>) -> Result<Work, String> {
        let world = self.source.world()?;
        let eye = Eye(future);
        let table = match future {
            Some(_) => Table::build(&seen(eye, &world.inputs)),
            None => Table::build(&world.inputs),
        };
        // Whether a release is due is known long before, whatever comes out.
        let due: BTreeSet<i64> = world.releases.iter().map(|r| r.at + self.wait).collect();
        let days: BTreeSet<Day> = due.iter().map(|&t| Day::at(t)).collect();
        let mut moments: Vec<(i64, f64)> = events(eye, &world)
            .iter()
            .map(|e| (e.at + self.wait, e.surprise.abs()))
            .collect();
        let mut day = Day::at(FROM);
        while day.start() < SCORED {
            if !day.is_weekend() && !days.contains(&day) {
                moments.push((new_york(day, "08:30") + WAIT, 0.0));
            }
            day = day.plus(1);
        }
        moments.sort_by_key(|m| m.0);
        let columns = (BASE[..3].iter())
            .map(|name| table.compute(name).ok_or_else(|| format!("no fact {name}")))
            .collect::<Result<Vec<_>, _>>()?;
        let mut rows = Rows::new(BASE.len(), SIZE.len());
        for (t, size) in moments {
            // The newest full hour.
            let hour = table
                .hour(t.div_euclid(HOUR) * HOUR)
                .ok_or("a release outside the table")?;
            for (coin, name) in COINS.iter().enumerate() {
                let place = table.coin(name).ok_or_else(|| format!("no {name} in the table"))?;
                let of = |c: &Vec<f32>| c[table.at(place, hour)];
                let release = f32::from(u8::from(due.contains(&t)));
                let (end, y) = rest_of_day(eye, &world, coin, t);
                rows.push(Row {
                    t,
                    end,
                    key: coin as u32,
                    base: &[of(&columns[0]), of(&columns[1]), of(&columns[2]), release],
                    new: &[finite(size)],
                    y: finite(y),
                });
            }
        }
        Ok(Work::Rows(rows))
    }

    fn data(&self) -> String {
        self.source.world().map_or_else(|why| why, |world| world.words.clone())
    }
}

/// The reaction by who held what before the release. Described only.
pub struct Positioning(Arc<dyn Source>);

/// How long reactions lasted, compared with earlier ones. Described only.
pub struct Duration(Arc<dyn Source>);

impl Positioning {
    pub fn new(source: Arc<dyn Source>) -> Self {
        Self(source)
    }
}

impl Duration {
    pub fn new(source: Arc<dyn Source>) -> Self {
        Self(source)
    }
}

/// Average and its error, in bp.
fn average(values: &[f64]) -> String {
    let n = values.len() as f64;
    if values.is_empty() {
        return "–".into();
    }
    let mean = values.iter().sum::<f64>() / n;
    if values.len() < 2 {
        return format!("{mean:+.1}");
    }
    let squares: f64 = values.iter().map(|v| (v - mean).powi(2)).sum();
    format!("{mean:+.1} ± {:.1}", (squares / (n - 1.0) / n).sqrt())
}

/// For each release what was known before it: `crowded-longs` of both coins at the last full hour, and the funds' long minus short contracts
/// over all open contracts in the newest report that was out.
pub fn positions(world: &World, events: &[Event]) -> Result<[Vec<f64>; 2], String> {
    let table = Table::build(&world.inputs);
    let crowded = table.compute("crowded-longs").ok_or("no fact crowded-longs")?;
    let places: Vec<usize> = COINS.iter().filter_map(|name| table.coin(name)).collect();
    let longs = events.iter().map(|e| {
        let Some(hour) = table.hour(e.at.div_euclid(HOUR) * HOUR) else {
            return f64::NAN;
        };
        let sum: f64 = places.iter().map(|&p| f64::from(crowded[table.at(p, hour)])).sum();
        sum / places.len() as f64
    });
    let funds = events.iter().map(|e| {
        let newest = world.funds.iter().filter(|f| f.known <= e.at).max_by_key(|f| f.known);
        newest.map_or(f64::NAN, |f| (f.long - f.short) / f.open_interest)
    });
    Ok([longs.collect(), funds.collect()])
}

impl Description for Positioning {
    fn id(&self) -> &str {
        "F-positioning"
    }

    fn text(&self) -> Result<String, String> {
        let world = self.0.world()?;
        let events = events(Eye(None), &world);
        let names = ["Crowded longs", "Funds' futures positions"];
        let mut text = String::from(
            "Average move of Bitcoin and Ether in bp, with its error. High and low: against the middle of all earlier releases, so the first eight are left \
             out. Crowded longs are taken from the last full hour before the release, the funds' positions (long minus short over all open contracts, CME) \
             from the newest report that was out.\n\n\
             | Before the release | Inflation against its forecast | Releases | First 5 minutes | The next 4 hours |\n|---|---|---:|---:|---:|\n",
        );
        for (name, values) in names.iter().zip(positions(&world, &events)?) {
            let low = below_earlier(&values);
            for (is_low, words) in [(false, "high"), (true, "low")] {
                for (sign, side) in [(1.0, "above"), (-1.0, "below")] {
                    let of: Vec<&Event> = (events.iter().zip(&low))
                        .filter(|(e, low)| **low == Some(is_low) && e.surprise * sign > 0.0)
                        .map(|(e, _)| e)
                        .collect();
                    let known = |x: &f64| x.is_finite();
                    let first: Vec<f64> = of.iter().map(|e| e.reaction).filter(known).collect();
                    let later = |e: &&Event| moved(Eye(None), &world, e.decision(), e.decision() + SPAN);
                    let later: Vec<f64> = of.iter().map(later).filter(known).collect();
                    let _ = writeln!(
                        text,
                        "| {name}: {words} | {side} | {} | {} | {} |",
                        of.len(),
                        average(&first),
                        average(&later)
                    );
                }
            }
        }
        Ok(text)
    }
}

/// Minutes from the release until both coins together were back at their last price before it, for a reaction of five minutes. A day at
/// most. None without prices.
pub fn lasted(world: &World, event: &Event) -> Option<i64> {
    if !event.reaction.is_finite() || event.reaction == 0.0 {
        return None;
    }
    let longest = DAY / MINUTE;
    let back = |m: &i64| {
        let now = moved(Eye(None), world, event.at, event.at + m * MINUTE);
        now * event.reaction.signum() <= 0.0
    };
    Some((WAIT / MINUTE + 1..longest).find(back).unwrap_or(longest))
}

impl Description for Duration {
    fn id(&self) -> &str {
        "F-duration"
    }

    fn text(&self) -> Result<String, String> {
        let world = self.0.world()?;
        // The last day of the map can't be followed for a day.
        let mut all: Vec<(i32, f64)> = Vec::new();
        for e in events(Eye(None), &world).iter().filter(|e| e.at + DAY <= SHUT) {
            if let Some(minutes) = lasted(&world, e) {
                all.push((Day::at(e.at).year(), minutes as f64));
            }
        }
        let before = middle_before(&all.iter().map(|x| x.1).collect::<Vec<_>>());
        let mut text = String::from(
            "A reaction is the move of Bitcoin and Ether together in the first five minutes. It lasts until their price is back where it was before the \
             release, a day at most. \"Longer\" is against the middle of all earlier releases, so the first eight aren't counted there.\n\n\
             | Year | Releases | Middle, minutes | Longer than before | Still there after a day |\n|---|---:|---:|---:|---:|\n",
        );
        let years: BTreeSet<i32> = all.iter().map(|x| x.0).collect();
        for year in years {
            let of: Vec<usize> = (0..all.len()).filter(|&i| all[i].0 == year).collect();
            let minutes: Vec<f64> = of.iter().map(|&i| all[i].1).collect();
            // As long as the middle isn't longer.
            let longer: Vec<bool> = of.iter().filter_map(|&i| Some(all[i].1 > before[i]?)).collect();
            let day = (DAY / MINUTE) as f64;
            let _ = writeln!(
                text,
                "| {year} | {} | {:.0} | {} of {} | {} |",
                of.len(),
                middle(&minutes),
                longer.iter().filter(|&&l| l).count(),
                longer.len(),
                minutes.iter().filter(|&&m| m >= day).count()
            );
        }
        Ok(text)
    }
}

/// F01 to F03 on the market data. Nothing is read before a question is counted or asked.
pub fn studies() -> Vec<Box<dyn Study>> {
    let disk: Arc<dyn Source> = Arc::new(Disk::default());
    vec![
        Box::new(Fall::all(disk.clone())),
        Box::new(Fall::small(F02_READS, disk.clone())),
        Box::new(Rest::new(disk)),
    ]
}

pub fn described() -> Vec<Box<dyn Description>> {
    let disk: Arc<dyn Source> = Arc::new(Disk::default());
    vec![Box::new(Positioning::new(disk.clone())), Box::new(Duration::new(disk))]
}
