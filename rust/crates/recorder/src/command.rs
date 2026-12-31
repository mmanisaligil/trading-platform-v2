//! What both programs understand.

use std::{collections::HashMap, path::PathBuf};

use net::Streams;

use crate::{
    Setup,
    feed::{ask_alpaca, ask_binance},
    free,
    pace::Pace,
    run,
    time::Clock,
};

/// `--into <folder>` is always needed. There is no other place it writes to.
pub struct Options {
    pub into: PathBuf,
    /// The folder with the `.env`, if IEX is switched on.
    pub iex: Option<PathBuf>,
}

pub fn options(words: &[String]) -> Result<Options, String> {
    let mut found: HashMap<&str, PathBuf> = HashMap::new();
    let mut words = words.iter();
    while let Some(word) = words.next() {
        if !["--into", "--iex"].contains(&word.as_str()) {
            return Err(format!("what is {word}?"));
        }
        let folder = words.next().ok_or_else(|| format!("{word} needs a folder"))?;
        found.insert(word, PathBuf::from(folder));
    }
    let iex = found.remove("--iex");
    if iex.as_ref().is_some_and(|folder| !folder.is_dir()) {
        return Err("--iex needs the folder that holds the .env".to_owned());
    }
    Ok(Options {
        into: found.remove("--into").ok_or("--into <folder> is missing")?,
        iex,
    })
}

/// Records from the real servers until something stops it.
pub fn record(options: Options) -> Result<String, String> {
    let setup = Setup {
        into: options.into,
        streams: Streams::default(),
        ask_list: ask_binance(),
        ask_quotes: options.iex.map(ask_alpaca),
        free,
        pace: Pace::default(),
        clock: Clock::default(),
    };
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .worker_threads(2)
        .enable_all()
        .build()
        .map_err(|e| format!("no threads: {e}"))?;
    let end = runtime.block_on(run(setup));
    runtime.shutdown_background();
    end
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_folder_is_always_named() {
        let read = |words: &[&str]| options(&words.iter().map(|&w| w.to_owned()).collect::<Vec<_>>());
        assert_eq!(read(&["--into", "x"]).unwrap().into, PathBuf::from("x"));
        assert!(read(&["--into", "x", "--iex", "."]).unwrap().iex.is_some());
        for wrong in [
            &[][..],
            &["--into"],
            &["--iex", "."],
            &["--into", "x", "--iex", "not there"],
            &["x"],
        ] {
            assert!(read(wrong).is_err(), "{wrong:?}");
        }
    }
}
