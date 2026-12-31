//! The stock hub's calculations: sizes and tickets, the sessions, the three candidates and what the screens say.
//!
//! Everything here is a pure function of the exchanges' answers as text, the page's question and the time. No part of
//! it asks for data, reads a file or looks at the clock, so the same input always gives the same answer. The
//! JavaScript it was made from stays the reference (`src/ui/stocks/in-js.js`): `tests/node.rs` compares saved
//! answers, `tools/stock-trial.js` live ones.

pub mod calendar;
pub mod days;
pub mod instruments;
pub mod read;
pub mod recon;
pub mod sizing;
pub mod strategies;
pub mod ticket;
pub mod universe;
pub mod verdicts;
pub mod watch;
