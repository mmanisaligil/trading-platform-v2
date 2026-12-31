//! Proves the judge on made-up data and prints the tables of docs/research/map/JUDGE.md.
//!
//! `cargo run -p map-core --example simulate -- <table>`; without a table it lists them. Three threads at most, about a
//! minute each. The same seeds, so the same tables, on every run.

use lab_core::day::{DAY, Day, HOUR};
use map_core::{
    Answer, Family, Learner, Market, Measure, Model, Point, Question, Row, Standing, Way, compare_fully, folds, gate,
    gate::{candidate, clears},
    judge::{Effort, answer_with},
    numbers::Rng,
};
use rayon::prelude::*;

/// Resamples only where the p-value matters, and stops above 6%.
const QUICK: Effort = Effort {
    first: 1000,
    hits: 100,
    most: 100_000,
    stop: 0.06,
};
/// The hardest mark of the money family with 52 questions and 5%.
const HARD: f64 = 0.000_212;

fn question(side: i8) -> Question {
    Question {
        id: "MADE-UP".into(),
        study: 'X',
        family: Family::Money,
        asks: "Made up".into(),
        measure: Measure::Gain,
        way: Way::Own,
        learner: None,
        side,
        direction: None,
        span_ms: DAY,
        who: "Nobody".into(),
        market: Market::Crypto,
        moments: "Every day".into(),
        outcome: "Made up".into(),
        event: None,
        equals: None,
        folds: folds(Market::Crypto),
        least: 20,
        least_days: 0,
        least_learned: 60,
        base: Vec::new(),
        new: Vec::new(),
    }
}

/// What the improvements look like when there is no effect.
#[derive(Clone, Copy, Debug, PartialEq)]
enum World {
    Independent,
    /// Each day keeps 80% of the day before.
    Autocorrelated,
    /// Each day keeps 95% of the day before: half of a deviation is still there after two weeks.
    LongMemory,
    /// Every hour, outcomes of a week, so that 168 of them overlap.
    Overlapping,
    /// 20 coins with a common part.
    Together,
    /// Student's t with 3 degrees of freedom.
    HeavyTails,
    /// Volatility wanders by a factor of 10 and is three times higher in the first year.
    ChangingVolatility,
    /// 1 day in 50 loses 49 times what the others gain.
    RareLosses,
    /// 1 day in 500 loses 499 times what the others gain, so one sample in nine has no such day.
    HiddenLosses,
    /// Autocorrelated, heavy tails, changing volatility and 10 coins together.
    All,
    /// Each 90 days are all good or all bad (+1 or -1 a day, by a fair coin), with a noise of 2 a day.
    Regimes,
}

impl World {
    const EVERY: [World; 11] = [
        World::Independent,
        World::Autocorrelated,
        World::LongMemory,
        World::Overlapping,
        World::Together,
        World::HeavyTails,
        World::ChangingVolatility,
        World::RareLosses,
        World::HiddenLosses,
        World::All,
        World::Regimes,
    ];

