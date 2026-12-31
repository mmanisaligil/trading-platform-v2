//! Live Alpaca and Binance data for the panel and a future paper book, and the figures of the Macro screen.

pub mod alpaca;
pub mod background;
pub mod binance;

/// What Stock Recon needs, asked for at the same moment. Each side can fail on its own.
pub async fn perps_and_tape(
    binance: &binance::Binance,
    alpaca: &alpaca::Alpaca,
    tickers: &alpaca::Tickers,
) -> (
    Result<binance::Market, binance::Problem>,
    Result<String, alpaca::Problem>,
) {
    tokio::join!(binance.market(), alpaca.snapshots(tickers))
}
