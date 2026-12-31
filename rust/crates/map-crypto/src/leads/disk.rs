//! Study A's markets from the market data folder. Everything is read once, thinned while it is read, and kept.
//!
//! **A missing file stops the study,** because an answer from half the months would count for good. To count what is there already, set
//! `MAP_PARTIAL=1`: then missing files are lost prices. `data` says on the page how much was there.

use std::{
    collections::{BTreeMap, HashMap},
    env,
    sync::{Arc, Mutex, OnceLock},
};

use facts::{inputs::Hourly, not_coins::was_coin};
use lab_core::day::{Day, HOUR};
use rayon::prelude::*;
use store::{
    Data, Map,
    map::{Candle, Hours, Row, Series},
};

use super::{
    Contracts, Name, Place, Source,
    market::{Bounce, FROM, MINUTE, Market, Needs, SECOND, SHUT, Stretch, breaks},
};

type Days = (i64, i64);

/// Files found and wanted.
#[derive(Clone, Copy)]
struct Found(usize, usize);

#[derive(Default)]
pub struct Disk {
    markets: Mutex<HashMap<(Name, Needs, Days), Arc<Market>>>,
    found: Mutex<BTreeMap<Name, Found>>,
    contracts: OnceLock<Arc<Contracts>>,
    sessions: OnceLock<Arc<Vec<(i64, i64)>>>,
}

const NOTHING: Candle = Candle {
    open: f32::NAN,
    high: f32::NAN,
    low: f32::NAN,
    close: f32::NAN,
    dollars: 0.0,
    trades: 0.0,
    dollars_bought: 0.0,
    coins: 0.0,
    coins_bought: 0.0,
};

/// A last price of a market that only leads. It has no volume that anybody asks for.
fn price(close: f32) -> Candle {
    Candle {
        open: close,
        high: close,
        low: close,
        close,
        trades: 1.0,
        ..NOTHING
    }
}

fn data() -> Result<Data, String> {
    Data::find(&env::current_dir().map_err(|e| e.to_string())?)
}

fn missing(what: &str) -> String {
    format!("{what} isn't there yet: no answer from half the data. To count what is there, set MAP_PARTIAL=1")
}

/// The first of each month in these years.
fn months() -> Vec<Day> {
    let mut all = vec![Day::at(FROM)];
    loop {
        let next = all[all.len() - 1].plus(31).month();
        if next.start() >= SHUT {
            return all;
        }
        all.push(next);
    }
}

impl Disk {
    fn partial() -> bool {
        env::var_os("MAP_PARTIAL").is_some()
    }

    /// Writes down what was found, and refuses holes.
    fn note(&self, name: &Name, found: usize, wanted: usize) -> Result<(), String> {
        self.found
            .lock()
            .expect("no thread failed")
            .insert(name.clone(), Found(found, wanted));
        if found == wanted || Self::partial() {
            Ok(())
        } else {
            Err(missing(&format!("{} of {}", wanted - found, name.words())))
        }
    }

    /// One file a month.
    fn by_month<R: Row + Send>(
        &self,
        name: &Name,
        needs: Needs,
        step: i64,
        read: impl Fn(Day) -> Result<Option<Series<R>>, String> + Sync,
        candle: impl Fn(&R) -> Candle + Sync,
    ) -> Result<Market, String> {
        let months = months();
        // Coinbase was only fetched from 2021 on.
        let first = match name.place {
            Place::Coinbase => Day::of(2021, 1, 1).start(),
            _ => FROM,
        };
        let mut market = Market::empty(name.id(), step, FROM, SHUT, needs);
        let borders: Vec<i64> = months[1..].iter().map(|m| m.start()).collect();
        let mut stretches = market.stretches(&borders);
        let one = |(month, stretch): (&Day, &mut Stretch)| -> Result<Option<Bounce>, String> {
            if month.start() < first {
                return Ok(None);
            }
            let Some(series) = read(*month)? else { return Ok(None) };
            if series.time(0) != month.start() {
                return Err(format!(
                    "{}: a month that begins on another day than {month}",
                    name.words()
                ));
            }
            let rows: Vec<Candle> = series.rows().iter().map(&candle).collect();
            Ok(Some(stretch.fill(&rows, step)))
        };
        let all: Vec<Option<Bounce>> = months
            .par_iter()
            .zip(&mut stretches)
            .map(one)
            .collect::<Result<_, _>>()?;
        drop(stretches);
        for (month, bounce) in months.iter().zip(&all) {
            if let Some(bounce) = bounce {
                market.bounced(month.year(), bounce);
            }
        }
        let wanted = months.iter().filter(|m| m.start() >= first).count();
        self.note(name, all.iter().flatten().count(), wanted)?;
        Ok(market)
    }

    /// One file for all years, of which only some days are kept.
    fn minutes(&self, map: &Map, name: &Name, needs: Needs, (from, to): Days) -> Result<Market, String> {
        let mut market = Market::empty(name.id(), MINUTE, from, to, needs);
        let series = map.minutes(&name.contract)?;
        self.note(name, usize::from(series.is_some()), 1)?;
        let Some(series) = series else { return Ok(market) };
        let begins = series.time(0);
        let ends = begins + series.rows().len() as i64 * MINUTE;
        let breaks = breaks(series.rows(), begins, MINUTE);
        let years: Vec<i64> = (2021..2024).map(|y| Day::of(y, 1, 1).start()).collect();
        let borders: Vec<i64> = years.into_iter().filter(|&y| from < y && y < to).collect();
        let edges = [&[from], &borders[..], &[to]].concat();
        let mut stretches = market.stretches(&borders);
        let mut bounces = Vec::new();
        for (edge, stretch) in edges.windows(2).zip(&mut stretches) {
            // Lost before its first and after its last day.
            let row = |i: i64| -> Candle {
                let place = usize::try_from((edge[0] - begins) / MINUTE + i).ok();
                let lost = Candle {
                    trades: f32::NAN,
                    ..NOTHING
                };
                place.and_then(|p| series.rows().get(p)).copied().unwrap_or(lost)
            };
            let rows: Vec<Candle> = (0..(edge[1] - edge[0]) / MINUTE).map(row).collect();
            bounces.push((Day::at(edge[0]).year(), stretch.fill(&rows, MINUTE)));
        }
        drop(stretches);
        for (year, bounce) in &bounces {
            market.bounced(*year, bounce);
        }
        market.breaks = breaks;
        if let Some(opens) = &mut market.opens {
            opens.until = ends.min(SHUT);
        }
        Ok(market)
    }

