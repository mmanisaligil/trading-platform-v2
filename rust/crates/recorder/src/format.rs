//! What the files hold, and the reader.
//!
//! # A day
//!
//! `<folder>/2026-12-31/` holds what this PC received on that day. Days, hours and file names are UTC by **our** clock.
//!
//! | File | What |
//! |---|---|
//! | `liquidations-14.csv.gz` | Liquidations of all contracts, 14:00 to 15:00 |
//! | `best3-14.csv.gz` | Best bid and ask of the five contracts in group 3. There are seven groups |
//! | `depth3-14.csv.gz` | The best 20 levels on both sides of the same contracts |
//! | `iex-14.csv.gz` | IEX quotes and trades of the same stocks, if switched on |
//! | `contracts.jsonl` | Which contracts were chosen, by which rule, with their trading volume |
//! | `journal.jsonl` | Starts, stops, **every gap**, lost messages, quiet contracts, clock differences |
//!
//! A program that starts again, or a new list of contracts, begins a new file: `best3-14-2.csv.gz`. No file is ever continued.
//!
//! **Every group has a connection of its own, and gaps of its own** (`book3` in the journal). One connection for all contracts gets one share of a busy
//! line, seven get seven: while other programs on this PC downloaded at full speed on 2026-12-31, one brought 32 to 56 kB/s and was 10 s behind,
//! seven brought 183 kB/s. Even seven fall behind when the line is fuller than that (see late messages). A contract stays in its group while it is recorded. `contracts` in the first line of a file says which ones its marks speak for.
//!
//! # A file
//!
//! Text in gzip, in blocks of about ten seconds. Every block is a complete gzip member, so `gzip -dc` and every other
//! reader sees one text. A file that was cut off is good up to its last whole block. This reader also hands out the
//! whole lines of the block that was cut. If a block in the middle is damaged, it goes on with the next one.
//!
//! - The first line is JSON: `format`, `kind`, `columns`, `rule` (what was left out) and `contracts`.
//! - A line that starts with `=` says `=<from>,<to>`: **between these moments the stream was watched.** Without rows in
//!   it, nothing happened. Outside of them nothing is known. Marks of one kind join without a hole while the stream runs.
//! - Everything else is a row with the columns below, separated by commas. **Within a block, rows are ordered by contract, then by time.**
//!   That saves a tenth of the size. Sort by `ours` if the order between contracts matters.
//!
//! Prices and sizes are written as the exchange wrote them. Times are milliseconds since 1970, except in `iex`.
//!
//! | Kind | Columns |
//! |---|---|
//! | all | `ours`: when it reached this PC. `event`: when Binance sent it. `trade`: when it happened in the matching engine |
//! | `liquidations` | `contract, side, type, tif, size, price, average, status, last_filled, filled`. `side` is the order's: `SELL` closes a long position. **Binance publishes only the largest one per contract and second,** so sums are too low when it matters most |
//! | `best` | `contract, bid, bid_size, ask, ask_size` |
//! | `depth` | `contract, update, bids`, then `bids` times price and size from the best one down, then the asks the same way up to the end of the line |
//! | `iex` | `ours, quote_time, contract, ticker, bid, bid_size, ask, ask_size, trade_time, trade_price, trade_size` |
//!
//! # What was thinned out
//!
//! Best prices and depth both come from `<contract>@depth20@100ms`: Binance sends the 20 best levels at most every 100 ms and only after a change.
//! - `best` gets a row when a best price or its size differs from the row before.
//! - `depth` gets the first snapshot of every half second (of `event`).
//! - Once a day has passed 2.5 GB, `best` keeps one row a second and `depth` one every two seconds for the rest of that day. The journal says so (`thinner`).
//! - A group whose messages come more than 5 s late asks for `depth20@500ms` instead, for a quarter of an hour or longer. The journal says so (`thrifty`,
//!   `thrifty-over`), and `best` then has at most two rows a second.
//!
//! Every snapshot carries the number of the one before. If one is missing, the journal has a `lost` line for that contract, with
//! `event_from` and `event_to`. The
//! separate stream of best prices has no such number and needs three times the traffic.
//!
//! # Disk
//!
//! Measured on a quiet morning (2026-12-31, 35 contracts): best 0.2, depth 0.6 GB a day. The ceiling, if every contract changed all day:
//! 35 contracts x 172,800 half seconds x about 160 bytes = 1.0 GB of depth, and 35 x 864,000 x about 20 bytes = 0.6 GB of best prices.
//! Livelier numbers compress worse, so the 2.5 GB rule stands behind that.
//!
//! # Late messages
//!
//! When something else fills the line, messages arrive late. The marks are about our clock: watched means that messages came in, not that they were
//! new. `ours - event` shows it on every row. If a late connection breaks, everything that was on its way is lost. So a `gap` line has
//! both: `from`, `to` by our clock and `event_from`, `event_to` by Binance's. **Take the second pair to find out which of Binance's moments are missing.**
//! The first gap after a start has no such pair: take the last `event` in the files before it.
//!
//! # The two clocks
//!
//! `ours - event` is the way from Binance plus the difference between the clocks. They can't be told apart from here. The journal holds the
//! smallest value of every ten minutes (`clock`). A drift or a jump in it is this PC's clock. Below zero, our clock is behind for certain.

