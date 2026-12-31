//! Records what nobody archives: liquidations, best prices and depth from Binance's public streams, and IEX prices beside
//! them if that is switched on. Read-only: no orders, no account.
//!
//! What the files hold, how they are read and what is thinned out is described at the top of [`format`], which contracts at the
//! top of [`contracts`], and what counts as a gap at the top of [`keeper`]. Every time and limit is in [`pace`].
//!
//! # Running it
//!
//! ```text
//! cargo build -r -p recorder
//! recorder start  --into <data>/recorded [--iex <project>]   hidden, until it is stopped
//! recorder status --into <data>/recorded                     since when, what, last gap, disk. Code 1 if something is wrong
//! recorder check 2026-12-31 --into <data>/recorded           reads a day back. Code 1 if a gap wasn't written down
//! recorder stop   --into <data>/recorded
//! ```
//!
//! - **Copy both programs** (`recorder.exe`, `recorder-hidden.exe`) out of `target/` first. Windows can't replace a program
//!   that runs, so the next build would fail.
//! - **No window, ever.** `recorder-hidden.exe` has no console. `start` starts it, and so can a task after a reboot, with the
//!   words that follow `start`.
//! - **Don't pipe `start`** (`recorder start | tee log`, `$x = recorder start`). The hidden program inherits the pipe, so whoever
//!   reads it waits until the recorder ends. Let it write to the terminal or a file. The other commands can be piped.
//! - **A new version:** `stop`, copy, `start`. That costs a gap of a few seconds, which is written down.
//! - **One recorder per folder.** A second one refuses to start.
//! - **It stops by itself** when less than 50 GB are free, or when the disk refuses a write. `status` says why.
//! - **`--iex`** asks Alpaca's snapshots with one request every ten seconds while IEX is open, 6 of the 200 a minute that all
//!   programs with these keys share. It opens no stream, because a free account has only one. After a refusal it waits five
//!   minutes.
//! - **Traffic:** about 25 GB a day come in on eight connections, about 1 GB a day is kept. While a large download fills the
//!   line, prices arrive late. A group that is more than 5 s late asks for a quarter of the traffic for a while. `status` shows
//!   it, and it is in the journal.
//! - **After a reboot** nothing starts it yet. A Windows task that runs `recorder-hidden.exe` with the words that follow
//!   `start`, at log on and again every five minutes, would do. One that is started while another runs ends by itself at once.
//!
//! # Tests
//!
//! `cargo test -p recorder` runs it against a made-up Binance on this PC: cuts, silence, garbled messages, midnight, a kill, a
//! full disk. A test compares every message that the server sent in a watched stretch with the files. One more talks to the
//! real Binance for a minute: `cargo test -p recorder --test records real_binance -- --ignored --nocapture`.

pub mod check;
pub mod command;
pub mod contracts;
mod disk;
pub mod feed;
pub mod format;
mod keeper;
mod messages;
pub mod pace;
mod spans;
pub mod status;
pub mod time;

use std::{
    fs::{self, File, TryLockError},
    path::{Path, PathBuf},
    sync::Arc,
    thread,
    time::Duration,
};

use futures_util::future::select_all;
use net::{Route, Streams};
use tokio::sync::{mpsc, oneshot, watch};

#[cfg(windows)]
pub use disk::NO_WINDOW;
pub use disk::free;

use crate::{
    feed::{AskList, AskQuotes, Out, keep_list, keep_open, poll_iex},
    format::Feed,
    keeper::{Event, Keeper},
    pace::Pace,
    time::Clock,
};

const LOCK: &str = "recorder.lock";
const STOP: &str = "stop";
/// Messages that wait for the keeper at most, about 2 kB each.
const QUEUE: usize = 2000;

/// Everything a run needs. Tests put a made-up server and shorter times here.
pub struct Setup {
    pub into: PathBuf,
    pub streams: Streams,
    pub ask_list: AskList,
    /// Without it, IEX is switched off.
    pub ask_quotes: Option<AskQuotes>,
    pub free: fn(&Path) -> Option<u64>,
    pub pace: Pace,
    pub clock: Clock,
}

/// One recorder per folder. The lock goes with the process, however it ends.
fn lock(into: &Path) -> Result<Option<File>, String> {
    let why = |e: std::io::Error| format!("{}: {e}", into.display());
    let file = File::options()
        .write(true)
        .create(true)
        .truncate(false)
        .open(into.join(LOCK))
        .map_err(why)?;
    match file.try_lock() {
        Ok(()) => Ok(Some(file)),
        Err(TryLockError::WouldBlock) => Ok(None),
        Err(TryLockError::Error(e)) => Err(why(e)),
    }
}

/// Is a recorder writing into this folder?
pub fn is_running(into: &Path) -> bool {
    into.join(LOCK).exists() && matches!(lock(into), Ok(None))
}

/// Asks a running recorder to stop. It takes a second or two.
pub fn ask_to_stop(into: &Path) -> Result<(), String> {
    fs::write(into.join(STOP), "").map_err(|e| format!("{}: {e}", into.display()))
}

