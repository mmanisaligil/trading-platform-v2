//! Study A, "Who leads": does the leader's last move say where the follower goes next (docs/research/map/QUESTIONS.md, A01 to A30)?
//!
//! - **One new fact:** the leader's last move over the span, in units. The base is the follower's own last move in units, its
//!   volatility and volume, and the hour of the day. No move of the leader is in it.
//! - **An old price can't look like a follower.** The last move counts only when something traded in both markets in the last second (ten
//!   seconds) or minute (all other spans), at both ends of the span. And the outcome never begins with a price that stood before the
//!   decision, but with the first trade after it ([`measure::trade`]).
//! - **A row exists by the clock alone,** whether its facts and its outcome are known or not. What is missing is counted by the judge.
//! - **Not every decision** is taken where there are too many for the judge ([`Asked::every`]).
//!
//! `market` holds prices, `disk` reads them, `measure` measures. How the words of the questions were read, and what the data can answer:
//! docs/research/map/A-data.md.

mod disk;
pub mod market;
pub mod measure;

use std::{
    collections::{BTreeMap, BTreeSet},
    f64::consts::TAU,
    fmt::Write,
    sync::{Arc, OnceLock},
};

use costs::{Order, Venue};
use facts::{
    Table,
    inputs::{Hourly, Inputs, RawCoin},
};
use lab_core::day::{DAY, Day, HOUR};
use map_core::{
    Cost, Description, Family, Fold, Future, Learner, Market as Years, Measure, Question, Row, Rows, Study, Way, Work,
    answer, compare_fully, folds, sees,
};
use rayon::prelude::*;

pub use disk::Disk;
use market::{Bounce, FROM, MINUTE, Market, Needs, SECOND, SHUT};
use measure::{Eye, Frame, Moves, Volatility, Volume, trade};

const WEEK: i64 = 7 * DAY;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Pair {
    BitcoinEther,
    EtherBitcoin,
    /// Bitcoin and Ether together.
    FuturesSpot,
    /// Bitcoin and Ether lead the first 20 busy coins without them.
    BothCoins,
    /// In regular US hours.
    QqqBitcoin,
    /// Bitcoin and Ether together, from 2021.
    CoinbaseBinance,
}

#[derive(Clone, Copy, Debug)]
pub struct Asked {
    pub id: &'static str,
    pub pair: Pair,
    pub span: i64,
    /// Every how many decisions one is taken. Fixed on 2026-12-31 from the number of rows alone: the judge needs about 400
    /// bytes and 7 microseconds for each, so about 4 million fit. The number isn't divisible by 2, 3 or 5, so the
    /// decisions taken walk through all seconds of a minute, minutes of an hour and hours of a day alike.
    pub every: i64,
}

const fn asked(id: &'static str, pair: Pair, span: i64, every: i64) -> Asked {
    Asked { id, pair, span, every }
}

pub const ASKED: [Asked; 30] = [
    asked("A01", Pair::BitcoinEther, 10 * SECOND, 7),
    asked("A02", Pair::BitcoinEther, MINUTE, 1),
    asked("A03", Pair::BitcoinEther, 15 * MINUTE, 1),
    asked("A04", Pair::BitcoinEther, HOUR, 1),
    asked("A05", Pair::BitcoinEther, 4 * HOUR, 1),
    asked("A06", Pair::BitcoinEther, DAY, 1),
    asked("A07", Pair::BitcoinEther, WEEK, 1),
    asked("A08", Pair::EtherBitcoin, 10 * SECOND, 7),
    asked("A09", Pair::EtherBitcoin, MINUTE, 1),
    asked("A10", Pair::EtherBitcoin, 15 * MINUTE, 1),
    asked("A11", Pair::EtherBitcoin, HOUR, 1),
    asked("A12", Pair::EtherBitcoin, 4 * HOUR, 1),
    asked("A13", Pair::EtherBitcoin, DAY, 1),
    asked("A14", Pair::EtherBitcoin, WEEK, 1),
    asked("A15", Pair::FuturesSpot, 10 * SECOND, 7),
    asked("A16", Pair::FuturesSpot, MINUTE, 1),
    asked("A17", Pair::FuturesSpot, 15 * MINUTE, 1),
    asked("A18", Pair::FuturesSpot, HOUR, 1),
    asked("A19", Pair::BothCoins, MINUTE, 13),
    asked("A20", Pair::BothCoins, 15 * MINUTE, 1),
    asked("A21", Pair::BothCoins, HOUR, 1),
    asked("A22", Pair::BothCoins, 4 * HOUR, 1),
    asked("A23", Pair::BothCoins, DAY, 1),
    asked("A24", Pair::BothCoins, WEEK, 1),
    asked("A25", Pair::QqqBitcoin, MINUTE, 1),
    asked("A26", Pair::QqqBitcoin, 15 * MINUTE, 1),
    asked("A27", Pair::QqqBitcoin, HOUR, 1),
    asked("A28", Pair::CoinbaseBinance, MINUTE, 1),
    asked("A29", Pair::CoinbaseBinance, 15 * MINUTE, 1),
    asked("A30", Pair::CoinbaseBinance, HOUR, 1),
];

