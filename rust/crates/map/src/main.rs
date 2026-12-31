//! The command for the map: count, ask and show the questions of `map/register.json` (docs/MAP-DESIGN.md).

mod git;
mod rehearsal;
mod run;
mod studies;

use std::{env, path::Path, process::ExitCode};

use lab_core::rules;

fn main() -> ExitCode {
    let mut words: Vec<String> = env::args().skip(1).collect();
    let here = env::current_dir().expect("a working folder");
    let place = if words.first().is_some_and(|w| w == "--rehearse") && words.len() > 1 {
        let folder = words.remove(1);
        words.remove(0);
        rehearsal::place(&here.join(folder))
    } else {
        rules::repository(&here)
            .ok_or_else(|| "run this inside the repository".into())
            .map(|root| run::Place {
                root,
                rehearsal: false,
                studies: studies::all(),
                descriptions: studies::described(),
            })
    };
    let words: Vec<&str> = words.iter().map(String::as_str).collect();
    // Four sessions work on this PC at once.
    let pool = rayon::ThreadPoolBuilder::new().num_threads(3).build().expect("threads");
    match place.and_then(|place| pool.install(|| run::run(&place, &words))) {
        Ok(text) => {
            print!("{text}");
            ExitCode::SUCCESS
        }
        Err(why) => {
            eprintln!("{why}");
            ExitCode::FAILURE
        }
    }
}

/// The nearest folder at or above this one that belongs to Git.
fn in_git(folder: &Path) -> bool {
    folder.ancestors().any(|f| f.join(".git").exists())
}
