//! What can be said about the questions of `models` before the register is frozen: no result, only counts.
//!
//! `cargo run -p map-crypto --example models -- <command>`, from `rust/`:
//!
//! | Command | What it does |
//! |---|---|
//! | `register` | Writes docs/research/map/register/models.json from the entries in the code |
//! | `count <id> ...` or `count all` | Moments, dates, missing facts and leaks, as `map count` does once map/register.json is there |
//! | `steps` | Days that pass each step of the review's table |
//! | `gap` | How much of Coinbase's gap Bitcoin and Ether share: that part is the price of USDT |

use std::{collections::BTreeMap, env, fs, path::Path, time::Instant};

use facts::Table;
use lab_core::day::{DAY, Day};
use map_core::{Work, judge::coverage, model::scored, study};
use map_crypto::models::{
    ask::{ALL, ask},
    described::Review,
    market::Shelf,
    register,
};

fn main() {
    let words: Vec<String> = env::args().skip(1).collect();
    let words: Vec<&str> = words.iter().map(String::as_str).collect();
    // The questions with all facts answer slowly, and this PC has other work.
    let pool = rayon::ThreadPoolBuilder::new().num_threads(2).build().expect("threads");
    pool.install(|| match words[..] {
        ["register"] => write_register(),
        ["count", "all"] => ALL.iter().for_each(|a| count(a.id)),
        ["count", ref ids @ ..] => ids.iter().for_each(|id| count(id)),
        ["steps"] => steps(),
        ["gap"] => gap(),
        _ => eprintln!("register, count <id> ..., count all, steps or gap"),
    });
}

fn write_register() {
    let file = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../docs/research/map/register/models.json");
    fs::create_dir_all(file.parent().expect("a folder")).expect("the folder of the register's parts");
    fs::write(&file, register::part()).expect("the part is written");
    println!("{}", file.display());
}

/// Each question has its own market, so that one doesn't hold the memory of the one before.
fn count(id: &str) {
    let start = Instant::now();
    let all = register::read();
    let question = all.question(id).unwrap_or_else(|| panic!("no question {id}"));
    let study = map_crypto::models::study(ask(id), Shelf::disk());
    let work = study.work(None).expect("the work");
    study::fits(&*study, question, &work).expect("it fits its question");
    let built = start.elapsed();
    println!("## {id}");
    let points = match &work {
        Work::Points(points) => points.clone(),
        Work::Rows(rows) => {
            let view = rows.view();
            // Year: rows, rows with a missing fact, rows without an outcome though all facts are known.
            let mut years: BTreeMap<i32, [usize; 3]> = BTreeMap::new();
            let mut gaps: BTreeMap<(i32, usize), usize> = BTreeMap::new();
            for r in &view {
                let year = Day::at(r.t).year();
                let n = years.entry(year).or_default();
                n[0] += 1;
                let facts = || r.base.iter().chain(r.new).enumerate();
                for (j, _) in facts().filter(|(_, v)| !v.is_finite()) {
                    *gaps.entry((year, j)).or_default() += 1;
                }
                let whole = facts().all(|(_, v)| v.is_finite());
                n[1] += usize::from(!whole);
                n[2] += usize::from(whole && !r.y.is_finite());
            }
            for (year, [rows, facts, outcome]) in years {
                let mut worst: Vec<(usize, &String)> = (question.base.iter().chain(&question.new).enumerate())
                    .filter_map(|(j, name)| Some((*gaps.get(&(year, j))?, name)))
                    .collect();
                worst.sort_by(|a, b| b.cmp(a));
                let share = |n: usize| format!("{:.1}%", 100.0 * n as f64 / rows as f64);
                let worst: Vec<String> = worst
                    .iter()
                    .take(3)
                    .map(|(n, name)| format!("{name} {}", share(*n)))
                    .collect();
                println!(
                    "{year}: {rows} rows, a fact missing in {}, no outcome in {outcome}. {}",
                    share(facts),
                    worst.join(", ")
                );
            }
            scored(&view, &question.folds, question)
        }
    };
    let c = coverage(&points, question, all.hardest_mark(question.family));
    println!(
        "scored: {} moments, {} with every coin, {} days, {} dates, least {}",
        c.moments, c.points, c.days, c.dates, question.least
    );
    println!("by year: {:?}", c.by_year);
    println!("blocks: {:?}", c.blocks);
    // Longer stretches of the scored years in which nothing can be scored.
    let mut days: Vec<i64> = points.iter().map(|p| p.t.div_euclid(DAY)).collect();
    days.dedup();
    for hole in days.windows(2).filter(|d| d[1] - d[0] > 2) {
        println!(
            "nothing from {} to {}",
            Day::at((hole[0] + 1) * DAY),
            Day::at((hole[1] - 1) * DAY)
        );
    }
    println!(
        "answer: {}",
        c.too_few.map_or("possible".to_owned(), |why| why.to_string())
    );
    println!("smallest effect, in scatters of a date: {:?}", c.smallest);
    drop(points);
    let leaks = study::leaks(&*study, question, &work).expect("the leak check");
    println!("leaks: {} {:?}", leaks.len(), leaks.first());
    println!("built in {built:.1?}, with the leak check {:.1?}\n", start.elapsed());
}

