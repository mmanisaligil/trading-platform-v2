//! The ledger file. It is only ever added to.
//!
//! One JSON object per line. Each line carries its number, the hash of the line before it and its own hash, so a
//! changed, missing or moved line is noticed. What the file alone can't show is whole lines cut off its end. Git
//! shows that, because the ledger is committed.
//!
//! Everything a run finds goes into one line, written at once and forced to the disk. If the power fails meanwhile,
//! that line is unfinished, and nothing before it is harmed. An unfinished line is not removed: the next write adds a
//! line `cut` with the hash of what is skipped, and readers step over it only because of that line.

use std::{
    fs::{File, OpenOptions},
    io::{self, Read, Write},
    path::Path,
};

use serde_json::{Map, Value};
use sha2::{Digest, Sha256};

use crate::time::iso;

pub const FILE: &str = "ledger.jsonl";

pub type Line = Map<String, Value>;

pub fn sha(bytes: &[u8]) -> String {
    Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
}

#[derive(Debug, Default)]
pub struct Content {
    pub lines: Vec<Line>,
    last_hash: String,
    /// The hash of an unfinished line at the end, as the next line has to name it.
    unfinished: Option<String>,
    needs_newline: bool,
}

impl Content {
    pub fn parse(bytes: &[u8]) -> Result<Self, String> {
        // Git may have changed the line ends. They are not part of what a line says.
        let bytes: Vec<u8> = bytes.iter().copied().filter(|&b| b != b'\r').collect();
        let mut content = Self::default();
        let mut skipped: Vec<u8> = Vec::new();
        for line in bytes.split_inclusive(|&b| b == b'\n') {
            let text = line.strip_suffix(b"\n").unwrap_or(line);
            // A part of an object is never an object, so what can be read was written to its end.
            let Ok(read) = serde_json::from_slice::<Line>(text) else {
                skipped.extend(line);
                continue;
            };
            let is = |name: &str, value: Value| read.get(name) == Some(&value);
            let cut = is("event", "cut".into());
            let hash = own_hash(text);
            let sound = is("hash", hash.as_str().into())
                && is("prev", content.last_hash.as_str().into())
                && is("n", (content.lines.len() + 1).into())
                && cut != skipped.is_empty()
                && (!cut || is("skipped", sha(&skipped).into()));
            if !sound {
                let n = content.lines.len() + 1;
                return Err(format!(
                    "line {n} was changed after it was written, or one before it is missing"
                ));
            }
            skipped.clear();
            content.last_hash = hash;
            content.lines.push(read);
        }
        content.needs_newline = bytes.last().is_some_and(|&b| b != b'\n');
        if !skipped.is_empty() {
            if content.needs_newline {
                skipped.push(b'\n');
            }
            content.unfinished = Some(sha(&skipped));
        }
        Ok(content)
    }

    pub fn check_clock(&self, now: i64) -> Result<(), String> {
        let at = iso(now);
        match self.lines.last().and_then(|l| l["at"].as_str()) {
            Some(last) if at.as_str() < last => Err(format!(
                "this PC's clock says {at}, but the ledger's last line is from {last}"
            )),
            _ => Ok(()),
        }
    }

    /// The text that adds this event to the file.
    fn next(&self, now: i64, event: &str, more: Line) -> Result<String, String> {
        self.check_clock(now)?;
        let at = iso(now);
        let mut text = String::from(if self.needs_newline { "\n" } else { "" });
        let mut events = vec![(event, more)];
        if let Some(skipped) = &self.unfinished {
            events.insert(
                0,
                ("cut", Line::from_iter([("skipped".into(), skipped.as_str().into())])),
            );
        }
        let mut prev = self.last_hash.clone();
        for (i, (event, more)) in events.into_iter().enumerate() {
            let mut line = Line::new();
            line.insert("n".into(), (self.lines.len() + 1 + i).into());
            line.insert("at".into(), at.as_str().into());
            line.insert("event".into(), event.into());
            line.extend(more);
            line.insert("prev".into(), prev.into());
            let body = Value::Object(line).to_string();
            prev = sha(body.as_bytes());
            text += &format!("{},\"hash\":\"{prev}\"}}\n", &body[..body.len() - 1]);
        }
        Ok(text)
    }
}

