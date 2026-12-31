//! What is only described and never gets a p-value: the table of the user's review (B), the trades of study I after costs and
//! with waiting orders, and what is lost without one kind of information (Z).

use std::{collections::BTreeMap, fmt::Write, sync::Arc};

use facts::Table;
use lab_core::day::{DAY, Day, HOUR};
use map_core::{Description, Learner, Row, Rows, Study, Work, compare_fully, model::Model};
use outcomes::{Bars, Outcome, Plan, Side, outcome};

use super::{
    ask::{Span, ask},
    market::{self, Shelf},
    register,
    rows::{Compared, columns, folds},
    trades::{Told, Trades},
};

/// Id, study, words, whom it is about.
pub const ENTRIES: [(&str, &str, &str, &str); 5] = [
    (
        "B-table",
        "B",
        "The table of the user's review: breakouts of Bitcoin with all steps. Independent events, chance that Ether rises, average \
         gain with its error, worst fall",
        "Ether after a breakout of Bitcoin, 2020 to 2023",
    ),
    (
        "I-trades-4h",
        "I",
        "The trades of I01 after costs, and entered by an order that waits 0.2 units away: how many fill, what the filled ones earn \
         and what the missed ones would have earned",
        "The coins of I01, in its scored years",
    ),
    (
        "I-trades-1d",
        "I",
        "The same for I02",
        "The coins of I02, in its scored years",
    ),
    (
        "Z-kinds-4h",
        "Z",
        "What is lost when one kind of information (KINDS.md) is left out of all facts of Z01",
        "The coins of Z01, in its scored years",
    ),
    (
        "Z-kinds-1d",
        "Z",
        "What is lost when one kind of information (KINDS.md) is left out of all facts of Z02",
        "The coins of Z02, in its scored years",
    ),
];

/// Average and its error, from the averages of so many days on end. Gains of one moment go together, and so do those of neighbouring
/// days.
fn average(values: &[(i64, f64)], days: i64) -> (f64, f64) {
    let mean = values.iter().map(|v| v.1).sum::<f64>() / values.len() as f64;
    let mut blocks: BTreeMap<i64, f64> = BTreeMap::new();
    for (t, x) in values {
        *blocks.entry(t.div_euclid(days * DAY)).or_default() += x - mean;
    }
    let n = blocks.len() as f64;
    let squares: f64 = blocks.values().map(|s| s * s).sum();
    (mean, (squares * n / (n - 1.0)).sqrt() / values.len() as f64)
}

/// The table of the user's review.
pub struct Review(Arc<Shelf>);

/// One step of the table: its words and the hours that are left.
pub struct Step {
    pub words: &'static str,
    pub hours: Vec<i64>,
}

impl Review {
    pub fn new(shelf: Arc<Shelf>) -> Self {
        Self(shelf)
    }

    /// Every hour that passes each step, before any outcome.
    pub fn steps(&self) -> Result<Vec<Step>, String> {
        let inputs = self.0.inputs()?;
        let table = Table::with(&inputs, self.0.facts());
        let ether = table.coin("ETHUSDT").ok_or("Ether is missing")?;
        let column = |name: &str| -> Result<Vec<f32>, String> {
            let all = table.compute(name).ok_or_else(|| format!("the table has no {name}"))?;
            Ok(all[table.at(ether, 0)..][..table.hours.len()].to_vec())
        };
        let (high, volume) = (column("bitcoin-from-high-20d")?, column("bitcoin-volume-1h-place")?);
        let (behind, spot) = (column("ether-bitcoin-7d")?, column("spot-demand-1d-change-1d")?);
        let crowded = column("ether-crowded-longs")?;
        // A comparison with a number that isn't known is false: such an hour doesn't pass.
        let breakout = |h: usize| high[h] > 0.0;
        let loud = |h: usize| breakout(h) && volume[h] >= 0.7;
        let late = |h: usize| loud(h) && behind[h] < 0.0;
        let left = |words, f: &dyn Fn(usize) -> bool| Step {
            words,
            hours: (0..table.hours.len())
                .filter(|&h| f(h))
                .map(|h| table.hours[h])
                .collect(),
        };
        Ok(vec![
            left("Every hour, to compare", &|_| true),
            left("Bitcoin closes above the 480 hourly highs before", &breakout),
            left("... with the volume of that hour in its top 30%", &loud),
            left("... and Ether against Bitcoin lower than a week before", &late),
            left(
                "... and Ether's spot demand of 24 hours higher than the day before",
                &|h| late(h) && spot[h] > 0.0,
            ),
            left("... or instead crowded longs in Ether above one unit", &|h| {
                late(h) && crowded[h] > 1.0
            }),
        ])
    }
}

