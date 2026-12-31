//! Made-up studies, to try every command without market data: `map --rehearse <folder outside the repository> <command>`.
//! It also shows how short a study can be.

use std::{fs, path::Path};

use lab_core::day::{DAY, Day};
use map_core::{Cost, Description, Future, Point, Row, Rows, Study, Trade, Work, numbers::Rng, sees};

use crate::run::Place;

const REGISTER: &str = include_str!("rehearsal.json");

/// A folder that isn't in any repository, with the made-up register in it.
pub fn place(folder: &Path) -> Result<Place, String> {
    if crate::in_git(folder) {
        return Err("a rehearsal needs a folder outside every repository".into());
    }
    let file = folder.join("map/register.json");
    if !file.exists() {
        fs::create_dir_all(folder.join("map"))
            .and_then(|()| fs::write(&file, REGISTER))
            .map_err(|e| format!("{}: {e}", file.display()))?;
    }
    Ok(Place {
        root: folder.to_owned(),
        rehearsal: true,
        studies: vec![
            Box::new(Made {
                id: "R1",
                what: What::Works,
            }),
            Box::new(Made {
                id: "R2",
                what: What::Noise,
            }),
            Box::new(Made {
                id: "R3",
                what: What::Leaks,
            }),
            Box::new(Made {
                id: "R4",
                what: What::Fades,
            }),
            Box::new(Events { id: "R5", every: 9 }),
            Box::new(Events { id: "R6", every: 200 }),
        ],
        descriptions: vec![Box::new(Told)],
    })
}

#[derive(Clone, Copy, PartialEq)]
enum What {
    Works,
    Noise,
    /// The new fact is tomorrow's own move, blurred.
    Leaks,
    Fades,
}

struct Made {
    id: &'static str,
    what: What,
}

const COINS: u32 = 5;
const DAYS: i64 = 1461;

fn start() -> i64 {
    Day::of(2020, 1, 1).start()
}

/// The move of a coin during one day, and a signal seen at its end.
fn day(key: u32, d: i64) -> (f64, f64) {
    let mut rng = Rng::new((u64::from(key) << 32) + d as u64);
    (100.0 * rng.normal(), rng.normal())
}

impl Study for Made {
    fn id(&self) -> &str {
        self.id
    }

    fn facts(&self) -> (Vec<String>, Vec<String>) {
        (vec!["last-move".into()], vec!["signal".into()])
    }

    fn work(&self, future: Option<&Future>) -> Result<Work, String> {
        let mut rows = Rows::new(1, 1);
        for d in 1..DAYS - 1 {
            let t = start() + d * DAY;
            for key in 0..COINS {
                // Day d-1 is known at its end, which is t. Day d is what comes next.
                let which = u64::from(key) * 2;
                let (before, signal) = day(key, d - 1);
                let (Some(before), Some(signal)) = (sees(future, t, which, before), sees(future, t, which + 1, signal))
                else {
                    continue;
                };
                let strength = match self.what {
                    What::Works => 25.0,
                    What::Fades => [60.0, 60.0, 25.0, 0.0][(d / 366) as usize],
                    What::Noise | What::Leaks => 0.0,
                };
                let next = sees(future, t + DAY, which, day(key, d).0);
                let new = match (self.what, next) {
                    (What::Leaks, Some(next)) => next + 300.0 * signal,
                    _ => signal,
                };
                rows.push(Row {
                    t,
                    end: t + DAY,
                    key,
                    base: &[before as f32],
                    new: &[new as f32],
                    y: next.map_or(f32::NAN, |next| (next + strength * signal) as f32),
                });
            }
        }
        Ok(Work::Rows(rows))
    }

    fn cost(&self) -> Option<Cost> {
        Some(Cost {
            bp: 12.0,
            source: "Made up".into(),
            alone: None,
        })
    }

    fn data(&self) -> String {
        "made up".into()
    }
}

struct Events {
    id: &'static str,
    /// Days between two events.
    every: i64,
}

impl Study for Events {
    fn id(&self) -> &str {
        self.id
    }

    fn work(&self, future: Option<&Future>) -> Result<Work, String> {
        let mut trades = Vec::new();
        for d in (1..DAYS - 1).step_by(self.every as usize) {
            let t = start() + d * DAY;
            if let Some(next) = sees(future, t + DAY, 0, day(0, d).0) {
                trades.push(Trade {
                    point: Point {
                        t,
                        end: t + DAY,
                        key: 0,
                        better: next + 60.0,
                    },
                    decided: vec![1.0],
                });
            }
        }
        Ok(Work::Trades(trades))
    }

    fn data(&self) -> String {
        "made up".into()
    }
}

struct Told;

impl Description for Told {
    fn id(&self) -> &str {
        "R-table"
    }

    fn text(&self) -> Result<String, String> {
        Ok("| Step | Events |\n|---|---:|\n| All | 162 |".into())
    }
}
