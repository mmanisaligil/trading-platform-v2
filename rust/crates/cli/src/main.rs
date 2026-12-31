//! The commands we type. Run them from the repository, for example `cargo run -r -p cli -- replay T14`.

mod book;
mod downloads;
mod made_up;
mod map_check;
mod map_downloads;
mod map_faults;

use std::{env, path::PathBuf, process::ExitCode, time::Instant};

use lab_core::{
    judge::by_date,
    list::{Stage, TestList, line},
    rules::{self, Built},
    run::{self, Theory},
    sealed::Market,
};
use lab_crypto::{dips::Dips, rollout::Rollout};
use lab_stocks::{
    bonds::{AsLocked, Planned},
    index::TurnOfTheMonth,
    rehearsal::{self, Rehearsal},
    weekly::Weekly,
};
use serde_json::Value;
use store::Data;

const HELP: &str = "\
lab list                the test list
lab replay <id> ...     a finished test again, with the counts of that time; nothing is recorded
lab count <id> ...      bets, dates and leak check; no result is shown
lab lock <id> ...       hash the rules and count the test, for good
lab find <id> ...       first period of locked theories
lab confirm <id> ...    second period, once every locked theory had its first
lab note <id> <text>    a remark on a test, for good
lab void <id> <text>    withdraw a locked test that never gave a result; it still counts
lab fetch               the downloads
lab paper               paper books
--list <file>           another test list, for example a copy
--threads <n>           8 unless given";

/// More threads bring little and leave nothing for other work on this PC.
const THREADS: usize = 8;

struct Lab {
    root: PathBuf,
    list: PathBuf,
    data: Data,
}

fn main() -> ExitCode {
    match run() {
        Ok(code) => code,
        Err(why) => {
            eprintln!("{why}");
            ExitCode::FAILURE
        }
    }
}

fn run() -> Result<ExitCode, String> {
    let (mut list, mut now, mut threads) = (None, None, THREADS);
    let (mut words, mut options) = (Vec::new(), downloads::Options::default());
    let mut args = env::args().skip(1);
    while let Some(arg) = args.next() {
        let mut value = || args.next().ok_or_else(|| format!("{arg} needs a value"));
        match arg.as_str() {
            "--list" => {
                let file = PathBuf::from(value()?);
                if !file.is_file() {
                    return Err(format!("no test list {}", file.display())); // an empty one would count no earlier tests
                }
                list = Some(file);
            }
            "--into" => options.into = Some(value()?),
            "--from" => options.from = Some(value()?),
            "--to" => options.to = Some(value()?),
            "--now" => now = Some(value()?),
            "--refresh" => options.refresh = true,
            "--threads" => threads = value()?.parse().map_err(|_| "--threads needs a number")?,
            _ if arg.starts_with("--") => return Err(format!("no option {arg}\n{HELP}")),
            _ => words.push(arg),
        }
    }
    let Some((command, ids)) = words.split_first() else {
        return Err(HELP.into());
    };
    if command == "paper" {
        return book::run(ids, now.as_deref()); // a book may be run from anywhere
    }
    if now.is_some() {
        return Err("--now is for made-up paper books".into());
    }
    let here = env::current_dir().map_err(|e| e.to_string())?;
    let root = rules::repository(&here).ok_or("run this inside the repository")?;
    let list = list.unwrap_or_else(|| root.join("lab/tests.jsonl"));
    match command.as_str() {
        "list" => show(&TestList::new(&list, &root, None)),
        "fetch" => downloads::run(&root, ids, &options),
        "note" | "void" => remark(command, ids, &TestList::new(&list, &root, None)),
        _ => theories(command, ids, root, list, threads),
    }
    .map(|()| ExitCode::SUCCESS)
}

fn theories(command: &str, ids: &[String], root: PathBuf, list: PathBuf, threads: usize) -> Result<(), String> {
    if ids.is_empty() || !["replay", "count", "lock", "find", "confirm"].contains(&command) {
        return Err(HELP.into());
    }
    rayon::ThreadPoolBuilder::new()
        .num_threads(threads)
        .build_global()
        .map_err(|e| e.to_string())?;
    let lab = Lab {
        data: Data::find(&root)?,
        root,
        list,
    };
    // A made-up test would raise the marks of every real one.
    let real = rules::repository(&lab.list.canonicalize().map_err(|e| e.to_string())?).is_some();
    if real && ids.iter().any(|id| id == rehearsal::ID) && ["lock", "find", "confirm"].contains(&command) {
        return Err("the rehearsal needs --list with a copy of the test list outside the repository".into());
    }
    for id in ids {
        let (stocks, crypto) = (lab.data.open_stocks(), lab.data.open_crypto());
        match id.as_str() {
            "T14" => lab.run(command, &Weekly, &stocks)?,
            "T18b" => lab.run(command, &TurnOfTheMonth, &stocks)?,
            "T19" => lab.run(command, &Rollout, &crypto)?,
            "T27" => lab.run(command, &AsLocked, &stocks)?,
            "T29" => lab.run(command, &Dips, &crypto)?,
            "T27-planned" if command == "count" => lab.run(command, &Planned, &stocks)?,
            rehearsal::ID => lab.run(command, &Rehearsal, &stocks)?,
            _ => return Err(format!("no theory {id} for {command} in Rust")),
        }
    }
    Ok(())
}

