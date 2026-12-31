//! Every answer ever given (`map/answers.jsonl`), one JSON line per event, only ever added to.
//!
//! The first line is the freezing of the register, with its hash. From then on no other register is accepted beside this
//! list. The first answer to a question counts. Another run is written beside it and changes nothing. Every line carries
//! the hash of the line before, so a changed or removed line in the middle stops everything. Lines cut off the end only
//! show in Git.

use std::{
    fs::{File, OpenOptions},
    io::{Read, Write},
    path::{Path, PathBuf},
};

use lab_core::day::Day;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use sha2::{Digest, Sha256};

use crate::{
    gate::Cost,
    judge::{Answer, TooFew},
    model::Compared,
    register::{Register, hex},
};

/// What one run gave.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Record {
    /// Of the register, of the program's sources and of the rows that were judged.
    pub register: String,
    pub sources: String,
    /// The commit of the sources. None in a rehearsal.
    pub commit: Option<String>,
    pub data: String,
    /// The study's own words about its data.
    pub data_words: String,
    pub day: String,
    pub answer: Option<Answer>,
    pub too_few: Option<TooFew>,
    pub compared: Option<Compared>,
    pub cost: Option<Cost>,
}

impl Record {
    /// 1 when there was no answer.
    pub fn p(&self) -> f64 {
        self.answer.as_ref().map_or(1.0, |a| a.p)
    }
}

/// What the list says, read once.
#[derive(Clone, Debug, Default)]
pub struct Log {
    rows: Vec<Map<String, Value>>,
    last: String,
}

impl Log {
    pub fn parse(text: &str) -> Result<Self, String> {
        let mut log = Self::default();
        for (i, line) in text.lines().enumerate() {
            let row: Map<String, Value> =
                serde_json::from_str(line).map_err(|e| format!("line {} of the answers: {e}", i + 1))?;
            if row.get("before") != Some(&Value::from(log.last.as_str())) {
                return Err(format!(
                    "line {} of the answers doesn't follow the one before: a line was changed or removed",
                    i + 1
                ));
            }
            if (row["event"] == "freeze") != (i == 0) {
                return Err(format!(
                    "line {} of the answers: the freezing is the first line, once",
                    i + 1
                ));
            }
            log.rows.push(row);
            log.last = hex(&Sha256::digest(line));
        }
        Ok(log)
    }

    fn of<'a>(&'a self, event: &'a str, id: &'a str) -> impl Iterator<Item = &'a Map<String, Value>> {
        self.rows.iter().filter(move |r| r["event"] == event && r["id"] == id)
    }

    /// The hash of the register that was frozen.
    pub fn frozen(&self) -> Option<&str> {
        self.rows.first().and_then(|r| r["hash"].as_str())
    }

    /// Is this the register that was frozen?
    pub fn belongs_to(&self, register: &Register) -> Result<(), String> {
        match self.rows.first() {
            None if register.frozen => Err(
                "the register says frozen, but the list of answers has no such line: get map/answers.jsonl back from Git"
                    .into(),
            ),
            None => Ok(()),
            Some(first) if register.frozen && first["hash"] == register.hash.as_str() => Ok(()),
            Some(_) => Err("this isn't the register that was frozen".into()),
        }
    }

    /// All runs of a question. The first one counts.
    pub fn runs(&self, id: &str) -> Result<Vec<Record>, String> {
        self.of("answer", id)
            .map(|r| {
                let record: Record =
                    serde_json::from_value(r["result"].clone()).map_err(|e| format!("the answer to {id}: {e}"))?;
                if self.rows[0]["hash"] != record.register.as_str() {
                    return Err(format!("the answer to {id} belongs to another register"));
                }
                Ok(record)
            })
            .collect()
    }

    pub fn void(&self, id: &str) -> Option<&str> {
        let row = self.rows.iter().find(|r| r["event"] == "void" && r["id"] == id)?;
        row["reason"].as_str()
    }
}

pub struct Answers {
    file: PathBuf,
}

impl Answers {
    pub fn new(file: &Path) -> Self {
        Self { file: file.to_owned() }
    }

    pub fn read(&self) -> Result<Log, String> {
        if !self.file.exists() {
            return Ok(Log::default());
        }
        Log::parse(&std::fs::read_to_string(&self.file).map_err(|e| self.fault(&e))?)
    }

    fn fault(&self, e: &std::io::Error) -> String {
        format!("{}: {e}", self.file.display())
    }

    /// Reads, checks and adds as one step while the file is locked.
    fn add(&self, row: impl FnOnce(&Log) -> Result<Map<String, Value>, String>) -> Result<(), String> {
        let mut file = OpenOptions::new()
            .read(true)
            .append(true)
            .create(true)
            .open(&self.file)
            .map_err(|e| self.fault(&e))?;
        file.lock().map_err(|e| self.fault(&e))?;
        let mut content = String::new();
        file.read_to_string(&mut content).map_err(|e| self.fault(&e))?;
        if !content.is_empty() && !content.ends_with('\n') {
            return Err("the last line of the answers was never finished".into());
        }
        let log = Log::parse(&content)?;
        let mut row = row(&log)?;
        row.insert("before".into(), log.last.into());
        let line = serde_json::to_string(&row).map_err(|e| e.to_string())? + "\n";
        write(&mut file, &line).map_err(|e| self.fault(&e))
    }

    pub fn freeze(&self, register: &Register, day: Day) -> Result<(), String> {
        self.add(|log| {
            if log.frozen().is_some() {
                return Err("a register was frozen already. It can't be done twice".into());
            }
            Ok(object(
                json!({ "event": "freeze", "hash": register.hash, "questions": register.questions.len(), "day": day.to_string() }),
            ))
        })
    }

    /// Writes an answer down. True when it is the one that counts.
    pub fn answer(&self, register: &Register, id: &str, record: &Record) -> Result<bool, String> {
        register.may_answer(id)?;
        let mut first = true;
        self.add(|log| {
            log.belongs_to(register)?;
            if log.void(id).is_some() {
                return Err(format!("{id} is void"));
            }
            first = log.of("answer", id).next().is_none();
            let result = serde_json::to_value(record).map_err(|e| e.to_string())?;
            Ok(object(
                json!({ "event": "answer", "id": id, "counts": first, "p": record.p(), "result": result }),
            ))
        })?;
        Ok(first)
    }

    /// Takes a question out, for good. It still counts for the length of its family, as p = 1.
    pub fn void(&self, register: &Register, id: &str, reason: &str, day: Day) -> Result<(), String> {
        register.may_answer(id)?;
        if reason.trim().is_empty() {
            return Err("a reason is needed".into());
        }
        self.add(|log| {
            log.belongs_to(register)?;
            if log.void(id).is_some() {
                return Err(format!("{id} is void already"));
            }
            Ok(object(
                json!({ "event": "void", "id": id, "reason": reason, "day": day.to_string() }),
            ))
        })
    }
}

fn write(file: &mut File, line: &str) -> std::io::Result<()> {
    file.write_all(line.as_bytes())?;
    file.sync_all()
}

fn object(value: Value) -> Map<String, Value> {
    match value {
        Value::Object(map) => map,
        _ => unreachable!("written as an object"),
    }
}
