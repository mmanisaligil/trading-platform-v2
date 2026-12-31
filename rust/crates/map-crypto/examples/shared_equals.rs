//! How often does the judge cry wolf when events share their equal moves? Made-up moves without any effect, compared under several
//! limits. Its numbers fixed `events::LIMIT` before any real count was made: docs/research/map/events-data.md.
//!
//! `cargo run -p map-crypto --example shared_equals -- [repetitions] [first world]`

use lab_core::day::{DAY, Day, HOUR};
use map_core::{
    Family, Market, Measure, Point, Question, Way, folds,
    judge::{Effort, answer_with},
    numbers::Rng,
};
use map_crypto::equals::{Candidate, EQUALS, Kind, Limit, choose};
use rayon::prelude::*;

#[derive(Clone, Copy)]
struct World {
    name: &'static str,
    /// Share of the large moves that have the condition.
    events: f64,
    /// Large moves a day, and how many of them come together.
    a_day: f64,
    together: usize,
    /// How strongly the way a move goes on hangs on the time: a number that changes slowly, over months.
    drift: f64,
    /// Events are larger moves than the others, and larger moves go on for so much more for each unit. What isn't matched well then looks
    /// like an effect.
    size: f64,
}

const WORLDS: [World; 10] = [
    World {
        name: "two thirds are events",
        events: 0.65,
        a_day: 11.0,
        together: 3,
        drift: 0.0,
        size: 0.0,
    },
    World {
        name: "two thirds, slow change",
        events: 0.65,
        a_day: 11.0,
        together: 3,
        drift: 0.15,
        size: 0.0,
    },
    World {
        name: "a tenth are events",
        events: 0.10,
        a_day: 11.0,
        together: 3,
        drift: 0.0,
        size: 0.0,
    },
    World {
        name: "a tenth, slow change",
        events: 0.10,
        a_day: 11.0,
        together: 3,
        drift: 0.15,
        size: 0.0,
    },
    World {
        name: "a third, few moves",
        events: 0.33,
        a_day: 1.5,
        together: 3,
        drift: 0.0,
        size: 0.0,
    },
    World {
        name: "a third, few, slow change",
        events: 0.33,
        a_day: 1.5,
        together: 3,
        drift: 0.15,
        size: 0.0,
    },
    World {
        name: "two thirds, few moves",
        events: 0.65,
        a_day: 0.8,
        together: 2,
        drift: 0.0,
        size: 0.0,
    },
    World {
        name: "two thirds, few, slow change",
        events: 0.65,
        a_day: 0.8,
        together: 2,
        drift: 0.15,
        size: 0.0,
    },
    World {
        name: "two thirds, size matters",
        events: 0.65,
        a_day: 11.0,
        together: 3,
        drift: 0.0,
        size: 0.1,
    },
    World {
        name: "two thirds, few, size matters",
        events: 0.65,
        a_day: 0.8,
        together: 2,
        drift: 0.0,
        size: 0.1,
    },
];

/// p, mean, stated error, share of the events kept, share of them changed by the limit, how much larger events are than their equals.
type Run = [f64; 6];

fn limits() -> Vec<(&'static str, Limit)> {
    let of = |moments: u32, days: i64| Limit {
        moments,
        age: days.saturating_mul(DAY),
        ..Limit::NONE
    };
    vec![
        ("no limit", Limit::NONE),
        ("20 moments", of(20, 10_000)),
        ("90 days", of(u32::MAX, 90)),
        ("365 days, 20 moments", of(20, 365)),
        ("180 days, 20 moments", of(20, 180)),
        ("90 days, 20 moments", of(20, 90)),
        ("45 days, 20 moments", of(20, 45)),
    ]
}

fn question() -> Question {
    Question {
        id: "X".into(),
        study: 'C',
        family: Family::Money,
        asks: String::new(),
        measure: Measure::Gain,
        way: Way::Events,
        learner: None,
        side: 1,
        direction: None,
        span_ms: 4 * HOUR,
        who: String::new(),
        market: Market::Crypto,
        moments: String::new(),
        outcome: String::new(),
        event: None,
        equals: None,
        folds: folds(Market::Crypto),
        least: 20,
        least_days: 0,
        least_learned: 0,
        base: Vec::new(),
        new: Vec::new(),
    }
}

