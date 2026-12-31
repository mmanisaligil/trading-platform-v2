//! Every fact of the table: name, meaning, source, when it could be known, and how it is computed.
//!
//! The words follow docs/research/map/QUESTIONS.md, "Words with a fixed meaning". Names are small letters and hyphens and don't change
//! any more: they stand in `map/register.json`. Moves are logarithms in bp, windows count full hours that were over.

use lab_core::day::{DAY, Day, HOUR};

use crate::{
    coin::{At, Coin, Orders},
    full_years::FULL_YEARS,
    series::{MONTH, QUARTER, earlier, in_units, level_in_units, minus, place, unit},
    world::World,
};

/// When the newest number in a fact became known. Always at the moment of the row or before it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Known {
    /// The close of the hour that ended at the row's moment.
    Close,
    /// The newest snapshot that could be used at the row's moment: stamped five minutes before for open interest, one for depth.
    Snapshot,
    /// The stamp of the last settlement before the row's moment.
    Settlement,
    /// The clock: known long before.
    Clock,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum About {
    /// Its own value for every coin.
    Coin,
    /// The same value for all coins of an hour.
    Market,
}

type OfCoin = Box<dyn Fn(&World, &Coin) -> Vec<f32> + Send + Sync>;
type OfMarket = Box<dyn Fn(&World) -> Vec<f32> + Send + Sync>;

pub(crate) enum Make {
    Coin(OfCoin),
    Market(OfMarket),
}

pub struct Fact {
    pub name: String,
    pub meaning: String,
    /// Folders below `data/vision`, or `data` when it begins with `map/`.
    pub source: &'static str,
    pub known: Known,
    pub(crate) make: Make,
}

impl Fact {
    pub fn about(&self) -> About {
        match self.make {
            Make::Coin(_) => About::Coin,
            Make::Market(_) => About::Market,
        }
    }

    /// Is it one of "all facts with full years" of C16, C17, I and Z? By the rule of [`crate::full_years`], never by hand.
    pub fn full_years(&self) -> bool {
        FULL_YEARS.contains(&self.name.as_str())
    }

    /// For tests that plant a fault: a fact of a coin that isn't in the table.
    pub fn planted(name: &str, make: impl Fn(&World, &Coin) -> Vec<f32> + Send + Sync + 'static) -> Self {
        Self {
            name: name.to_owned(),
            meaning: "planted".to_owned(),
            source: "",
            known: Known::Close,
            make: Make::Coin(Box::new(make)),
        }
    }
}

const FUTURES: &str = "1h";
const SPOT: &str = "spot-1h, 1h";
const PREMIUM: &str = "premium-1h";
const FUNDING: &str = "funding";
const HELD: &str = "map/open-interest";
const DEPTH: &str = "map/depth";
const COINBASE: &str = "map/coinbase-1m, spot-1h";
const FORCED: &str = "map/first-days, 1h";

/// Name, hours, in words.
type Span = (&'static str, usize, &'static str);
const H1: Span = ("1h", 1, "hour");
const H4: Span = ("4h", 4, "4 hours");
const D1: Span = ("1d", 24, "day");
const D3: Span = ("3d", 72, "3 days");
const D7: Span = ("7d", 168, "7 days");
const D28: Span = ("28d", 672, "28 days");

/// Twenty days of hourly highs.
const HIGHS: usize = 480;
const LARGE: f32 = 2.5;

fn rest(world: &World, coin: &Coin, hours: usize) -> Vec<f32> {
    let leaders = leaders(world, coin);
    if leaders.is_empty() {
        return vec![f32::NAN; coin.len()];
    }
    let theirs: Vec<Vec<f32>> = leaders
        .iter()
        .map(|l| world.narrow(coin, &world.wide(l, &l.moves(hours))))
        .collect();
    coin.follows(&leaders).rest(&coin.moves(hours), &theirs, hours)
}

/// Bitcoin and Ether for a coin, Bitcoin for Ether, nobody for Bitcoin.
fn leaders<'a>(world: &'a World, coin: &Coin) -> Vec<&'a Coin> {
    let (Some(bitcoin), Some(ether)) = (world.bitcoin(), world.ether()) else {
        return Vec::new();
    };
    match &coin.name {
        name if *name == bitcoin.name => Vec::new(),
        name if *name == ether.name => vec![bitcoin],
        _ => vec![bitcoin, ether],
    }
}