    fn name(self) -> &'static str {
        match self {
            World::Independent => "independent days",
            World::Autocorrelated => "autocorrelated (0.8 a day)",
            World::LongMemory => "long memory (0.95 a day)",
            World::Overlapping => "overlapping weeks, every hour",
            World::Together => "20 coins moving together",
            World::HeavyTails => "heavy tails (t, 3 df)",
            World::ChangingVolatility => "changing volatility",
            World::RareLosses => "small gains, rare large losses",
            World::HiddenLosses => "small gains, losses almost never",
            World::All => "all of it, 10 coins",
            World::Regimes => "regimes of 90 days",
        }
    }

    /// Points on `days`, scatter of a day about 1, plus `effect(day)`.
    fn points(self, rng: &mut Rng, start: i64, days: &[i64], effect: &dyn Fn(i64) -> f64) -> Vec<Point> {
        let length = days.last().unwrap() + 1;
        let point = |t: i64, end: i64, key: u32, better: f64| Point { t, end, key, better };
        if self == World::Overlapping {
            let hours = (length * 24) as usize;
            let steps: Vec<f64> = (0..hours + 168).map(|_| rng.normal()).collect();
            let mut sum: f64 = steps[..168].iter().sum();
            let mut all = Vec::with_capacity(hours);
            for h in 0..hours {
                let t = start + h as i64 * HOUR;
                all.push(point(t, t + 7 * DAY, 0, sum / 168f64.sqrt() + effect(h as i64 / 24)));
                sum += steps[h + 168] - steps[h];
            }
            return all;
        }
        let (keeps, coins, tails) = match self {
            World::Autocorrelated => (0.8, 1, false),
            World::LongMemory => (0.95, 1, false),
            World::Together => (0.0, 20, false),
            World::HeavyTails => (0.0, 1, true),
            World::All => (0.6, 10, true),
            _ => (0.0, 1, false),
        };
        let wild = matches!(self, World::ChangingVolatility | World::All);
        let new = (1.0f64 - keeps * keeps).sqrt();
        let (mut level, mut volatility) = (rng.normal(), rng.normal());
        let regimes: Vec<f64> = if self == World::Regimes {
            let coin = |_| if rng.draw() < 0.5 { -1.0 } else { 1.0 };
            (0..=length / 90).map(coin).collect()
        } else {
            Vec::new()
        };
        let mut all = Vec::new();
        let mut wanted = days.iter().peekable();
        for d in 0..length {
            let shock = if tails {
                rng.student(3) / 3f64.sqrt()
            } else {
                rng.normal()
            };
            level = keeps * level + new * shock;
            volatility = 0.97 * volatility + 0.243 * rng.normal();
            if wanted.peek() != Some(&&d) {
                continue;
            }
            wanted.next();
            let size = if wild {
                (volatility * 0.8).exp() * if d < 365 { 3.0 } else { 1.0 }
            } else {
                1.0
            };
            let t = start + d * DAY;
            for key in 0..coins {
                let own = if coins > 1 {
                    0.7 * level + 0.7 * rng.normal()
                } else {
                    level
                };
                let better = if self == World::RareLosses {
                    0.3 * rng.normal() + if rng.draw() < 0.02 { -7.0 } else { 1.0 / 7.0 }
                } else if self == World::HiddenLosses {
                    0.1 * rng.normal() + if rng.draw() < 0.002 { -22.4 } else { 22.4 / 499.0 }
                } else if self == World::Regimes {
                    regimes[(d / 90) as usize] + 2.0 * own
                } else {
                    own * size
                };
                all.push(point(t, t + DAY, key, better + effect(d)));
            }
        }
        all
    }
}

/// When the moments are.
#[derive(Clone, Copy)]
enum When {
    /// Three scored years, every day.
    Daily,
    /// 549 days.
    Late,
    /// 184 days.
    HalfYear,
    /// Once a month over four years.
    Monthly,
    /// The first day of each month, three years.
    FirstDays,
    /// 300 events in 40 waves over three years.
    Waves,
}

impl When {
    const EVERY: [When; 6] = [
        When::Daily,
        When::Late,
        When::HalfYear,
        When::Monthly,
        When::FirstDays,
        When::Waves,
    ];

    fn name(self) -> &'static str {
        match self {
            When::Daily => "every day, 3 years",
            When::Late => "every day, 549 days",
            When::HalfYear => "every day, 184 days",
            When::Monthly => "48 releases, 4 years",
            When::FirstDays => "36 first days, 3 years",
            When::Waves => "events in 40 waves, 3 years",
        }
    }

    fn start(self) -> i64 {
        let day = match self {
            When::Daily | When::FirstDays | When::Waves => Day::of(2021, 1, 1),
            When::Late => Day::of(2022, 7, 1),
            When::HalfYear => Day::of(2023, 7, 1),
            When::Monthly => Day::of(2020, 1, 1),
        };
        day.start()
    }

    fn days(self, rng: &mut Rng) -> Vec<i64> {
        match self {
            When::Daily => (0..1095).collect(),
            When::Late => (0..549).collect(),
            When::HalfYear => (0..184).collect(),
            When::Monthly => (0..48).map(|m| m * 30 + 9 + rng.index(6) as i64).collect(),
            When::FirstDays => (0..36).map(|m| (m as f64 * 30.4) as i64).collect(),
            When::Waves => {
                let mut days = std::collections::BTreeSet::new();
                for _ in 0..40 {
                    let from = rng.index(1080) as i64;
                    let long = 1 + rng.index(14) as i64;
                    days.extend(from..from + long);
                }
                days.into_iter().collect()
            }
        }
    }
}

fn nothing(_: i64) -> f64 {
    0.0
}

