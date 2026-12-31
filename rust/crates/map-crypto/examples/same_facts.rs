//! Study A's facts at full hours against the common table's, on real data. Facts against facts: no outcome is looked at.
//! `cargo run --release -p map-crypto --example same_facts`, from `rust/`.

use std::{collections::BTreeMap, sync::Arc};

use facts::Table;
use lab_core::day::Day;
use map_crypto::leads::{ASKED, Disk, Leads, Source};

fn main() -> Result<(), String> {
    let table = Table::load(&std::env::current_dir().map_err(|e| e.to_string())?)?;
    let disk: Arc<dyn Source> = Arc::new(Disk::default());
    let contracts = disk.contracts()?;
    for (id, span) in [("A21", "1h"), ("A22", "4h"), ("A23", "1d"), ("A24", "7d")] {
        let asked = *ASKED.iter().find(|a| a.id == id).expect("asked");
        let rows = Leads::new(asked, disk.clone()).rows(None, 0)?;
        let column = |name: String| table.compute(&name).ok_or(format!("no column {name}"));
        let columns = [
            column(format!("move-{span}-units"))?,
            column("volatility-1d".into())?,
            column(format!("volume-{span}"))?,
        ];
        let leaders = [
            column(format!("bitcoin-move-{span}-units"))?,
            column(format!("ether-move-{span}-units"))?,
        ];
        // Both known, further apart than 1% (and 0.01), only here, only there.
        let mut found = [[0usize; 4]; 4];
        // Of the own moves further apart than 1%: by year, and the ratio of both (the move is the same, so it's that of the units).
        let mut years = BTreeMap::<i32, usize>::new();
        let mut ratios = Vec::new();
        for r in rows.view() {
            let name = &contracts[r.key as usize].0;
            let (Some(hour), Some(coin)) = (table.hour(r.t), table.coin(name)) else {
                continue;
            };
            let at = table.at(coin, hour);
            let theirs = [
                columns[0][at],
                columns[1][at],
                columns[2][at],
                (leaders[0][at] + leaders[1][at]) / 2.0,
            ];
            let ours = [r.base[0], r.base[1], r.base[2], r.new[0]];
            if ours[0].is_finite()
                && theirs[0].is_finite()
                && (ours[0] - theirs[0]).abs() > 0.01 * theirs[0].abs().max(1.0)
            {
                *years.entry(Day::at(r.t).year()).or_default() += 1;
                ratios.push(ours[0] / theirs[0]);
            }
            for ((found, a), b) in found.iter_mut().zip(ours).zip(theirs) {
                match (a.is_finite(), b.is_finite()) {
                    (true, true) => {
                        found[0] += 1;
                        found[1] += usize::from((a - b).abs() > 0.01 * b.abs().max(1.0));
                    }
                    (true, false) => found[2] += 1,
                    (false, true) => found[3] += 1,
                    _ => {}
                }
            }
        }
        for (name, [both, apart, here, there]) in ["own move", "volatility", "volume", "leader"].iter().zip(found) {
            println!(
                "{id} {name}: {both} known in both, {apart} further apart than 1%, {here} only here, {there} only in the table"
            );
        }
        ratios.sort_by(f32::total_cmp);
        let at = |share: f64| ratios[((ratios.len() - 1) as f64 * share) as usize];
        println!(
            "{id} own moves apart: {years:?}; ratio {:.3} to {:.3}, middle {:.3}",
            at(0.01),
            at(0.99),
            at(0.5)
        );
    }
    Ok(())
}
