//! Writing: files in blocks, and the journal. Nothing that exists is ever changed, only the journal grows.

use std::{
    collections::BTreeMap,
    fs::{self, File, OpenOptions},
    io::{self, Read, Seek, SeekFrom, Write},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    time::{Duration, Instant},
};

use flate2::{Compression, write::GzEncoder};
use serde_json::{Value, json};

use crate::{
    format::{Damage, Feed, JOURNAL, Kind, Line, VERSION, read},
    time::{DAY, day, day_start, hour},
};

/// How often a file is forced from Windows' memory to the disk. A power cut loses at most this.
const SYNC_EVERY: Duration = Duration::from_secs(60);

/// The open file of one kind, and the block that is still in memory.
pub struct Shelf {
    root: PathBuf,
    feed: Feed,
    kind: Kind,
    contracts: Vec<String>,
    /// Decides the name of the next file.
    hour_of: i64,
    file: Option<File>,
    synced: Instant,
    rows: BTreeMap<String, String>,
    size: usize,
    marks: Vec<(i64, i64)>,
}

impl Shelf {
    pub fn new(root: &Path, feed: Feed, kind: Kind, at: i64) -> Shelf {
        Shelf {
            root: root.to_owned(),
            feed,
            kind,
            contracts: Vec::new(),
            hour_of: at,
            file: None,
            synced: Instant::now(),
            rows: BTreeMap::new(),
            size: 0,
            marks: Vec::new(),
        }
    }

    pub fn kind(&self) -> Kind {
        self.kind
    }

    /// `line` ends without a line break.
    pub fn row(&mut self, contract: &str, line: &str) {
        let rows = match self.rows.get_mut(contract) {
            Some(rows) => rows,
            None => self.rows.entry(contract.to_owned()).or_default(),
        };
        rows.push_str(line);
        rows.push('\n');
        self.size += line.len() + 1;
    }

    pub fn mark(&mut self, from: i64, to: i64) {
        self.marks.push((from, to));
    }

    /// How much waits in memory.
    pub fn size(&self) -> usize {
        self.size
    }

    /// Writes what waits as one block and returns its size on the disk.
    pub fn flush(&mut self) -> io::Result<u64> {
        if self.rows.is_empty() && self.marks.is_empty() {
            return Ok(0);
        }
        let mut text = String::with_capacity(self.size + 1000);
        let mut file = match self.file.take() {
            Some(file) => file,
            None => {
                let head = json!({
                    "format": VERSION,
                    "kind": self.kind.name(),
                    "columns": self.kind.columns(),
                    "rule": self.kind.rule(),
                    "contracts": self.contracts,
                    "program": concat!("recorder ", env!("CARGO_PKG_VERSION")),
                });
                text.push_str(&format!("{head}\n"));
                self.create()?
            }
        };
        for rows in std::mem::take(&mut self.rows).values() {
            text.push_str(rows);
        }
        for (from, to) in self.marks.drain(..) {
            text.push_str(&format!("={from},{to}\n"));
        }
        self.size = 0;
        let mut block = GzEncoder::new(Vec::new(), Compression::default());
        block.write_all(text.as_bytes())?;
        let block = block.finish()?;
        file.write_all(&block)?;
        if self.synced.elapsed() >= SYNC_EVERY {
            file.sync_data()?;
            self.synced = Instant::now();
        }
        self.file = Some(file);
        Ok(block.len() as u64)
    }

    /// Ends the file. What comes next goes into a new one, named after the hour of `at`.
    pub fn next_file(&mut self, at: i64) -> io::Result<u64> {
        let written = self.flush()?;
        if let Some(file) = self.file.take() {
            file.sync_data()?;
        }
        self.hour_of = at;
        Ok(written)
    }

    /// For the first line of the files from now on.
    pub fn contracts(&mut self, contracts: Vec<String>, at: i64) -> io::Result<u64> {
        let written = self.next_file(at)?;
        self.contracts = contracts;
        Ok(written)
    }

    fn create(&self) -> io::Result<File> {
        let folder = self.root.join(day(self.hour_of));
        fs::create_dir_all(&folder)?;
        let name = format!("{}-{:02}", self.feed.files(self.kind), hour(self.hour_of));
        for part in 1..10_000 {
            let name = match part {
                1 => format!("{name}.csv.gz"),
                _ => format!("{name}-{part}.csv.gz"),
            };
            match OpenOptions::new().write(true).create_new(true).open(folder.join(name)) {
                Err(e) if e.kind() == io::ErrorKind::AlreadyExists => {}
                done => return done,
            }
        }
        Err(io::Error::other("far too many files for one hour"))
    }
}

