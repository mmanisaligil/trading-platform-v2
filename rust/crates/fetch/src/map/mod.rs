//! Downloads for the map (docs/MAP-DESIGN.md). They stop at the end of its years: nothing later is asked for, or it is
//! dropped before anything is written where a server only has one file for all years.
//!
//! Every folder below `data/map/` is a `Folder` of its own, so several downloads can run side by side. What the files mean
//! is described in `store`, which reads them. Beside a table lies a `.json` with the same name that says what was found in the
//! source: files, days without one, and rows that were dropped, and why.

mod archive;
mod coinbase;
mod figures;
mod funds;
mod tardis;

use lab_core::day::{DAY, Day};
use serde_json::{Value, json};

pub use archive::Table;

use crate::{Fetch, Outside, js};

/// The years of the map for crypto. The end is not included.
pub(crate) const START: Day = Day::of(2020, 1, 1);
pub(crate) const END: Day = Day::of(2024, 1, 1);

/// One row of N numbers for each moment of a regular grid. Not a number = not in the source.
pub(crate) struct Grid<const N: usize> {
    start: i64,
    step: i64,
    rows: Vec<[f32; N]>,
}

impl<const N: usize> Grid<N> {
    pub fn new(from: Day, to: Day, step: i64) -> Self {
        let slots = (to.start() - from.start()) / step;
        Self {
            start: from.start(),
            step,
            rows: vec![[f32::NAN; N]; slots as usize],
        }
    }

    /// The row of this moment. None outside the grid and between two of its moments.
    pub fn at(&mut self, t: i64) -> Option<&mut [f32; N]> {
        let after = t.checked_sub(self.start).filter(|&a| a >= 0 && a % self.step == 0)?;
        self.rows.get_mut((after / self.step) as usize)
    }

    fn day(&self) -> usize {
        (DAY / self.step) as usize
    }

    /// Does each day have at least one row?
    pub fn days(&self) -> impl Iterator<Item = (Day, bool)> {
        let first = Day::at(self.start);
        let there = self.rows.chunks(self.day()).map(|day| day.iter().any(is_there));
        (0..).zip(there).map(move |(i, there)| (first.plus(i), there))
    }

    pub fn filled(&self) -> usize {
        self.rows.iter().filter(|row| is_there(row)).count()
    }

    /// Whole days, from the first to the last one with a row. None without any row.
    pub fn bytes(&self) -> Option<Vec<u8>> {
        let day = self.day();
        let first = self.rows.iter().position(is_there)? / day;
        let last = self.rows.iter().rposition(is_there)? / day;
        let rows = &self.rows[first * day..self.rows.len().min((last + 1) * day)];
        let mut bytes = header(b"MAPGRID1", self.start + first as i64 * DAY, self.step, N);
        bytes.extend(rows.as_flattened().iter().flat_map(|x| x.to_le_bytes()));
        Some(bytes)
    }
}

fn is_there<const N: usize>(row: &[f32; N]) -> bool {
    row.iter().any(|x| !x.is_nan())
}

/// Kind, first moment, step, numbers in a row, nothing.
fn header(kind: &[u8; 8], start: i64, step: i64, columns: usize) -> Vec<u8> {
    let mut bytes = kind.to_vec();
    bytes.extend(start.to_le_bytes());
    bytes.extend(step.to_le_bytes());
    bytes.extend((columns as u64).to_le_bytes());
    bytes
}

/// What was dropped while reading, and why.
#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct Dropped {
    /// The same row again.
    pub twice: usize,
    /// Another row for the same moment. The first one stays.
    pub contradicting: usize,
    /// Not at a moment of the grid, or outside the days asked for.
    pub off: usize,
}

impl Dropped {
    pub fn add(&mut self, other: &Self) {
        self.twice += other.twice;
        self.contradicting += other.contradicting;
        self.off += other.off;
    }

    pub fn json(&self) -> Value {
        json!({ "twice": self.twice, "contradicting": self.contradicting, "offTheGrid": self.off })
    }
}

/// Unpacking and reading take seconds. On a thread of their own they don't stop the other downloads.
pub(crate) async fn aside<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    let done = tokio::task::spawn_blocking(work).await;
    done.map_err(|_| "reading a file stopped the program")?
}

pub(crate) fn text(bytes: &[u8]) -> Result<&str, String> {
    std::str::from_utf8(bytes).map_err(|_| "a line that isn't text".into())
}

/// A field of a table. Nothing between two commas is not a number, never zero.
pub(crate) fn number(field: Option<&str>) -> f64 {
    field.and_then(|f| f.trim().parse().ok()).unwrap_or(f64::NAN)
}

/// `2023-01-05 00:04:04`, always UTC in Binance's archive.
pub(crate) fn moment(text: &str) -> Result<i64, String> {
    let (day, clock) = text
        .trim()
        .split_once(' ')
        .ok_or_else(|| format!("not a time: {text}"))?;
    js::time(&format!("{day}T{clock}Z"))
}

/// Months from `from` up to but not including `to`: first day, and the first day after it.
pub(crate) fn months(from: Day, to: Day) -> Vec<(Day, Day)> {
    let mut all = Vec::new();
    let mut first = from.month();
    while first < to {
        let next = first.plus(31).month();
        all.push((first, next));
        first = next;
    }
    all
}

/// `2022-06` out of a day.
pub(crate) fn month_name(day: Day) -> String {
    day.to_string()[..7].to_owned()
}

impl<O: Outside> Fetch<'_, O> {
    pub(crate) fn write_json(&self, name: &str, value: &Value) -> Result<(), String> {
        self.folder.write(name, js::json(value).as_bytes())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_grid_keeps_whole_days_with_rows() {
        let first = Day::of(2022, 2, 27);
        let hour = DAY / 24;
        let mut grid = Grid::<2>::new(first, first.plus(5), hour);
        assert!(grid.bytes().is_none());
        *grid.at(first.plus(1).start() + hour).unwrap() = [1.0, f32::NAN];
        *grid.at(first.plus(3).start()).unwrap() = [2.0, 3.0];
        assert!(grid.at(first.start() - hour).is_none() && grid.at(first.plus(5).start()).is_none());
        assert!(grid.at(first.start() + 1).is_none());
        let there: Vec<bool> = grid.days().map(|(_, there)| there).collect();
        assert_eq!(there, [false, true, false, true, false]);
        assert_eq!(grid.filled(), 2);
        let bytes = grid.bytes().unwrap();
        assert_eq!(bytes.len(), 32 + 3 * 24 * 2 * 4);
        assert_eq!(bytes[..8], *b"MAPGRID1");
        assert_eq!(bytes[8..16], first.plus(1).start().to_le_bytes());
        assert_eq!(bytes[32 + 8..32 + 12], 1f32.to_le_bytes());
    }

    #[test]
    fn small_things() {
        assert!(number(Some("")).is_nan() && number(None).is_nan());
        assert_eq!(number(Some("1.50")), 1.5);
        assert_eq!(moment("1970-01-02 00:00:01"), Ok(DAY + 1000));
        assert!(moment("1970-01-02").is_err());
        let all = months(Day::of(2023, 11, 1), Day::of(2024, 1, 1));
        assert_eq!(all.len(), 2);
        assert_eq!(all[1], (Day::of(2023, 12, 1), Day::of(2024, 1, 1)));
        assert_eq!(month_name(all[0].0), "2023-11");
    }
}
