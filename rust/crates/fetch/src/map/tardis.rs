//! What Tardis gives away: the first day of each month, without a key. Forced sales of all contracts, and the best five
//! prices of the book, change by change.

use std::fmt::Write;

use futures_util::{StreamExt, stream};
use lab_core::day::{DAY, Day};
use net::Source;
use serde_json::json;

use super::{END, START, aside, header, months, number, text};
use crate::{Fetch, Outside, all_done, zip::lines_in_gzip};

/// Rows of the book are this far apart, in milliseconds.
const STEP: i64 = 100;
/// The files have up to 100 MB each.
const AT_ONCE: usize = 3;
/// After a silence this long (in microseconds) nobody knows what was added and what was taken away.
const SILENCE: i64 = 5_000_000;

/// Prices and sizes of five asks, five bids; flows; updates; delay.
const COLUMNS: usize = 30;

fn path(kind: &str, day: Day, what: &str) -> String {
    format!("{kind}/{}/{what}", day.to_string().replace('-', "/"))
}

/// The first day of each month in the years of the map.
pub(crate) fn free_days() -> Vec<Day> {
    months(START, END).into_iter().map(|m| m.0).collect()
}

impl<O: Outside> Fetch<'_, O> {
    /// Every forced sale that Binance reported on the free days: `<day>.csv`.
    pub async fn map_liquidations(&self) -> Result<(), String> {
        let mut failed = Vec::new();
        for day in free_days() {
            let name = format!("{day}.csv");
            if !self.folder.wants(&name) {
                continue;
            }
            match self.liquidations(day).await {
                Ok(Some((table, count))) => {
                    self.folder.write(&name, table.as_bytes())?;
                    (self.say)(&format!("{day}: {count} forced sales"));
                }
                Ok(None) => (self.say)(&format!("{day}: no file")),
                Err(why) => failed.push(format!("{day}: {why}")),
            }
        }
        all_done("days", &failed)
    }

    async fn liquidations(&self, day: Day) -> Result<Option<(String, usize)>, String> {
        let name = path("liquidations", day, "PERPETUALS");
        let Some(gzip) = self.file("the forced sales", Source::Tardis(&name), &[]).await? else {
            return Ok(None);
        };
        aside(move || liquidations(&gzip)).await.map(Some)
    }

    /// The book of these contracts on their free days: `<day>/<contract>.bin`.
    pub async fn map_books(&self, days: &[(Day, Vec<String>)]) -> Result<(), String> {
        let all = days
            .iter()
            .flat_map(|(day, contracts)| contracts.iter().map(move |c| (*day, c)));
        let todo: Vec<(Day, &String)> = all
            .filter(|(day, c)| self.folder.wants(&format!("{day}/{c}.json")))
            .collect();
        (self.say)(&format!("{} books to fetch", todo.len()));
        let one = async |(day, contract): (Day, &String)| -> Result<String, String> {
            let name = path("book_snapshot_5", day, contract);
            let file = format!("{day}/{contract}");
            let Some(gzip) = self.file(contract, Source::Tardis(&name), &[]).await? else {
                self.write_json(&format!("{file}.json"), &json!({ "rows": 0, "missing": true }))?;
                return Ok(format!("{file}: no file"));
            };
            let book = aside(move || book(&gzip, day)).await?;
            let about = json!({
                "rows": book.rows.len(),
                "updates": book.updates,
                "silences": book.silences,
                "longestSilenceMs": book.longest / 1000,
                "outOfOrder": book.disorder,
            });
            let mut bytes = header(b"MAPROWS1", day.start(), STEP, COLUMNS);
            for (slot, row) in &book.rows {
                bytes.extend(slot.to_le_bytes());
                bytes.extend(row.iter().flat_map(|x| x.to_le_bytes()));
            }
            self.folder.write(&format!("{file}.bin"), &bytes)?;
            self.write_json(&format!("{file}.json"), &about)?;
            Ok(format!("{file}: {about}"))
        };
        let mut results = stream::iter(todo)
            .map(async |job| one(job).await.map_err(|why| format!("{} {}: {why}", job.0, job.1)))
            .buffer_unordered(AT_ONCE);
        let mut failed = Vec::new();
        while let Some(result) = results.next().await {
            match result {
                Ok(line) => (self.say)(&line),
                Err(why) => {
                    (self.say)(&format!("FAILED {why}"));
                    failed.push(why);
                }
            }
        }
        failed.sort();
        all_done("books", &failed)
    }
}