fn mean(x: &[f64]) -> f64 {
    x.iter().sum::<f64>() / x.len() as f64
}

fn scatter(x: &[f64]) -> Option<f64> {
    let mean = mean(x);
    Some((x.iter().map(|x| (x - mean).powi(2)).sum::<f64>() / (x.len() - 1) as f64).sqrt())
}

fn rising(x: &[f64]) -> Option<f64> {
    Some(x.iter().filter(|&&x| x > 0.0).count() as f64 / x.len() as f64)
}

fn down(x: &[f64]) -> Option<f64> {
    Some(x.iter().filter(|&&x| x <= f64::from(-LARGE)).count() as f64)
}

/// Average over the last hours of a list that is given at every hour.
fn smooth(list: &[f32], hours: usize) -> Vec<f32> {
    let totals = crate::series::Totals::of(list);
    crate::series::moments(list.len(), |m| totals.mean(m + 1, hours))
}

/// Without the long/short ratio, which would take two years from every question about it (QUESTIONS.md).
fn crowded(world: &World, coin: &Coin) -> Vec<f32> {
    let funding = coin.funding_units(world.start);
    let premium = level_in_units(&coin.premium(1), 1);
    funding.iter().zip(premium).map(|(a, b)| (a + b) / 2.0).collect()
}

#[derive(Default)]
struct List(Vec<Fact>);

impl List {
    fn add(&mut self, name: String, meaning: String, source: &'static str, known: Known, make: Make) {
        self.0.push(Fact {
            name,
            meaning,
            source,
            known,
            make,
        });
    }

    /// From the coin's own bars.
    fn coin(
        &mut self,
        name: impl Into<String>,
        meaning: impl Into<String>,
        source: &'static str,
        make: impl Fn(&World, &Coin) -> Vec<f32> + Send + Sync + 'static,
    ) {
        let known = match source {
            FUNDING => Known::Settlement,
            HELD | DEPTH => Known::Snapshot,
            _ => Known::Close,
        };
        self.add(name.into(), meaning.into(), source, known, Make::Coin(Box::new(make)));
    }

    fn market(
        &mut self,
        name: impl Into<String>,
        meaning: impl Into<String>,
        source: &'static str,
        make: impl Fn(&World) -> Vec<f32> + Send + Sync + 'static,
    ) {
        self.add(
            name.into(),
            meaning.into(),
            source,
            Known::Close,
            Make::Market(Box::new(make)),
        );
    }

    /// The place of a coin's measurement among the 90 days before and how that place changed over three days, for study D.
    fn state(
        &mut self,
        name: &str,
        what: &str,
        source: &'static str,
        make: impl Fn(&World, &Coin) -> Vec<f32> + Send + Sync + Copy + 'static,
    ) {
        self.coin(
            format!("{name}-place-90d"),
            format!("Share of the 90 days before the last day in which {what} was lower"),
            source,
            move |w, c| place(&make(w, c), 24, QUARTER),
        );
        self.coin(
            format!("{name}-change-3d"),
            format!("The same place minus the one three days earlier ({what})"),
            source,
            move |w, c| {
                let now = place(&make(w, c), 24, QUARTER);
                minus(&now, &earlier(&now, 72))
            },
        );
    }

    fn market_state(
        &mut self,
        name: &str,
        what: &str,
        make: impl Fn(&World) -> Vec<f32> + Send + Sync + Copy + 'static,
    ) {
        self.market(
            format!("{name}-place-90d"),
            format!("Share of the 90 days before the last day in which {what} was lower"),
            FUTURES,
            move |w| place(&make(w), 24, QUARTER),
        );
        self.market(
            format!("{name}-change-3d"),
            format!("The same place minus the one three days earlier ({what})"),
            FUTURES,
            move |w| {
                let now = place(&make(w), 24, QUARTER);
                minus(&now, &earlier(&now, 72))
            },
        );
    }
}

/// Every fact there is, in the order of docs/research/map/TABLE.md.
pub fn all() -> Vec<Fact> {
    let mut list = List::default();
    prices(&mut list);
    trading(&mut list);
    leverage(&mut list);
    short(&mut list);
    old_rounds(&mut list);
    market(&mut list);
    states(&mut list);
    clock(&mut list);
    list.0
}