pub const BASE: [&str; 5] = [
    "own-move-units",
    "own-volatility",
    "own-volume",
    "hour-sine",
    "hour-cosine",
];

impl Asked {
    pub fn new_fact(&self) -> &'static str {
        match self.pair {
            Pair::BitcoinEther => "bitcoin-move-units",
            Pair::EtherBitcoin => "ether-move-units",
            Pair::FuturesSpot => "futures-ahead-units",
            Pair::BothCoins => "bitcoin-and-ether-move-units",
            Pair::QqqBitcoin => "qqq-move-units",
            Pair::CoinbaseBinance => "coinbase-move-units",
        }
    }

    /// Decisions come at the end of each span, and at every full hour for spans of an hour or more.
    pub fn grid(&self) -> i64 {
        self.span.min(HOUR)
    }

    /// From the decision to the first price that counts. Only Bitcoin and Ether have seconds, and only A01 to A18 use them.
    pub fn delay(&self) -> i64 {
        match self.pair {
            Pair::BitcoinEther | Pair::EtherBitcoin | Pair::FuturesSpot => {
                if self.span < MINUTE {
                    SECOND
                } else {
                    5 * SECOND
                }
            }
            _ => 0,
        }
    }

    /// The width of the bars from which entry and exit come.
    fn bar(&self) -> i64 {
        if self.delay() > 0 { SECOND } else { MINUTE }
    }

    /// How much later than asked the described entries are.
    fn later(&self) -> &'static [(i64, &'static str)] {
        if self.delay() > 0 {
            &[
                (0, "as asked"),
                (5 * SECOND, "5 seconds later"),
                (30 * SECOND, "30 seconds later"),
            ]
        } else {
            &[(0, "as asked"), (MINUTE, "one minute later")]
        }
    }

    /// The first decision may be taken here.
    fn from(&self) -> i64 {
        match self.pair {
            Pair::CoinbaseBinance => Day::of(2021, 1, 1).start(),
            _ => FROM,
        }
    }

    pub fn folds(&self) -> Vec<Fold> {
        let mut folds = folds(Years::Crypto);
        for fold in &mut folds {
            fold.learn.0 = self.from();
        }
        folds.retain(|f| f.learn.0 < f.learn.1);
        folds
    }

    /// The question as the judge needs it. Its words stand in the register.
    pub fn question(&self) -> Question {
        Question {
            id: self.id.into(),
            study: 'A',
            family: if self.span < HOUR {
                Family::Timing
            } else {
                Family::Money
            },
            asks: String::new(),
            measure: Measure::Gain,
            way: Way::Adds,
            learner: Some(Learner::Line),
            side: 1,
            direction: Some(1),
            span_ms: self.span,
            who: String::new(),
            market: Years::Crypto,
            moments: String::new(),
            outcome: String::new(),
            event: None,
            equals: None,
            folds: self.folds(),
            least: if self.span < WEEK { 200 } else { 100 },
            least_days: 0,
            least_learned: 60,
            base: BASE.map(String::from).to_vec(),
            new: vec![self.new_fact().into()],
        }
    }
}

/// Where a price comes from.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Place {
    FuturesSeconds,
    SpotSeconds,
    FuturesMinutes,
    Coinbase,
    /// QQQ in regular US hours.
    Fund,
}

#[derive(Clone, Debug, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct Name {
    pub place: Place,
    pub contract: String,
}

impl Name {
    pub fn new(place: Place, contract: &str) -> Self {
        Self {
            place,
            contract: contract.into(),
        }
    }