use std::io::Read;

use flate2::bufread::GzDecoder;
use serde_json::Value;

pub const VERSION: u32 = 1;
pub const JOURNAL: &str = "journal.jsonl";
pub const CONTRACTS: &str = "contracts.jsonl";

/// Something that is watched as a whole. It has gaps as a whole, too.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Feed {
    Liquidations,
    /// A group of contracts, from 1 on.
    Book(u8),
    Iex,
}

impl Feed {
    /// The name of a group has one digit.
    pub const MOST_GROUPS: u8 = 9;

    pub fn all() -> impl Iterator<Item = Feed> {
        let books = (1..=Self::MOST_GROUPS).map(Feed::Book);
        std::iter::once(Feed::Liquidations).chain(books).chain([Feed::Iex])
    }

    pub fn name(self) -> String {
        match self {
            Feed::Liquidations => "liquidations".to_owned(),
            Feed::Book(group) => format!("book{group}"),
            Feed::Iex => "iex".to_owned(),
        }
    }

    /// How the names of its files begin.
    pub fn files(self, kind: Kind) -> String {
        match self {
            Feed::Book(group) => format!("{}{group}", kind.name()),
            _ => kind.name().to_owned(),
        }
    }

    /// `best3-14.csv.gz` and `best3-14-2.csv.gz` hold the best prices of group 3.
    pub fn of_file(name: &str) -> Option<(Feed, Kind)> {
        let begin = name.strip_suffix(".csv.gz")?.split('-').next()?;
        let mut all = Feed::all().flat_map(|feed| feed.kinds().iter().map(move |&kind| (feed, kind)));
        all.find(|(feed, kind)| feed.files(*kind) == begin)
    }

    pub fn kinds(self) -> &'static [Kind] {
        match self {
            Feed::Liquidations => &[Kind::Liquidations],
            Feed::Book(_) => &[Kind::Best, Kind::Depth],
            Feed::Iex => &[Kind::Iex],
        }
    }
}

/// A kind of file.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Kind {
    Liquidations,
    Best,
    Depth,
    Iex,
}

impl Kind {
    pub fn name(self) -> &'static str {
        match self {
            Kind::Liquidations => "liquidations",
            Kind::Best => "best",
            Kind::Depth => "depth",
            Kind::Iex => "iex",
        }
    }

    pub fn columns(self) -> &'static str {
        match self {
            Kind::Liquidations => {
                "ours,event,trade,contract,side,type,tif,size,price,average,status,last_filled,filled"
            }
            Kind::Best => "ours,event,trade,contract,bid,bid_size,ask,ask_size",
            Kind::Depth => "ours,event,trade,contract,update,bids,(price,size)*bids,(price,size)*asks",
            Kind::Iex => "ours,quote_time,contract,ticker,bid,bid_size,ask,ask_size,trade_time,trade_price,trade_size",
        }
    }

    pub fn rule(self) -> &'static str {
        match self {
            Kind::Liquidations => {
                "all that Binance sends: only the largest liquidation of each contract and second. A liquidation that two connections sent is kept once"
            }
            Kind::Best => {
                "from depth20@100ms, so at most one row in 100 ms, and only when a best price or its size changed. After 2.5 GB in a day at most one a second"
            }
            Kind::Depth => {
                "20 levels a side from depth20@100ms, the first snapshot of every half second. After 2.5 GB in a day one every two seconds"
            }
            Kind::Iex => "asked every few seconds while IEX is open, a row only when a quote or trade is new",
        }
    }
}

/// One line of a file.
#[derive(Debug, PartialEq)]
pub enum Line<'a> {
    Head(Value),
    Row(&'a str),
    /// The stream was watched from the first to the second moment.
    Watched(i64, i64),
}

/// A place where a file can't be read.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Damage {
    pub at: usize,
    pub bytes: usize,
    /// The end is missing, as after a power cut. Otherwise the bytes themselves are wrong.
    pub cut: bool,
}

const MAGIC: [u8; 4] = [0x1f, 0x8b, 8, 0];

