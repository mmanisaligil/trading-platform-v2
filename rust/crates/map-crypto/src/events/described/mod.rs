//! What is only described and never gets a p-value: C's candles and the estimate of forced sales, E with real liquidations and real
//! hedges, G's three old rules. Every text holds results, so nothing of this is run before the register is frozen.
//!
//! The tables are numbers first ([`Sheet`]), so that the tests can look at them.

mod carried;
mod moved;

use std::{collections::BTreeMap, fmt::Write, sync::Arc};

use lab_core::day::Day;
use map_core::Description;

use super::market::Source;

/// A table with a name for each row and each column.
pub struct Sheet {
    pub title: String,
    pub columns: Vec<&'static str>,
    pub rows: Vec<(String, Vec<f64>)>,
}

impl Sheet {
    fn new(title: impl Into<String>, columns: &[&'static str]) -> Self {
        Self {
            title: title.into(),
            columns: columns.to_vec(),
            rows: Vec::new(),
        }
    }

    fn push(&mut self, name: impl Into<String>, numbers: Vec<f64>) {
        assert_eq!(numbers.len(), self.columns.len(), "a number for every column");
        self.rows.push((name.into(), numbers));
    }

    /// The number in a row and a column.
    pub fn get(&self, row: &str, column: &str) -> f64 {
        let column = self.columns.iter().position(|c| *c == column).expect("a column");
        self.rows.iter().find(|r| r.0 == row).expect("a row").1[column]
    }

    fn write(&self, to: &mut String) {
        let _ = writeln!(to, "**{}**\n\n| | {} |", self.title, self.columns.join(" | "));
        let _ = writeln!(to, "|---|{}", "---:|".repeat(self.columns.len()));
        for (name, numbers) in &self.rows {
            let one = |x: &f64| match x {
                x if x.is_nan() => "–".into(),
                x if x.fract() == 0.0 => format!("{x}"),
                x => format!("{x:.2}"),
            };
            let numbers: Vec<String> = numbers.iter().map(one).collect();
            let _ = writeln!(to, "| {name} | {} |", numbers.join(" | "));
        }
        to.push('\n');
    }
}

/// Events, their days, and the average with its error. A day counts once: its events are averaged first, and the error comes from the
/// scatter of the days.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Sum {
    events: f64,
    days: f64,
    mean: f64,
    error: f64,
}

fn sum(results: impl IntoIterator<Item = (i64, f64)>) -> Sum {
    let mut days: BTreeMap<Day, (f64, f64)> = BTreeMap::new();
    for (t, x) in results {
        let day = days.entry(Day::at(t)).or_default();
        *day = (day.0 + x, day.1 + 1.0);
    }
    let means: Vec<f64> = days.values().map(|(sum, n)| sum / n).collect();
    let n = means.len() as f64;
    let mean = means.iter().sum::<f64>() / n;
    let scatter = means.iter().map(|x| (x - mean).powi(2)).sum::<f64>() / (n - 1.0);
    Sum {
        events: days.values().map(|d| d.1).sum(),
        days: n,
        mean,
        error: if n > 1.0 { (scatter / n).sqrt() } else { f64::NAN },
    }
}

type Tell = fn(&Arc<dyn Source>) -> Result<Vec<Sheet>, String>;

/// One entry: what it says before its tables, and how they are made.
pub struct Told {
    id: &'static str,
    words: &'static str,
    tell: Tell,
    source: Arc<dyn Source>,
}

impl Told {
    pub fn sheets(&self) -> Result<Vec<Sheet>, String> {
        (self.tell)(&self.source)
    }
}

impl Description for Told {
    fn id(&self) -> &str {
        self.id
    }

    fn text(&self) -> Result<String, String> {
        let mut text = format!("{}\n\n", self.words);
        self.sheets()?.iter().for_each(|sheet| sheet.write(&mut text));
        text.push_str("Averages are in bp over days, ± one standard error from the scatter of the days. No p-value: this is a description.\n");
        Ok(text)
    }
}

pub fn told(source: &Arc<dyn Source>) -> Vec<Told> {
    let all: [(&'static str, &'static str, Tell); 7] = [
        ("C-candles", moved::CANDLES, moved::candles),
        ("C-forced-sales", moved::FORCED_SALES, moved::forced_sales),
        ("E05-liquidations", moved::LIQUIDATIONS, moved::liquidations),
        ("E-hedged", moved::HEDGED, moved::hedged),
        ("G-waves", carried::WAVES, carried::waves),
        ("G-gaps", carried::GAPS, carried::gaps),
        ("G-fading", carried::FADING, carried::fading),
    ];
    let one = |(id, words, tell)| Told {
        id,
        words,
        tell,
        source: source.clone(),
    };
    all.into_iter().map(one).collect()
}
