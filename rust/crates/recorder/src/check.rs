//! Reads a day back: how much there is, when nothing was watched, and whether every such gap was written down.
//!
//! It believes the marks in the files, not the journal. The journal only has to explain what the marks leave open.
//! It counts and measures times. No price is shown.

use std::{collections::BTreeMap, fmt::Write, fs, path::Path};

use serde_json::Value;

use crate::{
    disk::{files, read_file, read_lines},
    format::{CONTRACTS, Feed, JOURNAL, Kind, Line},
    is_running,
    spans::{Span, length, merged, without},
    time::{DAY, SECOND, parse_day, span, stamp},
};

/// The newest block is still in memory while the recorder runs.
const STILL_COMING: i64 = 30 * SECOND;

#[derive(Default)]
struct Found {
    files: usize,
    bytes: u64,
    rows: u64,
    unreadable: u64,
    by_contract: BTreeMap<String, u64>,
    marks: Vec<Span>,
    times: Vec<Span>,
    /// How many rows took so many milliseconds from Binance to us. Everything above a minute counts as a minute.
    delays: BTreeMap<i64, u64>,
}

pub struct Report {
    pub text: String,
    /// Gaps that nobody wrote down, and files that are damaged in the middle.
    pub faults: usize,
    pub rows: BTreeMap<&'static str, u64>,
    /// Unwatched and explained: from, to, why. For each feed.
    pub gaps: Vec<(String, i64, i64, String)>,
    pub unexplained: Vec<(String, i64, i64)>,
}

