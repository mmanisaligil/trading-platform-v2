//! The stock hub's questions. `feeds` reads the exchanges, `stocks-live` calculates, and the page draws the answer.
//!
//! Every answer says what it is about, and nothing is kept here between two questions: the page sends back what it
//! holds. So an answer that comes late can't be taken for another one. No question places an order.

use std::{
    collections::BTreeMap,
    fmt::Display,
    time::{SystemTime, UNIX_EPOCH},
};

use feeds::{
    alpaca::{self, Day, Moment, PageToken, Tickers},
    binance::{Binance, Market, Problem, Symbol},
    perps_and_tape,
};
use serde::{Deserialize, Serialize};
use stocks_live::{
    calendar::{self, TradingDay, TradingDays},
    days::Bars,
    instruments::{Perp, equity_perps},
    read::{Unreadable, iso},
    recon::{self, Recon, Tape},
    ticket::{self, FromRisk, Plan, Prices},
    universe::UNIVERSE,
    watch::{self, Watch},
};
use tauri::State;

use crate::Desk;

/// Why there is no answer. `lost` is true when the connection was lost, so that asking again by itself is fine.
#[derive(Debug, Serialize)]
pub struct Failure {
    message: String,
    lost: bool,
}

impl Failure {
    fn because(message: impl Display) -> Failure {
        Failure {
            message: message.to_string(),
            lost: false,
        }
    }
}

impl From<Problem> for Failure {
    fn from(problem: Problem) -> Failure {
        Failure {
            message: problem.to_string(),
            lost: problem.lost_connection(),
        }
    }
}

impl From<alpaca::Problem> for Failure {
    fn from(problem: alpaca::Problem) -> Failure {
        Failure::because(problem)
    }
}

impl From<Unreadable> for Failure {
    fn from(unreadable: Unreadable) -> Failure {
        Failure::because(unreadable)
    }
}

impl From<String> for Failure {
    fn from(message: String) -> Failure {
        Failure::because(message)
    }
}

/// An answer, and the request weight Binance counted in the minute it was given.
#[derive(Debug, Serialize)]
pub struct Weighed<T> {
    #[serde(flatten)]
    answer: T,
    weight: Option<u32>,
}

/// A US ticker of the universe: its place in the list.
#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(try_from = "String")]
pub struct Ticker(usize);

impl Ticker {
    fn name(self) -> &'static str {
        UNIVERSE[self.0].0
    }
}

impl TryFrom<String> for Ticker {
    type Error = &'static str;
    fn try_from(text: String) -> Result<Ticker, Self::Error> {
        let place = UNIVERSE.iter().position(|(ticker, _)| *ticker == text);
        place.map(Ticker).ok_or("not a ticker of the universe")
    }
}

/// A contract of the universe: its place in the list.
#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(try_from = "String")]
pub struct Contract(usize);

impl Contract {
    fn name(self) -> &'static str {
        UNIVERSE[self.0].1
    }
}

impl TryFrom<String> for Contract {
    type Error = &'static str;
    fn try_from(text: String) -> Result<Contract, Self::Error> {
        let place = UNIVERSE.iter().position(|(_, perp)| *perp == text);
        place.map(Contract).ok_or("not a contract of the universe")
    }
}

fn now() -> i64 {
    let since_1970 = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default();
    i64::try_from(since_1970.as_millis()).unwrap_or(i64::MAX)
}

/// A value of our own in the form a request takes.
fn own<T: TryFrom<V, Error = &'static str>, V>(value: V) -> Result<T, Failure> {
    T::try_from(value).map_err(Failure::because)
}

fn perps(market: &Market) -> Result<BTreeMap<String, Perp>, Unreadable> {
    equity_perps(&market.info, &market.tickers, &market.premium, &market.book)
}

#[tauri::command]
pub async fn trading_days(desk: State<'_, Desk>, start: Day, end: Day) -> Result<TradingDays, Failure> {
    let text = desk.alpaca()?.calendar(&start, &end).await?;
    Ok(calendar::trading_days(&text)?)
}

/// `days` and `tape` are what the page holds from before.
#[tauri::command]
pub async fn stock_recon(
    desk: State<'_, Desk>,
    binance: State<'_, Binance>,
    days: Option<Vec<TradingDay>>,
    tape: Option<Tape>,
) -> Result<Weighed<Recon>, Failure> {
    let tickers = UNIVERSE
        .iter()
        .map(|(ticker, _)| (*ticker).to_owned())
        .collect::<Vec<_>>();
    let tickers: Tickers = own(tickers)?;
    let (market, snapshots) = match desk.alpaca() {
        Ok(alpaca) => {
            let (market, snapshots) = perps_and_tape(&binance, alpaca, &tickers).await;
            (market, snapshots.map_err(|e| e.to_string()))
        }
        Err(why) => (binance.market().await, Err(why)),
    };
    let weight = market.as_ref().ok().and_then(|market| market.weight);
    let market = market
        .map_err(|e| e.to_string())
        .and_then(|market| perps(&market).map_err(|e| e.to_string()));
    let snapshots = snapshots.and_then(|text| recon::tape(&text).map_err(|e| e.to_string()));
    Ok(Weighed {
        answer: recon::recon(recon::Question { days, tape }, market, snapshots, now()),
        weight,
    })
}