/// What came after each hour, without those that begin before the last counted one is over.
fn independent(bars: &Bars, hours: &[i64], span_ms: i64) -> Vec<(i64, Outcome)> {
    let plan = Plan::hold(Side::Long, span_ms);
    let mut free = i64::MIN;
    let mut all = Vec::new();
    for &t in hours {
        if t < free {
            continue;
        }
        if let Ok(o) = outcome(bars, t, &plan) {
            free = t + span_ms;
            all.push((t, o));
        }
    }
    all
}

impl Description for Review {
    fn id(&self) -> &str {
        ENTRIES[0].0
    }

    fn text(&self) -> Result<String, String> {
        let steps = self.steps()?;
        let inputs = self.0.inputs()?;
        let raw = (inputs.coins.iter().find(|c| c.name == "ETHUSDT")).ok_or("Ether is missing")?;
        let bars = market::bars(raw, &(i32::MIN..i32::MAX), inputs.to, None);
        let mut text = String::from(
            "Before costs. An event counts when the one before it is over. The error allows for months that go together. The last steps \
             have too few events to prove anything.\n",
        );
        for span in [Span::H4, Span::D1] {
            let _ = writeln!(
                text,
                "\n**{} later**\n\n| Step | Independent events | by year | Ether rises | Average gain | Error | Worst fall on the way |\n\
                 |---|---:|---|---:|---:|---:|---:|",
                if span == Span::H4 { "Four hours" } else { "A day" }
            );
            for Step { words, hours } in &steps {
                let found = independent(&bars, hours, span.hours() as i64 * HOUR);
                if found.is_empty() {
                    let _ = writeln!(text, "| {words} | 0 | | | | | |");
                    continue;
                }
                let mut years: BTreeMap<i32, usize> = BTreeMap::new();
                found
                    .iter()
                    .for_each(|(t, _)| *years.entry(Day::at(*t).year()).or_default() += 1);
                let years: Vec<String> = years.iter().map(|(year, n)| format!("{year}: {n}")).collect();
                let rises = found.iter().filter(|(_, o)| o.ret > 0.0).count() as f64 / found.len() as f64;
                let gains: Vec<(i64, f64)> = found.iter().map(|(t, o)| (*t, o.ret.into())).collect();
                let (mean, error) = average(&gains, 30);
                let worst = found.iter().map(|(_, o)| o.worst).fold(0.0, f32::min);
                let _ = writeln!(
                    text,
                    "| {words} | {} | {} | {:.0}% | {mean:.1} bp | {error:.1} | {worst:.0} bp |",
                    found.len(),
                    years.join(", "),
                    rises * 100.0
                );
            }
        }
        Ok(text)
    }
}

/// Study I after costs, and with orders that wait.
pub struct Orders {
    id: &'static str,
    trades: Trades,
}

impl Orders {
    pub fn new(id: &'static str, of: &str, shelf: Arc<Shelf>) -> Self {
        Self {
            id,
            trades: Trades::new(ask(of), shelf),
        }
    }
}

impl Description for Orders {
    fn id(&self) -> &str {
        self.id
    }

    fn text(&self) -> Result<String, String> {
        let told = self.trades.told()?;
        let mut text = format!(
            "The best tenth of the forecasts at every decision, with equal money and a stop at one unit and a target at two, on hourly \
             bars. The order waits {} hours at 0.2 units below the last price and is filled only when the price goes through it. Its \
             stop and target are those of the other trades. Costs are without funding. The error allows for months that go together.\n\n\
             | Trades chosen by | Moments | Average | Error | After costs | Waiting orders filled | Filled ones earn | After costs | \
             Missed ones would have earned | Bars that touch stop and target |\n|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|\n",
            self.trades.wait_ms() / HOUR
        );
        let mean = |x: &[f64]| x.iter().sum::<f64>() / x.len() as f64;
        for (name, told) in ["direction", "result"].into_iter().zip(&told) {
            let Told { gross, net, .. } = told;
            let dated: Vec<(i64, f64)> = told.moments.iter().copied().zip(gross.iter().copied()).collect();
            let waiting: Vec<f64> = told.waiting.iter().map(|w| w.1).collect();
            let _ = writeln!(
                text,
                "| {name} | {} | {:.1} bp | {:.1} | {:.1} bp | {:.0}% | {:.1} bp | {:.1} bp | {:.1} bp | {:.1}% |",
                gross.len(),
                mean(gross),
                average(&dated, 30).1,
                mean(net),
                mean(&told.filled) * 100.0,
                mean(&waiting),
                mean(&told.waiting_net),
                mean(&told.missed),
                told.both * 100.0
            );
        }
        Ok(text)
    }
}