/// `now` is our time, so that a day that isn't over is judged up to now.
pub fn check(root: &Path, day: &str, now: i64) -> Result<Report, String> {
    let start = parse_day(day).ok_or_else(|| format!("not a day: {day}"))?;
    let folder = root.join(day);
    if !folder.is_dir() {
        return Err(format!(
            "nothing was recorded on {day}: {} doesn't exist",
            folder.display()
        ));
    }
    let why = |e: std::io::Error| format!("{day}: {e}");
    let (journal, bad_lines) = read_lines(&folder.join(JOURNAL)).map_err(why)?;
    let mut text = String::new();
    let mut faults = 0;
    let mut say = |line: String| writeln!(text, "{line}").expect("text grows");
    say(format!("{day} in {}", root.display()));

    // Everything in the files.
    let mut parts: BTreeMap<(Feed, Kind), Found> = BTreeMap::new();
    let mut damaged = Vec::new();
    for (feed, kind, path) in files(&folder) {
        let found = parts.entry((feed, kind)).or_default();
        found.files += 1;
        found.bytes += fs::metadata(&path).map_err(why)?.len();
        let damage = read_file(&path, &mut |line| found.add(kind, &line)).map_err(why)?;
        let name = path.file_name().unwrap_or_default().to_string_lossy().into_owned();
        damaged.extend(damage.into_iter().map(|d| (name.clone(), d)));
    }
    let mut kinds: BTreeMap<Kind, Found> = BTreeMap::new();
    for ((_, kind), part) in &parts {
        kinds.entry(*kind).or_default().add_up(part);
    }
    say(format!(
        "{:<14}{:>7}{:>10}{:>12}{:>11}  {:<21}",
        "kind", "files", "MB", "rows", "contracts", "way here (ms)"
    ));
    for (kind, found) in &kinds {
        let delays = match kind {
            Kind::Iex => String::new(),
            _ => format!(
                "half {}, 99% {}, most {}",
                found.delay(0.5),
                found.delay(0.99),
                found.delay(1.0)
            ),
        };
        say(format!(
            "{:<14}{:>7}{:>10.1}{:>12}{:>11}  {delays}",
            kind.name(),
            found.files,
            found.bytes as f64 / 1e6,
            found.rows,
            found.by_contract.len()
        ));
        if found.unreadable > 0 {
            faults += 1;
            say(format!("  {} rows of {} make no sense", found.unreadable, kind.name()));
        }
    }

    // What wasn't watched, and what the journal says about it.
    let running = is_running(root);
    let end = (start + DAY).min(now);
    let (mut gaps, mut unexplained) = (Vec::new(), Vec::new());
    let known = |feed: &Feed| {
        let kind = feed.kinds()[0];
        journal.iter().any(|l| l["feed"] == feed.name()) || parts.contains_key(&(*feed, kind))
    };
    let wanted: Vec<Feed> = Feed::all().filter(known).collect();
    if wanted.is_empty() {
        faults += 1;
        say("NEITHER FILES NOR A JOURNAL".to_owned());
    }
    for feed in wanted {
        let mut shown = None;
        let told = told(&journal, feed, end);
        for &kind in feed.kinds() {
            let marks = parts
                .get(&(feed, kind))
                .map(|f| merged(f.marks.clone()))
                .unwrap_or_default();
            // A gap can lie inside of a mark, when there was a doubt.
            let real: Vec<Span> = told.iter().filter(|t| t.sure).map(|t| (t.from, t.to)).collect();
            let doubted = merged(real);
            let watched: Vec<Span> = marks.iter().flat_map(|&mark| without(mark, &doubted)).collect();
            let dark = without((start, end), &merged(watched.clone()));
            if shown.as_ref() == Some(&dark) {
                continue; // the same as for the kind before
            }
            shown = Some(dark.clone());
            let explained = merged(told.iter().map(|t| (t.from, t.to)).collect());
            say(String::new());
            let share = 100.0 * (1.0 - length(&dark) as f64 / (end - start).max(1) as f64);
            say(format!(
                "{} ({}): watched {share:.2}% of {}",
                feed.name(),
                kind.name(),
                span(end - start)
            ));
            for reason in &told {
                let inside: Vec<Span> = dark
                    .iter()
                    .map(|&(from, to)| (from.max(reason.from), to.min(reason.to)))
                    .filter(|(from, to)| from < to)
                    .collect();
                if let (Some(first), Some(last)) = (inside.first(), inside.last()) {
                    let what = if reason.rest { "closed" } else { "gap   " };
                    say(format!(
                        "  {what} {} to {}, {}: {}",
                        stamp(first.0),
                        stamp(last.1),
                        span(last.1 - first.0),
                        reason.why
                    ));
                    if kind == feed.kinds()[0] && !reason.rest {
                        gaps.push((feed.name(), first.0, last.1, reason.why.clone()));
                    }
                }
            }
            for &hole in &dark {
                for (from, to) in without(hole, &explained) {
                    if running && to == end && to - from < STILL_COMING {
                        say(format!("  the last {} are still in memory", span(to - from)));
                    } else {
                        faults += 1;
                        say(format!(
                            "  NOT WRITTEN DOWN: {} to {}, {}",
                            stamp(from),
                            stamp(to),
                            span(to - from)
                        ));
                        unexplained.push((feed.name(), from, to));
                    }
                }
            }
            if let Some(found) = parts.get(&(feed, kind)) {
                let (longest, from) = found.longest_silence(&watched);
                if longest > 0 {
                    say(format!(
                        "  longest watched time without a row: {} from {}",
                        span(longest),
                        stamp(from)
                    ));
                }
            }
        }
    }

    // Everything else the journal knows.
    say(String::new());
    let count = |what: &str| journal.iter().filter(|l| l["what"] == what).count();
    say(format!(
        "journal: {} starts, {} stops, {} connections opened, {} ended unplanned",
        count("start"),
        count("stop"),
        count("connected"),
        journal
            .iter()
            .filter(|l| l["what"] == "disconnected" && l["planned"] == false)
            .count()
    ));
    // By Binance's clock more can be missing than by ours: what was on its way when a late connection broke.
    let mut missing: BTreeMap<&str, i64> = BTreeMap::new();
    for line in journal.iter().filter(|l| l["what"] == "gap") {
        if let (Some(feed), Some(from), Some(to)) = (
            line["feed"].as_str(),
            line["event_from"].as_i64(),
            line["event_to"].as_i64(),
        ) {
            *missing.entry(feed).or_default() += (to - from).max(0);
        }
    }
    for (feed, ms) in missing {
        say(format!(
            "{feed}: {} of Binance's own time are missing in the gaps between two messages",
            span(ms)
        ));
    }
    let lost: u64 = journal
        .iter()
        .filter(|l| l["what"] == "lost")
        .filter_map(|l| l["times"].as_u64())
        .sum();
    say(format!(
        "lost snapshots by Binance's own numbers: {lost} places in {} lines",
        count("lost")
    ));
    let unreadable: u64 = journal
        .iter()
        .filter(|l| l["what"] == "unreadable")
        .filter_map(|l| l["messages"].as_u64())
        .sum();
    say(format!("unreadable messages: {unreadable}"));
    let quiet: Vec<&str> = journal
        .iter()
        .filter(|l| l["what"] == "quiet")
        .filter_map(|l| l["contract"].as_str())
        .collect();
    if !quiet.is_empty() {
        say(format!(
            "contracts that were silent for over a minute while others weren't: {}",
            quiet.join(", ")
        ));
    }
    let delays = journal
        .iter()
        .filter(|l| l["what"] == "clock")
        .filter_map(|l| l["least_delay_ms"].as_i64());
    let (low, high) = delays.fold((i64::MAX, i64::MIN), |(low, high), d| (low.min(d), high.max(d)));
    if low <= high {
        say(format!(
            "clock: the shortest way here in ten minutes was {low} to {high} ms (way and clock difference together)"
        ));
    }
    for line in journal.iter().filter(|l| {
        [
            "clock-step",
            "stood-still",
            "thinner",
            "thrifty",
            "thrifty-over",
            "note",
        ]
        .iter()
        .any(|w| l["what"] == *w)
    }) {
        let shown = line["text"].as_str().map_or_else(
            || match line["ms"].as_i64() {
                Some(ms) => format!("this PC's clock jumped by {ms} ms"),
                None => "this PC slept or the program stood still".to_owned(),
            },
            str::to_owned,
        );
        say(format!("{}: {shown}", line["time"].as_str().unwrap_or("?")));
    }
    if bad_lines > 0 {
        say(format!(
            "{bad_lines} lines of the journal can't be read (a crash leaves one)"
        ));
    }
    for (name, damage) in &damaged {
        let what = if damage.cut { "is cut off" } else { "IS DAMAGED" };
        faults += usize::from(!damage.cut);
        say(format!(
            "{name} {what} at byte {}, {} bytes can't be used",
            damage.at, damage.bytes
        ));
    }
    let (lists, _) = read_lines(&folder.join(CONTRACTS)).map_err(why)?;
    if let Some(list) = lists.last() {
        let names = |kind: &str| {
            let all = list[kind].as_array().into_iter().flatten();
            all.filter_map(|c| c["contract"].as_str()).collect::<Vec<_>>().join(" ")
        };
        say(format!("coins: {}\nstocks: {}", names("coins"), names("stocks")));
    }
    let all_contracts = |kind: Kind| {
        let mut all: Vec<_> = kinds.get(&kind).into_iter().flat_map(|f| &f.by_contract).collect();
        all.sort_by_key(|(_, rows)| std::cmp::Reverse(**rows));
        all.iter()
            .map(|(name, rows)| format!("{name} {rows}"))
            .collect::<Vec<_>>()
    };
    say(format!("rows of best prices: {}", all_contracts(Kind::Best).join(", ")));
    let most = all_contracts(Kind::Liquidations);
    say(format!("most liquidations: {}", most[..most.len().min(10)].join(", ")));
    say(String::new());
    say(match faults {
        0 => "Every gap is written down.".to_owned(),
        n => format!("{n} FAULTS"),
    });
    Ok(Report {
        text,
        faults,
        rows: kinds.iter().map(|(kind, found)| (kind.name(), found.rows)).collect(),
        gaps,
        unexplained,
    })
}