/// More pages than two tickers can fill in a month. It ends a list whose pages never do.
const MOST_PAGES: usize = 10;

#[tauri::command]
pub async fn stock_watch(desk: State<'_, Desk>, ticker: Ticker) -> Result<Watch, Failure> {
    let (alpaca, now) = (desk.alpaca()?, now());
    let (first, last) = watch::calendar_range(now);
    let text = alpaca.calendar(&own(first)?, &own(last)?).await?;
    let sessions = watch::opened(calendar::sessions(&text)?, now)?;

    let mut tickers = vec![ticker.name().to_owned()];
    if ticker.name() != watch::MARKET {
        tickers.push(watch::MARKET.to_owned());
    }
    let tickers: Tickers = own(tickers)?;
    let (start, end): (Moment, Moment) = (own(iso(sessions[0].open))?, own(iso(now))?);
    let mut bars = Bars::default();
    let mut page: Option<PageToken> = None;
    for _ in 0..MOST_PAGES {
        let text = alpaca.bars(&tickers, &start, &end, page.as_ref()).await?;
        match bars.add(&text)? {
            Some(token) => page = Some(own(token)?),
            None => return Ok(watch::watch(ticker.name(), &sessions, &bars, now)),
        }
    }
    Err(Failure::because("Alpaca's list of bars has no end"))
}

#[derive(Debug, Serialize)]
pub struct TicketContract {
    symbol: &'static str,
    /// None when Binance doesn't trade it now.
    contract: Option<Perp>,
}

#[tauri::command]
pub async fn ticket_contract(
    binance: State<'_, Binance>,
    symbol: Contract,
) -> Result<Weighed<TicketContract>, Failure> {
    let market = binance.market().await?;
    let answer = TicketContract {
        symbol: symbol.name(),
        contract: perps(&market)?.remove(symbol.name()),
    };
    Ok(Weighed {
        answer,
        weight: market.weight,
    })
}

#[derive(Debug, Serialize)]
pub struct LastPrice {
    symbol: &'static str,
    /// Null when the answer has no number.
    price: f64,
}

#[tauri::command]
pub async fn last_price(binance: State<'_, Binance>, symbol: Contract) -> Result<Weighed<LastPrice>, Failure> {
    let asked: Symbol = own(symbol.name().to_owned())?;
    let answer = binance.last_price(&asked).await?;
    Ok(Weighed {
        weight: answer.weight,
        answer: LastPrice {
            symbol: symbol.name(),
            price: stocks_live::instruments::last_price(&answer.text)?,
        },
    })
}

#[tauri::command(async)]
pub fn ticket_levels(question: FromRisk) -> Prices {
    ticket::levels_from_risk(question)
}

#[tauri::command(async)]
pub fn ticket_plan(question: ticket::Question) -> Plan {
    ticket::plan(&question)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_universe_can_be_asked_about() {
        assert_eq!(Ticker::try_from("NVDA".to_owned()).unwrap().name(), "NVDA");
        assert_eq!(Contract::try_from("NVDAUSDT".to_owned()).unwrap().name(), "NVDAUSDT");
        for bad in ["", "nvda", "NVDAUSDT", "NVDA,SPY", "../orders", "BTC"] {
            assert!(Ticker::try_from(bad.to_owned()).is_err(), "{bad}");
        }
        for bad in ["", "NVDA", "BTCUSDT", "NVDAUSDT&x=1"] {
            assert!(Contract::try_from(bad.to_owned()).is_err(), "{bad}");
        }
    }

    /// The names of the universe and our own times are accepted by the requests that carry them.
    #[test]
    fn our_own_values_can_be_sent() {
        let all: Vec<String> = UNIVERSE.iter().map(|(ticker, _)| (*ticker).to_owned()).collect();
        assert!(Tickers::try_from(all).is_ok());
        for (_, perp) in UNIVERSE {
            assert!(Symbol::try_from(perp.to_owned()).is_ok(), "{perp}");
        }
        let (first, last) = watch::calendar_range(now());
        assert!(Day::try_from(first).is_ok() && Day::try_from(last).is_ok());
        assert!(Moment::try_from(iso(now())).is_ok());
    }

    #[test]
    fn the_page_learns_whether_the_connection_was_lost() {
        let failure = |problem: Problem| serde_json::to_value(Failure::from(problem)).unwrap();
        let pausing = failure(Problem::Pausing { seconds: 7 });
        assert_eq!(pausing["lost"], false);
        assert_eq!(pausing["message"], "Binance asked for a pause, 7 seconds left");
        assert_eq!(failure(Problem::NotData)["lost"], false);
    }

    /// The weight stands beside the answer's own fields, and a price that isn't a number is null.
    #[test]
    fn a_weighed_answer() {
        let answer = Weighed {
            answer: LastPrice {
                symbol: "MUUSDT",
                price: f64::NAN,
            },
            weight: Some(3),
        };
        let expected = serde_json::json!({ "symbol": "MUUSDT", "price": null, "weight": 3 });
        assert_eq!(serde_json::to_value(answer).unwrap(), expected);
    }
}
