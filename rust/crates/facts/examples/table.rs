//! Writes the generated parts of docs/research/map/TABLE.md (columns and their coverage) and KINDS.md (which facts say the same),
//! and the list of the columns with full years in `src/full_years.rs`.
//! It looks at the facts alone, never at a later price. About three minutes:
//!
//! ```text
//! cargo run --locked -j 3 -p facts --example table
//! ```

use std::{collections::BTreeSet, fmt::Write, fs, path::Path, time::Instant};

use facts::{
    Table,
    columns::{About, Fact, Known},
    full_years::Rows,
    kinds::{Kinds, Sample, kinds},
};
use lab_core::day::Day;
use store::{Data, map::MapTable};

/// Facts that go together this strongly on average, in either direction, are one kind of information.
const ONE_KIND: f32 = 0.5;
/// Every seventh hour goes through all hours of the day within a week.
const STEP: usize = 7;

fn main() -> Result<(), String> {
    let begun = Instant::now();
    let here = Path::new(env!("CARGO_MANIFEST_DIR"));
    let table = Table::load(here)?;
    let busy: Vec<(usize, usize)> = (0..table.hours.len())
        .flat_map(|h| (0..table.coins.len()).map(move |c| (h, c)))
        .filter(|&(h, c)| table.busy(c, h))
        .collect();
    let ever = busy.iter().map(|b| b.1).collect::<BTreeSet<_>>().len();
    println!(
        "{} coins, {ever} of them busy at some time, {} rows of busy coins, read in {:.1?}",
        table.coins.len(),
        busy.len(),
        begun.elapsed()
    );
    let docs = here.join("../../../docs/research/map");
    let map = Data::find(here)?.open_map();
    let [held, deep] = [MapTable::OpenInterest, MapTable::Depth].map(|t| map.contracts(t).map(|c| c.len()));
    let of_coinbase = |day: &Day| matches!(map.coinbase_minutes("BTC-USD", *day), Ok(Some(_)));
    let there = format!(
        "{} coins, {ever} of them busy at some time. Files below `data/map` when this was written: open interest of {} contracts, depth \
         of {}, {} months of Coinbase.\n\n",
        table.coins.len(),
        held?,
        deep?,
        map.free_days().iter().filter(|d| of_coinbase(d)).count()
    );
    let (list, full) = columns(&table, &busy);
    put(&docs.join("TABLE.md"), "columns", &(there + &list))?;
    put_list(&here.join("src/full_years.rs"), &full)?;
    println!("columns written in {:.1?}", begun.elapsed());
    let sample = Sample::of(&table, STEP);
    println!("sampled in {:.1?}", begun.elapsed());
    let end = table.hours.len();
    let [whole, early, late] = [0..end, 0..end / 2, end / 2..end].map(|hours| kinds(&sample, hours, ONE_KIND));
    put(&docs.join("KINDS.md"), "kinds", &groups(&whole, &early, &late, &full))?;
    println!("written in {:.1?}", begun.elapsed());
    Ok(())
}

/// Replaces what stands between the two marks of a page.
fn put(page: &Path, mark: &str, text: &str) -> Result<(), String> {
    let say = |e: std::io::Error| format!("{}: {e}", page.display());
    let old = fs::read_to_string(page).map_err(say)?;
    let (from, to) = (
        format!("<!-- {mark}: written by facts/examples/table.rs -->\n"),
        format!("<!-- end of {mark} -->"),
    );
    let missing = || format!("{} has no marks for {mark}", page.display());
    let (before, rest) = old.split_once(&from).ok_or_else(missing)?;
    let (_, after) = rest.split_once(&to).ok_or_else(missing)?;
    fs::write(page, format!("{before}{from}\n{text}\n{to}{after}")).map_err(say)
}

/// Replaces the names in `FULL_YEARS`.
fn put_list(file: &Path, names: &[String]) -> Result<(), String> {
    let say = |e: std::io::Error| format!("{}: {e}", file.display());
    let old = fs::read_to_string(file).map_err(say)?;
    let from = "pub const FULL_YEARS: &[&str] = &[\n";
    let (before, _) = old
        .split_once(from)
        .ok_or_else(|| format!("{} has no list", file.display()))?;
    let lines: String = names.iter().map(|name| format!("    \"{name}\",\n")).collect();
    fs::write(file, format!("{before}{from}{lines}];\n")).map_err(say)
}

fn known(fact: &Fact) -> &'static str {
    match fact.known {
        Known::Close => "close",
        Known::Snapshot => "snapshot",
        Known::Settlement => "settlement",
        Known::Clock => "clock",
    }
}

