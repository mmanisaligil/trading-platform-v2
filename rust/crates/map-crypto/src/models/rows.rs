//! One study for each question that compares two learned models.

use std::sync::{Arc, OnceLock};

use facts::{inputs::Inputs, kinds::ranks};
use lab_core::day::{Day, HOUR};
use map_core::{Cost, Fold, Future, Row, Rows, Study, Work};

use super::{
    after::{self, Held},
    ask::{After, Ask, BREAK, Folds, Span, WILD, Who},
    breaks,
    cells::{Another, Cells, Need},
    hidden,
    market::Shelf,
    panel::Seen,
    prices,
};

/// A fact as its name in the register says it: a column, `rank(column)` among the coins of the moment, `average(column)` over them,
/// what a model of our own says, or `one * other`.
#[derive(Clone, Debug)]
enum Term {
    Column(usize),
    Rank(usize),
    Average(usize),
    Own(usize),
}

#[derive(Clone, Debug)]
struct Fact(Term, Option<Term>);

fn inner<'a>(name: &'a str, of: &str) -> Option<&'a str> {
    name.strip_prefix(of)?.strip_prefix('(')?.strip_suffix(')')
}

fn own(name: &str) -> Option<usize> {
    [WILD[0], WILD[1], BREAK].iter().position(|n| *n == name)
}

/// The columns that stand in a fact's name.
pub fn columns(name: &str) -> Vec<&str> {
    (name.split(" * "))
        .filter(|term| own(term).is_none())
        .map(|term| inner(term, "rank").or(inner(term, "average")).unwrap_or(term))
        .collect()
}

pub fn folds(folds: Folds) -> Vec<Fold> {
    let day = |text: &str| text.parse::<Day>().expect("a day").start();
    let one = |&[a, b, c, d]: &[&str; 4]| Fold {
        learn: (day(a), day(b)),
        score: (day(c), day(d)),
    };
    folds.days().iter().map(one).collect()
}

/// What the models of D15 and D16 look at.
const REGIME: [&str; 3] = ["volatility-1d", "volatility-30d", "volume-1d-change-3d"];
pub const DOLLARS: &str = "dollars-30d";

/// Everything a study keeps between two futures.
pub struct Desk {
    pub ask: &'static Ask,
    pub shelf: Arc<Shelf>,
    /// For tests: facts are read so many hours too late.
    late: usize,
    cells: OnceLock<Result<Cells, String>>,
}

impl Desk {
    pub fn new(ask: &'static Ask, shelf: Arc<Shelf>, late: usize) -> Self {
        Self {
            ask,
            shelf,
            late,
            cells: OnceLock::new(),
        }
    }

    pub fn fact(&self, column: &str) -> Need {
        Need::later_on(column, self.late)
    }

    /// The span's unit, as known at the decision.
    pub fn unit(&self) -> Need {
        Need::now(&format!("unit-{}", self.ask.span.tag()))
    }

    /// Where the outcome stands in the table, for those that do.
    fn outcome(&self) -> Option<Need> {
        let hours = self.ask.span.hours();
        let day = self.ask.span == Span::D1;
        let level = |what: &str| Need::later_on(&format!("{what}-{}", self.ask.span.tag()), hours);
        // The place of a day's volatility among the 90 days before it is a column. For a week there is none.
        let top = |what: &str| match day {
            true => Need::later_on(&format!("{what}-1d-place-90d"), hours),
            false => Need::Place {
                column: format!("{what}-{}", self.ask.span.tag()),
                later: hours,
            },
        };
        match self.ask.after {
            After::Volatility => Some(level("volatility")),
            After::Spread => Some(level("coins-spread")),
            After::VolatilityTop | After::VolatilityMiddle => Some(top("volatility")),
            After::SpreadTop => Some(top("coins-spread")),
            After::Move | After::Fall | After::Large | After::Trades => None,
        }
    }

    fn needs(&self) -> Vec<Need> {
        let ask = self.ask;
        let mut needs: Vec<Need> = ask.facts().flat_map(|f| columns(f)).map(|c| self.fact(c)).collect();
        if ask.facts().any(|f| own(f).is_some()) {
            needs.extend(REGIME.map(|c| self.fact(c)));
        }
        needs.extend(self.outcome());
        match ask.after {
            After::Move => needs.push(Need::now(DOLLARS)),
            After::Fall | After::Large => needs.push(self.unit()),
            After::Trades => needs.extend([Need::now(DOLLARS), self.unit()]),
            _ => {}
        }
        needs
    }

    /// The cells, read once.
    pub fn cells(&self, inputs: &Inputs) -> Result<&Cells, String> {
        let cells = self.cells.get_or_init(|| {
            let folds = folds(self.ask.folds);
            Cells::of(self.ask, &folds, self.needs(), &self.shelf, inputs)
        });
        cells.as_ref().map_err(Clone::clone)
    }