/// Hands out every line of a file's bytes, and says what couldn't be read.
pub fn read(data: &[u8], each: &mut dyn FnMut(Line)) -> Vec<Damage> {
    let (mut damage, mut at) = (Vec::new(), 0);
    while at < data.len() {
        let mut block = GzDecoder::new(&data[at..]);
        let mut text = Vec::new();
        match block.read_to_end(&mut text) {
            Ok(_) => {
                lines(&text, each);
                at = data.len() - block.into_inner().len();
            }
            Err(e) => {
                let next = data[at + 1..].windows(MAGIC.len()).position(|w| w == MAGIC);
                let end = next.map_or(data.len(), |n| at + 1 + n);
                let cut = next.is_none() && e.kind() == std::io::ErrorKind::UnexpectedEof;
                if cut {
                    let whole = text.iter().rposition(|&b| b == b'\n').map_or(0, |n| n + 1);
                    lines(&text[..whole], each);
                }
                damage.push(Damage {
                    at,
                    bytes: end - at,
                    cut,
                });
                at = end;
            }
        }
    }
    damage
}

fn lines(text: &[u8], each: &mut dyn FnMut(Line)) {
    let text = String::from_utf8_lossy(text);
    for line in text.lines() {
        if let Some(mark) = line.strip_prefix('=') {
            let ends = mark
                .split_once(',')
                .and_then(|(a, b)| Some((a.parse().ok()?, b.parse().ok()?)));
            if let Some((from, to)) = ends {
                each(Line::Watched(from, to));
            }
        } else if line.starts_with('{') {
            each(Line::Head(serde_json::from_str(line).unwrap_or(Value::Null)));
        } else if !line.is_empty() {
            each(Line::Row(line));
        }
    }
}

#[cfg(test)]
mod tests {
    use std::io::Write;

    use flate2::{Compression, write::GzEncoder};

    use super::*;

    fn block(text: &str) -> Vec<u8> {
        let mut block = GzEncoder::new(Vec::new(), Compression::default());
        block.write_all(text.as_bytes()).unwrap();
        block.finish().unwrap()
    }

    fn all(data: &[u8]) -> (Vec<String>, Vec<Damage>) {
        let mut seen = Vec::new();
        let damage = read(data, &mut |line| seen.push(format!("{line:?}")));
        (seen, damage)
    }

    fn three() -> [Vec<u8>; 3] {
        let rows = |n: i32| {
            (0..40)
                .map(|i| format!("{n}{i},{},x\n", i * i * 7919 % 1000))
                .collect::<String>()
        };
        [
            block(&format!("{{\"format\":1}}\n{}=1,2\n", rows(1))),
            block(&format!("{}=2,3\n", rows(2))),
            block(&format!("{}=3,4\n", rows(3))),
        ]
    }

    #[test]
    fn a_whole_file_is_one_text() {
        let (seen, damage) = all(&three().concat());
        assert_eq!((seen.len(), damage.len()), (1 + 3 * 41, 0));
        assert_eq!(seen[1], "Row(\"10,0,x\")");
        assert_eq!(seen[41], "Watched(1, 2)");
    }

    #[test]
    fn a_file_cut_anywhere_gives_everything_before_the_cut() {
        let blocks = three();
        let data = blocks.concat();
        let (whole, _) = all(&data);
        let ends = [0, blocks[0].len(), blocks[0].len() + blocks[1].len(), data.len()];
        for cut in 0..=data.len() {
            let (seen, damage) = all(&data[..cut]);
            assert_eq!(seen, whole[..seen.len()], "cut at {cut}");
            let blocks_left = ends.iter().filter(|&&end| end > 0 && end <= cut).count();
            assert!(seen.len() >= blocks_left * 41, "cut at {cut}: {}", seen.len());
            let expected = if ends.contains(&cut) { 0 } else { 1 };
            assert_eq!(damage.len(), expected, "cut at {cut}");
            assert!(damage.iter().all(|d| d.cut && d.at + d.bytes == cut), "cut at {cut}");
        }
    }

    #[test]
    fn a_damaged_block_costs_only_itself() {
        let [a, mut b, c] = three();
        let middle = b.len() / 2;
        for byte in &mut b[middle..middle + 4] {
            *byte ^= 0x55;
        }
        let (seen, damage) = all(&[a.clone(), b.clone(), c].concat());
        assert_eq!(seen.len(), 42 + 41);
        let expected = Damage {
            at: a.len(),
            bytes: b.len(),
            cut: false,
        };
        assert_eq!(damage, [expected]);
        // Windows can leave zeros at the end after a power cut.
        let (seen, damage) = all(&[a, vec![0; 5000]].concat());
        assert_eq!((seen.len(), damage.len()), (42, 1));
    }

    #[test]
    fn a_file_name_says_its_kind() {
        for (name, expected) in [
            ("best3-14.csv.gz", Some((Feed::Book(3), Kind::Best))),
            ("depth7-00-12.csv.gz", Some((Feed::Book(7), Kind::Depth))),
            (
                "liquidations-00-12.csv.gz",
                Some((Feed::Liquidations, Kind::Liquidations)),
            ),
            ("iex-14.csv.gz", Some((Feed::Iex, Kind::Iex))),
            ("best-14.csv.gz", None),
            ("journal.jsonl", None),
            ("other-14.csv.gz", None),
        ] {
            assert_eq!(Feed::of_file(name), expected, "{name}");
        }
    }
}
