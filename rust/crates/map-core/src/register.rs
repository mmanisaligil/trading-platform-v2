//! The register: every question of the map, written down before its answer is looked at (`map/register.json`).
//!
//! Until it is frozen it may be changed at will and answers nothing. Freezing stores a hash over everything that decides
//! an answer: `version`, `families`, `folds`, `facts`, `questions` and `described`. Afterwards a changed word anywhere in
//! these refuses every answer. `frozen`, `hash`, `frozen_at` and `note` lie outside the hash. What happens to a question
//! later (void, answered) is never written here but added to the list of answers.

use std::{
    collections::{BTreeMap, BTreeSet},
    fmt::Write,
};

use lab_core::day::{DAY, Day, HOUR};
use serde::Deserialize;
use serde_json::{Map, Value};
use sha2::{Digest, Sha256};

use crate::{
    model::Learner,
    years::{Fold, Market, years},
};

/// What a comparison is measured in.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Measure {
    /// Hundredths of a percent, at equal money.
    Gain,
    /// The loss of a volatility forecast (QLIKE).
    Risk,
    /// The loss of a stated probability (Brier).
    Chance,
}

/// Each family has its own share of false findings and its own bar.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Family {
    /// Gain over an hour or more.
    Money,
    /// Gain over a quarter of an hour or less.
    Timing,
    /// Volatility, spread between coins, chances.
    Risk,
}

impl Family {
    pub const ALL: [Family; 3] = [Family::Money, Family::Timing, Family::Risk];

    pub const fn name(self) -> &'static str {
        match self {
            Family::Money => "money",
            Family::Timing => "timing",
            Family::Risk => "risk",
        }
    }
}

/// How a question is answered.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Way {
    /// The same learner with the base facts and with base and new facts.
    Adds,
    /// The same facts, base and new: trees against the straight line.
    TreesBeatLine,
    /// No learning: each event against its matched equals.
    Events,
    /// The study builds the comparison itself, as the question's words say.
    Own,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Question {
    pub id: String,
    pub study: char,
    pub family: Family,
    pub asks: String,
    pub measure: Measure,
    pub way: Way,
    /// Only for [`Way::Adds`].
    pub learner: Option<Learner>,
    /// +1 or -1 expected, 0 both ways. `better` is always counted in the expected direction already: the judge never
    /// turns it round. 0 makes the test two-sided.
    pub side: i8,
    /// For one new fact: does the outcome go with it (+1) or against it (-1)? A finding the other way is no finding.
    pub direction: Option<i8>,
    pub span_ms: i64,
    pub who: String,
    pub market: Market,
    pub moments: String,
    pub outcome: String,
    pub event: Option<String>,
    pub equals: Option<String>,
    pub folds: Vec<Fold>,
    /// Fewest outcomes that don't overlap.
    pub least: usize,
    /// Fewest different days (UTC).
    pub least_days: usize,
    /// Fewest different days (UTC) that a fold has to learn from. A fold with fewer is left out.
    pub least_learned: usize,
    pub base: Vec<String>,
    pub new: Vec<String>,
}

/// Something that is only described and never gets a p-value.
#[derive(Clone, Debug, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Described {
    pub id: String,
    pub study: char,
    pub asks: String,
    pub who: String,
    pub market: Market,
}

