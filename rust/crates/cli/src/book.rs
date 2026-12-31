//! `lab paper`: a paper book from its protocol page to its last trade.
//!
//! Which rules a book may name is decided in `rules`. So far there are only made-up ones, so no real book can be opened.

use std::{
    path::Path,
    process::ExitCode,
    time::{SystemTime, UNIX_EPOCH},
};

use lab_core::{day::Day, rules::repository};
use paper::{Book, Drift, Page, Program, Rules};

use crate::made_up::{self, MadeUp};

pub const HELP: &str = "\
lab paper open <folder>         start the book whose PROTOCOL.md is in this folder, before its first day
lab paper run <folder>          add what its rules have done since; ends with code 3 if something logged has changed
lab paper show <folder>         the book so far
lab paper end <folder> <why>    end it early, for good";

/// The rules that a protocol page names.
fn rules(page: &Page, folder: &Path) -> Result<Box<dyn Rules>, String> {
    match page.block.rules.as_str() {
        made_up::NAME => {
            let folder = folder
                .canonicalize()
                .map_err(|e| format!("{}: {e}", folder.display()))?;
            if repository(&folder).is_some() {
                return Err("a made-up book needs a folder outside the repository".into());
            }
            Ok(Box::new(MadeUp::new(&folder, &page.block.settings)?))
        }
        other => Err(format!("this program has no rules called {other}")),
    }
}

/// `now`: another day than today, for made-up books only.
pub fn run(words: &[String], now: Option<&str>) -> Result<ExitCode, String> {
    let (command, folder, rest) = match words {
        [command, folder, rest @ ..] => (command.as_str(), Path::new(folder), rest),
        _ => return Err(HELP.into()),
    };
    if !["open", "run", "show", "end"].contains(&command) || (command != "end" && !rest.is_empty()) {
        return Err(HELP.into());
    }
    if command == "show" {
        show(&paper::read(folder)?);
        return Ok(ExitCode::SUCCESS);
    }
    let moment = |rules: &str| match now {
        None => Ok(clock()),
        Some(_) if rules != made_up::NAME => Err("--now is for made-up books".to_owned()),
        Some(day) => Ok(day.parse::<Day>()?.start()),
    };
    if command == "end" {
        let now = moment(&paper::read(folder)?.block.rules)?;
        paper::end(folder, &rest.join(" "), now)?;
        println!("the book has ended");
        return Ok(ExitCode::SUCCESS);
    }

    let page = Page::read(folder)?;
    let now = moment(&page.block.rules)?;
    let rules = rules(&page, folder)?;
    let program = Program {
        sources: env!("SOURCES").into(),
        rustc: env!("RUSTC_VERSION").into(),
        target: env!("BUILD_TARGET").into(),
    };
    if command == "open" {
        paper::open(folder, &page, &program, now)?;
        println!(
            "{} is open and starts on {}. Run it with the copy of this program in {}",
            page.block.name,
            page.block.start,
            folder.join("program").display()
        );
        return Ok(ExitCode::SUCCESS);
    }
    let ran = paper::run(folder, &page, &program, &*rules, now)?;
    println!("{} new, {} closed", ran.new, ran.closed);
    if ran.after_end > 0 {
        println!("{} left out: decided after the book's last day", ran.after_end);
    }
    if ran.over {
        println!("the book is over: its last day has passed and every trade has closed");
    }
    ran.drift.iter().for_each(tell);
    Ok(if ran.drift.is_empty() {
        ExitCode::SUCCESS
    } else {
        ExitCode::from(3)
    })
}

fn clock() -> i64 {
    let since = SystemTime::now().duration_since(UNIX_EPOCH);
    since.expect("a clock after 1970").as_millis() as i64
}

fn tell(drift: &Drift) {
    let Drift { key, what, logged, now } = drift;
    match what.as_str() {
        "gone" => println!("DRIFT {key}: the rules no longer know this trade"),
        "late" => println!("DRIFT {key}: an earlier run should have seen this trade; it doesn't count: {now}"),
        _ => println!("DRIFT {key}, {what}: logged {logged}, now {now}; the ledger keeps what it has"),
    }
}

fn show(book: &Book) {
    let block = &book.block;
    let until = block
        .end
        .as_ref()
        .map(|end| format!(" until {end}"))
        .unwrap_or_default();
    println!("{}: rules {}, from {}{until}", block.name, block.rules, block.start);
    println!("opened {}", book.opened);
    if let Some((at, through)) = &book.last {
        println!(
            "{} runs, the last one {at}, with everything up to {}",
            book.runs,
            Day::at(*through)
        );
    }
    let closed = book.trades.values().filter_map(|t| t.close.as_ref());
    let unfilled = closed.clone().filter(|c| c.earned.is_none()).count();
    let earned: Vec<_> = closed.filter_map(|c| c.earned).collect();
    let open = book.trades.len() - unfilled - earned.len();
    println!("{} closed, {open} open, {unfilled} never filled", earned.len());
    let sum = |part: fn(&paper::Earned) -> f64| earned.iter().map(part).sum::<f64>();
    if !earned.is_empty() {
        println!(
            "all closed trades: {:+.5} before costs, {:.5} fees, {:.5} funding, {:+.5} net",
            sum(|e| e.gross),
            sum(|e| e.fees),
            sum(|e| e.funding.unwrap_or(0.0)),
            sum(|e| e.net())
        );
        let without = earned.iter().filter(|e| e.funding.is_none()).count();
        println!("{without} of them on a market without funding");
    }
    if !book.drifted.is_empty() {
        println!("trades that drifted so far: {}. In the last run:", book.drifted.len());
        book.drift.iter().for_each(tell);
    }
    if let Some((at, why)) = &book.ended {
        println!("ended {at}: {why}");
    }
}