fn show(list: &TestList) -> Result<(), String> {
    for r in list.read()?.0 {
        let text = |name: &str| r.get(name).and_then(Value::as_str).unwrap_or_default().to_owned();
        let verdict = if r.get("pass").is_some_and(|p| p == true) {
            "PASS"
        } else {
            "fail"
        };
        let result = || format!("{verdict} {}", line(r.get("result").unwrap_or(&Value::Null)));
        let what = [text("title"), text("text")]
            .into_iter()
            .find(|t| !t.is_empty())
            .unwrap_or_else(result);
        println!(
            "{} {:<8} {} {what}",
            text("at").get(..16).unwrap_or_default(),
            text("event"),
            text("id")
        );
    }
    Ok(())
}

/// A line about a test that is already on the list.
fn remark(command: &str, words: &[String], list: &TestList) -> Result<(), String> {
    let (id, text) = words.split_first().ok_or(HELP)?;
    let text = text.join(" ");
    if text.trim().is_empty() {
        return Err(HELP.into());
    }
    if list.read()?.find("lock", id).is_none() {
        return Err(format!("no test {id} on the list"));
    }
    let row = if command == "note" {
        list.note(id, &text)?
    } else {
        list.void(id, &text)?
    };
    println!("{}", line(&Value::Object(row)));
    Ok(())
}

impl Lab {
    fn run<T: Theory>(&self, command: &str, theory: &T, data: &T::Data) -> Result<(), String> {
        let info = theory.info();
        let hash = match info.market {
            Market::Stocks => env!("RULES_STOCKS"),
            Market::Crypto => env!("RULES_CRYPTO"),
        };
        let built = Built {
            hash,
            rustc: env!("RUSTC_VERSION"),
            target: env!("BUILD_TARGET"),
        };
        let list = TestList::new(&self.list, &self.root, Some(built));
        let row = match command {
            "lock" => {
                let files = rules::files(&self.root, info.market).map_err(|e| e.to_string())?;
                list.lock(&info, &files)?
            }
            "find" => {
                list.check(info.id, Stage::Find)?; // before minutes of loading
                run::run_find(theory, &theory.load(data)?, &list)?
            }
            "confirm" => {
                run::may_confirm(info.id, &list)?;
                run::run_confirm(theory, &theory.load(data)?, &list)?
            }
            "count" => return count(theory, &theory.load(data)?),
            _ => return replay(theory, data, &list),
        };
        println!("{}", line(&Value::Object(row)));
        if command == "lock" {
            println!("tests so far: {}", list.read()?.tests());
        }
        Ok(())
    }
}

/// Sizes only, so that a rule can be checked before it is locked without seeing what it earns.
fn count<T: Theory>(theory: &T, world: &T::World) -> Result<(), String> {
    let info = theory.info();
    let bets = run::bets(theory, world, info.periods.confirm.is_some())?;
    for (name, bets) in [("find", Some(&bets.find)), ("confirm", bets.confirm.as_ref())] {
        let Some(bets) = bets else { continue };
        let longs = bets.iter().filter(|b| b.side > 0.0).count();
        println!(
            "{} {name}: {} bets, {} dates, {longs} longs",
            info.id,
            bets.len(),
            by_date(bets).len()
        );
    }
    println!("{}: {} leaks", info.id, run::leak_check(theory, world).len());
    Ok(())
}

fn replay<T: Theory>(theory: &T, data: &T::Data, list: &TestList) -> Result<(), String> {
    let info = theory.info();
    let rows = list.read()?;
    let start = Instant::now();
    let world = theory.load(data)?;
    let loaded = start.elapsed();
    let leaks = run::leak_check(theory, &world);
    let checked = start.elapsed();
    let second = rows
        .before(info.id, Stage::Confirm)
        .filter(|_| info.periods.confirm.is_some());
    let bets = run::bets(theory, &world, second.is_some())?;
    let (find, first) = run::judge_find(&info, &bets.find);
    let tell = |stage: Stage, pass: bool, result: &Value| {
        let recorded = rows.find(stage.name(), info.id).map(|r| line(&r["result"]));
        let same = match recorded {
            Some(text) if text == line(result) => "as recorded",
            Some(_) => "NOT AS RECORDED",
            None => "never recorded",
        };
        println!(
            "{} {}: {} {} ({same})",
            info.id,
            stage.name(),
            if pass { "PASS" } else { "fail" },
            line(result)
        );
    };
    tell(Stage::Find, find.find.pass, &first);
    if let Some(list) = &second {
        let flip = first["flip"].as_f64().unwrap_or(1.0);
        let (judged, result) = run::judge_confirm(&info, &bets, flip, list)?;
        tell(Stage::Confirm, judged.pass, &result);
    }
    println!(
        "{}: {} leaks, load {:.1} s, leak check {:.1} s, all {:.1} s",
        info.id,
        leaks.len(),
        loaded.as_secs_f64(),
        (checked - loaded).as_secs_f64(),
        start.elapsed().as_secs_f64()
    );
    Ok(())
}
