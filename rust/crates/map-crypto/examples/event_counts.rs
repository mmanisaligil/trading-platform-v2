//! What becomes of the moves of an event study, by year, on the real data. Counts only: no outcome is read or shown.
//!
//! `cargo run -p map-crypto --example event_counts -- C01 [no-limit] [any-distance] [twice]`. `no-limit` lets a move serve as a comparison
//! as often and as long as it is the nearest, `any-distance` however far it is, `twice` as far again as the rule allows.

use std::sync::Arc;

use map_crypto::{
    equals::{Limit, Near},
    events::{Asked, Events, Trick, market::Disk},
};

fn main() {
    let words: Vec<String> = std::env::args().skip(1).collect();
    let mut asked = Asked::of(words.first().expect("a question's id"));
    let said = |word: &str| words.iter().any(|w| w == word);
    if said("twice") {
        asked.wide *= 2.0;
    }
    let mut limit = asked.limit();
    if said("any-distance") {
        limit.near = Near::ANY;
    }
    if said("no-limit") {
        limit = Limit {
            near: limit.near,
            ..Limit::NONE
        };
    }
    let started = std::time::Instant::now();
    let study = Events::with(asked, Arc::new(Disk::here()), limit, Trick::default());
    let counts = study.counts().expect("the data is there");
    println!("{} {}", asked.id, words[1..].join(" "));
    println!("| | 2020 | 2021 | 2022 | 2023 | All |\n|---|---:|---:|---:|---:|---:|");
    for (what, years) in &counts.by_year {
        let of = |year: i32| years.get(&year).copied().unwrap_or(0);
        let sum = counts.total(what);
        println!(
            "| {what} | {} | {} | {} | {} | {sum} |",
            of(2020),
            of(2021),
            of(2022),
            of(2023)
        );
    }
    // One date: a moment that comes after the span of the date before it.
    let positions = study.positions(None).expect("the data is there");
    let (mut dates, mut free) = (0, i64::MIN);
    for (t, ..) in &positions {
        if *t >= free {
            (dates, free) = (dates + 1, t + asked.span);
        }
    }
    println!("{dates} dates that don't overlap");
    if asked.compares() {
        println!("{:#?}", counts.tally);
    }
    println!("{:.0} s", started.elapsed().as_secs_f64());
}
