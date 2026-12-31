//! What came after a moment: return, best and worst point, target before stop, fills.
//!
//! A decision at `t` knows every bar that had closed by then. It is entered at the **first price after it**: the open of
//! the first bar that begins at `t` or later. The outcome lasts a full span from that entry. Nothing here knows a cost or
//! a funding payment, only [`funding::paid`] says which payments fall into a holding.
//!
//! **What a bar can't tell is answered against us:**
//! - A bar that touches both stop and target is a stop, and `both` marks it, so that the share of such bars can be shown.
//! - A price that opens beyond the stop leaves there, not at the stop.
//! - An order at a price (entry or target) is filled only when the price goes **through** it. A touch isn't enough.
//! - In the bar in which a resting order is filled, the stop counts and the target doesn't: the high may have come first.
//! - What happens inside a bar is stamped with the bar's end. Only then is it certain, and only then is the place free.
//!
//! The same rules hold on bars of a minute, five minutes and an hour. Finer bars can only make an answer more exact.

mod bars;
pub mod funding;
mod resting;
mod trade;

pub use bars::{Bar, Bars};
pub use resting::{Order, Resting, in_turn, resting};
pub use trade::{Exits, Missing, Outcome, Plan, Side, Tally, all, outcome};