    /// `f` gets the numbers in this future and the inputs, and the inputs are given back if memory is short.
    pub fn with<T>(
        &self,
        future: Option<&Future>,
        f: impl FnOnce(&Another, &Inputs) -> Result<T, String>,
    ) -> Result<T, String> {
        let inputs = self.shelf.inputs()?;
        let cells = self.cells(&inputs)?;
        let another = cells.another(&self.shelf, &inputs, future)?;
        let done = f(&another, &inputs);
        if cells.many() {
            drop(inputs);
            self.shelf.forget();
        }
        done
    }
}

/// The facts of a question, worked out moment by moment.
pub struct Facts<'a> {
    another: &'a Another<'a>,
    facts: Vec<Fact>,
    /// For each cell what the models of our own say.
    own: Vec<[f32; 3]>,
}

impl<'a> Facts<'a> {
    pub fn new(desk: &Desk, another: &'a Another<'a>) -> Self {
        let cells = another.cells;
        let need = |column: &str| cells.need(&desk.fact(column));
        let term = |name: &str| match own(name) {
            Some(k) => Term::Own(k),
            None => match (inner(name, "rank"), inner(name, "average")) {
                (Some(column), _) => Term::Rank(need(column)),
                (_, Some(column)) => Term::Average(need(column)),
                _ => Term::Column(need(name)),
            },
        };
        let fact = |name: &String| match name.split_once(" * ") {
            Some((a, b)) => Fact(term(a), Some(term(b))),
            None => Fact(term(name), None),
        };
        let asked = |names: &[&str]| desk.ask.facts().any(|f| names.contains(&&f[..]));
        let mut own = Vec::new();
        if asked(&WILD) || asked(&[BREAK]) {
            own = vec![[f32::NAN; 3]; cells.cells.len()];
            let [day, month, volume] = REGIME.map(need);
            let seen = |level: bool| -> Vec<Seen> {
                let one = |(k, cell): (usize, &super::cells::Cell)| {
                    let x = |need: usize| another.value(k, need).map_or(f64::NAN, f64::from);
                    let day = x(day).ln();
                    Seen {
                        coin: cell.coin,
                        t: cell.t,
                        x: if level { day } else { day - x(month).ln() },
                        z: if level { 0.0 } else { x(volume) },
                    }
                };
                cells.cells.iter().enumerate().map(one).collect()
            };
            if asked(&WILD) {
                let said = hidden::tomorrow(&seen(false));
                own.iter_mut().zip(said).for_each(|(o, [a, b])| (o[0], o[1]) = (a, b));
            }
            if asked(&[BREAK]) {
                let said = breaks::lately(&seen(true));
                own.iter_mut().zip(said).for_each(|(o, [p])| o[2] = p);
            }
        }
        Self {
            another,
            facts: desk.ask.facts().map(fact).collect(),
            own,
        }
    }

    /// The facts of the cells of one moment, cell after cell. None when they don't exist in this future.
    pub fn at(&self, cells: &[usize], to: &mut Vec<f32>) -> Option<()> {
        let n = cells.len();
        let term = |term: &Term| -> Option<Vec<f32>> {
            let values = |need: usize| {
                cells
                    .iter()
                    .map(|&k| self.another.value(k, need))
                    .collect::<Option<Vec<f32>>>()
            };
            Some(match term {
                Term::Column(need) => values(*need)?,
                Term::Rank(need) => ranks(&values(*need)?),
                Term::Average(need) => {
                    let known: Vec<f64> = (values(*need)?.into_iter())
                        .filter(|x| x.is_finite())
                        .map(f64::from)
                        .collect();
                    vec![(known.iter().sum::<f64>() / known.len() as f64) as f32; n]
                }
                Term::Own(j) => cells.iter().map(|&k| self.own[k][*j]).collect(),
            })
        };
        let width = self.facts.len();
        to.clear();
        to.resize(n * width, f32::NAN);
        for (j, Fact(a, b)) in self.facts.iter().enumerate() {
            let mut values = term(a)?;
            if let Some(b) = b {
                values.iter_mut().zip(term(b)?).for_each(|(a, b)| *a *= b);
            }
            for (k, x) in values.into_iter().enumerate() {
                to[k * width + j] = x;
            }
        }
        Some(())
    }
}

/// The cells of each moment, those that are still chosen in this future.
pub fn moments<'a>(another: &'a Another) -> impl Iterator<Item = (i64, Vec<usize>)> + 'a {
    let cells = &another.cells.cells;
    let mut from = 0;
    std::iter::from_fn(move || {
        let t = cells.get(from)?.t;
        let to = from + cells[from..].iter().take_while(|c| c.t == t).count();
        let mine = (from..to).filter(|&k| another.chosen(k)).collect();
        from = to;
        Some((t, mine))
    })
}

