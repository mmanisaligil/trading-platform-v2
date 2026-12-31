//! The stock studies of the map (docs/ROADMAP.md, stage 2): study 0 for E1 to E3 ([`old_rules`]), study H1, all exchanges against
//! IEX alone ([`feeds`]), and three questions of the register: E07 ([`results`]), D11 and D12 ([`breadth`]).
//!
//! The first two repeat known, failed rules on years that have been seen, up to the end of 2024. They change no verdict and no rule.
//! The questions end with 2021, and nobody looks at their results before the register is frozen.

pub mod breadth;
mod errors;
pub mod feeds;
#[cfg(test)]
mod made_up;
#[cfg(test)]
mod made_up_market;
pub mod market;
pub mod old_rules;
mod owners;
mod page;
mod questions;
mod random;
pub mod results;
mod trade;
mod world;

pub use questions::{count, described, studies};
pub use world::World;
