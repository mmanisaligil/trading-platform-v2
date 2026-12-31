//! Two counts for docs/research/map/A-data.md, without any price or outcome:
//! what thinning costs in the smallest visible effect, and which coins were among the 20.
//! `cargo run --release -p map-crypto --example leads`, from `rust/`.

use std::{collections::BTreeMap, sync::Arc};

use lab_core::day::{DAY, Day, HOUR};
use map_core::{Point, judge::coverage};
use map_crypto::leads::{
    ASKED, Asked, Disk, Leads, Pair, Source,
    market::{SECOND, SHUT},
    measure::Eye,
    twenty,
};

/// The bar's hardest mark for the 17 questions about timing.
const MARK: f64 = 0.000_43;

/// Decisions, dates that don't overlap, and the smallest visible effect.
fn smallest(asked: Asked) -> (usize, usize, f64) {
    let source: Arc<dyn Source> = Arc::new(Disk::default());
    let scored = (Day::of(2021, 1, 1).start(), SHUT);
    let points: Vec<Point> = (Leads::new(asked, source).moments(&[scored], 0, None).iter())
        .map(|&t| Point {
            t,
            end: t + asked.delay() + asked.span + SECOND,
            key: 0,
            better: 0.0,
        })
        .collect();
    let seen = coverage(&points, &asked.question(), MARK);
    (points.len(), seen.dates, seen.smallest.expect("enough moments"))
}

fn main() -> Result<(), String> {
    println!(
        "Question: every, decisions, dates that don't overlap, smallest visible effect in scatters of one date; the same without thinning"
    );
    for asked in ASKED
        .into_iter()
        .filter(|a| a.every > 1 && a.pair != Pair::EtherBitcoin)
    {
        let (n, dates, thin) = smallest(asked);
        let (all, all_dates, whole) = smallest(Asked { every: 1, ..asked });
        println!(
            "{}: {}, {n}, {dates}, {thin:.4}; {all}, {all_dates}, {whole:.4}",
            asked.id, asked.every
        );
        println!("  cost by dates: {:.2}", (all_dates as f64 / dates as f64).sqrt());
    }

    let contracts = Disk::default().contracts()?;
    let chosen = twenty(Eye(None), &contracts);
    println!("{} coins were among the 20 at some time", chosen.len());
    // Coin days by year, and how many of them with at least $100 million a day over the 30 days before.
    let mut years: BTreeMap<i32, (usize, usize)> = BTreeMap::new();
    for (&k, days) in &chosen {
        let bars = &contracts[k].1;
        for day in days.iter().flat_map(|d| (d.0..d.1).step_by(DAY as usize)) {
            let hour = (day / HOUR) as i32;
            let month = bars.iter().filter(|b| (hour - 720..hour).contains(&b.hour));
            let (n, dollars) = month.fold((0.0, 0.0), |(n, s), b| (n + 1.0, s + f64::from(b.dollars)));
            let year = years.entry(Day::at(day).year()).or_default();
            year.0 += 1;
            year.1 += usize::from(dollars / n * 24.0 >= 1e8);
        }
    }
    for (year, (all, busy)) in years {
        println!(
            "{year}: {all} coin days, {:.1}% with $100 million a day",
            100.0 * busy as f64 / all as f64
        );
    }
    Ok(())
}