fn prices(list: &mut List) {
    for (tag, hours, words) in [H1, H4, D1, D3, D7, D28] {
        list.coin(
            format!("move-{tag}"),
            format!("Move over the last {words}, bp"),
            FUTURES,
            move |_, c| c.moves(hours),
        );
    }
    for (tag, hours, words) in [H1, H4, D1, D7] {
        list.coin(
            format!("move-{tag}-units"),
            format!("Move over the last {words}, in units"),
            FUTURES,
            move |_, c| in_units(&c.moves(hours), hours),
        );
        list.coin(
            format!("unit-{tag}"),
            format!("One unit for what comes: standard deviation of the moves over a {words} that ended in the last 30 days, bp"),
            FUTURES,
            move |_, c| unit(&c.moves(hours), 0),
        );
    }
    list.coin(
        "move-56d-before-7d",
        "Move over the 8 weeks before the last week, bp (T11)",
        FUTURES,
        |_, c| earlier(&c.moves(1344), 168),
    );
    list.coin(
        "best-day-30d",
        "Largest daily move among the last 30 days, bp (T11)",
        FUTURES,
        |_, c| c.best_day(),
    );
    for (tag, hours, words) in [D1, D7, ("30d", MONTH, "30 days")] {
        list.coin(
            format!("volatility-{tag}"),
            format!("Root of the average squared hourly move over the last {words}, bp"),
            FUTURES,
            move |_, c| c.volatility(hours, 0),
        );
    }
    list.coin(
        "volatility-1d-units",
        "Volatility of the last day, in units, as a level: minus its average of 30 days, cut at ±5",
        FUTURES,
        |_, c| level_in_units(&c.volatility(24, 0), 24),
    );
    list.coin(
        "volatility-change-1d",
        "Logarithm of the last day's volatility over that of the day before",
        FUTURES,
        |_, c| ratio(&c.volatility(24, 0), &c.volatility(24, 24)),
    );
    for (tag, hours, words) in [H1, D1] {
        list.coin(
            format!("volatility-before-{tag}"),
            format!("Volatility of the day that ended before the last {words}, bp"),
            FUTURES,
            move |_, c| c.volatility(24, hours),
        );
        list.coin(
            format!("volatility-before-{tag}-units"),
            format!("The same in units, as a level (volatility of the day that ended before the last {words})"),
            FUTURES,
            move |_, c| level_in_units(&c.volatility(24, hours), 24),
        );
    }
    list.coin(
        "from-high-20d",
        "Last close against the highest price of the 480 hours before that hour, bp. Above zero is a breakout",
        FUTURES,
        |_, c| c.from_high(HIGHS),
    );
    list.coin(
        "from-high-12w",
        "The same against the 12 weeks before, bp (T11)",
        FUTURES,
        |_, c| c.from_high(2016),
    );
    for (tag, hours, words) in [H1, H4, D1, D7] {
        list.coin(
            format!("rest-{tag}"),
            format!(
                "Rest of the last {words}: the move minus intercept and shares of Bitcoin's and Ether's moves, bp. Ether: after \
                 Bitcoin alone. Bitcoin: none"
            ),
            FUTURES,
            move |w, c| rest(w, c, hours),
        );
        list.coin(
            format!("rest-{tag}-units"),
            format!("Rest of the last {words}, in units"),
            FUTURES,
            move |w, c| in_units(&rest(w, c, hours), hours),
        );
    }
    let share = |which: usize| {
        move |w: &World, c: &Coin| {
            let leaders = leaders(w, c);
            if leaders.len() <= which {
                return vec![f32::NAN; c.len()];
            }
            c.follows(&leaders).leader.swap_remove(which)
        }
    };
    list.coin(
        "share-bitcoin",
        "Share of Bitcoin's hourly move in the coin's, least squares over the last 60 days",
        FUTURES,
        share(0),
    );
    list.coin(
        "share-ether",
        "The same for Ether, estimated together with Bitcoin's",
        FUTURES,
        share(1),
    );
    list.coin(
        "share-own",
        "Intercept of that estimate, bp an hour. With the two shares it gives the rest of an outcome",
        FUTURES,
        |w, c| {
            let leaders = leaders(w, c);
            if leaders.is_empty() {
                return vec![f32::NAN; c.len()];
            }
            c.follows(&leaders).own
        },
    );
    list.coin(
        "share-explained",
        "How much of the scatter of the coin's hourly moves the two leaders explain, 0 to 1",
        FUTURES,
        |w, c| {
            let leaders = leaders(w, c);
            if leaders.is_empty() {
                return vec![f32::NAN; c.len()];
            }
            c.follows(&leaders).explained
        },
    );
    for (tag, hours, words) in [D1, D7] {
        list.coin(
            format!("against-bitcoin-{tag}"),
            format!("Move of the last {words} minus Bitcoin's, bp"),
            FUTURES,
            move |w, c| {
                let bitcoin = w.of(w.bitcoin(), |b| b.moves(hours));
                minus(&c.moves(hours), &w.narrow(c, &bitcoin))
            },
        );
    }
    list.coin(
        "age-days",
        "Days since the contract's first hour in the archive. It begins on 2020-01-01, older contracts seem born then",
        FUTURES,
        |_, c| c.age(),
    );
}