/// `exchange, symbol, timestamp, local_timestamp, id, side, price, amount`, times in microseconds. The first and the id, which
/// is always empty, stay away.
fn liquidations(gzip: &[u8]) -> Result<(String, usize), String> {
    let mut table = String::from("contract,time_us,arrived_us,side,price,coins\n");
    let mut count = 0;
    let mut top = true;
    lines_in_gzip(gzip, |line| {
        let fields: Vec<&str> = text(line)?.split(',').collect();
        if std::mem::take(&mut top) {
            let wanted = [
                "exchange",
                "symbol",
                "timestamp",
                "local_timestamp",
                "id",
                "side",
                "price",
                "amount",
            ];
            return if fields == wanted {
                Ok(())
            } else {
                Err("other columns than expected".into())
            };
        }
        let &[_, contract, time, arrived, _, side, price, coins] = &fields[..] else {
            return Err("a forced sale with missing fields".into());
        };
        if !["buy", "sell"].contains(&side) {
            return Err("a forced sale without a side".into());
        }
        count += 1;
        writeln!(table, "{contract},{time},{arrived},{side},{price},{coins}").map_err(|e| e.to_string())
    })?;
    Ok((table, count))
}

/// Price and size. Not a number where the book has fewer than five prices.
type Level = (f64, f64);

struct Book {
    rows: Vec<(u32, [f32; COLUMNS])>,
    updates: usize,
    silences: usize,
    /// Microseconds.
    longest: i64,
    disorder: usize,
}

/// `exchange, symbol, timestamp, local_timestamp`, then for each of five levels ask price and size, bid price and size. A line
/// for each change. What was added and taken away is summed over every change before the rows are thinned out.
fn book(gzip: &[u8], day: Day) -> Result<Book, String> {
    let mut book = Book {
        rows: Vec::new(),
        updates: 0,
        silences: 0,
        longest: 0,
        disorder: 0,
    };
    let mut before: Option<(i64, [Level; 5], [Level; 5])> = None;
    let mut top = true;
    let first = day.start() * 1000;
    lines_in_gzip(gzip, |line| {
        let mut fields = text(line)?.split(',');
        if std::mem::take(&mut top) {
            let wanted = [
                "exchange",
                "symbol",
                "timestamp",
                "local_timestamp",
                "asks[0].price",
                "asks[0].amount",
            ];
            let good = wanted.iter().all(|name| fields.next() == Some(name)) && fields.next() == Some("bids[0].price");
            return if good {
                Ok(())
            } else {
                Err("other columns than expected".into())
            };
        }
        let mut whole = |skip: usize| -> Option<i64> { fields.nth(skip)?.parse().ok() };
        let (Some(time), Some(arrived)) = (whole(2), whole(0)) else {
            return Err("a line without a time".into());
        };
        let (mut asks, mut bids) = ([(f64::NAN, f64::NAN); 5], [(f64::NAN, f64::NAN); 5]);
        for level in 0..5 {
            asks[level] = (number(fields.next()), number(fields.next()));
            bids[level] = (number(fields.next()), number(fields.next()));
        }
        let wait = before.as_ref().map(|b| arrived - b.0);
        book.longest = book.longest.max(wait.unwrap_or(0));
        let silent = wait.is_some_and(|w| w > SILENCE);
        book.silences += usize::from(silent);
        book.updates += 1;
        // The files are in order of arrival. A change that the exchange stamped earlier counts where the last one did.
        let slot = (time - first).clamp(0, DAY * 1000 - 1) / (STEP * 1000);
        let mut slot = slot as u32;
        if let Some(last) = book.rows.last().filter(|l| l.0 > slot) {
            book.disorder += 1;
            slot = last.0;
        }
        if book.rows.last().is_none_or(|l| l.0 != slot) {
            let mut row = [0.0; COLUMNS];
            row[29] = f32::NEG_INFINITY;
            book.rows.push((slot, row));
        }
        let row = &mut book.rows.last_mut().expect("just added").1;
        for level in 0..5 {
            row[level] = asks[level].0 as f32;
            row[5 + level] = asks[level].1 as f32;
            row[10 + level] = bids[level].0 as f32;
            row[15 + level] = bids[level].1 as f32;
        }
        let flows = match &before {
            Some((_, old_asks, old_bids)) if !silent => {
                let (bid, ask) = (at_the_best(old_bids, &bids, -1.0), at_the_best(old_asks, &asks, 1.0));
                let (bid5, ask5) = (within_five(old_bids, &bids, -1.0), within_five(old_asks, &asks, 1.0));
                [bid.0, bid.1, ask.0, ask.1, bid5.0, bid5.1, ask5.0, ask5.1]
            }
            Some(_) => [f64::NAN; 8],
            None => [0.0; 8],
        };
        for (sum, flow) in row[20..28].iter_mut().zip(flows) {
            *sum += flow as f32;
        }
        row[28] += 1.0;
        row[29] = row[29].max(((arrived - first) as f64 / 1000.0 - (f64::from(slot) + 1.0) * STEP as f64) as f32);
        before = Some((arrived, asks, bids));
        Ok(())
    })?;
    if book.rows.is_empty() {
        return Err("an empty book".into());
    }
    Ok(book)
}

