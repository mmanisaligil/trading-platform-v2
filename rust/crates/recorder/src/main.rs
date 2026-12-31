//! Records what nobody archives: liquidations, best prices and depth. Read-only.

use std::{
    path::Path,
    process::{Command, ExitCode, Stdio},
    thread::sleep,
    time::Duration,
};

use recorder::{
    ask_to_stop,
    check::check,
    command::{options, record},
    is_running,
    status::{process, status},
    time::Clock,
};

const HELP: &str = "\
recorder start --into <folder> [--iex <project>]   record without a window until it is stopped
recorder run   --into <folder> [--iex <project>]   the same in this window
recorder stop  --into <folder>
recorder status --into <folder>                    since when it runs, what it stores, the last gap, the disk
recorder check <day> --into <folder>               reads a day back: counts and gaps. Code 1 if a gap wasn't written down

--iex also asks Alpaca for the IEX prices of the stocks, six times a minute. <project> is the folder with the .env.";

fn main() -> ExitCode {
    let words: Vec<String> = std::env::args().skip(1).collect();
    let words: Vec<&str> = words.iter().map(String::as_str).collect();
    let owned = |words: &[&str]| words.iter().map(|&w| w.to_owned()).collect::<Vec<_>>();
    let now = Clock::default().now();
    let result = match words.as_slice() {
        ["run", rest @ ..] => options(&owned(rest)).and_then(record).map(|why| (why, true)),
        ["start", rest @ ..] => options(&owned(rest)).and_then(|o| start(&o.into, rest)),
        ["stop", rest @ ..] => options(&owned(rest)).and_then(|o| stop(&o.into)),
        ["status", rest @ ..] => options(&owned(rest)).map(|o| status(&o.into, now)),
        ["check", day, rest @ ..] => options(&owned(rest))
            .and_then(|o| check(&o.into, day, now))
            .map(|report| (report.text, report.faults == 0)),
        _ => Err(HELP.to_owned()),
    };
    match result {
        Ok((text, good)) => {
            println!("{}", text.trim_end());
            if good { ExitCode::SUCCESS } else { ExitCode::from(1) }
        }
        Err(why) => {
            eprintln!("{why}");
            ExitCode::from(2)
        }
    }
}

/// Starts the program that has no console, and waits until it says that it runs.
fn start(into: &Path, words: &[&str]) -> Result<(String, bool), String> {
    if is_running(into) {
        return Err("a recorder already writes into this folder".to_owned());
    }
    let me = std::env::current_exe().map_err(|e| e.to_string())?;
    let program = me.with_file_name("recorder-hidden.exe");
    let command = || {
        let mut command = Command::new(&program);
        command.args(words);
        command.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
        command
    };
    let started = away(command()).or_else(|_| command().spawn());
    let mut child = started.map_err(|e| format!("{}: {e}", program.display()))?;
    for _ in 0..60 {
        sleep(Duration::from_millis(500));
        if let Ok(Some(_)) = child.try_wait() {
            return Err("it stopped at once. `recorder run` with the same words shows why".to_owned());
        }
        // Not the status that the last run left behind.
        if is_running(into) && process(into) == Some(u64::from(child.id())) {
            let (text, _) = status(into, Clock::default().now());
            return Ok((text, true));
        }
    }
    Err("it runs, but hasn't said anything for 30 seconds".to_owned())
}

/// Out of the group of programs that would end together with the terminal this was typed into.
#[cfg(windows)]
fn away(mut command: Command) -> std::io::Result<std::process::Child> {
    use std::os::windows::process::CommandExt;
    const BREAKAWAY_FROM_JOB: u32 = 0x0100_0000;
    command.creation_flags(BREAKAWAY_FROM_JOB | recorder::NO_WINDOW).spawn()
}

#[cfg(not(windows))]
fn away(mut command: Command) -> std::io::Result<std::process::Child> {
    command.spawn()
}

fn stop(into: &Path) -> Result<(String, bool), String> {
    if !is_running(into) {
        return Err("no recorder is running here".to_owned());
    }
    ask_to_stop(into)?;
    for _ in 0..60 {
        sleep(Duration::from_millis(500));
        if !is_running(into) {
            return Ok(("Stopped.".to_owned(), true));
        }
    }
    Err("it hasn't stopped after 30 seconds".to_owned())
}