fn ratio(a: &[f32], b: &[f32]) -> Vec<f32> {
    let one = |(a, b): (&f32, &f32)| {
        let ratio = f64::from(*a) / f64::from(*b);
        if ratio > 0.0 && ratio.is_finite() {
            ratio.ln() as f32
        } else {
            f32::NAN
        }
    };
    a.iter().zip(b).map(one).collect()
}

fn trading(list: &mut List) {
    for (tag, hours, words) in [H1, H4, D1, D7] {
        list.coin(
            format!("volume-{tag}"),
            format!("Logarithm of the dollars of the last {words} over the usual"),
            FUTURES,
            move |_, c| c.volume(hours),
        );
    }
    list.coin(
        "volume-1h-place",
        "Share of the 720 hours before with less trading than the last hour, against their own usual",
        FUTURES,
        |_, c| place(&c.volume(1), 1, MONTH),
    );
    list.coin(
        "dollars-30d",
        "Average dollars a day over the last 30 days, as a power of ten",
        FUTURES,
        |_, c| c.size(),
    );
    list.coin(
        "trade-count-1h",
        "Logarithm of the number of trades of the last hour over the usual",
        FUTURES,
        |_, c| c.trade_count(1),
    );
    list.coin(
        "trade-size-1h",
        "Logarithm of the dollars a trade of the last hour over the usual",
        FUTURES,
        |_, c| c.trade_size(1),
    );
    for (tag, hours, words) in [D1, D7] {
        list.coin(
            format!("move-per-dollar-{tag}"),
            format!(
                "Logarithm of the bp of hourly moves for each million dollars over the last {words}. High is illiquid"
            ),
            FUTURES,
            move |_, c| c.move_per_dollar(hours),
        );
    }
    for (market, at, source) in [("futures", At::Futures, FUTURES), ("spot", At::Spot, SPOT)] {
        for (tag, hours, words) in [H1, H4, D1, D3, D7] {
            list.coin(
                format!("{market}-demand-{tag}"),
                format!("{market} demand of the last {words}: (2 × market buying − trading) ÷ usual trading"),
                source,
                move |_, c| c.demand(at, hours),
            );
        }
        for (tag, hours, words) in [H1, H4, D1] {
            list.coin(
                format!("{market}-demand-{tag}-place"),
                format!(
                    "Share of the 720 hours before with lower {market} demand over {words}. After a fall 1 minus this is the place in \
                     the direction of the move"
                ),
                source,
                move |_, c| place(&c.demand(at, hours), hours, MONTH),
            );
        }
    }
    for (tag, hours, words) in [H1, H4, D1] {
        list.coin(
            format!("demand-gap-{tag}"),
            format!("Spot demand minus futures demand over the last {words}"),
            SPOT,
            move |_, c| minus(&c.demand(At::Spot, hours), &c.demand(At::Futures, hours)),
        );
    }
    list.coin(
        "spot-demand-1d-change-1d",
        "Spot demand of the last day minus that of the day before",
        SPOT,
        |_, c| {
            let demand = c.demand(At::Spot, 24);
            minus(&demand, &earlier(&demand, 24))
        },
    );
    list.coin(
        "spot-share-1d",
        "Share of the spot market in the coin's trading over the last day",
        SPOT,
        |_, c| c.spot_share(24),
    );
    list.coin(
        "futures-ahead-1h",
        "The contract's move of the last hour minus the spot market's, bp. Not known when either had no trade in it or in the hour before",
        SPOT,
        |_, c| c.ahead_of_spot(1),
    );
    list.coin("futures-ahead-1h-units", "The same in units", SPOT, |_, c| {
        in_units(&c.ahead_of_spot(1), 1)
    });
}