#[derive(Clone, Debug)]
pub struct Register {
    pub frozen: bool,
    /// Of the content as it is now.
    pub hash: String,
    pub shares: BTreeMap<Family, f64>,
    pub questions: Vec<Question>,
    pub described: Vec<Described>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct File {
    version: u32,
    frozen: bool,
    hash: Option<String>,
    #[serde(rename = "frozen_at")]
    _frozen_at: Option<String>,
    #[serde(rename = "note")]
    _note: Option<String>,
    families: BTreeMap<Family, Share>,
    folds: BTreeMap<String, Vec<Years>>,
    facts: BTreeMap<String, Vec<String>>,
    questions: Vec<Written>,
    described: Vec<Described>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Share {
    share: f64,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Years {
    learn: Option<(String, String)>,
    score: (String, String),
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Written {
    id: String,
    study: char,
    family: Family,
    asks: String,
    measure: Measure,
    way: Way,
    learner: Option<Learner>,
    side: i8,
    direction: Option<i8>,
    span: String,
    who: String,
    market: Market,
    moments: String,
    outcome: String,
    event: Option<String>,
    equals: Option<String>,
    folds: String,
    least: usize,
    #[serde(default)]
    least_days: usize,
    #[serde(default = "usual_days")]
    least_learned: usize,
    #[serde(default)]
    base: Vec<String>,
    #[serde(default)]
    new: Vec<String>,
}

/// Less than this many days is only for data that exists on a few days a month, and has to be asked for in the register.
fn usual_days() -> usize {
    60
}

/// The parts that the hash covers.
const COVERED: [&str; 6] = ["version", "families", "folds", "facts", "questions", "described"];
const MOST_SHARE: f64 = 0.10;

/// SHA-256 over the covered parts, written without spaces and with sorted names, so that the layout of the file doesn't
/// matter.
fn hash(content: &Map<String, Value>) -> String {
    let mut text = String::new();
    for part in COVERED {
        text.push_str(part);
        plain(&content[part], &mut text);
        text.push('\n');
    }
    hex(&Sha256::digest(text))
}

fn plain(value: &Value, to: &mut String) {
    match value {
        Value::Object(map) => {
            let sorted: BTreeMap<_, _> = map.iter().collect();
            to.push('{');
            for (name, value) in sorted {
                let _ = write!(to, "{}:", Value::from(name.as_str()));
                plain(value, to);
                to.push(',');
            }
            to.push('}');
        }
        Value::Array(items) => {
            to.push('[');
            for item in items {
                plain(item, to);
                to.push(',');
            }
            to.push(']');
        }
        other => {
            let _ = write!(to, "{other}");
        }
    }
}

pub(crate) fn hex(bytes: &[u8]) -> String {
    bytes.iter().fold(String::new(), |mut text, b| {
        let _ = write!(text, "{b:02x}");
        text
    })
}

/// "10s", "15min", "4h", "1d", "1w" in milliseconds.
fn span(text: &str) -> Option<i64> {
    let digits = text.find(|c: char| !c.is_ascii_digit())?;
    let count: i64 = text[..digits].parse().ok().filter(|&n| n > 0)?;
    let unit = match &text[digits..] {
        "s" => 1000,
        "min" => 60_000,
        "h" => HOUR,
        "d" => DAY,
        "w" => 7 * DAY,
        _ => return None,
    };
    count.checked_mul(unit)
}

/// Pages in the same folder that aren't about one question.
const TAKEN: [&str; 6] = ["overview", "judge", "kinds", "table", "questions", "readme"];

/// An id is also the name of a page.
fn good_id(id: &str) -> bool {
    !id.is_empty()
        && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
        && !TAKEN.contains(&id.to_lowercase().as_str())
}

impl Register {
    /// Reads and checks a register. A frozen one whose content no longer has its hash is refused.
    pub fn parse(text: &str) -> Result<Self, String> {
        let file: File = serde_json::from_str(text).map_err(|e| format!("the register: {e}"))?;
        let content: Map<String, Value> = serde_json::from_str(text).map_err(|e| format!("the register: {e}"))?;
        let hash = hash(&content);
        if file.version != 1 {
            return Err(format!(
                "the register has version {}, this program knows 1",
                file.version
            ));
        }
        if file.frozen && file.hash.as_deref() != Some(&hash) {
            return Err("the register was changed after it was frozen: its hash doesn't fit any more".into());
        }
        if !file.frozen && file.hash.is_some() {
            return Err("the register has a hash but isn't frozen".into());
        }
        let shares: BTreeMap<Family, f64> = file.families.iter().map(|(&f, s)| (f, s.share)).collect();
        if shares.values().any(|&s| !(s > 0.0 && s < 1.0)) || shares.values().sum::<f64>() > MOST_SHARE + 1e-12 {
            return Err("the shares of the families must be above 0 and add up to at most 0.10".into());
        }
        let mut plans = BTreeMap::new();
        for (name, plan) in &file.folds {
            plans.insert(name.as_str(), read_folds(name, plan)?);
        }
        let mut seen = BTreeSet::new();
        let ids = file.questions.iter().map(|q| (&q.id, q.study));
        for (id, study) in ids.chain(file.described.iter().map(|d| (&d.id, d.study))) {
            if !good_id(id) || !study.is_ascii_uppercase() {
                return Err(format!(
                    "{id:?}: an id has letters, digits and hyphens, and a study is one capital"
                ));
            }
            if !seen.insert(id.to_lowercase()) {
                return Err(format!("{id} is there twice"));
            }
        }
        let questions = file
            .questions
            .into_iter()
            .map(|q| {
                let id = q.id.clone();
                question(q, &shares, &plans, &file.facts).map_err(|e| format!("{id}: {e}"))
            })
            .collect::<Result<Vec<_>, _>>()?;
        Ok(Self {
            frozen: file.frozen,
            hash,
            shares,
            questions,
            described: file.described,
        })
    }

    pub fn question(&self, id: &str) -> Option<&Question> {
        self.questions.iter().find(|q| q.id == id)
    }

    /// The question, if it may be answered now.
    pub fn may_answer(&self, id: &str) -> Result<&Question, String> {
        if self.described.iter().any(|d| d.id == id) {
            return Err(format!("{id} is only described and never gets an answer"));
        }
        let question = self.question(id).ok_or_else(|| format!("{id} isn't in the register"))?;
        if !self.frozen {
            return Err("the register isn't frozen yet: no answers before that".into());
        }
        Ok(question)
    }

    /// How many questions share this family's bar. Nothing ever takes one away.
    pub fn length(&self, family: Family) -> usize {
        self.questions.iter().filter(|q| q.family == family).count()
    }

    /// The p-value that the best finding of this family needs.
    pub fn hardest_mark(&self, family: Family) -> f64 {
        crate::judge::mark(1, self.length(family), self.shares[&family])
    }
}

/// The same file with `frozen`, `hash` and the date set. Everything else keeps its order.
pub fn freeze(text: &str, day: Day) -> Result<String, String> {
    let register = Register::parse(text)?;
    if register.frozen {
        return Err("the register is frozen already".into());
    }
    if register.questions.is_empty() {
        return Err("the register has no questions".into());
    }
    let mut content: Map<String, Value> = serde_json::from_str(text).map_err(|e| e.to_string())?;
    content.insert("frozen".into(), true.into());
    content.insert("hash".into(), register.hash.into());
    content.insert("frozen_at".into(), day.to_string().into());
    let text = serde_json::to_string_pretty(&content).map_err(|e| e.to_string())? + "\n";
    Register::parse(&text)?;
    Ok(text)
}

fn read_folds(name: &str, plan: &[Years]) -> Result<Vec<Fold>, String> {
    let period = |(from, to): &(String, String)| -> Result<(i64, i64), String> {
        let read = |day: &str| {
            day.parse::<Day>()
                .map(Day::start)
                .map_err(|e| format!("folds {name}: {e}"))
        };
        let (from, to) = (read(from)?, read(to)?);
        if from < to {
            Ok((from, to))
        } else {
            Err(format!("folds {name}: a period ends before it starts"))
        }
    };
    let mut folds: Vec<Fold> = Vec::new();
    for years in plan {
        let score = period(&years.score)?;
        let learn = match &years.learn {
            Some(learn) => period(learn)?,
            None => (score.0, score.0),
        };
        if learn.1 > score.0 {
            return Err(format!("folds {name}: learning goes on into the scored time"));
        }
        if folds.last().is_some_and(|before| before.score.1 > score.0) {
            return Err(format!("folds {name}: scored times overlap or aren't in order"));
        }
        folds.push(Fold { learn, score });
    }
    if folds.is_empty() {
        return Err(format!("folds {name}: empty"));
    }
    Ok(folds)
}

fn question(
    q: Written,
    shares: &BTreeMap<Family, f64>,
    plans: &BTreeMap<&str, Vec<Fold>>,
    groups: &BTreeMap<String, Vec<String>>,
) -> Result<Question, String> {
    let need = |good: bool, text: &str| if good { Ok(()) } else { Err(text.to_owned()) };
    need(shares.contains_key(&q.family), "its family has no share")?;
    let span_ms = span(&q.span).ok_or("a span is written like 10s, 15min, 4h, 1d or 1w")?;
    let folds = plans
        .get(&q.folds[..])
        .ok_or("its folds aren't in the register")?
        .clone();
    let (from, to) = years(q.market);
    need(
        folds
            .iter()
            .all(|f| f.learn.0 >= from && f.score.0 >= from && f.score.1 <= to),
        "its folds leave the years of the map",
    )?;
    let learns = folds.iter().all(|f| f.learn.0 < f.learn.1);
    let expand = |names: &[String]| -> Result<Vec<String>, String> {
        let mut all = Vec::new();
        for name in names {
            match name.strip_prefix('@') {
                Some(group) => all.extend(
                    groups
                        .get(group)
                        .ok_or(format!("no group of facts is called {group}"))?
                        .clone(),
                ),
                None => all.push(name.clone()),
            }
        }
        Ok(all)
    };
    let (base, new) = (expand(&q.base)?, expand(&q.new)?);
    let mut names = BTreeSet::new();
    need(
        base.iter().chain(&new).all(|name| names.insert(name)),
        "a fact is named twice",
    )?;
    need([-1, 0, 1].contains(&q.side), "side is 1, -1 or 0")?;
    need(q.least > 0, "least has to be above 0")?;
    let words = [&q.asks, &q.who, &q.moments, &q.outcome];
    need(words.iter().all(|w| !w.trim().is_empty()), "words are missing")?;
    match q.way {
        Way::Adds => {
            need(q.learner.is_some(), "learner is missing: line or trees")?;
            need(
                !base.is_empty() && !new.is_empty(),
                "base and new facts are both needed",
            )?;
        }
        Way::TreesBeatLine => {
            need(q.learner.is_none(), "trees-beat-line names both learners already")?;
            need(!base.is_empty(), "the facts are missing")?;
        }
        Way::Events => {
            need(
                q.event.is_some() && q.equals.is_some(),
                "event and equals say what counts and what it is compared with",
            )?;
            need(
                q.learner.is_none() && base.is_empty() && new.is_empty(),
                "events learn nothing",
            )?;
            need(q.measure == Measure::Gain, "events are measured as gain")?;
        }
        Way::Own => need(q.learner.is_none(), "way own describes its models in words")?,
    }
    if matches!(q.way, Way::Adds | Way::TreesBeatLine) {
        need(learns, "its folds have no learning time")?;
        need(
            q.side == 1,
            "a comparison of models asks whether one is better: side is 1",
        )?;
    }
    if let Some(direction) = q.direction {
        need(direction.abs() == 1, "direction is 1 or -1")?;
        need(
            q.way == Way::Adds && new.len() == 1,
            "direction belongs to way adds with one new fact",
        )?;
    }
    Ok(Question {
        id: q.id,
        study: q.study,
        family: q.family,
        asks: q.asks,
        measure: q.measure,
        way: q.way,
        learner: q.learner,
        side: q.side,
        direction: q.direction,
        span_ms,
        who: q.who,
        market: q.market,
        moments: q.moments,
        outcome: q.outcome,
        event: q.event,
        equals: q.equals,
        folds,
        least: q.least,
        least_days: q.least_days,
        least_learned: q.least_learned,
        base,
        new,
    })
}
