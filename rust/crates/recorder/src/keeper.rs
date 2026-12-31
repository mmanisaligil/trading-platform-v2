//! Decides what is written: rows, marks and gaps. It gets events one after another and does everything else itself,
//! so nothing here waits for a network.
//!
//! **A gap** is every stretch in which the stream wasn't watched. It begins with the last message that is on the disk
//! or was received, and ends with the first message after. It is written down when it is noticed (`gap-open`) and
//! again with its end (`gap`). What this program can't write, because it is dead, the next start writes.

use std::{
    collections::{BTreeMap, HashMap},
    fs,
    path::{Path, PathBuf},
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
    },
    time::Instant,
};

use serde_json::{Value, json};
use tokio::sync::Notify;

use crate::{
    contracts::Choice,
    disk::{self, Shelf},
    format::{CONTRACTS, Feed, JOURNAL, Kind},
    messages::{self, Message},
    pace::Pace,
    time::{HOUR, SECOND, day, day_start, span, stamp},
};

pub const STATUS: &str = "status.json";

/// What happens to the keeper. Every event carries our time.
#[derive(Debug)]
pub enum Event {
    /// A connection stands. Nothing has come in yet.
    Open {
        feed: Feed,
        conn: u64,
        at: i64,
        names: Vec<String>,
    },
    Text {
        feed: Feed,
        conn: u64,
        at: i64,
        text: String,
    },
    Pong {
        feed: Feed,
        at: i64,
        ms: f64,
    },
    Shut {
        feed: Feed,
        conn: u64,
        at: i64,
        why: String,
        planned: bool,
    },
    /// There was no connection or no answer.
    Failed {
        feed: Feed,
        at: i64,
        why: String,
    },
    Quotes {
        at: i64,
        text: String,
    },
    /// IEX is closed.
    Rest {
        at: i64,
        why: &'static str,
    },
    List {
        at: i64,
        choice: Choice,
        new: bool,
    },
    Note {
        at: i64,
        text: String,
    },
    Free {
        at: i64,
        bytes: Option<u64>,
    },
    Tick {
        at: i64,
    },
    Stop {
        at: i64,
        why: String,
    },
}

impl Event {
    fn at(&self) -> i64 {
        match self {
            Event::Open { at, .. }
            | Event::Text { at, .. }
            | Event::Pong { at, .. }
            | Event::Shut { at, .. }
            | Event::Failed { at, .. }
            | Event::Quotes { at, .. }
            | Event::Rest { at, .. }
            | Event::List { at, .. }
            | Event::Note { at, .. }
            | Event::Free { at, .. }
            | Event::Tick { at }
            | Event::Stop { at, .. } => *at,
        }
    }
}

struct Gap {
    from: i64,
    why: String,
    /// Not a gap but a closed exchange.
    rest: bool,
    tries: u32,
}

/// What the keeper wants from a feed.
#[derive(Default)]
pub struct Wish {
    /// A new connection, beside the old one until it delivers.
    pub anew: Notify,
    /// Snapshots every half second instead of every tenth.
    pub thrifty: AtomicBool,
}

struct Conn {
    /// Something readable came from it.
    heard: bool,
    contracts: Vec<String>,
}

/// One feed.
struct Watch {
    feed: Feed,
    /// The connections, the oldest first.
    conns: BTreeMap<u64, Conn>,
    /// What the first line of the open files says: the contracts of the oldest connection.
    listed: Vec<String>,
    /// Watched from and to, as far as it isn't written yet.
    watched: Option<(i64, i64)>,
    /// The latest of Binance's times, and the connection it came from.
    last_event: i64,
    last_conn: u64,
    /// Until when the group is content with half-second snapshots, and for how long the next time.
    thrifty_until: Option<i64>,
    thrifty_next: i64,
    gap: Option<Gap>,
    /// The hour the open files belong to.
    hour: i64,
    shelves: Vec<Shelf>,
    /// The last trouble, for a gap that is noticed later.
    trouble: Option<(i64, String)>,
    last_gap: Option<Value>,
    messages: u64,
    garbled: u32,
    garbled_at: i64,
    sample: String,
    /// How long the last message was on its way, and the shortest way since the last note.
    delay: i64,
    least_delay: Option<i64>,
    ping: Option<f64>,
    asked_anew: i64,
}