fn seeded(table: u64, case: usize, turn: usize) -> Rng {
    Rng::new(table << 56 | (case as u64) << 40 | turn as u64)
}

fn share(count: usize, of: usize) -> String {
    let p = count as f64 / of as f64;
    if p >= 0.0995 {
        format!("{:.0}%", p * 100.0)
    } else {
        format!("{:.3}%", p * 100.0)
    }
}

/// p-values of many repetitions. None where there was no answer.
fn ps(turns: usize, one: impl Fn(usize) -> Option<f64> + Sync) -> Vec<Option<f64>> {
    (0..turns).into_par_iter().map(&one).collect()
}

fn below(ps: &[Option<f64>], mark: f64) -> String {
    share(ps.iter().flatten().filter(|&&p| p <= mark).count(), ps.len())
}

fn no_effect() {
    let cases: Vec<_> = World::EVERY
        .iter()
        .map(|&w| (w, When::Daily, if w == World::Overlapping { 2_000 } else { 20_000 }))
        .collect();
    false_alarms(1, &cases);
}

fn no_effect_moments() {
    let mut cases = Vec::new();
    for when in &When::EVERY[1..] {
        for world in [World::Independent, World::All, World::RareLosses] {
            cases.push((world, *when, 5_000));
        }
    }
    // Added later. At the end, so that the other rows keep their numbers.
    cases.extend(When::EVERY[1..].iter().map(|&when| (World::Regimes, when, 5_000)));
    false_alarms(8, &cases);
}

fn false_alarms(table: u64, cases: &[(World, When, usize)]) {
    println!("| No effect: world | Moments | Repetitions | p ≤ 5% | p ≤ 1% | p ≤ 0.1% | p ≤ 0.0212% | no answer |");
    println!("|---|---|---:|---:|---:|---:|---:|---:|");
    let one_sided = question(1);
    // A second word runs only the worlds with this in their name.
    let only = std::env::args().nth(2).unwrap_or_default();
    for (case, &(world, when, turns)) in cases.iter().enumerate() {
        if !world.name().contains(&only) {
            continue;
        }
        let all = ps(turns, |turn| {
            let mut rng = seeded(table, case, turn);
            let days = when.days(&mut rng);
            let points = world.points(&mut rng, when.start(), &days, &nothing);
            answer_with(&points, &one_sided, QUICK).ok().map(|a| a.p)
        });
        println!(
            "| {} | {} | {turns} | {} | {} | {} | {} | {} |",
            world.name(),
            when.name(),
            below(&all, 0.05),
            below(&all, 0.01),
            below(&all, 0.001),
            below(&all, HARD),
            share(all.iter().filter(|p| p.is_none()).count(), turns),
        );
    }
}

/// The smallest visible effect that the judge states on average for samples like this, at the hardest mark.
fn stated(world: World, when: When, table: u64, case: usize) -> f64 {
    let one_sided = question(1);
    let all: Vec<f64> = (0..200usize)
        .into_par_iter()
        .filter_map(|turn| {
            let mut rng = seeded(table, 100 + case, turn);
            let days = when.days(&mut rng);
            let points = world.points(&mut rng, when.start(), &days, &nothing);
            let effort = Effort {
                first: 50_000,
                hits: 0,
                most: 50_000,
                stop: 1.0,
            };
            Some(answer_with(&points, &one_sided, effort).ok()?.smallest(HARD))
        })
        .collect();
    all.iter().sum::<f64>() / all.len() as f64
}