    /// Tells its values from those of other markets in another future (FNV-1a). The lowest 16 bits are free for the field.
    pub fn id(&self) -> u64 {
        let start = 0xcbf2_9ce4_8422_2325 ^ self.place as u64;
        let mix = |h: u64, b: u8| (h ^ u64::from(b)).wrapping_mul(0x0100_0000_01b3);
        self.contract.bytes().fold(start, mix) << 16
    }
}

/// Hourly bars of every coin contract, from which the busy ones are chosen.
pub type Contracts = Vec<(String, Vec<Hourly>)>;

/// The market data, or a made-up market.
pub trait Source: Send + Sync {
    /// The prices of a market between two midnights. What the data lacks is marked as lost in them.
    fn market(&self, name: &Name, needs: Needs, days: (i64, i64)) -> Result<Arc<Market>, String>;
    fn contracts(&self) -> Result<Arc<Contracts>, String>;
    /// Regular US sessions: open and close.
    fn sessions(&self) -> Result<Arc<Vec<(i64, i64)>>, String>;
    /// Where the data comes from and how much of it is there.
    fn words(&self, names: &[Name]) -> String;
}

/// Place in the list of contracts, and the days on which it was chosen, neighbours joined.
pub type Chosen = BTreeMap<usize, Vec<(i64, i64)>>;

/// The first 20 busy coins without Bitcoin and Ether, chosen every midnight by the table of facts.
pub fn twenty(eye: Eye, contracts: &Contracts) -> Chosen {
    let bar = |k: usize, b: &Hourly| -> Option<Hourly> {
        let known = (i64::from(b.hour) + 1) * HOUR;
        let which = (k as u64) << 4;
        // One factor for all prices of a bar, so that it stays a possible bar.
        let factor = sees(eye.0, known, which, 1.0)?.abs() as f32;
        let dollars = sees(eye.0, known, which + 1, f64::from(b.dollars))?.max(0.0) as f32;
        Some(Hourly {
            o: b.o * factor,
            h: b.h * factor,
            l: b.l * factor,
            c: b.c * factor,
            dollars,
            ..*b
        })
    };
    let coins = (contracts.par_iter().enumerate())
        .map(|(k, (name, bars))| RawCoin {
            name: name.clone(),
            futures: bars.iter().filter_map(|b| bar(k, b)).collect(),
            ..RawCoin::default()
        })
        .collect();
    let inputs = Inputs {
        from: FROM,
        to: SHUT,
        coins,
    };
    let table = Table::with(&inputs, Vec::new());
    let places: BTreeMap<&str, usize> = contracts.iter().enumerate().map(|(k, c)| (c.0.as_str(), k)).collect();
    let mut chosen = Chosen::new();
    for hour in (0..table.hours.len()).step_by(24) {
        let day = table.hours[hour];
        for coin in table.first_twenty(hour) {
            // A contract that came back in new units is still the same contract.
            let contract = table.coins[coin].split('#').next().expect("a name");
            let days = chosen.entry(places[contract]).or_default();
            match days.last_mut() {
                Some(last) if last.1 >= day => last.1 = day + DAY,
                _ => days.push((day, day + DAY)),
            }
        }
    }
    chosen
}

/// Faults put in on purpose, for the tests: a leader's move that ends later than the decision, and an outcome that begins and ends
/// with the last price before it.
#[derive(Clone, Copy, Debug, Default)]
pub struct Trick {
    pub ahead: i64,
    pub old_price: bool,
}

struct Follower {
    key: u32,
    market: Arc<Market>,
    /// The average of these is the new fact.
    leader: Arc<Vec<Moves>>,
    /// Decisions from the first moment until before the second.
    days: Vec<(i64, i64)>,
}

struct Line {
    t: i64,
    end: i64,
    base: [f32; 5],
    new: f32,
    y: f32,
}

#[derive(Clone)]
pub struct Leads {
    pub asked: Asked,
    pub source: Arc<dyn Source>,
    pub trick: Trick,
    /// The 20 coins as they really were.
    really: OnceLock<Chosen>,
}

const BITCOIN: &str = "BTCUSDT";
const ETHER: &str = "ETHUSDT";

impl Leads {
    pub fn new(asked: Asked, source: Arc<dyn Source>) -> Self {
        Self {
            asked,
            source,
            trick: Trick::default(),
            really: OnceLock::new(),
        }
    }

