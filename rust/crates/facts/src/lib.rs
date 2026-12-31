//! The one table of facts for the map. Every fact carries the moment it could be known.
//!
//! One row for each coin contract and each full hour of 2020 to 2023, UTC. **Row H holds what was known at H:** the hourly bars that
//! had closed by H and the settlements stamped before H. A trade decided on it begins with the bar that opens at H (`outcomes`).
//!
//! - **All coins that traded in these years have rows,** dead ones too. Which of them count at a moment is `busy`: the 50 busiest
//!   by the 30 days before, chosen every midnight. Don't choose coins any other way: that a coin is in the list says that it lived.
//! - **NAN means not known.** A window needs nine tenths of its hours, and a coin has no facts from a day after its last trade on.
//! - **Facts about the whole market** (Bitcoin's move, the hour of the day) stand in the rows of every coin that trades then. For them
//!   alone, read the rows of Bitcoin.
//! - **A fact is computed when it is first asked for** and then kept (about 40 MB each). [`Table::compute`] keeps nothing.
//!
//! What every fact means: [`columns::all`], and as a page docs/research/map/TABLE.md.

pub mod coin;
pub mod columns;
pub mod disk;
pub mod full_years;
pub mod inputs;
pub mod kinds;
pub mod leaks;
pub mod not_coins;
pub mod series;
pub mod waiting;
pub mod world;

use std::{collections::HashMap, path::Path, sync::OnceLock};

use lab_core::day::HOUR;
use rayon::prelude::*;

use columns::{Fact, Known, Make};
use inputs::Inputs;
use world::World;

pub struct Table {
    /// The moments of decision, in milliseconds since 1970 UTC.
    pub hours: Vec<i64>,
    pub coins: Vec<String>,
    facts: Vec<Fact>,
    places: HashMap<String, usize>,
    made: Vec<OnceLock<Vec<f32>>>,
    world: World,
}

impl Table {
    /// The table of the map from the market data. `from` is any folder of the repository.
    pub fn load(from: &Path) -> Result<Self, String> {
        Ok(Self::build(&disk::read(from)?))
    }

    /// The same from any inputs. It reads nothing else.
    pub fn build(inputs: &Inputs) -> Self {
        Self::with(inputs, columns::all())
    }

    /// With other facts than the usual ones, for the leak check's own test.
    pub fn with(inputs: &Inputs, facts: Vec<Fact>) -> Self {
        let world = World::new(inputs);
        let places: HashMap<_, _> = facts.iter().enumerate().map(|(i, f)| (f.name.clone(), i)).collect();
        assert_eq!(places.len(), facts.len(), "two facts with one name");
        Self {
            hours: (0..world.hours as i64).map(|h| world.start + h * HOUR).collect(),
            coins: world.coins.iter().map(|c| c.name.clone()).collect(),
            made: facts.iter().map(|_| OnceLock::new()).collect(),
            facts,
            places,
            world,
        }
    }

    pub fn facts(&self) -> &[Fact] {
        &self.facts
    }

    /// One fact, coin after coin, hour after hour: the value of a coin at an hour is at [`Table::at`].
    pub fn fact(&self, name: &str) -> Option<&[f32]> {
        let i = *self.places.get(name)?;
        Some(self.made[i].get_or_init(|| self.make(&self.facts[i])))
    }

    /// The same without keeping it.
    pub fn compute(&self, name: &str) -> Option<Vec<f32>> {
        Some(self.make(&self.facts[*self.places.get(name)?]))
    }

    fn make(&self, fact: &Fact) -> Vec<f32> {
        let mut values = vec![f32::NAN; self.coins.len() * self.hours.len()];
        let rows = values.par_chunks_mut(self.hours.len().max(1)).zip(&self.world.coins);
        match &fact.make {
            Make::Coin(make) => rows.for_each(|(row, coin)| {
                row[coin.first..].copy_from_slice(&make(&self.world, coin));
            }),
            Make::Market(make) => {
                let all = make(&self.world);
                rows.for_each(|(row, coin)| {
                    let hours = (coin.first..row.len()).filter(|h| coin.known(h - coin.first));
                    hours.for_each(|h| row[h] = all[h]);
                });
            }
        }
        values
    }

    pub fn at(&self, coin: usize, hour: usize) -> usize {
        assert!(hour < self.hours.len(), "no such hour");
        coin * self.hours.len() + hour
    }

    pub fn coin(&self, name: &str) -> Option<usize> {
        self.coins.iter().position(|c| c == name)
    }

    /// The row of a moment. None for anything but a full hour of the table.
    pub fn hour(&self, t: i64) -> Option<usize> {
        self.hours.binary_search(&t).ok()
    }

    /// Among the 50 busiest by the 30 days before the last midnight.
    pub fn busy(&self, coin: usize, hour: usize) -> bool {
        self.world.place(coin, hour).is_some()
    }

    /// Its place among them: 0 for the busiest.
    pub fn place(&self, coin: usize, hour: usize) -> Option<usize> {
        self.world.place(coin, hour)
    }

    /// The first 20 busy coins without Bitcoin and Ether.
    pub fn first_twenty(&self, hour: usize) -> Vec<usize> {
        let all = 0..self.coins.len();
        let mut busy: Vec<(usize, usize)> = all
            .filter(|&k| !self.world.is_leader(k))
            .filter_map(|k| Some((self.place(k, hour)?, k)))
            .collect();
        busy.sort_unstable();
        busy.into_iter().take(20).map(|(_, k)| k).collect()
    }

    /// When the newest number in this value became known. Never later than the hour itself; none where the value isn't known.
    pub fn known(&self, name: &str, coin: usize, hour: usize) -> Option<i64> {
        let i = *self.places.get(name)?;
        if self.fact(name)?[self.at(coin, hour)].is_nan() {
            return None;
        }
        match self.facts[i].known {
            Known::Close | Known::Snapshot => Some(self.hours[hour]),
            Known::Settlement => {
                let coin = &self.world.coins[coin];
                let known = coin.settled(self.world.start)[hour - coin.first];
                Some(coin.settlement(known - 1).t)
            }
            Known::Clock => Some(self.hours[0]),
        }
    }
}