fn power() {
    println!(
        "| Planted effect: world | Moments | Stated smallest effect, in scatters of a day | Found at half of it | at the stated size | at 1.5 times | At the stated size: real | promising |"
    );
    println!("|---|---|---:|---:|---:|---:|---:|---:|");
    let one_sided = question(1);
    let mut cases = vec![(World::Overlapping, When::Daily, 200)];
    for when in When::EVERY {
        cases.push((World::Independent, when, 400));
        cases.push((World::All, when, 400));
    }
    for (case, (world, when, turns)) in cases.into_iter().enumerate() {
        let size = stated(world, when, 2, case);
        let mut cells = Vec::new();
        for times in [0.5, 1.0, 1.5] {
            let gates: Vec<Option<(bool, Standing)>> = (0..turns)
                .into_par_iter()
                .map(|turn| {
                    let mut rng = seeded(2, case, turn);
                    let days = when.days(&mut rng);
                    let points = world.points(&mut rng, when.start(), &days, &|_| size * times);
                    let answer = answer_with(&points, &one_sided, QUICK).ok()?;
                    let found = answer.p <= HARD;
                    Some((found, gate(&answer, &one_sided, found, None, None).standing))
                })
                .collect();
            let count =
                |is: &dyn Fn(&(bool, Standing)) -> bool| share(gates.iter().flatten().filter(|g| is(g)).count(), turns);
            cells.push(count(&|g| g.0));
            if times == 1.0 {
                cells.push(count(&|g| g.1 == Standing::Real));
                cells.push(count(&|g| g.1 == Standing::Promising));
            }
        }
        println!(
            "| {} | {} | {size:.2} | {} | {} | {} | {} | {} |",
            world.name(),
            when.name(),
            cells[0],
            cells[1],
            cells[4],
            cells[2],
            cells[3]
        );
    }
}

/// Whole families of 52 questions that share a part of their luck.
fn registers() {
    println!(
        "| 52 questions, bar at 5%, all of gate 2 | Registers | with a false finding | false among the findings, on average | true effects found |"
    );
    println!("|---|---:|---:|---:|---:|");
    let one_sided = question(1);
    let size = stated(World::Independent, When::Daily, 3, 0);
    for (case, (true_ones, times, together)) in [
        (0, 0.0, 0.0),
        (0, 0.0, 0.7),
        (10, 1.0, 0.0),
        (10, 1.0, 0.7),
        (10, 0.7, 0.7),
    ]
    .into_iter()
    .enumerate()
    {
        let turns = 200usize;
        let results: Vec<(usize, usize)> = (0..turns)
            .into_par_iter()
            .map(|turn| {
                let mut rng = seeded(3, case, turn);
                let common: Vec<f64> = (0..1095).map(|_| rng.student(4) / 2f64.sqrt()).collect();
                let own = (1.0f64 - together * together).sqrt();
                let family: Vec<(f64, Standing)> = (0..52)
                    .map(|q| {
                        let effect = if q < true_ones { size * times } else { 0.0 };
                        let points: Vec<Point> = common
                            .iter()
                            .enumerate()
                            .map(|(d, c)| {
                                let t = When::Daily.start() + d as i64 * DAY;
                                let better = together * c + own * rng.student(4) / 2f64.sqrt() + effect;
                                Point {
                                    t,
                                    end: t + DAY,
                                    key: 0,
                                    better,
                                }
                            })
                            .collect();
                        let answer = answer_with(&points, &one_sided, QUICK).expect("enough days");
                        (answer.p, candidate(&answer, &one_sided, None))
                    })
                    .collect();
                // Gate 2 as a whole: the other checks, then the bar.
                let found: Vec<bool> = (clears(&family, 0.05).iter().zip(&family))
                    .map(|(clear, (_, standing))| *clear && *standing == Standing::Real)
                    .collect();
                let right = found[..true_ones].iter().filter(|&&f| f).count();
                (right, found.iter().filter(|&&f| f).count() - right)
            })
            .collect();
        let wrong = results.iter().filter(|(_, wrong)| *wrong > 0).count();
        let false_share = results
            .iter()
            .map(|&(right, wrong)| wrong as f64 / (right + wrong).max(1) as f64)
            .sum::<f64>()
            / turns as f64;
        let right: usize = results.iter().map(|r| r.0).sum();
        println!(
            "| {true_ones} true ones of {times} times the stated size, common part {together} | {turns} | {} | {:.2}% | {} |",
            share(wrong, turns),
            false_share * 100.0,
            if true_ones > 0 {
                share(right, turns * true_ones)
            } else {
                "–".into()
            },
        );
    }
}

