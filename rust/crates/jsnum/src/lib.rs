//! Numbers the way JavaScript computes and prints them.
//!
//! The research results and the engine's golden records come from Node, and a different last digit can
//! change a rank, a split or a hash. Rust's own `ln`, `exp`, `round`, `max` and number printing differ
//! from JavaScript's, so code that must give the same results uses these instead. `tests/node.rs`
//! compares every function with Node 22.14, bit for bit.
//!
//! `+ - * /`, `sqrt`, `abs`, `floor`, `ceil`, `trunc`, `as f32` (`Math.fround`) and `x * x` (`x ** 2`)
//! are the same in both languages. Other powers aren't: they need a written tolerance
//! (docs/RUST-TAURI-PLAN.md, section 5).

mod math;
mod order;
mod random;
mod text;

pub use math::{exp, log, max, min, nearly_pow, or, round, sum};
pub use order::{ascending, ranks, slice};
pub use random::Seeded;
pub use text::{fixed, json, precise, to_fixed, to_precision, to_text};
