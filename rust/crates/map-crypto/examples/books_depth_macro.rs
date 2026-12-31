//! What the real data can answer for C11 to C14 and F01 to F03, without any outcome: the counts of docs/research/map/C-books-data.md,
//! C-depth-data.md and F-data.md. It stands in for `map count` until map/register.json is there.
//! `cargo run -r -p map-crypto --example books_depth_macro -- C13`, from `rust/`. Set `RAYON_NUM_THREADS=2` beside other work.

use std::{env, time::Instant};

use lab_core::day::Day;
use map_core::{
    Point, Question, Register, Row, Study, Work,
    judge::{coverage, mark},
    model::scored,
    study::{fits, leaks},
};
use map_crypto::{books, depth, macro_surprises, near::leaks_at};

const PARTS: [&str; 3] = [
    include_str!("../../../../docs/research/map/register/C-books.json"),
    include_str!("../../../../docs/research/map/register/C-depth.json"),
    include_str!("../../../../docs/research/map/register/F.json"),
];

fn year(t: i64) -> i32 {
    Day::at(t).year()
}

/// By year and fact, how many rows don't know it. And the spread of each fact by itself.
fn facts(question: &Question, rows: &[Row]) {
    let names: Vec<&String> = question.base.iter().chain(&question.new).collect();
    let value = |r: &Row, j: usize| *r.base.iter().chain(r.new).nth(j).expect("a fact");
    for y in 2020..2024 {
        let of: Vec<&Row> = rows.iter().filter(|r| year(r.t) == y).collect();
        if of.is_empty() {
            continue;
        }
        let share = |n: usize| 100.0 * n as f64 / of.len() as f64;
        let gone = |j: usize| of.iter().filter(|r| !value(r, j).is_finite()).count();
        let whole = |r: &&&Row| r.y.is_finite() && r.base.iter().chain(r.new).all(|x| x.is_finite());
        let gaps: Vec<String> = (0..names.len())
            .filter(|&j| gone(j) > 0)
            .map(|j| format!("{} {:.2}%", names[j], share(gone(j))))
            .collect();
        println!(
            "  {y}: {} rows, {:.2}% whole, no outcome {:.3}%, missing: {}",
            of.len(),
            share(of.iter().filter(whole).count()),
            share(of.iter().filter(|r| !r.y.is_finite()).count()),
            gaps.join(", ")
        );
    }
    for (j, name) in names.iter().enumerate() {
        let mut known: Vec<f32> = rows.iter().map(|r| value(r, j)).filter(|x| x.is_finite()).collect();
        known.sort_by(f32::total_cmp);
        if let Some(last) = known.len().checked_sub(1) {
            let at = [0.001, 0.05, 0.5, 0.95, 0.999].map(|q| known[(last as f64 * q) as usize]);
            println!("  {name}: {at:.3?} at 0.1%, 5%, 50%, 95%, 99.9%");
        }
    }
}

/// Moments and dates, as `map count` shows them.
fn count(points: &[Point], question: &Question, mark: f64) {
    let c = coverage(points, question, mark);
    println!(
        "  Scored: {} moments ({} counting every coin) on {} days, {} dates that don't overlap; by year {:?}; blocks {:.0?}",
        c.moments, c.points, c.days, c.dates, c.by_year, c.blocks
    );
    println!(
        "  Smallest visible effect in scatters of a date: {:.3?}. {}",
        c.smallest,
        c.too_few.unwrap_or_default()
    );
}

fn main() -> Result<(), String> {
    let mut studies: Vec<Box<dyn Study>> = books::studies();
    studies.extend(depth::studies());
    studies.extend(macro_surprises::studies());
    let wanted: Vec<String> = env::args().skip(1).collect();
    for study in studies.iter().filter(|s| wanted.iter().any(|w| w == s.id())) {
        let id = study.id();
        let register = PARTS
            .iter()
            .map(|p| Register::parse(p))
            .collect::<Result<Vec<_>, _>>()?;
        let question = register
            .iter()
            .find_map(|r| r.question(id))
            .ok_or("not in the register's parts")?;
        // The families' lengths of QUESTIONS.md.
        let (length, share) = match question.family.name() {
            "money" => (52, 0.05),
            "timing" => (17, 0.025),
            _ => (19, 0.025),
        };
        let mark = mark(1, length, share);
        let start = Instant::now();
        let work = study.work(None)?;
        println!(
            "{id}, {:.1} s to read and build. {}",
            start.elapsed().as_secs_f64(),
            study.data()
        );
        fits(&**study, question, &work)?;
        match &work {
            Work::Trades(trades) => count(&map_core::study::points(trades), question, mark),
            Work::Rows(rows) => {
                let view = rows.view();
                facts(question, &view);
                let points = scored(&view, &question.folds, question);
                count(&points, question, mark);
                if points.is_empty() {
                    println!("  The judge skips every fold: fewer than 60 learning days. Without that rule:");
                    let whole = |r: &&Row| r.y.is_finite() && r.base.iter().chain(r.new).all(|x| x.is_finite());
                    let inside = |r: &&Row| question.folds.iter().any(|f| f.score.0 <= r.t && r.t < f.score.1);
                    let points: Vec<Point> = (view.iter().filter(whole).filter(inside))
                        .map(|r| Point {
                            t: r.t,
                            end: r.end,
                            key: r.key,
                            better: 0.0,
                        })
                        .collect();
                    count(&points, question, mark);
                }
            }
        }
        let now = Instant::now();
        let mut found = leaks(&**study, &work)?;
        if id.starts_with('F') {
            let mut cuts: Vec<i64> = match &work {
                Work::Rows(rows) => rows.view().iter().filter(|r| r.new[0] > 0.0).map(|r| r.t).collect(),
                Work::Trades(trades) => trades.iter().map(|t| t.point.t).collect(),
            };
            cuts.sort_unstable();
            cuts.dedup();
            println!("  A cut of its own at each of {} releases", cuts.len());
            found.extend(leaks_at(&**study, &cuts)?);
        }
        println!("  Leaks: {} in {:.1} s", found.len(), now.elapsed().as_secs_f64());
        for leak in found.iter().take(5) {
            println!("    {leak}");
        }
    }
    Ok(())
}