fn leverage(list: &mut List) {
    list.coin(
        "premium",
        "Gap between contract and coin at the last hourly close, bp",
        PREMIUM,
        |_, c| c.premium(1),
    );
    list.coin(
        "premium-7d",
        "Average of the hourly gaps of the last 7 days, bp",
        PREMIUM,
        |_, c| c.premium(168),
    );
    list.coin(
        "premium-units",
        "The last gap in units, as a level: minus its average of 30 days, cut at ±5",
        PREMIUM,
        |_, c| level_in_units(&c.premium(1), 1),
    );
    for (tag, hours, words) in [H1, H4, D1] {
        list.coin(
            format!("premium-change-{tag}"),
            format!("The last gap minus the one a {words} earlier, bp"),
            PREMIUM,
            move |_, c| {
                let gap = c.premium(1);
                minus(&gap, &earlier(&gap, hours))
            },
        );
    }
    list.coin(
        "funding",
        "The last settled rate, scaled to eight hours, bp. Positive: longs pay",
        FUNDING,
        |w, c| c.funding(w.start),
    );
    list.coin(
        "funding-7d",
        "What a long paid over the last 7 days, bp",
        FUNDING,
        |w, c| c.funding_paid(w.start, 7),
    );
    list.coin(
        "funding-change",
        "The last rate minus the average of the 30 days before it, bp for eight hours",
        FUNDING,
        |w, c| c.funding_change(w.start),
    );
    list.coin(
        "funding-units",
        "The last rate in units, as a level: minus its average of 30 days, cut at ±5. Not known while the rate stood still",
        FUNDING,
        |w, c| c.funding_units(w.start),
    );
    list.coin(
        "funding-hours",
        "Hours between the last two settlements",
        FUNDING,
        |w, c| c.funding_hours(w.start),
    );
    list.coin(
        "funding-hours-usual",
        "The middle distance of settlements in the 30 days before the last one, hours",
        FUNDING,
        |w, c| c.funding_hours_usual(w.start),
    );
    list.coin("funding-age", "Hours since the last settlement", FUNDING, |w, c| {
        c.funding_age(w.start)
    });
    for (tag, hours, words) in [H1, H4, D1] {
        list.coin(
            format!("open-interest-change-{tag}"),
            format!("Logarithmic change of the number of open contracts over the last {words}, bp"),
            HELD,
            move |_, c| c.open_interest_change(hours),
        );
        list.coin(
            format!("open-interest-change-{tag}-place"),
            format!(
                "Share of the 720 hours before in which that change over {words} was lower. A drop in its top 10% is 0.1 or less"
            ),
            HELD,
            move |_, c| place(&c.open_interest_change(hours), hours, MONTH),
        );
    }
    list.coin(
        "long-short",
        "Accounts that are long ÷ accounts that are short, over all accounts",
        HELD,
        |_, c| c.long_short(),
    );
    list.coin("long-short-units", "The same in units, as a level", HELD, |_, c| {
        level_in_units(&c.long_short(), 1)
    });
    list.coin(
        "crowded-longs",
        "Average of funding and premium, each in units",
        "funding, premium-1h",
        crowded,
    );
}