/// One contract of the book.
#[derive(Default)]
struct Seen {
    group: u8,
    update: Option<u64>,
    /// Binance's time of that snapshot, and the connection it came from.
    event: i64,
    conn: u64,
    best: String,
    best_slot: i64,
    depth_slot: i64,
    last: i64,
    quiet: bool,
    lost: u32,
    lost_from: i64,
    /// The same in Binance's time, from the last snapshot before to the first one after.
    lost_events: (i64, i64),
    /// Not on the current list. It goes with the next one.
    old: bool,
}

/// The same liquidation from two connections counts once, two equal ones from one connection count twice.
struct Twice {
    at: i64,
    kept: u32,
    from: BTreeMap<u64, u32>,
}

pub struct Keeper {
    root: PathBuf,
    pace: Pace,
    since: i64,
    watches: Vec<Watch>,
    contracts: HashMap<String, Seen>,
    choice: Choice,
    twice: HashMap<String, Twice>,
    last_liquidation: i64,
    quotes: HashMap<String, String>,
    wishes: HashMap<Feed, Arc<Wish>>,
    /// The quickest way here so far. The clock difference is in it, so only what comes on top of it is late.
    quickest: Option<i64>,
    flushed: i64,
    shown: i64,
    clocks: i64,
    /// The latest moment seen, and the last time everything stood still.
    pulse: i64,
    stood_still: Option<(i64, i64)>,
    clock: (Instant, i64),
    day: i64,
    bytes: u64,
    rows: BTreeMap<&'static str, u64>,
    thin: bool,
    free: Option<u64>,
}

type Done = Result<Option<String>, String>;

fn failed(e: std::io::Error) -> String {
    format!("the disk refused: {e}")
}

impl Keeper {
    /// Looks where the last run ended, and opens a gap from there.
    pub fn new(root: &Path, feeds: &[Feed], pace: Pace, at: i64, free: Option<u64>) -> Result<Keeper, String> {
        let goodbye = goodbye(root);
        let mut watches = Vec::new();
        for &feed in feeds {
            let ends = feed.kinds().iter().map(|&kind| disk::last_mark(root, feed, kind));
            // The kinds of a feed are written one after the other. A kill in between leaves one behind.
            let from = ends.min().flatten().filter(|&end| end <= at);
            let (from, why) = match (from, &goodbye) {
                (None, _) => (day_start(at), "nothing was recorded before".to_owned()),
                (Some(end), Some(why)) => (end, format!("the recorder wasn't running: {why}")),
                (Some(end), None) => (
                    end,
                    "the recorder wasn't running: it ended without a goodbye".to_owned(),
                ),
            };
            watches.push(Watch {
                feed,
                conns: BTreeMap::new(),
                listed: Vec::new(),
                watched: None,
                last_event: 0,
                last_conn: 0,
                thrifty_until: None,
                thrifty_next: pace.thrifty,
                gap: Some(Gap {
                    from,
                    why,
                    rest: false,
                    tries: 0,
                }),
                hour: at.div_euclid(HOUR),
                shelves: feed
                    .kinds()
                    .iter()
                    .map(|&kind| Shelf::new(root, feed, kind, at))
                    .collect(),
                trouble: None,
                last_gap: None,
                messages: 0,
                garbled: 0,
                garbled_at: 0,
                sample: String::new(),
                delay: 0,
                least_delay: None,
                ping: None,
                asked_anew: at,
            });
        }
        let keeper = Keeper {
            root: root.to_owned(),
            pace,
            since: at,
            contracts: HashMap::new(),
            choice: Choice::default(),
            twice: HashMap::new(),
            last_liquidation: at,
            quotes: HashMap::new(),
            wishes: feeds.iter().map(|&feed| (feed, Arc::default())).collect(),
            quickest: None,
            flushed: at,
            shown: 0,
            clocks: at,
            pulse: at,
            stood_still: None,
            clock: (Instant::now(), at),
            day: day_start(at),
            bytes: disk::size_of(&root.join(day(at))),
            rows: BTreeMap::new(),
            thin: false,
            free,
            watches,
        };
        let names = feeds.iter().map(|f| f.name()).collect::<Vec<_>>();
        let program = concat!("recorder ", env!("CARGO_PKG_VERSION"));
        keeper.journal(
            at,
            json!({"what": "start", "feeds": names, "program": program, "process": std::process::id()}),
        )?;
        for watch in &keeper.watches {
            let gap = watch.gap.as_ref().expect("opened above");
            keeper.journal(
                at,
                json!({"what": "gap-open", "feed": watch.feed.name(), "from": gap.from, "why": gap.why}),
            )?;
        }
        Ok(keeper)
    }