/// The kinds of KINDS.md, with only the facts that have full years. A new list of kinds is a new program.
pub fn kinds() -> Vec<Vec<String>> {
    let page = include_str!("../../../../../docs/research/map/KINDS.md");
    let table = page
        .split("<!-- kinds:")
        .nth(1)
        .and_then(|p| p.split("<!-- end of kinds").next());
    let rows = table.expect("the kinds are on their page").lines().filter_map(|line| {
        let mut cells = line.trim_matches('|').split('|').map(str::trim);
        cells.next()?.parse::<usize>().ok()?;
        cells.next()
    });
    let names = |cell: &str| -> Vec<String> {
        (cell.split(", "))
            .filter(|name| !name.ends_with('°'))
            .map(|name| name.trim_start_matches('−').trim_matches('`').to_owned())
            .collect()
    };
    rows.map(names).filter(|kind| !kind.is_empty()).collect()
}

/// What all other facts lose without one kind of information.
pub struct Without {
    id: &'static str,
    study: Compared,
    kinds: Vec<Vec<String>>,
}

impl Without {
    pub fn new(id: &'static str, of: &str, shelf: Arc<Shelf>) -> Self {
        Self::of_kinds(id, of, shelf, kinds())
    }

    /// Only some kinds, for tests.
    pub fn of_kinds(id: &'static str, of: &str, shelf: Arc<Shelf>, kinds: Vec<Vec<String>>) -> Self {
        Self {
            id,
            study: Compared::new(ask(of), shelf),
            kinds,
        }
    }
}

impl Description for Without {
    fn id(&self) -> &str {
        self.id
    }

    fn text(&self) -> Result<String, String> {
        let Work::Rows(rows) = self.study.work(None)? else {
            return Err("rows were expected".into());
        };
        let question = register::asked(self.study.id());
        let (base, new) = self.study.facts();
        let names = [base, new].concat();
        let mut lines = Vec::new();
        for kind in &self.kinds {
            // The ranks of a fact go with it.
            let of_kind = |name: &String| columns(name).iter().any(|c| kind.iter().any(|k| k == c));
            let (without, kept): (Vec<usize>, Vec<usize>) = (0..names.len()).partition(|&j| of_kind(&names[j]));
            if without.is_empty() {
                continue;
            }
            let mut sorted = Rows::new(kept.len(), without.len());
            let (mut base, mut new) = (Vec::new(), Vec::new());
            for row in rows.view() {
                let fact = |&j: &usize| {
                    if j < row.base.len() {
                        row.base[j]
                    } else {
                        row.new[j - row.base.len()]
                    }
                };
                base.clear();
                new.clear();
                base.extend(kept.iter().map(fact));
                new.extend(without.iter().map(fact));
                sorted.push(Row {
                    base: &base,
                    new: &new,
                    ..row
                });
            }
            let folds = folds(self.study.ask().folds);
            let points = compare_fully(&sorted.view(), &folds, Model::Adds(Learner::Trees), &question).points;
            let mut moments: BTreeMap<i64, (f64, f64)> = BTreeMap::new();
            for p in &points {
                let m = moments.entry(p.t).or_default();
                *m = (m.0 + p.better, m.1 + 1.0);
            }
            let values: Vec<(i64, f64)> = moments.into_iter().map(|(t, (sum, n))| (t, sum / n)).collect();
            if values.is_empty() {
                return Err("nothing was scored".into());
            }
            lines.push((average(&values, 30), kind.join("`, `")));
        }
        lines.sort_by(|a, b| b.0.0.total_cmp(&a.0.0));
        let mut text = String::from(
            "Trees with all facts, minus trees with all facts but one kind, in bp a moment at the same money. Above zero: something is lost \
             without it. Dozens of lines are compared here, so the largest ones are partly luck.\n\n| Without | Lost | Error |\n|---|---:|---:|\n",
        );
        for ((mean, error), kind) in lines {
            let _ = writeln!(text, "| `{kind}` | {mean:.2} bp | {error:.2} |");
        }
        Ok(text)
    }
}