/// Facts of T11 (`lab/crypto/cross.js`) and of round 22 (docs/research/2026-12-31-lab/round22-codex.md) that nothing above holds.
/// Round 22's program isn't in the repository, so its numbers follow the words of its report.
fn old_rounds(list: &mut List) {
    list.coin(
        "one-sided-7d",
        "(2 × market buying − trading) ÷ trading of the last 7 days: −1 all sold, 1 all bought (T11)",
        FUTURES,
        |_, c| c.one_sided(168, 0),
    );
    list.coin(
        "week-move-per-dollar",
        "Move of the last 7 days without its sign, bp for each million dollars traded in them (T11)",
        FUTURES,
        |_, c| c.week_per_dollar(),
    );
    list.coin(
        "from-weekly-high-12w",
        "Last price against the highest of itself and the prices 1 to 12 weeks before, bp (T11)",
        FUTURES,
        |_, c| c.from_weekly_high(),
    );
    list.coin(
        "one-sided-1h",
        "(2 × market buying − trading) ÷ trading of the last hour (round 22)",
        FUTURES,
        |_, c| c.one_sided(1, 0),
    );
    list.coin(
        "one-sided-3h",
        "The smallest of that in the last three single hours when all lean to one side, otherwise 0 (round 22)",
        FUTURES,
        |_, c| c.one_sided_each(3),
    );
    list.coin(
        "trade-size-3h",
        "Logarithm of the dollars a trade of the last 3 hours over the usual (round 22)",
        FUTURES,
        |_, c| c.trade_size(3),
    );
    list.coin(
        "volume-3h-before-1h",
        "Logarithm of the dollars of the 3 hours before the last one over the usual (round 22)",
        FUTURES,
        |_, c| c.volume_before(3),
    );
    list.coin(
        "one-sided-3h-before-1h",
        "(2 × market buying − trading) ÷ trading of the 3 hours before the last one (round 22)",
        FUTURES,
        |_, c| c.one_sided(3, 1),
    );
    list.coin(
        "round-price",
        "From the last price to the nearest number with two leading digits, such as 43,000 or 0.52, bp. Above zero: it is higher (round 22)",
        FUTURES,
        |_, c| c.round_price(),
    );
    list.coin(
        "range-1h",
        "Highest over lowest price of the last hour, bp (round 22)",
        FUTURES,
        |_, c| c.range(),
    );
    list.coin(
        "same-hour-bought-7d",
        "Share of the last seven days on which more was bought than sold at market in the hour of the day that begins now (round 22)",
        FUTURES,
        |_, c| c.same_hour_bought(),
    );
    list.market(
        "coins-bought-1h",
        "Share of the busy coins, without Bitcoin and Ether, with more market buying than selling in the last hour (round 22)",
        FUTURES,
        |w| w.across(|c| c.one_sided(1, 0), rising),
    );
}

/// What only a part of the years or of the coins has.
fn short(list: &mut List) {
    list.coin(
        "coinbase-gap",
        "Coinbase's last price in US dollars over Binance's spot price in USDT, bp. The price of USDT itself is in it. Bitcoin and \
         Ether only",
        COINBASE,
        |_, c| c.coinbase_gap(),
    );
    for (tag, hours, words) in [H1, H4, D1] {
        list.coin(
            format!("coinbase-gap-change-{tag}"),
            format!("The same gap minus the one a {words} earlier, bp"),
            COINBASE,
            move |_, c| {
                let gap = c.coinbase_gap();
                minus(&gap, &earlier(&gap, hours))
            },
        );
    }
    list.coin(
        "coinbase-move-1h-units",
        "Move of Coinbase's price over the last hour, in units",
        COINBASE,
        |_, c| in_units(&c.coinbase_moves(1), 1),
    );
    for (name, side, words) in [("below", Orders::Below, "below"), ("above", Orders::Above, "above")] {
        list.coin(
            format!("depth-{name}"),
            format!("Logarithm of the dollars of open orders within 1% {words} the price over the usual"),
            DEPTH,
            move |_, c| c.depth_against_usual(side),
        );
        list.coin(
            format!("depth-{name}-change-1h"),
            format!("Logarithm of those dollars {words} the price over the ones an hour earlier"),
            DEPTH,
            move |_, c| {
                let depth = c.depth(side);
                ratio(&depth, &earlier(&depth, 1))
            },
        );
    }
    list.coin(
        "depth-before-1h-place",
        "Share of the 720 hours before in which the depth on both sides was lower than an hour ago. Up to a third is thin",
        DEPTH,
        |_, c| earlier(&place(&c.depth(Orders::Both), 1, MONTH), 1),
    );
    list.coin(
        "depth-back-10m",
        "Share of the depth lost in the last hour's largest loss from one minute to the next that was back ten minutes later",
        DEPTH,
        |_, c| c.depth_back(),
    );
    list.coin(
        "forced-sales-1h",
        "Dollars of longs closed by force in the last hour over the usual trading of an hour. On the first day of each month only",
        FORCED,
        |_, c| c.forced_sales(),
    );
}

