//! Records what nobody archives: liquidations, best prices and depth from Binance's public streams, and IEX prices beside
//! them if that is switched on. Read-only: no orders, no account.
//!
//! What the files hold is described at the top of [`format`], which contracts at the top of [`contracts`], and what
//! counts as a gap at the top of [`keeper`].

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

    let mut feeds = vec![Feed::Liquidations, Feed::Book];
    if ask_quotes.is_some() {
        feeds.push(Feed::Iex);
    }
    let last = contracts::last_choice(&into);
    let mut keeper = Keeper::new(&into, &feeds, pace, clock.now(), Some(space))?;
    let anew = |feed| keeper.anew(feed);
    let (anew_liquidations, anew_book) = (anew(Feed::Liquidations), anew(Feed::Book));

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
    let (names, contracts) = watch::channel(Vec::new());
    let (stocks, tickers) = watch::channel(Vec::new());
    // Beside the liquidations a price that comes every second. It tells a quiet market from a dead stream.
    let (_fixed, liquidations) = watch::channel(vec!["!forceOrder@arr".to_owned(), "btcusdt@markPrice@1s".to_owned()]);
    let book = async {
        let (depth, wanted) = watch::channel(Vec::new());
        let mut contracts = contracts;
        let translate = async {
            while contracts.changed().await.is_ok() {
                let of = |c: &String| format!("{}@depth20@100ms", c.to_lowercase());
                let names = contracts.borrow_and_update().iter().map(of).collect();
                let _ = depth.send(names);
            }
            std::future::pending::<()>().await;
        };
        let open = keep_open(
            Feed::Book,
            Route::Public,
            streams.clone(),
            wanted,
            anew_book,
            pace,
            out.clone(),
        );
        tokio::join!(translate, open);
    };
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
        end = end => end.unwrap_or_else(|_| Err("the keeper broke down".to_owned())),
        () = keep_open(Feed::Liquidations, Route::Market, streams.clone(), liquidations, anew_liquidations, pace, out.clone()) => broken("liquidations"),
        () = book => broken("the book"),
        () = keep_list(last, ask_list, names, stocks, pace, out.clone()) => broken("the list"),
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