/// Adds one line to a file of lines, on the disk when this returns. A line that a crash left half written stays
/// as it is, and the new one begins on a line of its own.
pub fn add_line(path: &Path, line: &Value) -> io::Result<()> {
    if let Some(folder) = path.parent() {
        fs::create_dir_all(folder)?;
    }
    let mut file = OpenOptions::new().read(true).append(true).create(true).open(path)?;
    let mut text = String::new();
    if file.metadata()?.len() > 0 {
        let mut last = [0];
        file.seek(SeekFrom::End(-1))?;
        file.read_exact(&mut last)?;
        if last != *b"\n" {
            text.push('\n');
        }
    }
    text.push_str(&format!("{line}\n"));
    file.write_all(text.as_bytes())?;
    file.sync_data()
}

/// The lines of such a file, and how many can't be read. No file, no lines.
pub fn read_lines(path: &Path) -> io::Result<(Vec<Value>, usize)> {
    let data = match fs::read(path) {
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok((Vec::new(), 0)),
        other => other?,
    };
    let (mut lines, mut bad) = (Vec::new(), 0);
    for line in String::from_utf8_lossy(&data).lines().filter(|l| !l.is_empty()) {
        match serde_json::from_str(line) {
            Ok(value) => lines.push(value),
            Err(_) => bad += 1,
        }
    }
    Ok((lines, bad))
}

/// Writes a journal line into the folder of every day from `from` to `to`, so that no day hides a gap it lies in.
pub fn journal(root: &Path, from: i64, to: i64, line: &Value) -> io::Result<()> {
    // After more than a year without the recorder, the days in between get no folder.
    let first = day_start(from).max(day_start(to) - 400 * DAY);
    let mut at = first;
    while at <= to {
        add_line(&root.join(day(at)).join(JOURNAL), line)?;
        at += DAY;
    }
    Ok(())
}

/// The recorded days, oldest first.
pub fn days(root: &Path) -> Vec<String> {
    let Ok(entries) = fs::read_dir(root) else {
        return Vec::new();
    };
    let mut days = entries
        .filter_map(|e| e.ok()?.file_name().into_string().ok())
        .filter(|name| crate::time::parse_day(name).is_some())
        .collect::<Vec<_>>();
    days.sort();
    days
}

/// The files of a day with their kinds, in the order of their names.
pub fn files(folder: &Path) -> Vec<(Feed, Kind, PathBuf)> {
    let Ok(entries) = fs::read_dir(folder) else {
        return Vec::new();
    };
    let mut files = entries
        .filter_map(|e| {
            let name = e.ok()?.file_name().into_string().ok()?;
            let (feed, kind) = Feed::of_file(&name)?;
            Some((feed, kind, folder.join(name)))
        })
        .collect::<Vec<_>>();
    files.sort();
    files
}

pub fn read_file(path: &Path, each: &mut dyn FnMut(Line)) -> io::Result<Vec<Damage>> {
    Ok(read(&fs::read(path)?, each))
}

/// How far the files of this kind go: the end of their last mark. Only the newest hour that has one is read.
pub fn last_mark(root: &Path, feed: Feed, kind: Kind) -> Option<i64> {
    for day in days(root).iter().rev() {
        let mut hours: BTreeMap<String, Vec<PathBuf>> = BTreeMap::new();
        let mine = files(&root.join(day));
        for (.., path) in mine.into_iter().filter(|(f, k, _)| (*f, *k) == (feed, kind)) {
            let name = path.file_name().unwrap_or_default().to_string_lossy();
            let hour = name.chars().skip(feed.files(kind).len() + 1).take(2).collect();
            hours.entry(hour).or_default().push(path);
        }
        for paths in hours.values().rev() {
            let mut last = None;
            for path in paths {
                // A file that can't be opened counts as nothing, so the gap gets longer and not shorter.
                let _ = read_file(path, &mut |line| {
                    if let Line::Watched(_, to) = line {
                        last = last.max(Some(to));
                    }
                });
            }
            if last.is_some() {
                return last;
            }
        }
    }
    None
}

/// The size of everything in a day's folder.
pub fn size_of(folder: &Path) -> u64 {
    let Ok(entries) = fs::read_dir(folder) else {
        return 0;
    };
    entries.filter_map(|e| Some(e.ok()?.metadata().ok()?.len())).sum()
}

/// Windows starts the program without a console window.
#[cfg(windows)]
pub const NO_WINDOW: u32 = 0x0800_0000;

