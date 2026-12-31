//! The rules of the map (docs/MAP-DESIGN.md): register of questions, learning and scoring years, models with and without
//! the new facts, statistics, result pages. How well the judge does on made-up data: docs/research/map/JUDGE.md.
//!
//! Nothing here opens market data. A study hands its rows over.

pub mod answers;
pub mod gate;
pub mod judge;
pub mod model;
pub mod numbers;
pub mod page;
pub mod register;
pub mod study;
pub mod years;

pub use gate::{Check, Cost, Gate, Standing, Use, gate};
pub use judge::{Answer, Point, TooFew, answer, bar};
pub use model::{Compared, Learner, Model, Row, compare, compare_fully};
pub use register::{Family, Measure, Question, Register, Way};
pub use study::{Description, Future, Rows, Study, Trade, Work, sees};
pub use years::{Fold, Market, folds, years};
