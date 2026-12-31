//! The protocol page: what the book is, written by hand before it starts.
//!
//! The settings are read from the page itself, from one block between `` ```json book `` and `` ``` ``. So the page
//! and the program can't say different things. The block is fixed once the book is open. The words around it may
//! still grow, because amendments are written there; the ledger notes every change.

use std::{fs, path::Path};

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::{ledger::sha, time};

pub const FILE: &str = "PROTOCOL.md";

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Block {
    pub name: String,
    /// The first day, `YYYY-MM-DD` in UTC. No trade is decided before it.
    pub start: String,
    /// No trade is decided on this day or later. Open ones still run to their end.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub end: Option<String>,
    /// Which rules, by the name that the program knows them by.
    pub rules: String,
    /// What these rules want to know, for example fees and position size.
    #[serde(default)]
    pub settings: Map<String, Value>,
}

impl Block {
    pub(crate) fn starts(&self) -> i64 {
        time::day(&self.start).expect("checked when the page was read")
    }

    pub(crate) fn ends(&self) -> Option<i64> {
        self.end
            .as_ref()
            .map(|day| time::day(day).expect("checked when the page was read"))
    }
}

#[derive(Clone, Debug)]
pub struct Page {
    pub block: Block,
    pub(crate) hash: String,
}

impl Page {
    pub fn read(folder: &Path) -> Result<Self, String> {
        let file = folder.join(FILE);
        let text = fs::read_to_string(&file).map_err(|e| format!("no written protocol: {}: {e}", file.display()))?;
        Self::parse(&text).map_err(|why| format!("{}: {why}", file.display()))
    }

    fn parse(text: &str) -> Result<Self, String> {
        let text = text.replace("\r\n", "\n");
        let (mut blocks, mut inside, mut words) = (Vec::<String>::new(), false, false);
        for line in text.lines() {
            match (inside, line.trim_end()) {
                (false, "```json book") => {
                    blocks.push(String::new());
                    inside = true;
                }
                (true, "```") => inside = false,
                (true, line) => {
                    let block = blocks.last_mut().expect("begun");
                    block.push_str(line);
                    block.push('\n');
                }
                (false, line) => words |= !line.starts_with('#') && line.contains(char::is_alphabetic),
            }
        }
        let [block] = &blocks[..] else {
            return Err(format!("it needs one ```json book block and has {}", blocks.len()));
        };
        if inside {
            return Err("the ```json book block has no end".into());
        }
        if !words {
            return Err("it says nothing besides the block".into());
        }
        let block: Block = serde_json::from_str(block).map_err(|e| format!("the ```json book block: {e}"))?;
        if block.name.trim().is_empty() || block.name.eq_ignore_ascii_case("paper-v1") {
            return Err("the book needs a name of its own".into()); // paper-v1 ended on 2026-12-31 and stays a closed record
        }
        let day =
            |what: &str, text: &str| time::day(text).ok_or(format!("{what} is not a date like 2027-02-01: {text}"));
        let start = day("start", &block.start)?;
        if let Some(end) = &block.end
            && day("end", end)? <= start
        {
            return Err("it ends before it starts".into());
        }
        Ok(Self {
            block,
            hash: sha(text.as_bytes()),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const BLOCK: &str =
        r#"{"name": "a", "start": "2027-02-01", "end": "2027-03-01", "rules": "r", "settings": {"cost": 0.1}}"#;

    fn page(block: &str) -> String {
        format!("# A book\n\nWhy we do this.\n\n```json book\n{block}\n```\n")
    }

    #[test]
    fn a_page_is_read() {
        let page = Page::parse(&page(BLOCK)).unwrap();
        assert_eq!(
            (page.block.name.as_str(), page.block.settings["cost"].as_f64()),
            ("a", Some(0.1))
        );
        assert_eq!(page.block.ends().unwrap() - page.block.starts(), 28 * 86_400_000);
    }

    #[test]
    fn windows_line_ends_change_nothing() {
        let text = page(BLOCK);
        assert_eq!(
            Page::parse(&text).unwrap().hash,
            Page::parse(&text.replace('\n', "\r\n")).unwrap().hash
        );
    }

    #[test]
    fn an_unfinished_page_is_refused() {
        let without = |field: &str| {
            let mut block: Map<String, Value> = serde_json::from_str(BLOCK).unwrap();
            block.remove(field);
            page(&Value::Object(block).to_string())
        };
        let with = |from: &str, to: &str| page(&BLOCK.replace(from, to));
        let cases = [
            (String::new(), "needs one"),
            ("A book that starts on 2027-02-01.".into(), "needs one"),
            (page(BLOCK) + &page(BLOCK), "has 2"),
            (page(BLOCK).trim_end().trim_end_matches('`').into(), "no end"),
            (format!("# A book\n```json book\n{BLOCK}\n```\n"), "nothing besides"),
            (without("name"), "missing field `name`"),
            (without("start"), "missing field `start`"),
            (without("rules"), "missing field `rules`"),
            (with("\"start\"", "\"begin\""), "unknown field `begin`"),
            (with("2027-02-01", "soon"), "start is not a date"),
            (with("2027-03-01", "2027-02-30"), "end is not a date"),
            (with("2027-03-01", "2027-02-01"), "ends before"),
            (with("\"a\"", "\" \""), "name of its own"),
            (with("\"a\"", "\"Paper-V1\""), "name of its own"),
        ];
        for (text, words) in cases {
            let why = Page::parse(&text).unwrap_err();
            assert!(why.contains(words), "{why}\n{text}");
        }
        assert!(Page::parse(&without("end")).unwrap().block.ends().is_none());
    }
}