    pub fn wish(&self, feed: Feed) -> Arc<Wish> {
        self.wishes[&feed].clone()
    }

    /// Does what the event asks for. A text is the goodbye, an error is one too.
    pub fn take(&mut self, event: Event) -> Done {
        let at = event.at();
        self.pulse(at)?;
        match event {
            Event::Open { feed, conn, at, names } => {
                let contracts = match feed {
                    Feed::Book(_) => names.iter().map(|n| contract_of(n)).collect(),
                    _ => Vec::new(), // the liquidations of all of them
                };
                let heard = false;
                self.watch(feed).conns.insert(conn, Conn { heard, contracts });
                self.relist(feed, at)?;
                self.journal(
                    at,
                    json!({"what": "connected", "feed": feed.name(), "connection": conn}),
                )?;
            }
            Event::Text { feed, conn, at, text } => self.text(feed, conn, at, &text)?,
            Event::Pong { feed, ms, .. } => {
                let watch = self.watch(feed);
                watch.ping = Some(watch.ping.map_or(ms, |p| p.min(ms)));
            }
            Event::Shut {
                feed,
                conn,
                at,
                why,
                planned,
            } => {
                let watch = self.watch(feed);
                watch.conns.remove(&conn);
                watch.trouble = Some((at, why.clone()));
                let others = watch.conns.values().any(|c| c.heard);
                let line = json!({"what": "disconnected", "feed": feed.name(), "connection": conn, "why": why, "planned": planned});
                self.journal(at, line)?;
                if !others {
                    self.interrupt(feed, at, &why, false)?;
                }
                self.relist(feed, at)?;
            }
            Event::Failed { feed, at, why } => {
                if self.watch(feed).gap.as_ref().is_some_and(|gap| gap.rest) {
                    self.open_in_vain(feed, at, &why)?;
                }
                let watch = self.watch(feed);
                watch.trouble = Some((at, why));
                if let Some(gap) = &mut watch.gap {
                    gap.tries += 1;
                }
            }
            Event::Quotes { at, text } => self.quotes(at, &text)?,
            Event::Rest { at, why } => {
                if self.watch(Feed::Iex).gap.as_ref().is_some_and(|gap| !gap.rest) {
                    self.resume(Feed::Iex, at, None)?; // what was missing ends where IEX closes
                }
                self.interrupt(Feed::Iex, at, why, true)?;
            }
            Event::List { at, choice, new } => self.list(at, choice, new)?,
            Event::Note { at, text } => self.journal(at, json!({"what": "note", "text": text}))?,
            Event::Free { at, bytes } => {
                if let Some(why) = self.pace.too_full(bytes) {
                    return self.stop(at, &why);
                }
                if bytes.is_none() {
                    self.journal(at, json!({"what": "note", "text": "the free disk space can't be read"}))?;
                }
                self.free = bytes;
            }
            Event::Tick { at } => self.tick(at)?,
            Event::Stop { at, why } => return self.stop(at, &why),
        }
        Ok(None)
    }

    fn watch(&mut self, feed: Feed) -> &mut Watch {
        let found = self.watches.iter_mut().find(|w| w.feed == feed);
        found.expect("only the feeds that were switched on send anything")
    }

    fn journal(&self, at: i64, line: Value) -> Result<(), String> {
        self.journal_days(at, at, at, line)
    }

    fn journal_days(&self, at: i64, from: i64, to: i64, line: Value) -> Result<(), String> {
        let mut whole = json!({"at": at, "time": stamp(at)});
        let (Value::Object(whole_map), Value::Object(line)) = (&mut whole, line) else {
            unreachable!("lines are objects")
        };
        whole_map.extend(line);
        disk::journal(&self.root, from, to, &whole).map_err(failed)
    }

    /// Notices that nothing at all happened for a while: this PC slept, or the program was held up.
    fn pulse(&mut self, at: i64) -> Result<(), String> {
        if at - self.pulse > self.pace.stalled {
            let from = self.pulse;
            self.stood_still = Some((from, at));
            self.journal_days(at, from, at, json!({"what": "stood-still", "from": from, "to": at}))?;
        }
        self.pulse = self.pulse.max(at);
        Ok(())
    }

    // ── watched or not ─────────────────────────────────────────────