/// An effect that changes from year to year, always large enough on average.
fn fading() {
    println!(
        "| Effect in 2021, 2022, 2023, times the stated size | Clears the hardest mark | Shown on average, by year | Last year keeps (middle) | Real |"
    );
    println!("|---|---:|---|---:|---:|");
    let one_sided = question(1);
    let size = stated(World::Independent, When::Daily, 4, 0);
    for (case, years) in [
        [1.5, 1.5, 1.5],
        [2.5, 1.5, 0.5],
        [3.0, 1.5, 0.0],
        [4.0, 0.2, 0.2],
        [0.5, 1.5, 2.5],
    ]
    .into_iter()
    .enumerate()
    {
        let turns = 2000usize;
        let answers: Vec<Answer> = (0..turns)
            .into_par_iter()
            .map(|turn| {
                let mut rng = seeded(4, case, turn);
                let days = When::Daily.days(&mut rng);
                let effect = |d: i64| size * years[(d / 365).min(2) as usize];
                let points = World::Independent.points(&mut rng, When::Daily.start(), &days, &effect);
                answer_with(&points, &one_sided, QUICK).expect("enough days")
            })
            .collect();
        let clears = answers.iter().filter(|a| a.p <= HARD).count();
        let real = answers
            .iter()
            .filter(|a| gate(a, &one_sided, a.p <= HARD, None, None).standing == Standing::Real)
            .count();
        let year = |y: usize| answers.iter().map(|a| a.by_year[y].2).sum::<f64>() / turns as f64 / size;
        let mut kept: Vec<f64> = answers.iter().map(|a| a.last_year_kept.unwrap_or(f64::NAN)).collect();
        kept.sort_by(f64::total_cmp);
        println!(
            "| {}, {}, {} | {} | {:.2}, {:.2}, {:.2} | {:.0}% | {} |",
            years[0],
            years[1],
            years[2],
            share(clears, turns),
            year(0),
            year(1),
            year(2),
            kept[turns / 2] * 100.0,
            share(real, turns),
        );
    }
}

/// How the outcome hangs together with the facts, in made-up rows of coins and days.
#[derive(Clone, Copy, PartialEq)]
enum Link {
    Nothing,
    /// The first base fact works the same in all years.
    Base,
    /// It works in even years and does the opposite in odd ones, so the base model loses money.
    BaseTurns,
    /// The base works, and the new fact is a blurred copy of it.
    Copy,
    /// The new fact works.
    New(f64),
    /// Both facts together work, each alone does nothing.
    Product(f64),
}

/// Rows of 2020 to 2023: four base facts, two new ones.
/// Moment, coin, base facts, new facts, outcome.
type Made = (i64, u32, [f32; 4], [f32; 2], f32);

fn rows(rng: &mut Rng, coins: usize, measure: Measure, link: Link) -> Vec<Made> {
    let start = Day::of(2020, 1, 1).start();
    let mut all = Vec::with_capacity(coins * 1461);
    let mut slow: Vec<[f64; 6]> = vec![[0.0; 6]; coins];
    let mut volatility = 0.0;
    for d in 0..1461i64 {
        volatility = 0.97 * volatility + 0.12 * rng.normal();
        let size = f64::exp(volatility);
        let common = rng.normal();
        let common_facts: Vec<f64> = (0..6).map(|_| rng.normal()).collect();
        for (key, facts) in slow.iter_mut().enumerate() {
            for (j, f) in facts.iter_mut().enumerate() {
                *f = 0.8 * *f + 0.6 * (0.5 * common_facts[j] + 0.87 * rng.normal());
            }
            let mut shown = *facts;
            if link == Link::Copy {
                shown[4] = 0.7 * facts[0] + 0.7 * rng.normal();
            }
            let even = d / 365 % 2 == 0;
            let signal = match link {
                Link::Nothing => 0.0,
                Link::Base | Link::Copy => 0.1 * shown[0],
                Link::BaseTurns => {
                    if even {
                        0.1 * shown[0]
                    } else {
                        -0.1 * shown[0]
                    }
                }
                Link::New(strength) => 0.05 * shown[0] + strength * shown[4],
                Link::Product(strength) => strength * shown[0] * shown[4],
            };
            let noise = 0.6 * common + 0.8 * rng.student(4) / 2f64.sqrt();
            let y = match measure {
                Measure::Gain => 100.0 * size * (signal + noise),
                Measure::Risk => 100.0 * f64::exp(volatility + 2.0 * signal + 0.4 * rng.normal()),
                Measure::Chance => f64::from(u8::from(signal + noise > 0.5)),
            };
            shown[3] = volatility + 0.1 * rng.normal();
            all.push((
                start + d * DAY,
                key as u32,
                [shown[0], shown[1], shown[2], shown[3]].map(|v| v as f32),
                [shown[4], shown[5]].map(|v| v as f32),
                y as f32,
            ));
        }
    }
    all
}

