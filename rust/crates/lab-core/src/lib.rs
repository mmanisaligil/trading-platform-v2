//! The research core, after `lab/core/`: clock, sealed dates, account rules, judge, test list, runner and
//! learning models. Only the test list and the rule fingerprint touch files here; market data comes from `store`.

pub mod account;
pub mod clock;
pub mod day;
pub mod judge;
pub mod learners;
pub mod list;
pub mod rules;
pub mod run;
pub mod sealed;