struct Told {
    from: i64,
    to: i64,
    why: String,
    rest: bool,
    /// Nothing is known in it, even where the files have a mark. Otherwise it only explains what has no mark.
    sure: bool,
}

/// What the journal says about a feed. An open gap without an end lasts until now, or until the next line about it.
fn told(journal: &[Value], feed: Feed, end: i64) -> Vec<Told> {
    let mut told: Vec<Told> = Vec::new();
    let mut open: Option<Told> = None;
    let mut stopped = None;
    for line in journal {
        let what = line["what"].as_str().unwrap_or_default();
        match what {
            "stop" => {
                let why = line["why"].as_str().unwrap_or("stopped").to_owned();
                stopped = line["at"].as_i64().map(|at| (at, why));
            }
            "start" => stopped = None,
            _ => {}
        }
        if line["feed"] != feed.name() {
            continue;
        }
        let Some(from) = line["from"].as_i64() else {
            continue;
        };
        let why = line["why"].as_str().unwrap_or("no reason given").to_owned();
        let rest = what.starts_with("rest");
        match what {
            "gap-open" | "rest-open" => {
                open = Some(Told {
                    from,
                    to: end,
                    why,
                    rest,
                    sure: false,
                });
            }
            "gap" | "rest" => {
                open = None;
                if let Some(to) = line["to"].as_i64() {
                    told.push(Told {
                        from,
                        to,
                        why,
                        rest,
                        sure: !rest,
                    });
                }
            }
            _ => {}
        }
    }
    told.extend(open);
    // A clean stop writes its last block just before. What is dark after that, and after the last gap, is the stop's.
    if let Some((at, why)) = stopped {
        let last_gap = told.iter().map(|t| t.to).filter(|&to| to <= at).max();
        told.push(Told {
            from: (at - STILL_COMING).max(last_gap.unwrap_or(0)),
            to: end,
            why: format!("the recorder stopped: {why}"),
            rest: false,
            sure: false,
        });
    }
    told
}