fn models(table: u64, model: Model, cases: &[(Measure, Link, &str, usize)], coins: usize) {
    println!(
        "| Models: facts and outcome | Measure | Repetitions | average improvement, in its errors | p ≤ 5% | p ≤ 1% | p ≤ 0.1% |"
    );
    println!("|---|---|---:|---:|---:|---:|---:|");
    for (case, (measure, link, name, turns)) in cases.iter().enumerate() {
        let asked = Question {
            measure: *measure,
            ..question(1)
        };
        let answers: Vec<Answer> = (0..*turns)
            .into_par_iter()
            .map(|turn| {
                let mut rng = seeded(table, case, turn);
                let made = rows(&mut rng, coins, *measure, *link);
                let rows: Vec<Row> = made
                    .iter()
                    .map(|(t, key, base, new, y)| Row {
                        t: *t,
                        end: t + DAY,
                        key: *key,
                        base,
                        new,
                        y: *y,
                    })
                    .collect();
                let compared = compare_fully(&rows, &folds(Market::Crypto), model, &asked);
                answer_with(&compared.points, &asked, QUICK).expect("enough days")
            })
            .collect();
        let all: Vec<Option<f64>> = answers.iter().map(|a| Some(a.p)).collect();
        let size = answers.iter().map(|a| a.mean / a.error).sum::<f64>() / *turns as f64;
        println!(
            "| {name} | {measure:?} | {turns} | {size:.2} | {} | {} | {} |",
            below(&all, 0.05),
            below(&all, 0.01),
            below(&all, 0.001),
        );
    }
}

const NOTHING: &str = "nothing works";
const BASE: &str = "the base works, the new facts are noise";
const TURNS: &str = "the base turns round every year, the new facts are noise";
const COPY: &str = "the base works, one new fact is a blurred copy of it";

fn lines() {
    let mut cases = Vec::new();
    for measure in [Measure::Gain, Measure::Risk, Measure::Chance] {
        for (link, name) in [
            (Link::Nothing, NOTHING),
            (Link::Base, BASE),
            (Link::BaseTurns, TURNS),
            (Link::Copy, COPY),
        ] {
            cases.push((measure, link, name, 300));
        }
        cases.push((measure, Link::New(0.03), "a new fact works a little", 100));
        cases.push((measure, Link::New(0.08), "a new fact works well", 100));
    }
    models(5, Model::Adds(Learner::Line), &cases, 5);
}

/// Many more repetitions of the worlds without any information, for the far end of p.
fn lines_often() {
    let cases = [
        (Measure::Gain, Link::Nothing, NOTHING, 3000),
        (Measure::Gain, Link::BaseTurns, TURNS, 3000),
        (Measure::Chance, Link::Copy, COPY, 3000),
    ];
    models(9, Model::Adds(Learner::Line), &cases, 2);
}

fn trees() {
    let cases = [
        (Measure::Gain, Link::Nothing, NOTHING, 60),
        (Measure::Gain, Link::BaseTurns, TURNS, 60),
        (Measure::Gain, Link::New(0.08), "a new fact works well", 30),
    ];
    models(6, Model::Adds(Learner::Trees), &cases, 5);
}

fn trees_against_line() {
    let cases = [
        (Measure::Gain, Link::Nothing, NOTHING, 100),
        (Measure::Gain, Link::Base, "a straight relation: the line is right", 100),
        (Measure::Gain, Link::Product(0.1), "two facts work only together", 50),
    ];
    models(7, Model::TreesBeatLine, &cases, 5);
}

fn main() {
    let tables: [(&str, fn()); 9] = [
        ("no-effect", no_effect),
        ("moments", no_effect_moments),
        ("power", power),
        ("registers", registers),
        ("fading", fading),
        ("lines", lines),
        ("lines-often", lines_often),
        ("trees", trees),
        ("trees-against-line", trees_against_line),
    ];
    let wanted = std::env::args().nth(1).unwrap_or_default();
    let Some((_, table)) = tables.iter().find(|(name, _)| *name == wanted) else {
        println!("Tables: {}", tables.map(|(name, _)| name).join(", "));
        return;
    };
    let pool = rayon::ThreadPoolBuilder::new().num_threads(3).build().expect("threads");
    let from = std::time::Instant::now();
    pool.install(table);
    eprintln!("{:.0} seconds", from.elapsed().as_secs_f64());
}
