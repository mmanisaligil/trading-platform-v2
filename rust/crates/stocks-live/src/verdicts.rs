//! The research verdict on each candidate, set by hand from docs/STOCKS-P2-FINDINGS.md, after
//! `src/stocks/verdicts.js`. Every screen that shows a setup shows this with it.

use serde::Serialize;

use crate::strategies::Code;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    /// Did not pass its registered test.
    Failed,
    /// Passed, and in a forward paper book. No candidate is there yet.
    Paper,
}

#[derive(Clone, Copy, Debug, Serialize)]
pub struct Verdict {
    pub status: Status,
    pub text: &'static str,
}

pub fn verdict(code: Code) -> Verdict {
    let text = match code {
        Code::E1 => "Failed its test: −0.07R a trade after costs",
        Code::E2 => "Failed its test: −0.12R a trade after costs",
        Code::E3 => "Failed its test: −0.02R a trade after costs",
    };
    Verdict {
        status: Status::Failed,
        text,
    }
}
