//! The stock studies of the map (docs/ROADMAP.md, stage 2): study 0 for E1 to E3 ([`old_rules`]) and study H1, all exchanges against
//! IEX alone ([`feeds`]).
//!
//! Both repeat known, failed rules on years that have been seen, up to the end of 2024. They change no verdict and no rule.

mod errors;
pub mod feeds;
#[cfg(test)]
mod made_up;
pub mod old_rules;
mod page;
mod random;
mod trade;
mod world;

pub use world::World;