    fn whole(&self) -> (i64, i64) {
        (self.asked.from(), SHUT)
    }

    /// Everything that a decision on the first of these days may look at, and every outcome of one on the last.
    fn around(&self, (from, to): (i64, i64)) -> (i64, i64) {
        let midnight = |t: i64| measure::floor(t, DAY);
        (
            midnight(from - 32 * DAY - self.asked.span).max(FROM),
            midnight(to + self.asked.span + 3 * DAY).min(SHUT),
        )
    }

    fn frame(&self, (from, to): (i64, i64)) -> Frame {
        Frame {
            from,
            to: to + self.trick.ahead,
            span: self.asked.span,
            grid: self.asked.grid(),
        }
    }

    /// Every market that the question looks at, except the 20 coins.
    pub fn names(&self) -> Vec<Name> {
        let both = |place| [BITCOIN, ETHER].map(|c| Name::new(place, c));
        match self.asked.pair {
            Pair::BitcoinEther | Pair::EtherBitcoin => both(Place::FuturesSeconds).to_vec(),
            Pair::FuturesSpot => [both(Place::FuturesSeconds), both(Place::SpotSeconds)].concat(),
            Pair::BothCoins => both(Place::FuturesMinutes).to_vec(),
            Pair::QqqBitcoin => vec![Name::new(Place::Fund, "QQQ"), Name::new(Place::FuturesMinutes, BITCOIN)],
            Pair::CoinbaseBinance => vec![
                Name::new(Place::Coinbase, "BTC-USD"),
                Name::new(Place::Coinbase, "ETH-USD"),
                Name::new(Place::FuturesMinutes, BITCOIN),
                Name::new(Place::FuturesMinutes, ETHER),
            ],
        }
    }

    fn followers(&self, eye: Eye, open: Option<&BTreeSet<i64>>) -> Result<Vec<Follower>, String> {
        let days = self.whole();
        let frame = self.frame(days);
        let tens = self.asked.span < MINUTE;
        let market = |name: &Name, opens: bool| self.source.market(name, Needs { tens, opens }, self.around(days));
        let names = self.names();
        let one = |key: usize, follower: &Name, leader: Moves| -> Result<Follower, String> {
            Ok(Follower {
                key: key as u32,
                market: market(follower, true)?,
                leader: Arc::new(vec![leader]),
                days: vec![days],
            })
        };
        let leads = |name: &Name| -> Result<Moves, String> {
            Ok(Moves::new(frame, Moves::of(eye, &*market(name, false)?, frame), open))
        };
        match self.asked.pair {
            Pair::BitcoinEther => Ok(vec![one(1, &names[1], leads(&names[0])?)?]),
            Pair::EtherBitcoin => Ok(vec![one(0, &names[0], leads(&names[1])?)?]),
            Pair::QqqBitcoin => Ok(vec![one(0, &names[1], leads(&names[0])?)?]),
            Pair::CoinbaseBinance => (0..2).map(|k| one(k, &names[2 + k], leads(&names[k])?)).collect(),
            Pair::FuturesSpot => (0..2)
                .map(|k| {
                    let mut ahead = Moves::of(eye, &*market(&names[k], false)?, frame);
                    let spot = Moves::of(eye, &*market(&names[2 + k], true)?, frame);
                    ahead.iter_mut().zip(&spot).for_each(|(a, s)| *a -= s);
                    one(k, &names[2 + k], Moves::new(frame, ahead, None))
                })
                .collect(),
            Pair::BothCoins => {
                let leader = Arc::new(vec![leads(&names[0])?, leads(&names[1])?]);
                let contracts = self.source.contracts()?;
                let really = self.really.get_or_init(|| twenty(Eye(None), &contracts));
                let chosen = match eye.0 {
                    None => really.clone(),
                    Some(_) => twenty(eye, &contracts),
                };
                // In another future others may be chosen, but only after the cut. They have no prices here and are left out.
                (chosen.into_iter())
                    .filter_map(|(k, days)| Some((k, days, really.get(&k)?)))
                    .map(|(k, days, really)| {
                        let around = self.around((really[0].0, really[really.len() - 1].1));
                        let name = Name::new(Place::FuturesMinutes, &contracts[k].0);
                        Ok(Follower {
                            key: k as u32,
                            market: self.source.market(&name, Needs { tens, opens: true }, around)?,
                            leader: leader.clone(),
                            days,
                        })
                    })
                    .collect()
            }
        }
    }