/// The hash that this line should carry: of the exact text before it.
fn own_hash(line: &[u8]) -> String {
    const TAIL: usize = r#","hash":""}"#.len() + 64;
    let body = &line[..line.len().saturating_sub(TAIL)];
    sha(&[body, b"}"].concat())
}

/// The open file, locked against other programs until it is dropped.
#[derive(Debug)]
pub struct Held {
    file: File,
    bytes: Vec<u8>,
    pub content: Content,
}

impl Held {
    /// `new`: the file may not exist yet.
    pub fn take(folder: &Path, new: bool) -> Result<Self, String> {
        let path = folder.join(FILE);
        let file = OpenOptions::new().read(true).append(true).create(new).open(&path);
        let mut file = file.map_err(|e| told(folder, e))?;
        file.lock().map_err(|e| told(folder, e))?;
        let (bytes, content) = read(folder, &mut file)?;
        Ok(Self { file, bytes, content })
    }

    pub fn add(&mut self, now: i64, event: &str, more: Line) -> Result<(), String> {
        let text = self.content.next(now, event, more)?;
        let mut bytes = self.bytes.clone();
        bytes.extend(text.as_bytes());
        let content = Content::parse(&bytes)?; // what can't be read again is never written
        self.file
            .write_all(text.as_bytes())
            .and_then(|()| self.file.sync_all())
            .map_err(|e| format!("the ledger: {e}"))?;
        (self.bytes, self.content) = (bytes, content);
        Ok(())
    }
}

/// For who only looks.
pub fn content(folder: &Path) -> Result<Content, String> {
    let mut file = File::open(folder.join(FILE)).map_err(|e| told(folder, e))?;
    file.lock_shared().map_err(|e| told(folder, e))?;
    Ok(read(folder, &mut file)?.1)
}

fn read(folder: &Path, file: &mut File) -> Result<(Vec<u8>, Content), String> {
    let mut bytes = Vec::new();
    file.read_to_end(&mut bytes).map_err(|e| told(folder, e))?;
    let content = Content::parse(&bytes).map_err(|why| format!("{}: {why}", folder.join(FILE).display()))?;
    Ok((bytes, content))
}

