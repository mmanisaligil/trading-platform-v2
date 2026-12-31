//! `lab fetch`: which download, and into which folder.

use std::path::Path;

use fetch::{Fetch, Folder, Internet, Kind};
use lab_core::day::Day;
use lab_crypto::not_coins::is_coin;
use store::Data;

use crate::map_downloads;

pub const HELP: &str = "\
lab fetch <what> --into <folder> [--refresh]
    klines|spot|premium|funding [interval] [CONTRACT,...]    Binance's archive up to August 2026; hourly bars unless given
    holes                                the hours that the archive lacks; needs --refresh
    calendar [--from day] [--to day]     US trading days; before funds and history
    daily                                daily bars of US stocks up to 2024, dollar volume, SPY and QQQ with extended hours
    tickers                              tickers that no list has; between two runs of daily
    splits                               reverse splits up to 2024
    funds [TICKER,...]                   minute bars up to 2024; SPY and QQQ unless given
    history [TICKER,...] [--from day] [--to day]    five-minute bars of the research list
    iex                                  five-minute bars of the same list from IEX alone, up to 2024; into data/map/iex
    macro                                FRED's series and release dates
    long                                 daily series that reach back decades, up to 2024
    cboe                                 the S&P 500 and VIX futures, up to 2024
    map <what>                           the data of the map; `lab fetch map` lists it
A file that exists stays as it is. --refresh replaces it, and finished tests were judged on the old one.";

/// The options of a download, as typed.
#[derive(Default)]
pub struct Options {
    pub into: Option<String>,
    pub refresh: bool,
    pub from: Option<String>,
    pub to: Option<String>,
}

/// Where the keys are: the main checkout, also when this runs in a worktree. Its `.git` is a folder, a worktree's is a file.
fn keys(root: &Path) -> &Path {
    root.ancestors().find(|dir| dir.join(".git").is_dir()).unwrap_or(root)
}

pub fn run(root: &Path, words: &[String], options: &Options) -> Result<(), String> {
    let words: Vec<&str> = words.iter().map(String::as_str).collect();
    let day = |text: &Option<String>| -> Result<Option<Day>, String> {
        let day = text.as_ref().map(|t| t.parse().map_err(|_| format!("not a day: {t}")));
        day.transpose()
    };
    let (from, to) = (day(&options.from)?, day(&options.to)?);
    let list = |text: &str| -> Vec<String> { text.split(',').map(str::to_owned).collect() };
    let (what, rest) = words.split_first().ok_or(HELP)?;
    if *what == "map" {
        if from.is_some() || to.is_some() || options.refresh {
            return Err("the map has fixed dates, and its files stay as they are".into());
        }
        let into = options.into.as_ref().ok_or(map_downloads::HELP)?;
        return map_downloads::run(root, keys(root), rest, Path::new(into));
    }
    let kind = Kind::of(what);
    let most = match *what {
        "funds" | "history" => 1,
        _ if kind.is_some() => 2,
        "holes" | "calendar" | "daily" | "tickers" | "splits" | "iex" | "macro" | "long" | "cboe" => 0,
        _ => return Err(format!("no download {what}\n{HELP}")),
    };
    if let Some(more) = rest.get(most) {
        return Err(format!("{what} doesn't take {more}"));
    }
    if (from.is_some() || to.is_some()) && !["calendar", "history"].contains(what) {
        return Err(format!("{what} has fixed dates"));
    }
    let into = options.into.as_ref().ok_or("say where to: --into <folder>")?;
    let folder = Folder::open(Path::new(into), options.refresh)?;
    let fetch = Fetch {
        outside: &Internet::new(keys(root)),
        folder: &folder,
        say: &|line| println!("{line}"),
    };
    let work = async {
        if let Some(kind) = kind {
            let only = rest.get(1).map(|names| list(names));
            return fetch
                .archive(kind, rest.first().unwrap_or(&"1h"), only.as_deref())
                .await;
        }
        match *what {
            "holes" => fetch.holes(&is_coin).await,
            "calendar" => fetch.calendar(from, to).await,
            "daily" => fetch.daily().await,
            "tickers" => fetch.tickers().await,
            "splits" => fetch.splits().await,
            "funds" => fetch.funds(&list(rest.first().unwrap_or(&"SPY,QQQ"))).await,
            "history" => {
                let only = rest.first().map(|names| list(names));
                // The dates of the store that finished tests read.
                let (from, to) = (from.unwrap_or(Day::of(2016, 1, 1)), to.unwrap_or(Day::of(2026, 12, 24)));
                fetch.history(only.as_deref(), from, to).await
            }
            "iex" => {
                let days = macro_data::calendar(&Data::find(root)?.open_stocks())?;
                fetch.iex(&days).await
            }
            "macro" => fetch.macro_series().await,
            "long" => fetch.long_histories().await,
            _ => fetch.cboe().await,
        }
    };
    let runtime = tokio::runtime::Builder::new_current_thread().enable_all().build();
    runtime.map_err(|e| e.to_string())?.block_on(work)
}
