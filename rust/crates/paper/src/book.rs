//! Opening a book, running it, and reading it.
//!
//! A run computes every trade again from the start and compares it with the ledger. What is new is added. What is
//! logged never changes: a difference is written down as drift, and that trade gets nothing new while the difference
//! lasts. Results that can be rewritten would make a forward test into a backtest.

use std::{
    collections::{BTreeMap, BTreeSet},
    env, fs,
    io::Write,
    path::Path,
};

use serde::{Deserialize, Serialize, de::DeserializeOwned};
use serde_json::{Map, Value, json};

use crate::{
    Block, Close, Fill, Page, Rules, Trade,
    ledger::{self, Content, Held, Line, sha},
    time::{day, iso},
};

/// What the running program was built from.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Program {
    /// Hash of every source file, with the exact library versions.
    pub sources: String,
    pub rustc: String,
    pub target: String,
}

/// The rules now say something else than the ledger.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Drift {
    pub key: String,
    /// `decided`, `plan`, `fill 1`, `close`; `gone`: the rules no longer know this trade; `late`: they only now know
    /// a trade that an earlier run should have seen. It is no trade of the book.
    pub what: String,
    pub logged: Value,
    pub now: Value,
}

/// What a run adds to one trade.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
struct News {
    key: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    decided: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    plan: Option<Map<String, Value>>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    fills: Vec<Fill>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    close: Option<Close>,
}

/// A book as its ledger tells it.
#[derive(Clone, Debug)]
pub struct Book {
    pub block: Block,
    pub program: Program,
    /// Hash of the protocol page, as the last line that mentions it knew it.
    page: String,
    pub opened: String,
    pub trades: BTreeMap<String, Trade>,
    pub runs: usize,
    /// When it last ran, and up to when the rules knew everything then.
    pub last: Option<(String, i64)>,
    /// The drift of the last run.
    pub drift: Vec<Drift>,
    /// Trades that ever drifted.
    pub drifted: BTreeSet<String>,
    /// When and why it ended.
    pub ended: Option<(String, String)>,
}

/// What a run did.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Ran {
    /// Trades that are new, and trades that closed.
    pub new: usize,
    pub closed: usize,
    pub drift: Vec<Drift>,
    /// Trades that the rules decided after the book's last day.
    pub after_end: usize,
    /// It was the last run: the book is past its end and every trade has closed.
    pub over: bool,
}

/// Starts a book: checks the page, keeps a copy of the running program, and writes the ledger's first line. If it was
/// interrupted, run it again.
pub fn open(folder: &Path, page: &Page, program: &Program, now: i64) -> Result<(), String> {
    if page.block.starts() <= now {
        return Err(format!(
            "the book has to be opened before it starts, and {} has begun",
            page.block.start
        ));
    }
    if folder.join("ledger.json").exists() {
        return Err(format!("{} holds the record of paper-v1", folder.display()));
    }
    let mut held = Held::take(folder, true)?;
    if !held.content.lines.is_empty() {
        return Err(format!("{} already has a book", folder.display()));
    }
    let copy = keep_program(folder).map_err(|e| format!("the copy of the program: {e}"))?;
    let first = json!({ "book": page.block, "page": page.hash, "built": program, "program": copy });
    held.add(now, "open", object(first))
}

/// Copies the running program into the book's folder. Returns its hash.
fn keep_program(folder: &Path) -> std::io::Result<String> {
    let running = env::current_exe()?;
    let bytes = fs::read(&running)?;
    let kept = folder.join("program");
    let to = kept.join(running.file_name().expect("a program has a name"));
    if fs::read(&to).is_ok_and(|there| there == bytes) {
        return Ok(sha(&bytes));
    }
    fs::create_dir_all(&kept)?;
    fs::write(kept.join(".gitignore"), "*\n")?;
    let part = kept.join("part");
    let mut file = fs::File::create(&part)?;
    file.write_all(&bytes)?;
    file.sync_all()?;
    drop(file);
    fs::rename(part, to)?;
    Ok(sha(&bytes))
}

