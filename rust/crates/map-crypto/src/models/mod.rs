//! The studies that compare two learned models on the common hourly table: B01 to B06, C03 to C10, C16, C17, D01 to D10, D13 to D17,
//! I01, I02, Z01, Z02.
//!
//! One general study does them all. What differs between two questions is one entry in [`ask`]: base facts, new facts, outcome, coins,
//! moments, folds and learner. The way from there to the judge:
//!
//! | Module | What it does |
//! |---|---|
//! | [`market`] | The hourly inputs, and what they are in another future |
//! | [`cells`] | Only the columns, moments and coins that a question needs, and how they are checked for leaks |
//! | [`after`] | What came after a decision |
//! | [`rows`] | Facts worked out from the columns, and the study itself |
//! | [`panel`], [`hidden`], [`breaks`] | The two models of D15 and D16, fitted from the past only |
//! | [`trees`], [`trades`] | Study I |
//! | [`described`] | What never gets a p-value |
//! | [`register`] | The part of the register, written from the entries |
//! | [`made_up`] | Markets with a known answer, for the tests |

pub mod after;
pub mod ask;
pub mod breaks;
pub mod cells;
pub mod described;
pub mod hidden;
pub mod made_up;
pub mod market;
pub mod panel;
pub mod prices;
pub mod register;
pub mod rows;
pub mod trades;
pub mod trees;

use std::sync::Arc;

use map_core::{Description, Study};

use ask::{Ask, How};
use market::Shelf;

/// The study of one question on a market.
pub fn study(ask: &'static Ask, shelf: Arc<Shelf>) -> Box<dyn Study> {
    match ask.how {
        How::BestTenth => Box::new(trades::Trades::new(ask, shelf)),
        _ => Box::new(rows::Compared::new(ask, shelf)),
    }
}

/// All of them, on the market data. Nothing is read before one of them works.
pub fn studies() -> Vec<Box<dyn Study>> {
    let shelf = Shelf::disk();
    ask::ALL.iter().map(|a| study(a, shelf.clone())).collect()
}

pub fn described() -> Vec<Box<dyn Description>> {
    descriptions(&Shelf::disk())
}

pub fn descriptions(shelf: &Arc<Shelf>) -> Vec<Box<dyn Description>> {
    vec![
        Box::new(described::Review::new(shelf.clone())),
        Box::new(described::Orders::new("I-trades-4h", "I01", shelf.clone())),
        Box::new(described::Orders::new("I-trades-1d", "I02", shelf.clone())),
        Box::new(described::Without::new("Z-kinds-4h", "Z01", shelf.clone())),
        Box::new(described::Without::new("Z-kinds-1d", "Z02", shelf.clone())),
    ]
}
