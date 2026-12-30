//! The test list, after `lab/core/register.js`.
//!
//! `lab/tests.jsonl` holds every test ever tried, one JSON line per event, and is only ever added to. A test is
//! locked (its rule files are hashed) before it runs. A result is refused when a rule file changed afterwards, or
//! when the second period is opened for a theory that failed the first. Reading, checking and adding a line happen
//! as one step while the file is locked. The JavaScript lab doesn't lock it, so never run both at once.

use std::{
    fs::{File, OpenOptions},
    io::{Read, Write},
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

use serde_json::{Map, Value, json};

use crate::{
    day::{DAY, Day},
    judge::Judge,
    rules::{self, Built},
    run::Info,
};

pub struct TestList {
    file: PathBuf,
    /// The names in a lock's list of rule files start here.
    root: PathBuf,
    /// What this program was built from. A lock on anything else is refused. None for a list that is only read, and in
    /// tests.
    built: Option<Built>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Stage {
    Find,
    Confirm,
}

impl Stage {
    pub const fn name(self) -> &'static str {
        match self {
            Stage::Find => "find",
            Stage::Confirm => "confirm",
        }
    }
}

/// The lines of the list, and what they add up to.
#[derive(Clone, Debug, Default)]
pub struct Rows(pub Vec<Map<String, Value>>);

impl Rows {
    /// A line that can't be read stops everything: it means that a run was interrupted while writing.
    pub fn parse(text: &str) -> Result<Self, String> {
        let lines = text.lines().enumerate().filter(|(_, line)| !line.is_empty());
        lines
            .map(|(i, line)| serde_json::from_str(line).map_err(|e| format!("line {} of the test list: {e}", i + 1)))
            .collect::<Result<_, _>>()
            .map(Self)
    }

    fn of<'a>(&'a self, event: &'a str) -> impl Iterator<Item = &'a Map<String, Value>> {
        self.0.iter().filter(move |r| r["event"] == event)
    }

    pub fn find(&self, event: &str, id: &str) -> Option<&Map<String, Value>> {
        self.0.iter().find(|r| r["event"] == event && r["id"] == id)
    }

    /// Every locked test counts, whether or not it was run.
    pub fn tests(&self) -> usize {
        self.of("lock").count()
    }

    /// Theories that passed their first period.
    pub fn confirms(&self) -> usize {
        self.of("find").filter(|r| r["pass"] == true).count()
    }

    /// Locked tests that still owe their first period.
    pub fn waiting(&self) -> Vec<String> {
        let done = |id: &Value| {
            self.0
                .iter()
                .any(|r| (r["event"] == "find" || r["event"] == "void") && r["id"] == *id)
        };
        self.of("lock")
            .filter(|r| !done(&r["id"]))
            .filter_map(|r| r["id"].as_str().map(str::to_owned))
            .collect()
    }

    /// The list as it was just before this stage of a test was recorded. For replays: the marks depend on it.
    pub fn before(&self, id: &str, stage: Stage) -> Option<Self> {
        let end = self
            .0
            .iter()
            .position(|r| r["event"] == stage.name() && r["id"] == id)?;
        Some(Self(self.0[..end].to_vec()))
    }

    /// The lock of a test, if its result for this stage may still be recorded.
    fn open_stage(&self, id: &str, stage: Stage) -> Result<(), String> {
        if self.find(stage.name(), id).is_some() {
            return Err(format!("{id} already has a {} result", stage.name()));
        }
        if stage == Stage::Confirm && self.find("find", id).is_none_or(|r| r["pass"] != true) {
            return Err(format!("{id} did not pass the first period"));
        }
        Ok(())
    }
}

/// The open file, locked against other programs until it is dropped.
struct Held {
    file: File,
    rows: Rows,
    needs_newline: bool,
}

impl Held {
    fn add(mut self, mut row: Map<String, Value>) -> Result<Map<String, Value>, String> {
        row.insert("at".into(), now().into());
        let line = format!(
            "{}{}\n",
            if self.needs_newline { "\n" } else { "" },
            line(&Value::Object(row.clone()))
        );
        self.file
            .write_all(line.as_bytes())
            .and_then(|()| self.file.sync_all())
            .map_err(|e| e.to_string())?;
        Ok(row)
    }
}

impl TestList {
    /// A list whose rule files lie below `root`.
    pub fn new(file: &Path, root: &Path, built: Option<Built>) -> Self {
        Self {
            file: file.to_owned(),
            root: root.to_owned(),
            built,
        }
    }

    pub fn read(&self) -> Result<Rows, String> {
        if !self.file.exists() {
            return Ok(Rows::default());
        }
        Rows::parse(&std::fs::read_to_string(&self.file).map_err(|e| e.to_string())?)
    }

    fn hold(&self) -> Result<Held, String> {
        let text = |e: std::io::Error| format!("{}: {e}", self.file.display());
        let mut file = OpenOptions::new()
            .read(true)
            .append(true)
            .create(true)
            .open(&self.file)
            .map_err(text)?;
        file.lock().map_err(text)?;
        let mut content = String::new();
        file.read_to_string(&mut content).map_err(text)?;
        let needs_newline = !content.is_empty() && !content.ends_with('\n');
        Ok(Held {
            file,
            rows: Rows::parse(&content)?,
            needs_newline,
        })
    }

    /// Hashes the rules and counts the test, for good.
    pub fn lock(&self, info: &Info, files: &[String]) -> Result<Map<String, Value>, String> {
        if info.judge != Judge::Today {
            return Err(format!("{} asks for the judge of finished tests", info.id));
        }
        let held = self.hold()?;
        if held.rows.find("lock", info.id).is_some() {
            return Err(format!("{} is already locked", info.id));
        }
        let hash = rules::hash(&self.root, files)?;
        let mut row = object(json!({
            "event": "lock", "id": info.id, "round": info.round, "title": info.title, "files": files, "hash": hash, "lang": "rust",
        }));
        if let Some(built) = self.built {
            if built.hash != hash {
                return Err("this program was built from other rules: build it again".into());
            }
            row.insert("rustc".into(), built.rustc.into());
            row.insert("target".into(), built.target.into());
        }
        held.add(row)
    }

    fn check_in(&self, rows: &Rows, id: &str) -> Result<String, String> {
        let lock = rows.find("lock", id).ok_or_else(|| format!("{id} was never locked"))?;
        if lock.get("lang").is_none_or(|l| l != "rust") {
            return Err(format!("{id} was locked in JavaScript and can't be run from Rust"));
        }
        let is = |name: &str, value: &str| lock.get(name).is_some_and(|v| v == value);
        let files: Vec<String> = lock
            .get("files")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
            .filter_map(|f| f.as_str().map(str::to_owned))
            .collect();
        let hash = rules::hash(&self.root, &files)?;
        if !is("hash", &hash) {
            return Err(format!("{id}: a rule file changed after the lock"));
        }
        let same = match self.built {
            Some(built) => built.hash == hash && is("rustc", built.rustc) && is("target", built.target),
            None => !lock.contains_key("rustc"),
        };
        if !same {
            return Err(format!(
                "{id}: this program was built from other rules or by another compiler than the lock"
            ));
        }
        Ok(hash)
    }

    /// Was this test locked, is every rule file still as it was then, and is this stage still open?
    pub fn check(&self, id: &str, stage: Stage) -> Result<(), String> {
        let rows = self.read()?;
        self.check_in(&rows, id)?;
        rows.open_stage(id, stage)
    }

    /// Judges and records one stage. `judge` gets the list as it is while nobody else can add to it, because the
    /// pass mark depends on how many tests there are.
    pub fn record(
        &self,
        id: &str,
        stage: Stage,
        judge: impl FnOnce(&Rows) -> Result<(bool, Value), String>,
    ) -> Result<Map<String, Value>, String> {
        let held = self.hold()?;
        let hash = self.check_in(&held.rows, id)?;
        held.rows.open_stage(id, stage)?;
        let (pass, result) = judge(&held.rows)?;
        held.add(object(
            json!({ "event": stage.name(), "id": id, "hash": hash, "pass": pass, "result": result }),
        ))
    }

    /// A fault found later, or anything else worth keeping.
    pub fn note(&self, id: &str, text: &str) -> Result<Map<String, Value>, String> {
        self.hold()?
            .add(object(json!({ "event": "note", "id": id, "text": text })))
    }

    /// Withdraws a locked test that never gave a result, for example because of a data fault. It keeps counting.
    pub fn void(&self, id: &str, text: &str) -> Result<Map<String, Value>, String> {
        let held = self.hold()?;
        if held.rows.find("lock", id).is_none() || held.rows.find("find", id).is_some() {
            return Err(format!("{id} can't be withdrawn"));
        }
        held.add(object(json!({ "event": "void", "id": id, "text": text })))
    }
}

fn object(value: Value) -> Map<String, Value> {
    match value {
        Value::Object(map) => map,
        _ => unreachable!("written as an object"),
    }
}

/// `JSON.stringify`: the same text as the JavaScript lab writes, numbers included.
pub fn line(value: &Value) -> String {
    let list = |parts: Vec<String>| parts.join(",");
    match value {
        Value::Number(n) => jsnum::json(n.as_f64().expect("a number")),
        Value::Array(items) => format!("[{}]", list(items.iter().map(line).collect())),
        Value::Object(map) => {
            format!(
                "{{{}}}",
                list(
                    map.iter()
                        .map(|(k, v)| format!("{}:{}", Value::from(k.as_str()), line(v)))
                        .collect()
                )
            )
        }
        other => other.to_string(),
    }
}

/// `new Date().toISOString()`.
fn now() -> String {
    let ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .expect("a clock after 1970")
        .as_millis() as i64;
    let (day, rest) = (Day::at(ms), ms.rem_euclid(DAY));
    let (hours, minutes) = (rest / 3_600_000, rest / 60_000 % 60);
    format!(
        "{day}T{hours:02}:{minutes:02}:{:02}.{:03}Z",
        rest / 1000 % 60,
        rest % 1000
    )
}