    /// The moments of decision by the clock and the US calendar. All leave room for the outcome of an entry `later` than asked.
    pub fn moments(&self, days: &[(i64, i64)], later: i64, sessions: Option<&[(i64, i64)]>) -> Vec<i64> {
        let Asked { span, every, .. } = self.asked;
        let step = self.asked.grid() * every;
        let length = self.asked.delay() + later + span + self.asked.bar();
        // Both QQQ's move and the span after the decision lie within one session.
        let open = |t: i64| {
            sessions.is_none_or(|all| {
                let begun = all.partition_point(|s| s.0 + span + MINUTE <= t);
                begun > 0 && t + span <= all[begun - 1].1
            })
        };
        (days.iter())
            .flat_map(|&(from, to)| (measure::floor(from + step - 1, step)..to).step_by(step as usize))
            .filter(|&t| t + length <= SHUT && open(t))
            .collect()
    }

    fn lines(&self, eye: Eye, follower: &Follower, later: i64, sessions: Option<&[(i64, i64)]>) -> Vec<Line> {
        let moments = self.moments(&follower.days, later, sessions);
        let (Some(&first), Some(&last)) = (moments.first(), moments.last()) else {
            return Vec::new();
        };
        let span = self.asked.span;
        let frame = self.frame((first, last + self.asked.grid()));
        let market = &*follower.market;
        let own = Moves::new(frame, Moves::of(eye, market, frame), None);
        let volatility = Volatility::of(eye, market, frame);
        let volume = Volume::of(eye, market, frame);
        let number = |x: Option<f64>| x.map_or(f32::NAN, |x| x as f32);
        let one = |&t: &i64| {
            let angle = TAU * t.rem_euclid(DAY) as f64 / DAY as f64;
            let leader = follower.leader.iter().map(|l| l.in_units(t + self.trick.ahead));
            let leader = leader.sum::<Option<f64>>().map(|x| x / follower.leader.len() as f64);
            let entry = t + self.asked.delay() + later;
            let trade = if self.trick.old_price {
                measure::from_old_price(eye, market, t, span)
            } else {
                // The first trade has to come within a span, and within an hour.
                trade(eye, market, entry, span, span.min(HOUR))
            };
            Line {
                t,
                end: trade.map_or(entry + span + self.asked.bar(), |x| x.end),
                base: [
                    number(own.in_units(t)),
                    number(volatility.bp(t)),
                    number(volume.against_usual(t)),
                    angle.sin() as f32,
                    angle.cos() as f32,
                ],
                new: number(leader),
                y: number(trade.map(|x| x.gain)),
            }
        };
        moments.par_iter().map(one).collect()
    }

    /// All rows, entered so much later than asked.
    pub fn rows(&self, future: Option<&Future>, later: i64) -> Result<Rows, String> {
        let eye = Eye(future);
        let sessions = match self.asked.pair {
            Pair::QqqBitcoin => Some(self.source.sessions()?),
            _ => None,
        };
        let sessions = sessions.as_ref().map(|s| &s[..]);
        // The hours in which QQQ should have a move.
        let open = sessions.map(|all| {
            let grid = self.asked.grid();
            let hours = |&(open, close): &(i64, i64)| {
                let first = measure::floor(open + self.asked.span + MINUTE + grid - 1, grid);
                (first..=close)
                    .step_by(grid as usize)
                    .map(|t| measure::floor(t - 1, HOUR))
            };
            all.iter().flat_map(hours).collect::<BTreeSet<i64>>()
        });
        let mut rows = Rows::new(BASE.len(), 1);
        for follower in self.followers(eye, open.as_ref())? {
            for line in self.lines(eye, &follower, later, sessions) {
                rows.push(Row {
                    t: line.t,
                    end: line.end,
                    key: follower.key,
                    base: &line.base,
                    new: &[line.new],
                    y: line.y,
                });
            }
        }
        Ok(rows)
    }
}

impl Study for Leads {
    fn id(&self) -> &str {
        self.asked.id
    }

    fn facts(&self) -> (Vec<String>, Vec<String>) {
        (BASE.map(String::from).to_vec(), vec![self.asked.new_fact().into()])
    }

    fn work(&self, future: Option<&Future>) -> Result<Work, String> {
        self.rows(future, 0).map(Work::Rows)
    }

