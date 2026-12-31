//! The parts that wait: connections, the daily list, IEX and the disk. They only send events to the keeper.

use std::{
    path::PathBuf,
    pin::Pin,
    sync::{Arc, atomic::Ordering},
    time::Duration,
};

use net::{Alpaca, AlpacaPath, Binance, BinanceFailure, BinancePath, Failure, Heard, Route, Streams};
use tokio::{
    sync::{mpsc::Sender, oneshot, watch},
    task::JoinHandle,
    time::{Instant, sleep, sleep_until, timeout},
};
use us_session::ny_to_utc_ms;

use crate::{
    contracts::{Choice, choose},
    format::Feed,
    keeper::{Event, Wish},
    pace::Pace,
    time::{Clock, DAY, day, day_start},
};

/// Where everything goes. A full queue makes the senders wait, so memory stays bounded.
#[derive(Clone)]
pub struct Out {
    pub to: Sender<Event>,
    pub clock: Clock,
}

/// The keeper is gone, and this part with it.
struct Gone;

impl Out {
    async fn send(&self, event: Event) -> Result<(), Gone> {
        self.to.send(event).await.map_err(|_| Gone)
    }
}

// ── one connection ─────────────────────────────────────────────────

struct Connection {
    task: JoinHandle<()>,
    /// Becomes true with the first message.
    heard: watch::Receiver<bool>,
    quit: Option<oneshot::Sender<()>>,
    began: Instant,
}

impl Connection {
    /// Says goodbye and waits until its last message has been handed over.
    async fn end(mut self) {
        drop(self.quit.take());
        let _ = self.task.await;
    }
}

struct Line {
    feed: Feed,
    route: Route,
    streams: Arc<Streams>,
    pace: Pace,
    out: Out,
    conn: u64,
    wish: Arc<Wish>,
}

impl Line {
    fn open(&mut self, mut names: Vec<String>) -> Connection {
        self.conn += 1;
        if self.wish.thrifty.load(Ordering::Relaxed) {
            for name in &mut names {
                *name = name.replace("@100ms", "@500ms");
            }
        }
        let (heard, is_heard) = watch::channel(false);
        let (quit, stop) = oneshot::channel();
        let (streams, out, dead) = (self.streams.clone(), self.out.clone(), self.pace.dead);
        let read = read(self.feed, self.route, streams, names, self.conn, dead, out, heard, stop);
        Connection {
            task: tokio::spawn(async move {
                let _ = read.await;
            }),
            heard: is_heard,
            quit: Some(quit),
            began: Instant::now(),
        }
    }
}

/// Reads one connection until it ends, is silent for too long, or `stop` says so.
#[allow(clippy::too_many_arguments, reason = "used once")]
async fn read(
    feed: Feed,
    route: Route,
    streams: Arc<Streams>,
    names: Vec<String>,
    conn: u64,
    dead: Duration,
    out: Out,
    heard: watch::Sender<bool>,
    mut stop: oneshot::Receiver<()>,
) -> Result<(), Gone> {
    let now = || out.clock.now();
    let opened = tokio::select! {
        opened = streams.open(route, &names) => opened,
        _ = &mut stop => return Ok(()),
    };
    let mut stream = match opened {
        Ok(stream) => stream,
        Err(cut) => {
            let (at, why) = (now(), cut.to_string());
            return out.send(Event::Failed { feed, at, why }).await;
        }
    };
    let at = now();
    out.send(Event::Open { feed, conn, at, names }).await?;
    let mut until = Instant::now() + dead;
    let (why, planned) = loop {
        tokio::select! {
            biased;
            _ = &mut stop => break ("a new connection has taken over".to_owned(), true),
            () = sleep_until(until) => {
                // Only messages count. An answer to a ping would only show that Binance's front door is there.
                break (format!("silent for {} seconds", dead.as_secs_f64()), false);
            }
            message = stream.next() => match message {
                Ok(Heard::Text(text)) => {
                    out.send(Event::Text { feed, conn, at: now(), text }).await?;
                    until = Instant::now() + dead;
                    heard.send_if_modified(|h| !std::mem::replace(h, true));
                }
                Ok(Heard::Pong(way)) => {
                    out.send(Event::Pong { feed, at: now(), ms: way.as_secs_f64() * 1000.0 }).await?;
                }
                Err(cut) => break (cut.to_string(), false),
            }
        }
    };
    let at = now();
    out.send(Event::Shut {
        feed,
        conn,
        at,
        why,
        planned,
    })
    .await
}

// ── a feed ─────────────────────────────────────────────────────────