fn market(list: &mut List) {
    for (name, title, bitcoin) in [("bitcoin", "Bitcoin", true), ("ether", "Ether", false)] {
        let who = move |w: &World, f: &dyn Fn(&Coin) -> Vec<f32>| {
            let leader = if bitcoin { w.bitcoin() } else { w.ether() };
            w.of(leader, f)
        };
        for (tag, hours, words) in [H1, H4, D1, D7] {
            list.market(
                format!("{name}-move-{tag}"),
                format!("{title}'s move over the last {words}, bp"),
                FUTURES,
                move |w| who(w, &|c| c.moves(hours)),
            );
        }
        for (tag, hours, words) in [H1, H4, D1, D7] {
            list.market(
                format!("{name}-move-{tag}-units"),
                format!("{title}'s move over the last {words}, in units"),
                FUTURES,
                move |w| who(w, &|c| in_units(&c.moves(hours), hours)),
            );
        }
        list.market(
            format!("{name}-from-high-20d"),
            format!("`from-high-20d` of {title}, bp"),
            FUTURES,
            move |w| who(w, &|c| c.from_high(HIGHS)),
        );
        list.market(
            format!("{name}-volatility-1d"),
            format!("{title}'s volatility over the last day, bp"),
            FUTURES,
            move |w| who(w, &|c| c.volatility(24, 0)),
        );
    }
    for (tag, hours, words) in [H1, D1] {
        list.market(
            format!("bitcoin-volume-{tag}"),
            format!("`volume-{tag}` of Bitcoin (last {words})"),
            FUTURES,
            move |w| w.of(w.bitcoin(), |c| c.volume(hours)),
        );
    }
    list.market(
        "bitcoin-volume-1h-place",
        "`volume-1h-place` of Bitcoin",
        FUTURES,
        |w| w.of(w.bitcoin(), |c| place(&c.volume(1), 1, MONTH)),
    );
    list.market("ether-spot-demand-1d", "`spot-demand-1d` of Ether", SPOT, |w| {
        w.of(w.ether(), |c| c.demand(At::Spot, 24))
    });
    list.market(
        "ether-crowded-longs",
        "`crowded-longs` of Ether",
        "funding, premium-1h",
        |w| w.of(w.ether(), |c| crowded(w, c)),
    );
    for (tag, hours, words) in [H4, D1, D7] {
        list.market(
            format!("ether-bitcoin-{tag}"),
            format!("Ether's move minus Bitcoin's over the last {words}, bp: the change of ETH/BTC"),
            FUTURES,
            move |w| {
                let of = |leader| w.of(leader, |c: &Coin| c.moves(hours));
                minus(&of(w.ether()), &of(w.bitcoin()))
            },
        );
    }
    for (tag, hours, words) in [H4, D1, D7] {
        list.market(
            format!("coins-rising-{tag}"),
            format!("Share of the busy coins, without Bitcoin and Ether, that rose over the last {words}"),
            FUTURES,
            move |w| w.across(|c| c.moves(hours), rising),
        );
        list.market(
            format!("coins-spread-{tag}"),
            format!("Standard deviation of the same coins' moves over the last {words}, bp"),
            FUTURES,
            move |w| w.across(|c| c.moves(hours), scatter),
        );
    }
    for (tag, days) in [("week", 7), ("month", 30)] {
        list.market(
            format!("coins-spread-1d-{tag}"),
            format!("Average of `coins-spread-1d` over the last {days} days, bp"),
            FUTURES,
            move |w| smooth(&w.across(|c| c.moves(24), scatter), days * 24),
        );
    }
    for (tag, hours, words) in [H4, D1] {
        list.market(
            format!("coins-move-{tag}"),
            format!("Average move of the same coins over the last {words}, bp"),
            FUTURES,
            move |w| w.across(|c| c.moves(hours), |x| Some(mean(x))),
        );
    }
    list.market(
        "bitcoin-ahead-1d",
        "Bitcoin's move over the last day minus the same coins' average, bp",
        FUTURES,
        |w| {
            let coins = w.across(|c| c.moves(24), |x| Some(mean(x)));
            minus(&w.of(w.bitcoin(), |c| c.moves(24)), &coins)
        },
    );
    list.market(
        "moves-down-together",
        "How many of the same coins fell by 2.5 units or more in the last hour",
        FUTURES,
        |w| w.across(|c| in_units(&c.moves(1), 1), down),
    );
    list.market(
        "rests-down-together",
        "How many of them had a rest of −2.5 units or less in the last hour",
        FUTURES,
        |w| w.across(|c| in_units(&rest(w, c, 1), 1), down),
    );
}

