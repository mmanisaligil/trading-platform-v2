//! What a trade costs: by venue, contract, date and kind of order. The only place of the map that knows a cost.
//!
//! Everything is in basis points of the position (bp, a hundredth of a percent). Fee and spread stay apart, and every
//! number names its source and how well it is known. "Spread" is what a market order gives up against the price on the
//! chart: half of the quoted spread plus slipping. A resting order gives up nothing here; that it is filled just when the
//! price goes on falling is part of its outcome (`outcomes::resting`), not of its cost.
//!
//! **Funding isn't here.** It depends on the hours held and comes from the funding files.

mod table;

pub use table::{FEES, FeeRow, SPREADS, SpreadRow, WIDE_STOCKS};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Venue {
    /// Coin contracts against USDT.
    BinanceFutures,
    /// Contracts on US stocks and funds ("TradFi"), listed since 2026.
    BinanceStocks,
    BinanceSpot,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Order {
    Market,
    Resting,
}

/// How well a number is known.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Standing {
    /// The exchange's own fee table.
    Published,
    /// Our own measurement of quotes.
    Measured,
    /// Set by hand for a test of the lab, and used there.
    Assumed,
    /// Somebody wrote it and nobody confirmed it. Never used unless the account says so.
    Reported,
}

/// Which spread applies.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Group {
    /// Bitcoin and Ether.
    Large,
    /// At least this market's border in dollars a day ([`SpreadRow::least`]).
    Busy,
    /// Less than that, or nobody said how much it trades.
    Thin,
    Stock,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Number {
    pub bp: f64,
    pub standing: Standing,
    pub source: &'static str,
}

/// One order.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Leg {
    pub fee: Number,
    pub spread: Number,
}

/// In and out again.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Cost {
    pub entry: Leg,
    pub exit: Leg,
}

impl Cost {
    pub fn fee(&self) -> f64 {
        self.entry.fee.bp + self.exit.fee.bp
    }

    pub fn spread(&self) -> f64 {
        self.entry.spread.bp + self.exit.spread.bp
    }

    pub fn total(&self) -> f64 {
        self.fee() + self.spread()
    }

    /// Everything that many times dearer, for the test at one and a half times the cost.
    pub fn times(mut self, factor: f64) -> Self {
        for leg in [&mut self.entry, &mut self.exit] {
            leg.fee.bp *= factor;
            leg.spread.bp *= factor;
        }
        self
    }

    /// Every source once, in the order fee in, spread in, fee out, spread out.
    pub fn sources(&self) -> Vec<&'static str> {
        let mut all = Vec::new();
        for number in [self.entry.fee, self.entry.spread, self.exit.fee, self.exit.spread] {
            if !all.contains(&number.source) {
                all.push(number.source);
            }
        }
        all
    }
}

/// What this account pays. **Its real fee is this one setting:** once Binance's fee page has been read, fill in
/// [`Account::OURS`], and every page of the map follows.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Account {
    /// Read off the account's own fee page: venue, market order, resting order, in bp. They replace the regular ones.
    pub own: &'static [(Venue, f64, f64)],
    /// Count fees that were only reported. For a sum on paper, never for a result.
    pub believe_reports: bool,
}

impl Account {
    /// A regular user: no volume steps, no discount.
    pub const REGULAR: Self = Self {
        own: &[],
        believe_reports: false,
    };
    /// Nobody has looked at the account's fee page yet (docs/ROADMAP.md, decision 2).
    pub const OURS: Self = Self::REGULAR;

    /// A round trip for this account. `day` is a moment in milliseconds since 1970 UTC. `dollars` is what the contract
    /// traded in a day, known at the time of the trade; without it a coin counts as thin, the dearer case.
    pub fn round_trip(
        &self,
        venue: Venue,
        contract: &str,
        dollars: Option<f64>,
        day: i64,
        entry: Order,
        exit: Order,
    ) -> Cost {
        assert!(
            day.unsigned_abs() > 100_000_000_000,
            "{day} looks like a number of days or seconds: milliseconds are wanted"
        );
        let leg = |order| Leg {
            fee: self.fee(venue, day, order),
            spread: spread(venue, contract, dollars, order),
        };
        Cost {
            entry: leg(entry),
            exit: leg(exit),
        }
    }

    fn fee(&self, venue: Venue, day: i64, order: Order) -> Number {
        if let Some(&(_, market, resting)) = self.own.iter().find(|own| own.0 == venue) {
            return Number {
                bp: if order == Order::Market { market } else { resting },
                standing: Standing::Published,
                source: "the account's own fee page",
            };
        }
        let counts = |row: &&FeeRow| {
            row.venue == venue
                && row.order == order
                && row.from <= day
                && (self.believe_reports || row.fee.standing != Standing::Reported)
        };
        FEES.iter()
            .rfind(counts)
            .expect("every venue has a fee from the beginning")
            .fee
    }
}

/// A round trip for our account, for a contract of which only the name is known.
pub fn round_trip(venue: Venue, contract: &str, day: i64, entry: Order, exit: Order) -> Cost {
    Account::OURS.round_trip(venue, contract, None, day, entry, exit)
}

/// `BNXUSDT#2` is the table of facts' name for a contract that came back in new units.
fn name(contract: &str) -> &str {
    let contract = contract.split('#').next().unwrap_or(contract);
    contract.strip_suffix("USDT").unwrap_or(contract)
}

pub fn group(venue: Venue, contract: &str, dollars: Option<f64>) -> Group {
    if venue == Venue::BinanceStocks {
        return Group::Stock;
    }
    if ["BTC", "ETH"].contains(&name(contract)) {
        return Group::Large;
    }
    let border = SPREADS
        .iter()
        .find(|row| row.venue == venue && row.group == Group::Busy)
        .map_or(f64::INFINITY, |row| row.least);
    if dollars.is_some_and(|dollars| dollars >= border) {
        Group::Busy
    } else {
        Group::Thin
    }
}

fn spread(venue: Venue, contract: &str, dollars: Option<f64>, order: Order) -> Number {
    if order == Order::Resting {
        return table::NOTHING;
    }
    let group = group(venue, contract, dollars);
    let usual = SPREADS
        .iter()
        .find(|row| row.venue == venue && row.group == group)
        .expect("every venue has every group it can give")
        .spread;
    let measured = WIDE_STOCKS.iter().find(|wide| wide.0 == name(contract));
    match measured {
        Some(&(_, bp)) if group == Group::Stock && bp > usual.bp => Number {
            bp,
            ..table::MEASURED_STOCK
        },
        _ => usual,
    }
}