/// Free bytes on the disk that holds `folder`.
///
/// The standard library can't say, and calling Windows directly needs `unsafe`, which this workspace refuses. So a
/// PowerShell without a window is asked. It takes a fifth of a second, every ten minutes.
pub fn free(folder: &Path) -> Option<u64> {
    let folder = std::path::absolute(folder).ok()?;
    let system = std::env::var_os("SystemRoot")?;
    let shell = Path::new(&system).join(r"System32\WindowsPowerShell\v1.0\powershell.exe");
    let mut ask = Command::new(shell);
    ask.args(["-NoProfile", "-NonInteractive", "-Command"])
        .arg("[IO.DriveInfo]::new($env:RECORDER_DISK).AvailableFreeSpace")
        .env("RECORDER_DISK", folder)
        .stdin(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    std::os::windows::process::CommandExt::creation_flags(&mut ask, NO_WINDOW);
    let answer = ask.output().ok()?;
    String::from_utf8(answer.stdout).ok()?.trim().parse().ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::time::{HOUR, parse_day};

    fn folder(name: &str) -> PathBuf {
        let folder = std::env::temp_dir().join(format!("recorder-disk-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&folder);
        fs::create_dir_all(&folder).unwrap();
        folder
    }

    #[test]
    fn a_new_hour_and_a_restart_begin_new_files_and_leave_the_old_ones() {
        let root = folder("files");
        let at = parse_day("2026-12-31").unwrap() + 23 * HOUR;
        for _ in 0..2 {
            let mut shelf = Shelf::new(&root, Feed::Book(2), Kind::Best, at);
            shelf.row("B", "2,b");
            shelf.row("A", "3,a");
            shelf.row("B", "4,b");
            shelf.mark(1, 5);
            assert!(shelf.flush().unwrap() > 0);
            assert_eq!(shelf.flush().unwrap(), 0);
            shelf.next_file(at + HOUR).unwrap();
            shelf.mark(5, 6);
            shelf.flush().unwrap();
        }
        let names = |day: &str| {
            files(&root.join(day))
                .iter()
                .map(|(.., path)| path.file_name().unwrap().to_str().unwrap().to_owned())
                .collect::<Vec<_>>()
        };
        assert_eq!(names("2026-12-31"), ["best2-23-2.csv.gz", "best2-23.csv.gz"]);
        assert_eq!(names("2027-01-01"), ["best2-00-2.csv.gz", "best2-00.csv.gz"]);
        let mut seen = Vec::new();
        let path = root.join("2026-12-31").join("best2-23.csv.gz");
        read_file(&path, &mut |line| match line {
            Line::Row(row) => seen.push(row.to_owned()),
            Line::Watched(from, to) => seen.push(format!("{from}-{to}")),
            Line::Head(head) => assert_eq!(head["columns"], Kind::Best.columns()),
        })
        .unwrap();
        assert_eq!(seen, ["3,a", "2,b", "4,b", "1-5"]);
        assert_eq!(last_mark(&root, Feed::Book(2), Kind::Best), Some(6));
        // A last hour in which nothing could be read is passed over, whatever its files are called.
        fs::write(root.join("2027-01-01").join("best2-01.csv.gz"), "nothing").unwrap();
        assert_eq!(last_mark(&root, Feed::Book(2), Kind::Best), Some(6));
        assert_eq!(last_mark(&root, Feed::Book(2), Kind::Depth), None);
        assert_eq!(last_mark(&root, Feed::Book(1), Kind::Best), None);
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_half_written_line_stays_and_costs_no_other() {
        let root = folder("lines");
        let path = root.join("a.jsonl");
        add_line(&path, &json!({"n": 1})).unwrap();
        let mut file = OpenOptions::new().append(true).open(&path).unwrap();
        file.write_all(b"{\"n\":").unwrap();
        add_line(&path, &json!({"n": 2})).unwrap();
        assert_eq!(read_lines(&path).unwrap(), (vec![json!({"n": 1}), json!({"n": 2})], 1));
        assert_eq!(read_lines(&root.join("none")).unwrap(), (vec![], 0));
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_gap_is_written_into_every_day_it_touches() {
        let root = folder("days");
        let day = parse_day("2027-03-01").unwrap();
        journal(&root, day - HOUR, day + DAY, &json!({"what": "gap"})).unwrap();
        assert_eq!(days(&root), ["2027-02-28", "2027-03-01", "2027-03-02"]);
        for day in days(&root) {
            assert_eq!(read_lines(&root.join(day).join(JOURNAL)).unwrap().0.len(), 1);
        }
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn the_free_space_of_this_disk_is_known() {
        assert!(free(&std::env::temp_dir()).unwrap() > 1_000_000);
    }
}