/// Keeps a feed running for good. `names` may change, `wish` asks for another connection.
pub async fn keep_open(
    feed: Feed,
    route: Route,
    streams: Arc<Streams>,
    mut names: watch::Receiver<Vec<String>>,
    wish: Arc<Wish>,
    pace: Pace,
    out: Out,
) {
    if names.wait_for(|n| !n.is_empty()).await.is_err() {
        return;
    }
    let mut line = Line {
        feed,
        route,
        streams,
        pace,
        out,
        conn: 0,
        wish: wish.clone(),
    };
    let mut pause = pace.first_pause;
    let ask = names.borrow_and_update().clone();
    let mut now = line.open(ask);
    // One that is to take over, and when that began.
    let mut next: Option<Connection> = None;
    let mut next_try = None::<Instant>;
    loop {
        if line.out.to.is_closed() {
            return;
        }
        tokio::select! {
            _ = &mut now.task => {
                if now.began.elapsed() > pace.steady {
                    pause = pace.first_pause;
                }
                now = match next.take() {
                    Some(next) => next,
                    None => {
                        sleep(pause).await;
                        pause = (pause * 2).min(pace.longest_pause);
                        let ask = names.borrow_and_update().clone();
                        line.open(ask)
                    }
                };
                next_try = None;
            }
            () = sleep_until(now.began + pace.renew), if next.is_none() && next_try.is_none() => {
                next_try = Some(Instant::now());
            }
            Ok(()) = names.changed() => {
                // One that was just being opened for an older list isn't needed any more.
                if let Some(next) = next.take() {
                    next.end().await;
                }
                next_try = Some(Instant::now());
            }
            () = wish.anew.notified(), if next.is_none() && next_try.is_none() => {
                next_try = Some(Instant::now());
            }
            () = sleep_until(next_try.unwrap_or_else(Instant::now)), if next_try.is_some() && next.is_none() => {
                next_try = None;
                let ask = names.borrow_and_update().clone();
                next = Some(line.open(ask));
            }
            ready = taken_over(&mut next, pace.overlap), if next.is_some() => {
                let new = next.take().expect("it was there");
                if ready {
                    std::mem::replace(&mut now, new).end().await;
                } else {
                    // The old one still runs. Try again, slower each time.
                    next_try = Some(Instant::now() + pause);
                    pause = (pause * 2).min(pace.longest_pause);
                }
            }
        }
    }
}

/// True once the new connection has delivered for a while, false if it ended before.
async fn taken_over(next: &mut Option<Connection>, overlap: Duration) -> bool {
    let next = next.as_mut().expect("only asked if there is one");
    if next.heard.wait_for(|&heard| heard).await.is_err() {
        return false;
    }
    timeout(overlap, &mut next.task).await.is_err()
}

// ── the list ───────────────────────────────────────────────────────

pub type Answer<T> = Pin<Box<dyn Future<Output = T> + Send>>;
/// Binance's list of contracts and its 24-hour figures, or the reason and how long to wait at least.
pub type AskList = Box<dyn Fn() -> Answer<Result<(String, String), (String, Option<u64>)>> + Send + Sync>;

pub fn ask_binance() -> AskList {
    let binance = Arc::new(Binance::default());
    Box::new(move || {
        let binance = binance.clone();
        Box::pin(async move {
            let ask = async |path| {
                binance.get(path, &[]).await.map(|a| a.text).map_err(|failure| {
                    let wait = match failure {
                        BinanceFailure::Status { retry_after, .. } => retry_after,
                        _ => None,
                    };
                    (failure.to_string(), wait)
                })
            };
            Ok((
                ask(BinancePath::ExchangeInfo).await?,
                ask(BinancePath::Ticker24h).await?,
            ))
        })
    })
}

/// Chooses the contracts once a day and tells each group its streams. Until the first list is there, the book can't be recorded.
pub async fn keep_list(
    last: Option<(i64, Choice)>,
    ask: AskList,
    groups: Vec<watch::Sender<Vec<String>>>,
    tickers: watch::Sender<Vec<String>>,
    pace: Pace,
    out: Out,
) {
    let (mut chosen, mut choice) = last.unwrap_or((0, Choice::default()));
    let tell = async |choice: &Choice, new: bool| {
        let (at, choice) = (out.clock.now(), choice.clone());
        let stocks = choice.tickers().into_iter().map(|(_, ticker)| ticker).collect();
        let stream = |contract: String| format!("{}@depth20@100ms", contract.to_lowercase());
        let streams: Vec<Vec<String>> = (1..=pace.groups)
            .map(|group| choice.group(group).into_iter().map(stream).collect())
            .collect();
        // The keeper has to know the contracts before their first message.
        if out.send(Event::List { at, choice, new }).await.is_ok() {
            for (group, streams) in groups.iter().zip(streams) {
                group.send_if_modified(|had| {
                    let new = *had != streams;
                    *had = streams;
                    new
                });
            }
            let _ = tickers.send(stocks);
        }
    };
    if chosen > 0 {
        tell(&choice, false).await; // so that a restart doesn't wait for an answer
    }
    let mut again = pace.list_again.min(Duration::from_secs(5));
    loop {
        let now = out.clock.now();
        let due = day_start(now - pace.list_after) > day_start(chosen - pace.list_after);
        if !due {
            let next = day_start(now - pace.list_after) + DAY + pace.list_after;
            let wait = u64::try_from(next - now).unwrap_or(0);
            // Short steps, because this PC may sleep in between.
            sleep(Duration::from_millis(wait.clamp(10, 60_000))).await;
            continue;
        }
        let (why, wait) = match ask().await {
            Ok((info, days)) => match choose(&info, &days, &choice, pace.groups) {
                Ok(new) => {
                    (chosen, choice) = (out.clock.now(), new);
                    tell(&choice, true).await;
                    again = pace.list_again.min(Duration::from_secs(5));
                    continue;
                }
                Err(why) => (why, None),
            },
            Err(refused) => refused,
        };
        let text = format!("no new list of contracts: {why}");
        if out
            .send(Event::Note {
                at: out.clock.now(),
                text,
            })
            .await
            .is_err()
        {
            return;
        }
        sleep(again.max(Duration::from_secs(wait.unwrap_or(0)))).await;
        again = (again * 2).min(pace.list_again);
    }
}

