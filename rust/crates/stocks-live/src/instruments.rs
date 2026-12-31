//! Binance's contracts on US shares, after `src/stocks/instruments.js` and `fetchEquityPerps` in
//! `src/adapters/binance.js`.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::read::{BINANCE, Raw, Unreadable, float, json};

/// One contract with its prices. A number that Binance left out or garbled is null for the page.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Perp {
    pub symbol: String,
    pub base: String,
    pub ticker: String,
    pub onboard_date: Option<f64>,
    pub step_size: f64,
    pub min_qty: f64,
    pub tick_size: f64,
    pub min_notional: f64,
    pub maint_pct: f64,
    pub price: Option<f64>,
    pub chg_pct: Option<f64>,
    pub quote_vol: Option<f64>,
    pub mark: Option<f64>,
    pub index: Option<f64>,
    pub funding: Option<f64>,
    pub next_funding_at: Option<f64>,
    pub bid: Option<f64>,
    pub ask: Option<f64>,
}

#[derive(Deserialize)]
struct Info {
    symbols: Vec<Listed>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Listed {
    symbol: Option<String>,
    status: Option<String>,
    contract_type: Option<String>,
    underlying_type: Option<String>,
    quote_asset: Option<String>,
    base_asset: Option<String>,
    onboard_date: Option<f64>,
    maint_margin_percent: Option<Raw>,
    filters: Option<Vec<Filter>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Filter {
    filter_type: Option<String>,
    step_size: Option<Raw>,
    min_qty: Option<Raw>,
    tick_size: Option<Raw>,
    notional: Option<Raw>,
}

impl Listed {
    /// Trading, on a US share, in USDT. Crypto and shares of other countries aren't.
    fn is_us_equity(&self) -> bool {
        let is = |field: &Option<String>, wanted: &str| field.as_deref() == Some(wanted);
        is(&self.status, "TRADING")
            && is(&self.contract_type, "TRADIFI_PERPETUAL")
            && is(&self.underlying_type, "EQUITY")
            && is(&self.quote_asset, "USDT")
    }

    fn perp(self) -> Option<Perp> {
        let filters = self.filters.unwrap_or_default();
        // The last filter of a kind counts, as in `Object.fromEntries`.
        let of = |kind: &str| filters.iter().rfind(|f| f.filter_type.as_deref() == Some(kind));
        let read = |raw: Option<&Raw>, or: f64| raw.map_or(or, Raw::number);
        let (lot, market) = (of("LOT_SIZE"), of("MARKET_LOT_SIZE"));
        let step = lot
            .and_then(|f| f.step_size.as_ref())
            .or(market.and_then(|f| f.step_size.as_ref()));
        let base = self.base_asset?;
        Some(Perp {
            symbol: self.symbol?,
            // Binance's name and the US ticker differ only for class shares, which have a dot.
            ticker: if base == "BRKB" {
                "BRK.B".to_owned()
            } else {
                base.clone()
            },
            base,
            onboard_date: self.onboard_date,
            step_size: read(step, 0.01),
            min_qty: read(lot.and_then(|f| f.min_qty.as_ref()), 0.01),
            tick_size: read(of("PRICE_FILTER").and_then(|f| f.tick_size.as_ref()), 0.01),
            min_notional: read(of("MIN_NOTIONAL").and_then(|f| f.notional.as_ref()), 5.0),
            maint_pct: read(self.maint_margin_percent.as_ref(), 2.5) / 100.0,
            price: None,
            chg_pct: None,
            quote_vol: None,
            mark: None,
            index: None,
            funding: None,
            next_funding_at: None,
            bid: None,
            ask: None,
        })
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Ticker {
    symbol: Option<String>,
    last_price: Option<Raw>,
    price_change_percent: Option<Raw>,
    quote_volume: Option<Raw>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Premium {
    symbol: Option<String>,
    mark_price: Option<Raw>,
    index_price: Option<Raw>,
    last_funding_rate: Option<Raw>,
    next_funding_time: Option<f64>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Book {
    symbol: Option<String>,
    bid_price: Option<Raw>,
    ask_price: Option<Raw>,
}

/// Every trading contract on a US share, by its symbol. The arguments are Binance's four answers.
pub fn equity_perps(
    info: &str,
    tickers: &str,
    premium: &str,
    book: &str,
) -> Result<BTreeMap<String, Perp>, Unreadable> {
    let info: Info = json(info, BINANCE)?;
    let mut perps: BTreeMap<String, Perp> = info
        .symbols
        .into_iter()
        .filter(Listed::is_us_equity)
        .filter_map(Listed::perp)
        .map(|perp| (perp.symbol.clone(), perp))
        .collect();
    for row in json::<Vec<Ticker>>(tickers, BINANCE)? {
        if let Some(perp) = row.symbol.and_then(|s| perps.get_mut(&s)) {
            perp.price = Some(float(row.last_price.as_ref()));
            perp.chg_pct = Some(float(row.price_change_percent.as_ref()));
            perp.quote_vol = Some(float(row.quote_volume.as_ref()));
        }
    }
    for row in json::<Vec<Premium>>(premium, BINANCE)? {
        if let Some(perp) = row.symbol.and_then(|s| perps.get_mut(&s)) {
            perp.mark = Some(float(row.mark_price.as_ref()));
            perp.index = Some(float(row.index_price.as_ref()));
            perp.funding = Some(float(row.last_funding_rate.as_ref()));
            perp.next_funding_at = row.next_funding_time;
        }
    }
    for row in json::<Vec<Book>>(book, BINANCE)? {
        if let Some(perp) = row.symbol.and_then(|s| perps.get_mut(&s)) {
            perp.bid = Some(float(row.bid_price.as_ref()));
            perp.ask = Some(float(row.ask_price.as_ref()));
        }
    }
    Ok(perps)
}

/// The last price in Binance's answer about one contract.
pub fn last_price(text: &str) -> Result<f64, Unreadable> {
    #[derive(Deserialize)]
    struct Last {
        price: Option<Raw>,
    }
    Ok(float(json::<Last>(text, BINANCE)?.price.as_ref()))
}