/// Coins added and coins taken away at the best price, after Cont, Kukanov and Stoikov. A better best price counts as added
/// with its whole size, a worse one as the old size taken away. `side` is 1 for asks and -1 for bids.
fn at_the_best(old: &[Level; 5], new: &[Level; 5], side: f64) -> (f64, f64) {
    let (old, new) = (old[0], new[0]);
    match (old.0.is_nan(), new.0.is_nan()) {
        (true, true) => (0.0, 0.0),
        (true, false) => (new.1, 0.0),
        (false, true) => (0.0, old.1),
        _ if new.0 == old.0 => ((new.1 - old.1).max(0.0), (old.1 - new.1).max(0.0)),
        _ if side * new.0 < side * old.0 => (new.1, 0.0),
        _ => (0.0, old.1),
    }
}

/// Coins added and taken away at all prices that both snapshots can show. A price that slides into the five because a better
/// one went away was there before, so it is neither.
fn within_five(old: &[Level; 5], new: &[Level; 5], side: f64) -> (f64, f64) {
    let far = |levels: &[Level; 5]| {
        if levels[4].0.is_nan() {
            f64::INFINITY
        } else {
            side * levels[4].0
        }
    };
    let edge = far(old).min(far(new));
    let seen = |level: &&Level| side * level.0 <= edge; // false for a missing one
    let size = |levels: &[Level; 5], price: f64| levels.iter().find(|l| l.0 == price).map_or(0.0, |l| l.1);
    let (mut added, mut taken) = (0.0, 0.0);
    for level in new.iter().filter(seen) {
        let change = level.1 - size(old, level.0);
        added += change.max(0.0);
        taken += (-change).max(0.0);
    }
    for level in old.iter().filter(seen) {
        if !new.iter().any(|l| l.0 == level.0) {
            taken += level.1;
        }
    }
    (added, taken)
}

#[cfg(test)]
mod tests {
    use super::*;

    const NONE: Level = (f64::NAN, f64::NAN);