/// Adds to the ledger what the rules did since the last run.
pub fn run(folder: &Path, page: &Page, program: &Program, rules: &dyn Rules, now: i64) -> Result<Ran, String> {
    let book = read(folder)?; // before the rules fetch anything
    book.admits(page, program, now)?;
    let start = page.block.starts();
    let seen = rules.trades(start, now)?;
    if seen.through > now {
        return Err("the rules know more than there was to know".into());
    }

    let mut held = Held::take(folder, false)?;
    held.content.check_clock(now)?;
    let book = Book::of(&held.content)?; // another run may have been faster
    book.admits(page, program, now)?;
    if let Some((_, through)) = book.last
        && seen.through < through
    {
        return Err(format!(
            "the last run knew everything up to {}, and now the rules know it only up to {}",
            iso(through),
            iso(seen.through)
        ));
    }
    let mut names = BTreeSet::new();
    for trade in &seen.trades {
        trade.check(start, seen.through)?;
        if !names.insert(&trade.key) {
            return Err(format!("the rules have two trades {}", trade.key));
        }
    }
    let (news, mut ran) = book.compare(&seen.trades);
    let mut line = object(json!({ "through": seen.through, "trades": news, "drift": ran.drift }));
    if page.hash != book.page {
        line.insert("page".into(), page.hash.as_str().into()); // an amendment
    }
    held.add(now, "run", line)?;

    let book = Book::of(&held.content)?;
    let past = book.block.ends().is_some_and(|end| seen.through >= end);
    if past && book.trades.values().all(|t| t.close.is_some()) {
        held.add(now, "end", object(json!({ "why": "its last day has passed" })))?;
        ran.over = true;
    }
    Ok(ran)
}

/// Ends a book early, for good. Its trades stay as they are.
pub fn end(folder: &Path, why: &str, now: i64) -> Result<(), String> {
    if why.trim().is_empty() {
        return Err("say why the book ends".into());
    }
    let mut held = Held::take(folder, false)?;
    Book::of(&held.content)?.is_running()?;
    held.add(now, "end", object(json!({ "why": why })))
}

/// The book so far.
pub fn read(folder: &Path) -> Result<Book, String> {
    Book::of(&ledger::content(folder)?)
}

impl Book {
    fn of(content: &Content) -> Result<Self, String> {
        let mut book: Option<Self> = None;
        for line in &content.lines {
            let at = || part::<String>(line, "at");
            match (part::<String>(line, "event")?.as_str(), &mut book) {
                ("cut", _) => {}
                ("open", None) => {
                    let block: Block = part(line, "book")?;
                    if day(&block.start).is_none() || block.end.as_ref().is_some_and(|end| day(end).is_none()) {
                        return Err("the ledger's first line has no dates".into());
                    }
                    book = Some(Self {
                        block,
                        program: part(line, "built")?,
                        page: part(line, "page")?,
                        opened: at()?,
                        trades: BTreeMap::new(),
                        runs: 0,
                        last: None,
                        drift: Vec::new(),
                        drifted: BTreeSet::new(),
                        ended: None,
                    });
                }
                ("run", Some(book)) => {
                    for news in part::<Vec<News>>(line, "trades")? {
                        book.add(news)?;
                    }
                    if line.contains_key("page") {
                        book.page = part(line, "page")?;
                    }
                    book.runs += 1;
                    book.last = Some((at()?, part(line, "through")?));
                    book.drift = part(line, "drift")?;
                    book.drifted.extend(book.drift.iter().map(|d| d.key.clone()));
                }
                ("end", Some(book)) => book.ended = Some((at()?, part(line, "why")?)),
                (event, _) => return Err(format!("the ledger has a line \"{event}\" where none can be")),
            }
        }
        book.ok_or("no book was opened here".into())
    }

    fn add(&mut self, news: News) -> Result<(), String> {
        if let (Some(decided), Some(plan)) = (news.decided, news.plan) {
            let new = Trade {
                key: news.key.clone(),
                decided,
                plan,
                fills: news.fills,
                close: news.close,
            };
            self.trades.insert(news.key, new);
        } else {
            let trade = self.trades.get_mut(&news.key);
            let trade = trade.ok_or(format!("the ledger adds to an unknown trade {}", news.key))?;
            trade.fills.extend(news.fills);
            trade.close = news.close.or(trade.close.take());
        }
        Ok(())
    }

    fn is_running(&self) -> Result<(), String> {
        match &self.ended {
            Some((at, why)) => Err(format!("the book ended on {at}: {why}")),
            None => Ok(()),
        }
    }

