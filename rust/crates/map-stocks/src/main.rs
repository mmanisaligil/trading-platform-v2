//! The stock studies of the map: prints the tables of a page. Nothing is written.

use std::{env, process::ExitCode};

use map_stocks::{World, feeds, old_rules};
use store::Data;

const HELP: &str = "\
map-stocks 0         E1, E2 and E3 without costs, against random entries (docs/research/map/0-stocks.md)
map-stocks H1        what they decide from all exchanges and from IEX alone (docs/research/map/H1.md)
map-stocks days      every day on which either side trades, as comma-separated lines
map-stocks trades    every trade of the published test, as comma-separated lines
map-stocks count     what there is for E07, D11 and D12, without any result (docs/research/map/stock-studies-data.md)";

fn run() -> Result<String, String> {
    let words: Vec<String> = env::args().skip(1).collect();
    let here = env::current_dir().map_err(|e| e.to_string())?;
    let world = || World::open(Data::find(&here)?);
    match words.iter().map(String::as_str).collect::<Vec<_>>()[..] {
        ["0"] => old_rules::report(&world()?),
        ["H1"] => feeds::report(&world()?),
        ["days"] => feeds::list(&world()?),
        ["trades"] => old_rules::list(&world()?),
        ["count"] => map_stocks::count(),
        _ => Err(HELP.into()),
    }
}

fn main() -> ExitCode {
    match run() {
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