    #[test]
    fn a_price_that_slides_into_view_was_not_added() {
        let old = [(100.0, 1.0), (101.0, 2.0), (102.0, 3.0), (103.0, 4.0), (104.0, 5.0)];
        // The best ask was bought, so 105 comes into view. 0.5 more at 102.
        let new = [(101.0, 2.0), (102.0, 3.5), (103.0, 4.0), (104.0, 5.0), (105.0, 9.0)];
        assert_eq!(within_five(&old, &new, 1.0), (0.5, 1.0));
        assert_eq!(at_the_best(&old, &new, 1.0), (0.0, 1.0));
        // Back again: 105 falls out of view, 100 is new.
        assert_eq!(within_five(&new, &old, 1.0), (1.0, 0.5));
        assert_eq!(at_the_best(&new, &old, 1.0), (1.0, 0.0));
        // Bids go down from the best one.
        let bids = |best: f64, size: f64| [(best, size), (90.0, 1.0), (89.0, 1.0), (88.0, 1.0), (87.0, 1.0)];
        assert_eq!(at_the_best(&bids(95.0, 2.0), &bids(96.0, 3.0), -1.0), (3.0, 0.0));
        assert_eq!(within_five(&bids(95.0, 2.0), &bids(96.0, 3.0), -1.0), (3.0, 2.0));
        assert_eq!(at_the_best(&bids(95.0, 2.0), &bids(95.0, 3.0), -1.0), (1.0, 0.0));
        // A book with fewer than five prices is seen whole.
        let thin = [(100.0, 1.0), NONE, NONE, NONE, NONE];
        assert_eq!(within_five(&thin, &old, 1.0), (14.0, 0.0));
        assert_eq!(within_five(&thin, &[NONE; 5], 1.0), (0.0, 1.0));
        assert_eq!(at_the_best(&[NONE; 5], &thin, 1.0), (1.0, 0.0));
    }

    fn table(day: Day, lines: &[(i64, i64, f64)]) -> String {
        let mut table = String::from("exchange,symbol,timestamp,local_timestamp");
        for i in 0..5 {
            write!(
                table,
                ",asks[{i}].price,asks[{i}].amount,bids[{i}].price,bids[{i}].amount"
            )
            .unwrap();
        }
        for (time, arrived, size) in lines {
            let at = |us: i64| day.start() * 1000 + us;
            write!(
                table,
                "\nbinance-futures,A,{},{},101,{size},100,2",
                at(*time),
                at(*arrived)
            )
            .unwrap();
            for i in 1..5 {
                write!(table, ",{},1,{},1", 101 + i, 100 - i).unwrap();
            }
        }
        table
    }

    #[test]
    fn changes_are_summed_before_the_rows_are_thinned() {
        let day = Day::of(2022, 6, 1);
        let lines = [
            (10_000, 15_000, 5.0),
            (20_000, 25_000, 8.0),
            (99_000, 130_000, 2.0),
            (250_000, 260_000, 3.0),
            (199_000, 261_000, 4.0),      // stamped earlier, arrived later
            (9_000_000, 9_001_000, 10.0), // after a silence
            (9_010_000, 9_011_000, 9.0),
            (9_100_000, 9_101_000, 9.5),
        ];
        let book = book(table(day, &lines).as_bytes(), day).unwrap();
        assert_eq!(
            (book.updates, book.silences, book.disorder, book.longest),
            (8, 1, 1, 8_740_000)
        );
        assert_eq!(book.rows.iter().map(|r| r.0).collect::<Vec<_>>(), [0, 2, 90, 91]);
        let row = book.rows[0].1;
        assert_eq!((row[0], row[5], row[10], row[15]), (101.0, 2.0, 100.0, 2.0));
        assert_eq!(row[20..28], [0.0, 0.0, 3.0, 6.0, 0.0, 0.0, 3.0, 6.0]);
        assert_eq!((row[28], row[29]), (3.0, 30.0)); // 130 ms after the start is 30 ms after the end of the row
        assert_eq!(book.rows[1].1[22..24], [2.0, 0.0]);
        assert!(book.rows[2].1[22].is_nan());
        assert_eq!(book.rows[3].1[22..24], [0.5, 0.0]);
        assert!(super::book(b"a,b\n1,2", day).is_err());
    }

    #[test]
    fn forced_sales() {
        let table =
            "exchange,symbol,timestamp,local_timestamp,id,side,price,amount\nbinance-futures,A,1,2,,sell,2.9,3\n";
        let (made, count) = liquidations(table.as_bytes()).unwrap();
        assert_eq!(made, "contract,time_us,arrived_us,side,price,coins\nA,1,2,sell,2.9,3\n");
        assert_eq!(count, 1);
        assert!(liquidations(table.replace("sell", "unknown").as_bytes()).is_err());
        assert!(liquidations(table.replace("amount", "size").as_bytes()).is_err());
        assert_eq!(free_days().len(), 48);
    }
}