    /// A readable message came. `event` is the exchange's time.
    fn heard(&mut self, feed: Feed, conn: u64, at: i64, event: i64) -> Result<i64, String> {
        let hole = self.pace.hole(feed);
        let watch = self.watch(feed);
        watch.messages += 1;
        // If this PC's clock was set back, time stands still until it has caught up.
        let at = watch.watched.map_or(at, |(_, to)| at.max(to));
        if let Some((_, to)) = watch.watched
            && event - watch.last_event > hole
        {
            let why = if watch.garbled_at > to {
                "only unreadable messages came".to_owned()
            } else if watch.last_conn != conn {
                let behind = span(event - watch.last_event);
                format!("the old connection was {behind} behind, and the new one goes on from now")
            } else {
                let silent = span(event - watch.last_event);
                format!("the exchange sent nothing for {silent}, although the connection stood")
            };
            self.interrupt(feed, at, &why, false)?;
        }
        let delay = at - event;
        if feed != Feed::Iex {
            self.quickest = Some(self.quickest.map_or(delay, |q| q.min(delay)));
        }
        let watch = self.watch(feed);
        if let Some(conn) = watch.conns.get_mut(&conn) {
            conn.heard = true;
        }
        let before = watch.last_event;
        // What an old connection still brings, while a new one has taken over, says nothing about now. And a time from the
        // future is somebody's mistake.
        if event >= before && delay > -60 * SECOND {
            (watch.last_event, watch.last_conn, watch.delay) = (event, conn, delay);
        }
        watch.least_delay = Some(watch.least_delay.map_or(delay, |d| d.min(delay)));
        self.next_hour(feed, at)?;
        self.resume(feed, at, Some((before, event)))?;
        Ok(at)
    }

    /// From here on nothing is known, until `resume`.
    fn interrupt(&mut self, feed: Feed, at: i64, why: &str, rest: bool) -> Result<(), String> {
        let slept = self.stood_still.filter(|(_, to)| at - to < 60 * SECOND);
        let watch = self.watch(feed);
        let Some((from, to)) = watch.watched.take() else {
            // It was already dark. A closed exchange isn't a gap, though.
            if rest && !watch.gap.as_ref().is_some_and(|gap| gap.rest) {
                watch.gap = Some(Gap {
                    from: at,
                    why: why.to_owned(),
                    rest,
                    tries: 0,
                });
            }
            return Ok(());
        };
        for shelf in &mut watch.shelves {
            shelf.mark(from, to);
        }
        let why = match slept {
            Some((from, until)) if until > to => {
                format!(
                    "this PC slept or the program stood still for {}, then: {why}",
                    span(until - from)
                )
            }
            _ => why.to_owned(),
        };
        let what = if rest { "rest-open" } else { "gap-open" };
        let line = json!({"what": what, "feed": feed.name(), "from": to, "why": why});
        watch.gap = Some(Gap {
            from: to,
            why,
            rest,
            tries: 0,
        });
        if let Feed::Book(group) = feed {
            for seen in self.contracts.values_mut().filter(|s| s.group == group) {
                seen.update = None;
            }
        }
        self.journal_days(at, to, at, line)
    }

    /// The exchange has opened, but there is no answer. The rest ends here and a gap begins.
    fn open_in_vain(&mut self, feed: Feed, at: i64, why: &str) -> Result<(), String> {
        self.resume(feed, at, None)?;
        self.interrupt(feed, at, why, false)
    }

    /// Watched again from `at` on. If there was a gap, it is written down now, also in the exchange's time: a connection
    /// that was late when it broke takes along everything that was still on its way.
    fn resume(&mut self, feed: Feed, at: i64, events: Option<(i64, i64)>) -> Result<(), String> {
        let watch = self.watch(feed);
        if let Some((_, to)) = &mut watch.watched {
            *to = at;
            return Ok(());
        }
        watch.watched = Some((at, at));
        let Some(gap) = watch.gap.take() else {
            return Ok(());
        };
        let mut line = json!({"what": if gap.rest { "rest" } else { "gap" }, "feed": feed.name(),
            "from": gap.from, "to": at, "why": gap.why});
        if let Some((from, to)) = events.filter(|(from, _)| *from > 0 && feed != Feed::Iex) {
            (line["event_from"], line["event_to"]) = (json!(from), json!(to));
        }
        if gap.tries > 0 {
            line["failed_tries"] = json!(gap.tries);
        }
        if !gap.rest {
            watch.last_gap = Some(line.clone());
        }
        if let Feed::Book(group) = feed {
            for seen in self.contracts.values_mut().filter(|s| s.group == group) {
                seen.last = at; // nobody was quiet while nothing was heard
            }
        }
        self.journal_days(at, gap.from, at, line)
    }