pub struct Compared {
    desk: Desk,
    cost: OnceLock<Option<Cost>>,
}

impl Compared {
    pub fn new(ask: &'static Ask, shelf: Arc<Shelf>) -> Self {
        Self::late(ask, shelf, 0)
    }

    /// With facts that are read so many hours after the decision. The leak check has to refuse it.
    pub fn late(ask: &'static Ask, shelf: Arc<Shelf>, hours: usize) -> Self {
        Self {
            desk: Desk::new(ask, shelf, hours),
            cost: OnceLock::new(),
        }
    }

    pub fn ask(&self) -> &'static Ask {
        self.desk.ask
    }

    fn rows(&self, another: &Another, inputs: &Inputs) -> Rows {
        let ask = self.desk.ask;
        let cells = another.cells;
        let in_table = self.desk.outcome().map(|need| cells.need(&need));
        let unit = matches!(ask.after, After::Fall | After::Large).then(|| cells.need(&self.desk.unit()));
        let moved: Vec<Held> = match in_table {
            None => after::moves(another, inputs, ask.span),
            Some(_) => Vec::new(),
        };
        let yes = |known: f32, happened: bool| if known.is_nan() { f32::NAN } else { f32::from(happened) };
        // What came, and when it was certain.
        let came = |k: usize| -> (f32, i64) {
            if let Some(need) = in_table {
                let x = another.value(k, need).unwrap_or(f32::NAN);
                let y = match ask.after {
                    After::VolatilityTop | After::SpreadTop => yes(x, x >= 0.8),
                    After::VolatilityMiddle => yes(x, (0.2..=0.8).contains(&x)),
                    _ => x,
                };
                return (y, cells.cells[k].t + ask.span.hours() as i64 * HOUR);
            }
            let Held { ret, end } = moved[k];
            let Some(unit) = unit else { return (ret, end) };
            // A unit is the scatter of logarithmic moves.
            let unit = another.value(k, unit).unwrap_or(f32::NAN);
            let moved = ((f64::from(ret) / 1e4).ln_1p() * 1e4) as f32;
            let far = if ask.after == After::Fall { -moved } else { moved.abs() };
            (yes(ret + unit, far > unit), end)
        };
        let facts = Facts::new(&self.desk, another);
        let (b, width) = (ask.base.len(), ask.base.len() + ask.new.len());
        let mut rows = Rows::new(b, width - b);
        let mut values = Vec::new();
        for (t, mine) in moments(another) {
            if mine.is_empty() || facts.at(&mine, &mut values).is_none() {
                continue;
            }
            // The facts of the market are the same in the rows of all coins.
            let one = if ask.who == Who::Market { 1 } else { mine.len() };
            for (&k, values) in mine.iter().zip(values.chunks_exact(width)).take(one) {
                let (y, end) = came(k);
                rows.push(Row {
                    t,
                    end,
                    key: if ask.who == Who::Market { 0 } else { cells.cells[k].coin },
                    base: &values[..b],
                    new: &values[b..],
                    y,
                });
            }
        }
        rows
    }
}

impl Study for Compared {
    fn id(&self) -> &str {
        self.desk.ask.id
    }

    fn facts(&self) -> (Vec<String>, Vec<String>) {
        (self.desk.ask.base.clone(), self.desk.ask.new.clone())
    }

    fn work(&self, future: Option<&Future>) -> Result<Work, String> {
        self.desk.with(future, |another, inputs| {
            if future.is_none() && self.desk.ask.after == After::Move {
                self.cost.get_or_init(|| prices::usual(&self.desk, another, None));
            }
            Ok(Work::Rows(self.rows(another, inputs)))
        })
    }

    /// The average over the scored moments. Known once the work was done.
    fn cost(&self) -> Option<Cost> {
        self.cost.get().cloned().flatten()
    }

    fn data(&self) -> String {
        data(self.desk.ask)
    }
}

pub fn data(ask: &Ask) -> String {
    let table = facts::columns::all();
    let mut sources: Vec<&str> = vec!["1h"];
    let asked: Vec<&str> = ask.facts().flat_map(|f| columns(f)).collect();
    for fact in table.iter().filter(|f| asked.contains(&&f.name[..])) {
        sources.extend(fact.source.split(", ").filter(|s| *s != "the clock"));
    }
    sources.sort_unstable();
    sources.dedup();
    format!(
        "Binance's archive by the hour, 2020 to 2023, through the table of facts: {}",
        sources.join(", ")
    )
}

/// Is this moment scored?
pub fn scored(folds: &[Fold], t: i64) -> bool {
    folds.iter().any(|f| f.score.0 <= t && t < f.score.1)
}