/// Records until something stops it, and says what. An error is something that went wrong.
pub async fn run(setup: Setup) -> Result<String, String> {
    let Setup {
        into,
        streams,
        ask_list,
        ask_quotes,
        free,
        pace,
        clock,
    } = setup;
    fs::create_dir_all(&into).map_err(|e| format!("{}: {e}", into.display()))?;
    let mut held = lock(&into)?;
    for _ in 0..5 {
        if held.is_none() {
            tokio::time::sleep(Duration::from_millis(200)).await; // `status` may be looking
            held = lock(&into)?;
        }
    }
    let _held = held.ok_or_else(|| format!("another recorder writes into {}", into.display()))?;
    let space = free(&into).ok_or("the free disk space can't be read")?;
    if let Some(why) = pace.too_full(Some(space)) {
        return Err(why);
    }
    let _ = fs::remove_file(into.join(STOP)); // left over from the last run

    let mut feeds = vec![Feed::Liquidations];
    feeds.extend((1..=pace.groups).map(Feed::Book));
    if ask_quotes.is_some() {
        feeds.push(Feed::Iex);
    }
    let last = contracts::last_choice(&into);
    let mut keeper = Keeper::new(&into, &feeds, pace, clock.now(), Some(space))?;
    let wish_liquidations = keeper.wish(Feed::Liquidations);
    let wish_books: Vec<_> = (1..=pace.groups).map(|g| keeper.wish(Feed::Book(g))).collect();

    let (to, mut events) = mpsc::channel(QUEUE);
    let (done, end) = oneshot::channel();
    // The keeper waits for the disk, so it gets a thread of its own.
    thread::Builder::new()
        .name("keeper".to_owned())
        .spawn(move || {
            let result = loop {
                match events.blocking_recv().map(|event| keeper.take(event)) {
                    Some(Ok(None)) => {}
                    Some(Ok(Some(why))) => break Ok(why),
                    Some(Err(why)) => {
                        keeper.show(Some(&why));
                        break Err(why);
                    }
                    None => break Err("every part has ended".to_owned()),
                }
            };
            let _ = done.send(result);
        })
        .map_err(|e| format!("no thread for the keeper: {e}"))?;

    let out = Out { to, clock };
    let streams = Arc::new(streams);
    let (stocks, tickers) = watch::channel(Vec::new());
    // Beside the liquidations a price that comes every second. It tells a quiet market from a dead stream.
    let (_fixed, liquidations) = watch::channel(vec!["!forceOrder@arr".to_owned(), "btcusdt@markPrice@1s".to_owned()]);
    let mut groups = Vec::new();
    let mut books = Vec::new();
    for (group, wish) in (1..=pace.groups).zip(wish_books) {
        let (names, wanted) = watch::channel(Vec::new());
        groups.push(names);
        let (feed, streams, out) = (Feed::Book(group), streams.clone(), out.clone());
        books.push(Box::pin(keep_open(
            feed,
            Route::Public,
            streams,
            wanted,
            wish,
            pace,
            out,
        )));
    }
    let iex = async {
        match ask_quotes {
            Some(ask) => poll_iex(ask, tickers, pace, out.clone()).await,
            None => {
                let _unused = tickers;
                std::future::pending::<()>().await;
            }
        }
    };
    let ticks = async {
        let every = Duration::from_millis(u64::try_from(pace.flush / 10).expect("a time").clamp(20, 1000));
        loop {
            tokio::time::sleep(every).await;
            let at = clock.now();
            let event = if into.join(STOP).exists() {
                let _ = fs::remove_file(into.join(STOP));
                Event::Stop {
                    at,
                    why: "it was asked to stop".to_owned(),
                }
            } else {
                Event::Tick { at }
            };
            if out.to.send(event).await.is_err() {
                break;
            }
        }
    };
    let space = async {
        loop {
            tokio::time::sleep(pace.free_every).await;
            let folder = into.clone();
            let bytes = tokio::task::spawn_blocking(move || free(&folder)).await.ok().flatten();
            let _ = out.to.send(Event::Free { at: clock.now(), bytes }).await;
        }
    };
    let result = tokio::select! {
        // The keeper answers before it lets go of the queue. Without this order, another part could notice that first.
        biased;
        end = end => end.unwrap_or_else(|_| Err("the keeper broke down".to_owned())),
        () = keep_open(Feed::Liquidations, Route::Market, streams.clone(), liquidations, wish_liquidations, pace, out.clone()) => broken("liquidations"),
        _ = select_all(books) => broken("the book"),
        () = keep_list(last, ask_list, groups, stocks, pace, out.clone()) => broken("the list"),
        () = iex => broken("IEX"),
        () = ticks => broken("the clock"),
        () = space => broken("the disk"),
    };
    if let Err(why) = &result {
        let at = clock.now();
        let line = serde_json::json!({"at": at, "time": time::stamp(at), "what": "stop", "why": why});
        let _ = disk::journal(&into, at, at, &line);
    }
    result
}

fn broken(part: &str) -> Result<String, String> {
    Err(format!("the part for {part} ended"))
}