fn told(folder: &Path, e: io::Error) -> String {
    match e.kind() {
        io::ErrorKind::NotFound => format!("no book was opened in {}", folder.display()),
        _ => format!("{}: {e}", folder.join(FILE).display()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn text(name: &str, value: &str) -> Line {
        Line::from_iter([(name.to_owned(), value.into())])
    }

    fn with(before: &[u8], event: &str, more: Line) -> Vec<u8> {
        let next = Content::parse(before).unwrap().next(1000, event, more).unwrap();
        [before, next.as_bytes()].concat()
    }

    fn three() -> Vec<u8> {
        let one = with(b"", "open", text("name", "a"));
        let two = with(&one, "run", text("what", "x, ö and \"y\""));
        with(&two, "run", text("what", "z"))
    }

    fn events(bytes: &[u8]) -> Vec<String> {
        let lines = Content::parse(bytes).unwrap().lines;
        lines.iter().map(|l| l["event"].as_str().unwrap().to_owned()).collect()
    }

    /// Where the third line begins.
    fn third(bytes: &[u8]) -> usize {
        bytes[..bytes.len() - 1].iter().rposition(|&b| b == b'\n').unwrap() + 1
    }

    /// The power fails after any number of bytes of the last line. Twice in a row, too.
    #[test]
    fn an_unfinished_line_harms_nothing() {
        let whole = three();
        for end in third(&whole)..whole.len() {
            let cut = &whole[..end];
            let next = with(cut, "run", text("what", "next"));
            assert!(next.starts_with(cut), "nothing is removed");
            let unfinished = third(&whole) < end && end < whole.len() - 1;
            let expected: &[&str] = match (unfinished, end == whole.len() - 1) {
                (true, _) => &["open", "run", "cut", "run"],
                (_, true) => &["open", "run", "run", "run"], // only its line end was missing
                _ => &["open", "run", "run"],
            };
            assert_eq!(events(&next), expected, "after {end} bytes");
            for end in (cut.len()..next.len()).step_by(7) {
                let again = with(&next[..end], "run", text("what", "last"));
                assert!(again.starts_with(&next[..end]));
                assert_eq!(
                    Content::parse(&again).unwrap().lines.last().unwrap()["what"],
                    "last",
                    "after {end} bytes"
                );
            }
        }
    }

    /// Windows can lengthen a file before its content arrives.
    #[test]
    fn a_line_full_of_zeros_is_unfinished() {
        let whole = three();
        for from in [third(&whole), third(&whole) + 20] {
            for to in [whole.len(), whole.len() - 1, from + 5] {
                let mut zeros = whole.clone();
                zeros[from..to].fill(0);
                assert_eq!(events(&with(&zeros, "run", Line::new())), ["open", "run", "cut", "run"]);
            }
        }
    }

    #[test]
    fn a_changed_ledger_is_refused() {
        let whole = String::from_utf8(three()).unwrap();
        let lines: Vec<&str> = whole.split_inclusive('\n').collect();
        let cases = [
            ("a word in the middle", whole.replace("x, ö", "x, o")),
            ("a word in the last line", whole.replace("\"z\"", "\"y\"")),
            ("a hash", whole.replace("\"hash\":\"", "\"hash\":\"0")),
            ("no hash at all", whole.clone() + "{}\n"),
            ("the first line is gone", lines[1..].concat()),
            ("a line in the middle is gone", [lines[0], lines[2]].concat()),
            ("two lines swapped", [lines[0], lines[2], lines[1]].concat()),
            ("a line twice", [lines[0], lines[1], lines[1], lines[2]].concat()),
            (
                "a line in the middle can't be read",
                [lines[0], &lines[1][1..], lines[2]].concat(),
            ),
            (
                "a line that isn't ours in the middle",
                [lines[0], "remark\n", lines[1], lines[2]].concat(),
            ),
        ];
        for (what, text) in cases {
            assert_ne!(text, whole, "{what}");
            assert!(
                Content::parse(text.as_bytes()).unwrap_err().contains("changed"),
                "{what}"
            );
        }
    }

    /// Someone who changes a line and gives it a new hash has to change every line after it, and Git shows that.
    #[test]
    fn a_new_hash_does_not_hide_a_change() {
        let whole = String::from_utf8(three()).unwrap();
        let lines: Vec<&str> = whole.split_inclusive('\n').collect();
        let forged = |line: &str, from: &str, to: &str| {
            let line = line.trim_end().replace(from, to);
            let hash = own_hash(line.as_bytes());
            format!("{}{hash}\"}}\n", &line[..line.len() - 66])
        };
        let same = [lines[0], lines[1], &forged(lines[2], "?", "!")].concat();
        assert_eq!(same, whole);
        let middle = [lines[0], &forged(lines[1], "x, ö", "x, o"), lines[2]].concat();
        let number = [lines[0], lines[1], &forged(lines[2], "\"n\":3", "\"n\":4")].concat();
        for text in [middle, number] {
            assert!(
                Content::parse(text.as_bytes())
                    .unwrap_err()
                    .contains("line 3 was changed"),
                "{text}"
            );
        }
    }

    /// What was skipped is still there and can't be changed afterwards. Nor can a sound line be declared skipped.
    #[test]
    fn a_skipped_line_stays_as_it_was() {
        let whole = three();
        let next = with(&whole[..third(&whole) + 30], "run", Line::new());
        let mut changed = next.clone();
        changed[third(&whole) + 20] ^= 1;
        assert!(Content::parse(&changed).is_err());
        let mut gone = next.clone();
        gone.drain(third(&whole)..third(&whole) + 31);
        assert!(Content::parse(&gone).is_err());
        let false_cut = with(&whole, "cut", text("skipped", &sha(b"")));
        assert!(Content::parse(&false_cut).is_err());
    }

    #[test]
    fn windows_line_ends_change_nothing() {
        let whole = String::from_utf8(three()).unwrap();
        for text in [whole.as_str(), &whole[..whole.len() - 90]] {
            let windows = text.replace('\n', "\r\n").into_bytes();
            let next = with(&windows, "run", Line::new());
            assert_eq!(events(&next).last().unwrap(), "run");
            assert_eq!(events(&next), events(&with(text.as_bytes(), "run", Line::new())));
        }
    }

    #[test]
    fn a_clock_that_went_back_is_noticed() {
        let content = Content::parse(&three()).unwrap();
        assert!(content.next(999, "run", Line::new()).unwrap_err().contains("clock"));
        assert!(content.next(1000, "run", Line::new()).is_ok());
    }
}