/// Only events before anything that came after them.
fn steps() {
    let steps = Review::new(Shelf::disk()).steps().expect("the steps");
    for step in steps {
        let mut days: BTreeMap<i32, Vec<i64>> = BTreeMap::new();
        for &t in &step.hours {
            days.entry(Day::at(t).year()).or_default().push(t.div_euclid(DAY));
        }
        days.values_mut().for_each(|d| d.dedup());
        let by_year: Vec<String> = days.iter().map(|(year, d)| format!("{year}: {}", d.len())).collect();
        // Events that begin when the one before is over.
        let apart = |span: i64| {
            let (mut free, mut years) = (i64::MIN, BTreeMap::<i32, usize>::new());
            for &t in step.hours.iter() {
                if t >= free {
                    free = t + span;
                    *years.entry(Day::at(t).year()).or_default() += 1;
                }
            }
            years.values().copied().collect::<Vec<_>>()
        };
        println!(
            "{}: {} hours, days {}, apart by four hours {:?}, by a day {:?}",
            step.words,
            step.hours.len(),
            by_year.join(", "),
            apart(DAY / 6),
            apart(DAY)
        );
    }
}

/// Correlation of the changes of the gap over four hours between Bitcoin and Ether, by year. A fact beside a fact, no price that
/// came later.
fn gap() {
    let inputs = Shelf::disk().inputs().expect("the market data");
    let table = Table::build(&inputs);
    for name in ["coinbase-gap", "coinbase-gap-change-4h"] {
        let all = table.compute(name).expect("a column");
        let of = |coin: &str| table.coin(coin).expect("a coin");
        let (bitcoin, ether) = (of("BTCUSDT"), of("ETHUSDT"));
        for year in 2021..2024 {
            let hours = (0..table.hours.len()).filter(|&h| Day::at(table.hours[h]).year() == year);
            let pairs: Vec<(f64, f64)> = hours
                .map(|h| (f64::from(all[table.at(bitcoin, h)]), f64::from(all[table.at(ether, h)])))
                .filter(|(a, b)| (a + b).is_finite())
                .collect();
            let n = pairs.len() as f64;
            let mean = |f: &dyn Fn(&(f64, f64)) -> f64| pairs.iter().map(f).sum::<f64>() / n;
            let (a, b) = (mean(&|p| p.0), mean(&|p| p.1));
            let (aa, bb) = (mean(&|p| (p.0 - a).powi(2)), mean(&|p| (p.1 - b).powi(2)));
            let ab = mean(&|p| (p.0 - a) * (p.1 - b));
            println!(
                "{name} {year}: {} hours, scatter {:.1} and {:.1} bp, correlation {:.3}",
                pairs.len(),
                aa.sqrt(),
                bb.sqrt(),
                ab / (aa * bb).sqrt()
            );
        }
    }
}
