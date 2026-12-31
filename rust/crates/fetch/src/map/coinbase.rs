//! Coinbase's one-minute bars, from its public interface, slowly.

use futures_util::{StreamExt, stream};
use lab_core::day::Day;
use net::Source;
use serde_json::{Value, json};

use super::{END, Grid, month_name, months};
use crate::{Fetch, Outside, all_done, js};

const MINUTE: i64 = 60_000;
/// Bars in one answer.
const MOST: i64 = 300;
const FROM: Day = Day::of(2021, 1, 1);

impl<O: Outside> Fetch<'_, O> {
    /// One file a month: `<market>/2021-01.bin` with open, high, low, close and coins traded.
    pub async fn map_coinbase(&self, markets: &[String]) -> Result<(), String> {
        let mut failed = Vec::new();
        for (from, to) in months(FROM, END) {
            for market in markets {
                let name = format!("{market}/{}", month_name(from));
                if !self.folder.wants(&format!("{name}.json")) {
                    continue;
                }
                match self.coinbase_month(market, from, to).await {
                    Ok(grid) => {
                        let slots = grid.rows.len();
                        let about = json!({ "rows": grid.filled(), "minutesWithoutABar": slots - grid.filled() });
                        if let Some(bytes) = grid.bytes() {
                            self.folder.write(&format!("{name}.bin"), &bytes)?;
                        }
                        self.write_json(&format!("{name}.json"), &about)?;
                        (self.say)(&format!("{name}: {about}"));
                    }
                    Err(why) => {
                        (self.say)(&format!("FAILED {name}: {why}"));
                        failed.push(format!("{name}: {why}"));
                    }
                }
            }
        }
        all_done("months", &failed)
    }

    async fn coinbase_month(&self, market: &str, from: Day, to: Day) -> Result<Grid<5>, String> {
        let mut grid = Grid::new(from, to, MINUTE);
        let starts = (from.start()..to.start()).step_by((MOST * MINUTE) as usize);
        let mut answers = stream::iter(starts)
            .map(async |start| {
                let last = (start + (MOST - 1) * MINUTE).min(to.start() - MINUTE);
                let (first, last) = (js::iso(start), js::iso(last));
                let query = [("granularity", "60"), ("start", &first[..]), ("end", &last)];
                self.json(market, Source::CoinbaseBars(market), &query).await
            })
            .buffered(4);
        while let Some(answer) = answers.next().await {
            for bar in answer?.as_array().ok_or("no list of bars")? {
                let (t, row) = candle(bar)?;
                // The server may add bars from before the start.
                if let Some(slot) = grid.at(t) {
                    *slot = row;
                }
            }
        }
        drop(answers);
        Ok(grid)
    }
}

/// `[time, low, high, open, close, coins]`, the newest first.
fn candle(bar: &Value) -> Result<(i64, [f32; 5]), String> {
    let field = |i: usize| bar.get(i).and_then(Value::as_f64).ok_or("a bar with missing fields");
    let row = [field(3)?, field(2)?, field(1)?, field(4)?, field(5)?].map(|x| x as f32);
    if row[1] < row[2] {
        return Err("a bar whose high is below its low".into());
    }
    Ok((field(0)? as i64 * 1000, row))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_columns_are_put_in_order() {
        let (t, row) = candle(&json!([1_609_477_140, 1.0, 4.0, 2.0, 3, 16.5])).unwrap();
        assert_eq!((t, row), (1_609_477_140_000, [2.0, 4.0, 1.0, 3.0, 16.5]));
        assert!(candle(&json!([1, 2, 3])).is_err());
        assert!(candle(&json!([1, 4, 1, 2, 2, 1])).is_err());
    }
}
