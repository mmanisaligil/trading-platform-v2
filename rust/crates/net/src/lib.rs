//! Every request to the internet: GET only, to a fixed list of hosts. The only part that reads keys.
//!
//! A caller picks one of the constant addresses below and adds query values. It can't name a host, a path or a
//! method, it never sees a key, and no error from here contains a key or an address.

mod alpaca;
mod binance;
mod downloads;
mod keys;
mod streams;
mod web;

pub use alpaca::{Alpaca, AlpacaPath, Failure};
pub use binance::{Binance, BinanceAnswer, BinanceFailure, BinancePath};
pub use downloads::{Answer, Downloads, Source, Trouble};
pub use streams::{Cut, Heard, Route, Stream, Streams};
