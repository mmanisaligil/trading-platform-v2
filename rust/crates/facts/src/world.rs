//! All coins together, and which of them are busy.

use lab_core::day::HOUR;
use rayon::prelude::*;

use crate::{
    coin::{Coin, coins},
    inputs::Inputs,
};

/// How many contracts count as busy.
pub const BUSY: usize = 50;
/// Fewer coins than this say nothing about "the coins".
const FEWEST: usize = 10;
const NOT: u8 = u8::MAX;

pub struct World {
    /// The table's first hour, in milliseconds since 1970 UTC.
    pub start: i64,
    /// How many hours it has.
    pub hours: usize,
    pub coins: Vec<Coin>,
    bitcoin: Option<usize>,
    ether: Option<usize>,
    /// [coin × hours + hour]: 0 for the busiest, `NOT` for coins that aren't among the 50.
    places: Vec<u8>,
}

impl World {
    pub fn new(inputs: &Inputs) -> Self {
        let hours = ((inputs.to - inputs.from) / HOUR) as usize;
        let all: Vec<Coin> = inputs
            .coins
            .par_iter()
            .flat_map_iter(|raw| coins(raw, inputs.from, hours))
            .collect();
        let named = |name: &str| all.iter().position(|c| c.name == name);
        let mut world = Self {
            start: inputs.from,
            hours,
            bitcoin: named("BTCUSDT"),
            ether: named("ETHUSDT"),
            places: vec![NOT; all.len() * hours],
            coins: all,
        };
        world.choose();
        world
    }

    /// At every midnight the 50 contracts with the most dollars in the 30 days before, among those with a trade in the last day.
    /// The list stands until the next midnight, also when one of them stops trading.
    fn choose(&mut self) {
        let day = |hour: usize| (self.start / HOUR + hour as i64) % 24;
        for hour in (0..self.hours).filter(|&h| day(h) == 0) {
            let mut busy: Vec<(f64, usize)> = Vec::new();
            for (k, coin) in self.coins.iter().enumerate() {
                let traded = hour.checked_sub(coin.first).and_then(|m| coin.month(m));
                busy.extend(traded.filter(|&x| x > 0.0).map(|x| (x, k)));
            }
            // The same sum twice: the first name.
            busy.sort_by(|a, b| b.0.total_cmp(&a.0).then(a.1.cmp(&b.1)));
            for (place, (_, k)) in busy.into_iter().take(BUSY).enumerate() {
                let row = k * self.hours;
                self.places[row + hour..row + (hour + 24).min(self.hours)].fill(place as u8);
            }
        }
    }

    /// 0 for the busiest, none beyond the 50.
    pub fn place(&self, coin: usize, hour: usize) -> Option<usize> {
        Some(self.places[coin * self.hours + hour])
            .filter(|&p| p != NOT)
            .map(usize::from)
    }

    pub fn bitcoin(&self) -> Option<&Coin> {
        self.bitcoin.map(|k| &self.coins[k])
    }

    pub fn ether(&self) -> Option<&Coin> {
        self.ether.map(|k| &self.coins[k])
    }

    pub fn is_leader(&self, coin: usize) -> bool {
        [self.bitcoin, self.ether].contains(&Some(coin))
    }

    /// A coin's list at the table's hours.
    pub fn wide(&self, coin: &Coin, list: &[f32]) -> Vec<f32> {
        let mut wide = vec![f32::NAN; self.hours];
        wide[coin.first..].copy_from_slice(list);
        wide
    }

    /// One leader's fact at the table's hours. Not known when that leader isn't there.
    pub fn of(&self, leader: Option<&Coin>, fact: impl Fn(&Coin) -> Vec<f32>) -> Vec<f32> {
        leader.map_or_else(|| vec![f32::NAN; self.hours], |c| self.wide(c, &fact(c)))
    }

    /// A list at the table's hours in the moments of one coin.
    pub fn narrow(&self, coin: &Coin, wide: &[f32]) -> Vec<f32> {
        wide[coin.first..].to_vec()
    }

    /// For each hour one number about the busy coins without Bitcoin and Ether: `f` gets the fact of each that has it.
    pub fn across(
        &self,
        fact: impl Fn(&Coin) -> Vec<f32> + Sync,
        f: impl Fn(&[f64]) -> Option<f64> + Sync,
    ) -> Vec<f32> {
        let lists: Vec<Vec<f32>> = self.coins.par_iter().map(&fact).collect();
        let one = |hour: usize| {
            let mut values = Vec::with_capacity(BUSY);
            for (k, coin) in self.coins.iter().enumerate() {
                if hour < coin.first || self.is_leader(k) || self.place(k, hour).is_none() {
                    continue;
                }
                let x = lists[k][hour - coin.first];
                if !x.is_nan() {
                    values.push(f64::from(x));
                }
            }
            let known = values.len() >= FEWEST;
            known.then(|| f(&values)).flatten().map_or(f32::NAN, |x| x as f32)
        };
        (0..self.hours).into_par_iter().map(one).collect()
    }
}