/// Moves of four years and what came after each: the market's next hours, the slow change, and something of its own.
fn made_up(world: &World, rng: &mut Rng) -> (Vec<Candidate>, Vec<f64>) {
    let start = Day::of(2020, 1, 1).start();
    let hours = 1461 * 24;
    let market: Vec<f64> = (0..hours + 8).map(|_| rng.student(4)).collect();
    // A day keeps 98% of the day before: half of it is left after five weeks.
    let mut slow = 0.0;
    let drift: Vec<f64> = (0..1461)
        .map(|_| {
            slow = 0.98 * slow + 0.2 * rng.normal();
            world.drift * slow
        })
        .collect();
    // Volatility has times of its own, so an event finds its equals among the moves of similar times.
    let mut calm = 0.0;
    let volatility: Vec<f64> = (0..1461)
        .map(|_| {
            calm = 0.95 * calm + 0.3 * rng.normal();
            calm
        })
        .collect();
    let (mut moves, mut after) = (Vec::new(), Vec::new());
    let chance = world.a_day / 24.0 / world.together as f64;
    for h in 90 * 24..hours - 5 {
        if rng.draw() >= chance {
            continue;
        }
        let bitcoin = rng.normal();
        let rising = rng.draw() < 0.5;
        let next: f64 = market[h + 1..h + 5].iter().sum::<f64>() / 2.0;
        let coins = 1 + rng.index(2 * world.together - 1);
        for key in 0..coins {
            let t = start + h as i64 * HOUR;
            let kind = if rng.draw() < world.events {
                Kind::Event
            } else {
                Kind::Plain
            };
            let larger = if world.size > 0.0 && kind == Kind::Event {
                1.3
            } else {
                1.0
            };
            let size = 2.5 - larger * rng.draw().max(1e-9).ln();
            moves.push(Candidate {
                t,
                key: key as u32,
                pool: 0,
                rising,
                kind,
                at: [
                    size as f32,
                    (volatility[h / 24] + 0.3 * rng.normal()) as f32,
                    bitcoin as f32,
                ],
                over: Some(t + 4 * HOUR),
            });
            let way = if rising { 1.0 } else { -1.0 };
            after.push(way * next + 1.5 * rng.normal() + 3.0 * drift[h / 24] + world.size * size);
        }
    }
    (moves, after)
}

fn main() {
    let repetitions: u64 = std::env::args().nth(1).map_or(200, |x| x.parse().expect("a number"));
    let question = question();
    let effort = Effort {
        first: 4000,
        hits: 200,
        most: 40_000,
        stop: 0.02,
    };
    println!(
        "| World | Limit | p ≤ 5% | p ≤ 1% | p ≤ 0.1% | average, in true errors | true error ÷ stated | events kept | changed by the limit | larger by |"
    );
    println!("|---|---|---:|---:|---:|---:|---:|---:|---:|---:|");
    let from: usize = std::env::args().nth(2).map_or(0, |x| x.parse().expect("a number"));
    for world in &WORLDS[from..] {
        let limits = limits();
        let runs: Vec<Vec<Run>> = (0..repetitions)
            .into_par_iter()
            .map(|i| {
                let (moves, after) = made_up(world, &mut Rng::new(1000 + i));
                let one = |(_, limit): &(&str, Limit)| {
                    let (choices, tally) = choose(&moves, |t| t >= question.folds[0].score.0, *limit);
                    let points: Vec<Point> = choices
                        .iter()
                        .map(|c| {
                            let equals = c.equals.iter().map(|&i| after[i]).sum::<f64>() / EQUALS as f64;
                            let m = &moves[c.event];
                            Point {
                                t: m.t,
                                end: m.t + 4 * HOUR,
                                key: m.key,
                                better: after[c.event] - equals,
                            }
                        })
                        .collect();
                    let a = answer_with(&points, &question, effort).expect("enough dates");
                    let (events, kept) = (tally.events as f64, tally.kept as f64);
                    [
                        a.p,
                        a.mean,
                        a.error,
                        kept / events,
                        tally.limited as f64 / kept,
                        tally.apart[0],
                    ]
                };
                limits.iter().map(one).collect()
            })
            .collect();
        for (k, (name, _)) in limits.iter().enumerate() {
            let n = repetitions as f64;
            let share = |mark: f64| 100.0 * runs.iter().filter(|r| r[k][0] <= mark).count() as f64 / n;
            let average = |f: fn(&Run) -> f64| runs.iter().map(|r| f(&r[k])).sum::<f64>() / n;
            let mean = average(|r| r[1]);
            let scatter = (average(|r| r[1] * r[1]) - mean * mean).sqrt();
            println!(
                "| {} | {name} | {:.1}% | {:.1}% | {:.2}% | {:+.1} | {:.2} | {:.1}% | {:.0}% | {:.2} |",
                world.name,
                share(0.05),
                share(0.01),
                share(0.001),
                mean / scatter,
                scatter / average(|r| r[2]),
                100.0 * average(|r| r[3]),
                100.0 * average(|r| r[4]),
                average(|r| r[5]),
            );
        }
    }
}