    fn fund(&self, map: &Map, name: &Name, needs: Needs) -> Result<Market, String> {
        let bars = map.fund(&name.contract)?;
        self.note(name, usize::from(bars.is_some()), 1)?;
        let mut rows = vec![NOTHING; ((SHUT - FROM) / MINUTE) as usize];
        for bar in bars.unwrap_or_default().iter().filter(|b| b.hours == Hours::Regular) {
            if let Some(row) = usize::try_from((bar.t - FROM) / MINUTE)
                .ok()
                .and_then(|i| rows.get_mut(i))
            {
                *row = price(bar.close as f32);
            }
        }
        let mut market = Market::empty(name.id(), MINUTE, FROM, SHUT, needs);
        market.stretches(&[])[0].fill(&rows, MINUTE);
        Ok(market)
    }
}

impl Name {
    /// The folder below the market data, and the contract.
    fn words(&self) -> String {
        let folder = match self.place {
            Place::FuturesSeconds => "futures-1s",
            Place::SpotSeconds => "spot-1s",
            Place::FuturesMinutes => "futures-1m",
            Place::Coinbase => "coinbase-1m",
            Place::Fund => "sip-1m",
        };
        format!("data/map/{folder}/{}", self.contract)
    }
}

impl Source for Disk {
    fn market(&self, name: &Name, needs: Needs, days: Days) -> Result<Arc<Market>, String> {
        // Files by the month are read whole.
        let days = if name.place == Place::FuturesMinutes {
            days
        } else {
            (FROM, SHUT)
        };
        let key = (name.clone(), needs, days);
        if let Some(market) = self.markets.lock().expect("no thread failed").get(&key) {
            return Ok(market.clone());
        }
        let map = data()?.open_map();
        let contract = &name.contract;
        let market = match name.place {
            Place::FuturesSeconds => self.by_month(
                name,
                needs,
                SECOND,
                |m| map.futures_seconds(contract, m),
                |c: &Candle| *c,
            ),
            Place::SpotSeconds => {
                self.by_month(name, needs, SECOND, |m| map.spot_seconds(contract, m), |c: &Candle| *c)
            }
            Place::Coinbase => {
                let candle = |b: &store::map::CoinbaseBar| if b.is_there() { price(b.close) } else { NOTHING };
                self.by_month(name, needs, MINUTE, |m| map.coinbase_minutes(contract, m), candle)
            }
            Place::FuturesMinutes => self.minutes(&map, name, needs, days),
            Place::Fund => self.fund(&map, name, needs),
        }?;
        let market = Arc::new(market);
        self.markets
            .lock()
            .expect("no thread failed")
            .insert(key, market.clone());
        Ok(market)
    }

    fn contracts(&self) -> Result<Arc<Contracts>, String> {
        if let Some(all) = self.contracts.get() {
            return Ok(all.clone());
        }
        let crypto = data()?.open_crypto();
        let names: Vec<String> = crypto.contracts()?.into_iter().filter(|c| was_coin(c)).collect();
        let one = |name: String| -> Result<(String, Vec<Hourly>), String> {
            let bar = |r: &[f64; 8]| Hourly {
                hour: (r[0] as i64 / HOUR) as i32,
                o: r[1] as f32,
                h: r[2] as f32,
                l: r[3] as f32,
                c: r[4] as f32,
                dollars: r[5] as f32,
                trades: r[6] as f32,
                bought: r[7] as f32,
            };
            let hours = crypto.hours(&name)?;
            let ours = |r: &&[f64; 8]| r[0] as i64 >= FROM && r[0] as i64 + HOUR <= SHUT;
            Ok((name, hours.iter().filter(ours).map(bar).collect()))
        };
        let mut all: Contracts = names.into_par_iter().map(one).collect::<Result<_, _>>()?;
        all.retain(|c| !c.1.is_empty());
        Ok(self.contracts.get_or_init(|| Arc::new(all)).clone())
    }

    fn sessions(&self) -> Result<Arc<Vec<(i64, i64)>>, String> {
        if let Some(all) = self.sessions.get() {
            return Ok(all.clone());
        }
        let calendar = macro_data::calendar(&data()?.open_stocks())?;
        let all = (calendar.iter())
            .map(|s| (s.open, s.close))
            .filter(|s| FROM <= s.0 && s.1 <= SHUT)
            .collect();
        Ok(self.sessions.get_or_init(|| Arc::new(all)).clone())
    }

    fn words(&self, names: &[Name]) -> String {
        let found = self.found.lock().expect("no thread failed");
        let one = |name: &Name| match found.get(name) {
            Some(Found(1, 1)) => name.words(),
            Some(Found(some, all)) => format!("{} ({some} of {all} files)", name.words()),
            None => format!("{} (not read)", name.words()),
        };
        names.iter().map(one).collect::<Vec<_>>().join(", ")
    }
}