    /// When an hour has passed, the old files end at the full hour and new ones begin there.
    fn next_hour(&mut self, feed: Feed, at: i64) -> Result<(), String> {
        let watch = self.watch(feed);
        if at.div_euclid(HOUR) <= watch.hour {
            return Ok(());
        }
        watch.hour = at.div_euclid(HOUR);
        let edge = watch.hour * HOUR;
        if let Some((from, to)) = watch.watched {
            for shelf in &mut watch.shelves {
                shelf.mark(from, edge.max(to));
            }
            watch.watched = Some((edge.max(to), edge.max(to)));
        }
        let mut written = 0;
        for shelf in &mut watch.shelves {
            written += shelf.next_file(at).map_err(failed)?;
        }
        self.count(at, written)
    }

    /// Adds to the size of the day and starts to thin out when it gets too large.
    fn count(&mut self, at: i64, written: u64) -> Result<(), String> {
        if day_start(at) > self.day {
            self.day = day_start(at);
            self.bytes = 0;
            self.rows.clear();
            self.thin = false;
            for watch in &mut self.watches {
                watch.thrifty_next = self.pace.thrifty;
            }
        }
        self.bytes += written;
        if self.bytes > self.pace.thin_after && !self.thin {
            self.thin = true;
            let text =
                "the day has passed its size: from here on one best price a second and one depth every two seconds";
            self.journal(at, json!({"what": "thinner", "bytes": self.bytes, "text": text}))?;
        }
        Ok(())
    }

    fn flush(&mut self, at: i64) -> Result<(), String> {
        let mut written = 0;
        for watch in &mut self.watches {
            if let Some((from, to)) = watch.watched
                && from < to
            {
                for shelf in &mut watch.shelves {
                    shelf.mark(from, to);
                }
                watch.watched = Some((to, to));
            }
            for shelf in &mut watch.shelves {
                written += shelf.flush().map_err(failed)?;
            }
        }
        self.flushed = at;
        self.count(at, written)
    }

    fn row(&mut self, feed: Feed, kind: Kind, contract: &str, line: &str) {
        let shelf = self.watch(feed).shelves.iter_mut().find(|s| s.kind() == kind);
        shelf.expect("a feed has all its kinds").row(contract, line);
        *self.rows.entry(kind.name()).or_default() += 1;
    }

    // ── messages ───────────────────────────────────────────────────

    fn text(&mut self, feed: Feed, conn: u64, at: i64, text: &str) -> Result<(), String> {
        match (feed, messages::read(text)) {
            (Feed::Liquidations, Some(Message::Alive { event })) => {
                self.heard(feed, conn, at, event)?;
            }
            (Feed::Liquidations, Some(Message::Liquidation(l))) => {
                let at = self.heard(feed, conn, at, l.event)?;
                self.last_liquidation = at;
                let twice = self.twice.entry(l.rest.clone()).or_insert(Twice {
                    at,
                    kept: 0,
                    from: BTreeMap::new(),
                });
                twice.at = at;
                let count = twice.from.entry(conn).or_default();
                *count += 1;
                if *count > twice.kept {
                    twice.kept = *count;
                    self.row(
                        feed,
                        Kind::Liquidations,
                        &l.contract,
                        &format!("{at},{},{}", l.event, l.rest),
                    );
                }
            }
            (Feed::Book(_), Some(Message::Depth(d))) if self.contracts.contains_key(&d.contract) => {
                let at = self.heard(feed, conn, at, d.event)?;
                self.depth(feed, conn, at, &d);
            }
            _ => {
                let watch = self.watch(feed);
                watch.garbled += 1;
                watch.garbled_at = at;
                if watch.sample.is_empty() {
                    watch.sample = text.chars().filter(|c| !c.is_control()).take(120).collect();
                }
            }
        }
        Ok(())
    }

