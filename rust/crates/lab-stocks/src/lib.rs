//! The stock research engine, after `lab/stocks/`. It never uses the crypto engine.
//!
//! Only the theories that prove the move to Rust are here: T14, T18b and T27, all finished in JavaScript. New ones
//! get a module each. `rehearsal` is a made-up one.

pub mod bonds;
pub mod index;
pub mod model;
pub mod not_stocks;
pub mod panel;
pub mod rehearsal;
pub mod weekly;