// ── IEX ────────────────────────────────────────────────────────────

/// Alpaca's snapshots of these tickers, or why there are none and whether Alpaca wants to be left alone.
pub type AskQuotes = Box<dyn Fn(String) -> Answer<Result<String, (String, bool)>> + Send + Sync>;

/// `project` is the folder with the `.env`. Only `net` looks into it.
pub fn ask_alpaca(project: PathBuf) -> AskQuotes {
    let alpaca = Arc::new(Alpaca::new(&project));
    Box::new(move |tickers| {
        let alpaca = alpaca.clone();
        Box::pin(async move {
            let query = [("symbols", tickers.as_str()), ("feed", "iex")];
            let answer = alpaca.get(AlpacaPath::Snapshots, &query).await;
            answer.map_err(|failure| {
                let leave = matches!(failure, Failure::Status(_) | Failure::NoKeys | Failure::UnusableKeys);
                (failure.to_string(), leave)
            })
        })
    })
}

pub const IEX_CLOSED: &str = "IEX is closed (open Monday to Friday, 08:00 to 17:00 in New York)";

/// IEX's hours with the early and late session. On holidays it is asked in vain, which does no harm.
pub fn iex_open(at: i64) -> bool {
    // New York's day is UTC's day at these hours.
    let date = day(at);
    let weekday = (day_start(at) / DAY + 3).rem_euclid(7); // 1970-01-01 was a Thursday, Monday is 0
    weekday < 5 && (ny_to_utc_ms(&date, "08:00")..ny_to_utc_ms(&date, "17:00")).contains(&at)
}

/// Asks for the quotes of all stocks with one request at a time, at a low rate.
///
/// Alpaca allows a free account one stream and 200 requests a minute. The panel, the stock trial and the downloads use the
/// same keys, so there is no stream here, six requests a minute, and a long pause as soon as Alpaca refuses one.
pub async fn poll_iex(ask: AskQuotes, tickers: watch::Receiver<Vec<String>>, pace: Pace, out: Out) {
    let feed = Feed::Iex;
    loop {
        let (at, began) = (out.clock.now(), Instant::now());
        let names = tickers.borrow().join(",");
        let mut wait = pace.iex_every;
        let event = if !iex_open(at) {
            Event::Rest { at, why: IEX_CLOSED }
        } else if names.is_empty() {
            Event::Failed {
                feed,
                at,
                why: "no list of stocks yet".to_owned(),
            }
        } else {
            match ask(names).await {
                Ok(text) => Event::Quotes {
                    at: out.clock.now(),
                    text,
                },
                Err((why, leave)) => {
                    if leave {
                        wait = pace.iex_pause;
                    }
                    Event::Failed {
                        feed,
                        at: out.clock.now(),
                        why,
                    }
                }
            }
        };
        if out.send(event).await.is_err() {
            return;
        }
        sleep_until(began + wait).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::time::{HOUR, parse_day};

    #[test]
    fn iex_hours_follow_new_york() {
        let at = |day: &str, hour: i64, minute: i64| parse_day(day).unwrap() + hour * HOUR + minute * 60_000;
        assert!(!iex_open(at("2026-12-31", 12, 59)) && iex_open(at("2026-12-31", 13, 0)));
        assert!(iex_open(at("2026-12-31", 21, 59)) && !iex_open(at("2026-12-31", 22, 0)));
        assert!(!iex_open(at("2026-07-01", 11, 59)) && iex_open(at("2026-07-01", 12, 0)));
        assert!(!iex_open(at("2027-01-02", 15, 0)) && !iex_open(at("2027-01-03", 15, 0)));
        assert!(iex_open(at("2027-01-04", 15, 0)));
    }
}