    fn depth(&mut self, feed: Feed, conn: u64, at: i64, d: &messages::Depth) {
        let (best_every, depth_every) = if self.thin {
            (1000, 2000)
        } else {
            (0, self.pace.depth_every)
        };
        let seen = self.contracts.get_mut(&d.contract).expect("the caller looked");
        seen.last = at;
        if let Some(last) = seen.update {
            if d.update <= last {
                return; // two connections overlap
            }
            // A connection that takes over may count in other steps, of half a second at most. If more than that is
            // missing, the old one was behind, and what it still had to bring is lost.
            if d.before > last && (seen.conn == conn || d.event - seen.event > SECOND) {
                if seen.lost == 0 {
                    (seen.lost_from, seen.lost_events.0) = (at, seen.event);
                }
                seen.lost += 1;
                seen.lost_events.1 = d.event;
            }
        }
        (seen.update, seen.event, seen.conn) = (Some(d.update), d.event, conn);
        let start = format!("{at},{},{},{}", d.event, d.trade, d.contract);
        let best = d.best();
        let slot = if best_every == 0 {
            -1
        } else {
            d.event.div_euclid(best_every)
        };
        let new_best = seen.best != best && (slot == -1 || slot != seen.best_slot);
        if new_best {
            seen.best_slot = slot;
            seen.best.clone_from(&best);
        }
        let slot = d.event.div_euclid(depth_every);
        let new_depth = slot != seen.depth_slot;
        seen.depth_slot = slot;
        if new_best {
            self.row(feed, Kind::Best, &d.contract, &format!("{start},{best}"));
        }
        if new_depth {
            self.row(feed, Kind::Depth, &d.contract, &format!("{start},{}", d.levels()));
        }
    }

    fn quotes(&mut self, at: i64, text: &str) -> Result<(), String> {
        let Some(quotes) = messages::quotes(text) else {
            let watch = self.watch(Feed::Iex);
            watch.garbled += 1;
            watch.garbled_at = at;
            return Ok(());
        };
        let at = self.heard(Feed::Iex, 0, at, at)?;
        let contracts: HashMap<String, String> = self
            .choice
            .tickers()
            .into_iter()
            .map(|(contract, ticker)| (ticker, contract))
            .collect();
        for quote in quotes {
            let Some(contract) = contracts.get(&quote.ticker) else {
                continue;
            };
            let new = format!("{},{contract},{},{}", quote.quote_time, quote.ticker, quote.rest);
            if self.quotes.get(contract) != Some(&new) {
                self.row(Feed::Iex, Kind::Iex, contract, &format!("{at},{new}"));
                self.quotes.insert(contract.clone(), new);
            }
        }
        Ok(())
    }

    fn list(&mut self, at: i64, choice: Choice, new: bool) -> Result<(), String> {
        let names = choice.names();
        self.contracts.retain(|_, seen| !std::mem::replace(&mut seen.old, true));
        for chosen in choice.coins.iter().chain(&choice.stocks) {
            let seen = self.contracts.entry(chosen.contract.clone()).or_default();
            (seen.old, seen.group) = (false, chosen.group);
            if seen.last == 0 {
                seen.last = at;
            }
        }
        if new {
            disk::add_line(&self.root.join(day(at)).join(CONTRACTS), &choice.line(at)).map_err(failed)?;
        }
        self.quotes.retain(|contract, _| names.contains(contract));
        let stocks = choice.stocks.iter().map(|c| c.contract.clone()).collect();
        self.choice = choice;
        if self.watches.iter().any(|w| w.feed == Feed::Iex) {
            self.head(Feed::Iex, at, stocks)?;
        }
        Ok(())
    }

    /// The files of a book speak for the contracts of its oldest connection. While a new one takes over, both run, so
    /// that a contract is only listed when it has really been watched.
    fn relist(&mut self, feed: Feed, at: i64) -> Result<(), String> {
        let oldest = self.watch(feed).conns.values().next().map(|c| c.contracts.clone());
        oldest.map_or(Ok(()), |contracts| self.head(feed, at, contracts))
    }

    /// Ends the files if the next ones have to speak for other contracts.
    fn head(&mut self, feed: Feed, at: i64, contracts: Vec<String>) -> Result<(), String> {
        let watch = self.watch(feed);
        if watch.listed == contracts {
            return Ok(());
        }
        if let Some((from, to)) = watch.watched {
            for shelf in &mut watch.shelves {
                shelf.mark(from, to);
            }
            watch.watched = Some((to, to));
        }
        let mut written = 0;
        for shelf in &mut watch.shelves {
            // Still the hour of the last message. The next message moves on.
            written += shelf.contracts(contracts.clone(), watch.hour * HOUR).map_err(failed)?;
        }
        watch.listed = contracts;
        self.count(at, written)
    }