/// The page's list, and the names of the columns with full years.
fn columns(table: &Table, busy: &[(usize, usize)]) -> (String, Vec<String>) {
    let mut text = String::from(
        "| Column | Meaning | From | Known | Full years | 95% from | 2020 | 2021 | 2022 | 2023 |\n\
         |---|---|---|---|---|---|---:|---:|---:|---:|\n",
    );
    let counting = Rows::of(table);
    let mut full = Vec::new();
    let mut together = vec![0.0_f32; table.hours.len() * table.coins.len()];
    let months: Vec<usize> = (table.hours.iter())
        .map(|&t| {
            let (year, month, _) = Day::at(t).parts();
            (year as usize - 2020) * 12 + month as usize - 1
        })
        .collect();
    let leaders: Vec<bool> = table.coins.iter().map(|c| c == "BTCUSDT" || c == "ETHUSDT").collect();
    for fact in table.facts() {
        let values = table.compute(&fact.name).expect("its own fact");
        let everyone = !fact.source.contains("coinbase");
        let mut count = [[0_usize; 2]; 48]; // missing and all, by month
        for &(h, c) in busy.iter().filter(|b| everyone || leaders[b.1]) {
            let of = &mut count[months[h]];
            of[0] += usize::from(values[table.at(c, h)].is_nan());
            of[1] += 1;
        }
        let missing = |months: std::ops::Range<usize>| {
            let sum = |k: usize| count[months.clone()].iter().map(|m| m[k]).sum::<usize>() as f64;
            sum(0) / sum(1)
        };
        let first = (0..48).find(|&m| missing(m..48) <= 0.05);
        let first = first.map_or_else(
            || "never".to_owned(),
            |m| format!("{}-{:02}", 2020 + m / 12, m % 12 + 1),
        );
        let share = [0, 12, 24, 36].map(|m| format!("{:.1}%", 100.0 * missing(m..m + 12)));
        let market = if fact.about() == About::Market { " Market." } else { "" };
        let years = if counting.full(&values) {
            full.push(fact.name.clone());
            for (sum, x) in together.iter_mut().zip(&values) {
                *sum += x * 0.0; // stays 0 while every value is known
            }
            "yes"
        } else {
            "no"
        };
        let least = 100.0 * counting.known(&values).into_iter().fold(1.0, f64::min);
        let (name, meaning, source, known) = (&fact.name, &fact.meaning, fact.source, known(fact));
        writeln!(
            text,
            "| `{name}` | {meaning}.{market} | {source} | {known} | {years}, {least:.0}% | {first} | {} |",
            share.join(" | ")
        )
        .unwrap();
    }
    let mut count = [[0_usize; 2]; 4];
    for &(h, c) in busy.iter().filter(|b| !leaders[b.1]) {
        let of = &mut count[months[h] / 12];
        of[0] += usize::from(!together[table.at(c, h)].is_nan());
        of[1] += 1;
    }
    let share = count.map(|[known, all]| format!("{:.0}%", 100.0 * known as f64 / all as f64));
    let of_leaders = busy.iter().filter(|b| leaders[b.1]);
    let of_leaders = of_leaders.filter(|&&(h, c)| !together[table.at(c, h)].is_nan()).count();
    let begin = format!(
        "**{} of {} columns have full years.** All of them at once are known in {} of the busy rows of 2020 to 2023, Bitcoin and Ether \
         left out, and in {of_leaders} rows of Bitcoin and Ether.\n\n",
        full.len(),
        table.facts().len(),
        share.join(", ")
    );
    (begin + &text, full)
}

fn groups(whole: &Kinds, early: &Kinds, late: &Kinds, full: &[String]) -> String {
    let n = whole.names.len();
    let at = |k: &Kinds, a: usize, b: usize| k.together[a * n + b];
    let name = |i: usize| {
        let mark = if full.contains(&whole.names[i]) { "" } else { "°" };
        format!("`{}`{mark}", whole.names[i])
    };
    let mut text = format!(
        "{n} facts, {} rows of busy coins: every {STEP}th hour of 2020 to 2023. **{} kinds,** {} of them a single fact.\n\n",
        whole.rows,
        whole.groups.len(),
        whole.groups.iter().filter(|g| g.len() == 1).count(),
    );
    let mut far = 0;
    let mut pairs = 0;
    for a in 0..n {
        for b in a + 1..n {
            let apart = (at(early, a, b) - at(late, a, b)).abs();
            pairs += usize::from(!apart.is_nan());
            far += usize::from(apart > 0.2);
        }
    }
    writeln!(
        text,
        "Of {pairs} pairs known in both halves of the years, {far} ({:.1}%) go together by more than 0.2 differently in 2022 and 2023 \
         than in 2020 and 2021.\n",
        100.0 * far as f64 / pairs as f64
    )
    .unwrap();
    text.push_str("| Kind | Its facts, the most typical first | Within | Nearest other kind |\n|---:|---|---:|---|\n");
    let mean = |a: &[usize], b: &[usize]| {
        let all = a
            .iter()
            .flat_map(|&x| b.iter().map(move |&y| (x, y)))
            .filter(|(x, y)| x != y);
        let known: Vec<f32> = all
            .map(|(x, y)| at(whole, x, y).abs())
            .filter(|r| !r.is_nan())
            .collect();
        known.iter().sum::<f32>() / known.len().max(1) as f32
    };
    for (k, group) in whole.groups.iter().enumerate() {
        let mut facts = group.clone();
        facts.sort_by(|&a, &b| mean(&[b], group).total_cmp(&mean(&[a], group)));
        let first = facts[0];
        let words: Vec<String> = facts
            .iter()
            .map(|&i| {
                let against = i != first && at(whole, i, first) < 0.0;
                format!("{}{}", if against { "−" } else { "" }, name(i))
            })
            .collect();
        let others = whole.groups.iter().enumerate().filter(|(j, _)| *j != k);
        let near = others
            .map(|(j, g)| (mean(group, g), j))
            .max_by(|a, b| a.0.total_cmp(&b.0));
        let near = near.map_or_else(String::new, |(r, j)| format!("{} ({r:.2})", j + 1));
        let within = if group.len() > 1 {
            format!("{:.2}", mean(group, group))
        } else {
            "alone".to_owned()
        };
        writeln!(text, "| {} | {} | {within} | {near} |", k + 1, words.join(", ")).unwrap();
    }
    text
}