    /// Is this page, and this program, what the book was opened with?
    fn admits(&self, page: &Page, program: &Program, now: i64) -> Result<(), String> {
        self.is_running()?;
        if page.block != self.block {
            return Err("the protocol's json block was changed after the book was opened: that is a new book".into());
        }
        let built = [
            ("sources", &program.sources, &self.program.sources),
            ("compiler", &program.rustc, &self.program.rustc),
            ("target", &program.target, &self.program.target),
        ];
        if let Some((what, now, then)) = built.into_iter().find(|(_, now, then)| now != then) {
            return Err(format!(
                "another program opened this book. Run the copy in its folder. The {what}: {now}, then {then}"
            ));
        }
        if now < self.block.starts() {
            return Err(format!("the book starts on {}", self.block.start));
        }
        Ok(())
    }

    /// What the rules say now against what is logged.
    fn compare(&self, now: &[Trade]) -> (Vec<News>, Ran) {
        let (mut news, mut ran) = (Vec::new(), Ran::default());
        let known: BTreeSet<&str> = now.iter().map(|t| t.key.as_str()).collect();
        for trade in now {
            let logged = self.trades.get(&trade.key);
            if logged.is_none() && self.block.ends().is_some_and(|end| trade.decided >= end) {
                ran.after_end += 1;
                continue;
            }
            let late = self.last.as_ref().is_some_and(|(_, through)| trade.decided <= *through);
            let (differences, added) = match logged {
                None if late => (
                    vec![(
                        "late".into(),
                        Value::Null,
                        json!({ "decided": trade.decided, "plan": trade.plan }),
                    )],
                    None,
                ),
                None => {
                    ran.new += 1;
                    let all = News {
                        key: trade.key.clone(),
                        decided: Some(trade.decided),
                        plan: Some(trade.plan.clone()),
                        fills: trade.fills.clone(),
                        close: trade.close.clone(),
                    };
                    (vec![], Some(all))
                }
                Some(logged) => {
                    let more = News {
                        key: trade.key.clone(),
                        fills: trade.fills.get(logged.fills.len()..).unwrap_or_default().to_vec(),
                        close: trade.close.clone().filter(|_| logged.close.is_none()),
                        ..News::default()
                    };
                    (
                        differences(logged, trade),
                        Some(more).filter(|m| !m.fills.is_empty() || m.close.is_some()),
                    )
                }
            };
            if differences.is_empty() {
                ran.closed += usize::from(added.as_ref().is_some_and(|a| a.close.is_some()));
                news.extend(added);
            }
            ran.drift
                .extend(differences.into_iter().map(|(what, logged, now)| Drift {
                    key: trade.key.clone(),
                    what,
                    logged,
                    now,
                }));
        }
        let gone = self.trades.keys().filter(|key| !known.contains(key.as_str()));
        ran.drift.extend(gone.map(|key| Drift {
            key: key.clone(),
            what: "gone".into(),
            logged: Value::Null,
            now: Value::Null,
        }));
        (news, ran)
    }
}

/// Everything logged about a trade that the rules now see differently. Exactly: the same program gets the same numbers
/// from the same data, and a number is the same after it was written and read.
fn differences(logged: &Trade, now: &Trade) -> Vec<(String, Value, Value)> {
    let mut pairs = vec![
        ("decided".to_owned(), json!(logged.decided), json!(now.decided)),
        ("plan".to_owned(), json!(logged.plan), json!(now.plan)),
    ];
    let closed = logged.close.is_some();
    let fills = if closed {
        logged.fills.len().max(now.fills.len())
    } else {
        logged.fills.len()
    };
    for i in 0..fills {
        pairs.push((
            format!("fill {}", i + 1),
            json!(logged.fills.get(i)),
            json!(now.fills.get(i)),
        ));
    }
    if closed {
        pairs.push(("close".to_owned(), json!(logged.close), json!(now.close)));
    }
    pairs.retain(|(_, logged, now)| logged != now);
    pairs
}

fn part<T: DeserializeOwned>(line: &Line, name: &str) -> Result<T, String> {
    let value = line.get(name).cloned().unwrap_or_default();
    serde_json::from_value(value).map_err(|e| format!("the ledger's {name}: {e}"))
}

fn object(value: Value) -> Line {
    match value {
        Value::Object(map) => map,
        _ => unreachable!("written as an object"),
    }
}