    // ── now and then ───────────────────────────────────────────────

    fn tick(&mut self, at: i64) -> Result<(), String> {
        let waiting: usize = self.watches.iter().flat_map(|w| &w.shelves).map(Shelf::size).sum();
        if at - self.flushed >= self.pace.flush || at < self.flushed || waiting > self.pace.largest_block {
            self.looks(at)?;
            self.flush(at)?;
        }
        // Nothing readable for a long time, although a connection stands.
        for feed in self.watches.iter().map(|w| w.feed).collect::<Vec<_>>() {
            let (silent, at_most) = (self.pace.unreadable(feed), self.pace.anew_at_most);
            let watch = self.watch(feed);
            if let Some((_, to)) = watch.watched
                && at - to > silent
            {
                let why = match &watch.trouble {
                    Some((when, why)) if *when > to => why.clone(), // an older one has nothing to do with it
                    _ if watch.garbled_at > to => "only unreadable messages came".to_owned(),
                    _ => "nothing came".to_owned(),
                };
                self.interrupt(feed, at, &why, false)?;
            }
            let watch = self.watch(feed);
            let dark = watch.watched.is_none() && at - watch.garbled_at < silent;
            if dark && !watch.conns.is_empty() && at - watch.asked_anew > at_most {
                watch.asked_anew = at;
                self.wishes[&feed].anew.notify_one();
            }
        }
        self.thrift(at)?;
        // The stream lives, but the whole market has no liquidation. Rather a doubt too many than a false "nothing happened".
        let watch = self.watch(Feed::Liquidations);
        if watch.watched.is_none() {
            self.last_liquidation = at;
        } else if at - self.last_liquidation > self.pace.doubt {
            let from = std::mem::replace(&mut self.last_liquidation, at);
            let why = format!(
                "in doubt: no liquidation in the whole market for {}, although the stream lived",
                span(at - from)
            );
            self.interrupt(Feed::Liquidations, at, &why, false)?;
            if let Some(gap) = &mut self.watch(Feed::Liquidations).gap {
                gap.from = from;
            }
            self.wishes[&Feed::Liquidations].anew.notify_one();
        }
        if at - self.shown >= self.pace.show || at < self.shown {
            self.shown = at;
            self.show(None);
        }
        Ok(())
    }

    /// When the line is full, a group that falls behind asks for less. Late prices are bad, and Binance ends a connection
    /// that is too late.
    fn thrift(&mut self, at: i64) -> Result<(), String> {
        let Some(quickest) = self.quickest else {
            return Ok(());
        };
        let pace = self.pace;
        let mut lines = Vec::new();
        for watch in self.watches.iter_mut().filter(|w| matches!(w.feed, Feed::Book(_))) {
            let late = watch.delay - quickest;
            let feed = watch.feed.name();
            let thrifty = match watch.thrifty_until {
                None if watch.watched.is_some() && late > pace.late => {
                    watch.thrifty_until = Some(at + watch.thrifty_next);
                    watch.thrifty_next = (watch.thrifty_next * 2).min(pace.thrifty_most);
                    let text = format!("{feed} came {} late: snapshots every half second for now", span(late));
                    lines.push(json!({"what": "thrifty", "feed": feed, "late_ms": late, "text": text}));
                    true
                }
                Some(until) if watch.watched.is_some() && at > until && late < pace.late / 2 => {
                    watch.thrifty_until = None;
                    let text = format!("{feed} asks for snapshots every tenth of a second again");
                    lines.push(json!({"what": "thrifty-over", "feed": feed, "text": text}));
                    false
                }
                _ => continue,
            };
            let wish = &self.wishes[&watch.feed];
            wish.thrifty.store(thrifty, Ordering::Relaxed);
            wish.anew.notify_one();
        }
        lines.into_iter().try_for_each(|line| self.journal(at, line))
    }