    /// In and out at market.
    fn cost(&self) -> Option<Cost> {
        let (venue, contract, dollars, more) = match self.asked.pair {
            Pair::FuturesSpot => (Venue::BinanceSpot, BITCOIN, None, ""),
            Pair::BothCoins => (
                Venue::BinanceFutures,
                "one of the 20",
                Some(1e8),
                ". For a coin with at least $100 million a day, below that 24 bp",
            ),
            _ => (Venue::BinanceFutures, BITCOIN, None, ""),
        };
        let cost = costs::Account::OURS.round_trip(venue, contract, dollars, SHUT, Order::Market, Order::Market);
        Some(Cost {
            bp: cost.total(),
            source: cost.sources().join("; ") + more,
            alone: None,
        })
    }

    fn data(&self) -> String {
        let mut words = self.source.words(&self.names());
        if self.asked.pair == Pair::BothCoins {
            words += "; the 20 coins by the minute (data/map/futures-1m), chosen from hourly bars (data/vision/1h)";
        }
        if self.asked.every > 1 {
            let _ = write!(words, ". Every {}th decision", self.asked.every);
        }
        words
    }
}

/// The same question with later entries, and the bounce between bid and ask.
pub struct Later {
    id: String,
    leads: Leads,
}

impl Later {
    pub fn new(leads: Leads) -> Self {
        Self {
            id: format!("{}-later", leads.asked.id),
            leads,
        }
    }
}

const ENTRIES: &str =
    "What the leader's last move adds to the follower's own facts, in bp a decision before costs, with its error.

| Entry | Decisions | All years | By year |
|---|---:|---:|---|
";

const APART: &str = "
How far bid and ask lie apart in the follower's market. There are no quotes, so it is estimated from trades in two ways: the average price of those who bought at market against that of those who sold in the same second or minute, and Roll's estimate from moves that turn back. The first is too large when prices move within the minute. The second doesn't exist when moves go on.

| Follower | Year | Buyers against sellers | Roll |
|---|---:|---:|---:|
";

impl Description for Later {
    fn id(&self) -> &str {
        &self.id
    }

    fn text(&self) -> Result<String, String> {
        let question = self.leads.asked.question();
        let model = question.model().expect("a comparison of models");
        let mut text = String::from(ENTRIES);
        for (later, words) in self.leads.asked.later() {
            let rows = self.leads.rows(None, *later)?;
            let points = compare_fully(&rows.view(), &question.folds, model, &question).points;
            let (all, years) = match answer(&points, &question) {
                Ok(a) => {
                    let years: Vec<String> = a.by_year.iter().map(|y| format!("{}: {:+.3}", y.0, y.2)).collect();
                    (format!("{:+.3} ± {:.3}", a.mean, a.error), years.join(", "))
                }
                Err(few) => (few.to_string(), String::new()),
            };
            let _ = writeln!(text, "| {words} | {} | {all} | {years} |", points.len());
        }
        text.push_str(APART);
        let mut by_year: BTreeMap<(&str, i32), Bounce> = BTreeMap::new();
        for follower in self.leads.followers(Eye(None), None)? {
            let name = match (self.leads.asked.pair, follower.key) {
                (Pair::BothCoins, _) => "The 20 coins",
                (_, 0) => "Bitcoin",
                _ => "Ether",
            };
            for (year, bounce) in &follower.market.bounce {
                by_year.entry((name, *year)).or_default().add(bounce);
            }
        }
        for ((name, year), bounce) in by_year {
            let roll = bounce.roll_bp().map_or("none".into(), |bp| format!("{bp:.2} bp"));
            let _ = writeln!(text, "| {name} | {year} | {:.2} bp | {roll} |", bounce.apart_bp());
        }
        Ok(text)
    }
}

/// Study A on the market data. Nothing is read before a question is counted or asked.
pub fn studies() -> Vec<Box<dyn Study>> {
    let disk: Arc<dyn Source> = Arc::new(Disk::default());
    let one = |a: Asked| Box::new(Leads::new(a, disk.clone())) as Box<dyn Study>;
    ASKED.map(one).into()
}

pub fn described() -> Vec<Box<dyn Description>> {
    let disk: Arc<dyn Source> = Arc::new(Disk::default());
    let one = |a: Asked| Box::new(Later::new(Leads::new(a, disk.clone()))) as Box<dyn Description>;
    ASKED.map(one).into()
}