impl Found {
    /// Adds the numbers of another part, for the table. Marks and times stay with their part.
    fn add_up(&mut self, part: &Found) {
        self.files += part.files;
        self.bytes += part.bytes;
        self.rows += part.rows;
        self.unreadable += part.unreadable;
        for (contract, rows) in &part.by_contract {
            *self.by_contract.entry(contract.clone()).or_default() += rows;
        }
        for (delay, rows) in &part.delays {
            *self.delays.entry(*delay).or_default() += rows;
        }
    }

    fn add(&mut self, kind: Kind, line: &Line) {
        let row = match line {
            Line::Watched(from, to) => return self.marks.push((*from, *to)),
            Line::Head(_) => return,
            Line::Row(row) => row,
        };
        self.rows += 1;
        let mut fields = row.split(',');
        let ours = fields.next().and_then(|f| f.parse::<i64>().ok());
        let event = fields.next().and_then(|f| f.parse::<i64>().ok());
        // The contract stands behind `trade`, in `iex` behind the quote's time.
        let contract = if kind == Kind::Iex {
            fields.next()
        } else {
            fields.nth(1)
        };
        let (Some(ours), Some(contract)) = (ours, contract) else {
            self.unreadable += 1;
            return;
        };
        match self.by_contract.get_mut(contract) {
            Some(rows) => *rows += 1,
            None => {
                self.by_contract.insert(contract.to_owned(), 1);
            }
        }
        if let Some(event) = event {
            *self.delays.entry((ours - event).clamp(-60_000, 60_000)).or_default() += 1;
        } else if kind != Kind::Iex {
            self.unreadable += 1;
        }
        // Rows come contract by contract. Seconds are enough to find a silence, and they stay few.
        let second = ours.div_euclid(SECOND);
        match self.times.last_mut() {
            Some(last) if last.0 <= second && second <= last.1 + 1 => last.1 = last.1.max(second),
            _ => self.times.push((second, second)),
        }
        if self.times.len() > 200_000 {
            self.join_times();
        }
    }

    fn join_times(&mut self) {
        let ends = self.times.drain(..).map(|(from, to)| (from, to + 1)).collect();
        self.times = merged(ends).into_iter().map(|(from, to)| (from, to - 1)).collect();
    }

    /// The delay that this share of the rows doesn't pass.
    fn delay(&self, share: f64) -> i64 {
        let all: u64 = self.delays.values().sum();
        let (mut seen, wanted) = (0, share * all as f64);
        for (&delay, &rows) in &self.delays {
            seen += rows;
            if seen as f64 >= wanted {
                return delay;
            }
        }
        0
    }

    /// The longest time without any row that lies within watched time, to the second, and where it began.
    fn longest_silence(&self, watched: &[Span]) -> (i64, i64) {
        let rows = self
            .times
            .iter()
            .map(|(from, to)| (from * SECOND, (to + 1) * SECOND))
            .collect();
        let rows = merged(rows);
        let silent = merged(watched.to_vec())
            .into_iter()
            .flat_map(|mark| without(mark, &rows));
        silent.map(|(from, to)| (to - from, from)).max().unwrap_or((0, 0))
    }
}