    /// Everything that is noted once per block at most.
    fn looks(&mut self, at: i64) -> Result<(), String> {
        let mut lines = Vec::new();
        for watch in &mut self.watches {
            if watch.garbled > 0 {
                lines.push(json!({"what": "unreadable", "feed": watch.feed.name(), "messages": watch.garbled, "first": watch.sample}));
                watch.garbled = 0;
                watch.sample.clear();
            }
        }
        let lives = self.watches.iter().filter(|w| w.watched.is_some());
        let lives: Vec<Feed> = lives.map(|w| w.feed).collect();
        for (contract, seen) in &mut self.contracts {
            if seen.lost > 0 {
                lines.push(
                    json!({"what": "lost", "contract": contract, "times": seen.lost, "from": seen.lost_from, "to": at,
                    "event_from": seen.lost_events.0, "event_to": seen.lost_events.1,
                    "why": "Binance's numbers jump: snapshots are missing"}),
                );
                seen.lost = 0;
            }
            let silent = at - seen.last > self.pace.quiet;
            if silent && !seen.quiet && !seen.old && lives.contains(&Feed::Book(seen.group)) {
                lines.push(json!({"what": "quiet", "contract": contract, "since": seen.last}));
                seen.quiet = true;
            } else if seen.quiet && !silent {
                lines.push(json!({"what": "quiet-over", "contract": contract}));
                seen.quiet = false;
            }
        }
        // A step of this PC's clock, against a clock that only counts.
        let counted = i64::try_from(self.clock.0.elapsed().as_millis()).expect("a time in range");
        let step = (at - self.clock.1) - counted;
        if step.abs() > 500 {
            lines.push(json!({"what": "clock-step", "ms": step}));
            self.clock = (Instant::now(), at);
            self.quickest = None;
        }
        if at - self.clocks >= self.pace.clocks {
            self.clocks = at;
            for watch in self.watches.iter_mut().filter(|w| w.feed != Feed::Iex) {
                if let Some(delay) = watch.least_delay.take() {
                    let ping = watch.ping.take().map(|p| p.round());
                    lines.push(
                        json!({"what": "clock", "feed": watch.feed.name(), "least_delay_ms": delay, "ping_ms": ping}),
                    );
                }
            }
        }
        self.twice.retain(|_, twice| at - twice.at < 60 * SECOND);
        lines.into_iter().try_for_each(|line| self.journal(at, line))
    }

    fn stop(&mut self, at: i64, why: &str) -> Done {
        self.looks(at)?;
        self.flush(at)?;
        for watch in &mut self.watches {
            for shelf in &mut watch.shelves {
                shelf.next_file(at).map_err(failed)?;
            }
        }
        self.journal(at, json!({"what": "stop", "why": why}))?;
        self.show(Some(why));
        Ok(Some(why.to_owned()))
    }

    /// `status.json`. It is only for looking at, so a failure is no reason to stop.
    pub fn show(&self, stopped: Option<&str>) {
        let feeds = self.watches.iter().map(|w| {
            let state = match &w.gap {
                None => json!("watching"),
                Some(gap) if gap.rest => json!(gap.why),
                Some(gap) => {
                    json!({"gap_since": gap.from, "why": gap.why, "last_trouble": w.trouble.as_ref().map(|(_, why)| why)})
                }
            };
            json!({"feed": w.feed.name(), "state": state, "messages": w.messages, "last_message": w.watched.map(|(_, to)| to), "late": w.delay - self.quickest.unwrap_or(w.delay),
                "thrifty": w.thrifty_until.is_some(),
                "connections": w.conns.len(), "last_gap": w.last_gap})
        });
        let status = json!({
            "process": std::process::id(), "since": self.since, "now": self.pulse, "stopped": stopped,
            "feeds": feeds.collect::<Vec<_>>(), "rows_today": self.rows, "bytes_today": self.bytes, "thinned": self.thin,
            "free": self.free, "contracts": self.choice.names(),
        });
        let part = self.root.join("status.part");
        if fs::write(&part, status.to_string()).is_ok() {
            let _ = fs::rename(&part, self.root.join(STATUS));
        }
    }
}

/// `btcusdt@depth20@100ms` is about `BTCUSDT`.
fn contract_of(stream: &str) -> String {
    stream.split('@').next().unwrap_or_default().to_uppercase()
}

/// Why the last run stopped, if it could say so.
fn goodbye(root: &Path) -> Option<String> {
    for day in disk::days(root).iter().rev() {
        let (lines, _) = disk::read_lines(&root.join(day).join(JOURNAL)).ok()?;
        let last = lines.iter().rev().find(|l| l["what"] == "stop" || l["what"] == "start");
        if let Some(line) = last {
            return (line["what"] == "stop").then(|| line["why"].as_str().unwrap_or("stopped").to_owned());
        }
    }
    None
}