fn states(list: &mut List) {
    list.state("volatility-1d", "volatility over a day", FUTURES, |_, c| {
        c.volatility(24, 0)
    });
    list.state("volume-1d", "trading over a day against the usual", FUTURES, |_, c| {
        c.volume(24)
    });
    list.state(
        "move-per-dollar-1d",
        "the move for each dollar over a day",
        FUTURES,
        |_, c| c.move_per_dollar(24),
    );
    list.state("price", "the price", FUTURES, |_, c| c.price());
    list.coin(
        "open-interest-place-90d",
        "Share of the 90 days before the last day in which the number of open contracts was lower",
        HELD,
        |_, c| place(&c.open_interest(), 24, QUARTER),
    );
    list.coin(
        "open-interest-change-3d",
        "The same place minus the one three days earlier. Not known when a hole lies between",
        HELD,
        |_, c| {
            let now = place(&c.open_interest(), 24, QUARTER);
            let change = minus(&now, &earlier(&now, 72));
            let whole = c.open_interest_change(72);
            let known = |(x, whole): (f32, f32)| if whole.is_nan() { f32::NAN } else { x };
            change.into_iter().zip(whole).map(known).collect()
        },
    );
    list.market_state("bitcoin-price", "Bitcoin's price", |w| w.of(w.bitcoin(), Coin::price));
    list.market_state("coins-rising-1d", "the share of rising coins over a day", |w| {
        w.across(|c| c.moves(24), rising)
    });
    list.market_state("coins-spread-1d", "the spread between coins over a day", |w| {
        w.across(|c| c.moves(24), scatter)
    });
}

fn clock(list: &mut List) {
    let hour = |w: &World, h: usize| (w.start + h as i64 * HOUR).rem_euclid(DAY) / HOUR;
    let mut add = |name: &str, meaning: &str, make: OfMarket| {
        list.add(
            name.into(),
            meaning.into(),
            "the clock",
            Known::Clock,
            Make::Market(make),
        );
    };
    add(
        "hour-of-day",
        "Hour of the day, UTC, 0 to 23",
        Box::new(move |w| (0..w.hours).map(|h| hour(w, h) as f32).collect()),
    );
    for (name, meaning, turn) in [
        ("hour-sine", "The same on a circle, sine", 0.0),
        (
            "hour-cosine",
            "The same on a circle, cosine",
            std::f64::consts::FRAC_PI_2,
        ),
    ] {
        let at = move |h: i64| ((h as f64 / 12.0 * std::f64::consts::PI + turn).sin()) as f32;
        add(
            name,
            meaning,
            Box::new(move |w| (0..w.hours).map(|h| at(hour(w, h))).collect()),
        );
    }
    add(
        "weekday",
        "Day of the week, UTC: 0 for Monday to 6 for Sunday",
        Box::new(|w| {
            let day = |h: usize| (w.start + h as i64 * HOUR).div_euclid(DAY);
            (0..w.hours).map(|h| (day(h) + 3).rem_euclid(7) as f32).collect()
        }),
    );
    add(
        "london-price-hour",
        "1 when the hour that just ended was 15:00 to 16:00 in London, when dealers price in Bitcoin and dollars, otherwise 0 (round 22)",
        Box::new(move |w| {
            let one = |h: usize| {
                let summer = summer_in_london(Day::at(w.start + h as i64 * HOUR));
                hour(w, h) == if summer { 15 } else { 16 }
            };
            (0..w.hours).map(|h| f32::from(one(h))).collect()
        }),
    );
}

/// From the last Sunday in March to the last Sunday in October, the change at one in the night. For any afternoon of that day.
fn summer_in_london(day: Day) -> bool {
    let (year, month, _) = day.parts();
    let last_sunday = |month: i32| {
        let mut day = Day::of(year, month, 31);
        while !(day.is_weekend() && !day.plus(1).is_weekend()) {
            day = day.plus(-1);
        }
        day
    };
    (3..=10).contains(&month) && day >= last_sunday(3) && day < last_sunday(10)
}
