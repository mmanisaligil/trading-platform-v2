//! Answers a list of questions about saved exchange texts, the way the program answers its page:
//!
//! ```text
//! cargo run -p stocks-live --example answer < questions.json > answers.json
//! ```
//!
//! It asks no exchange for anything. `tools/stock-trial.js` gives it the texts of a live moment, and `tests/node.rs`
//! the made-up ones of `rust/oracle/stocks.mjs`. `ask` names the question, `now` is the moment it is asked at, and a
//! text is null where the exchange didn't answer.

use serde::Deserialize;
use serde_json::{Value, json};
use stocks_live::{calendar, days::Bars, instruments, recon, ticket, watch};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", tag = "ask")]
pub enum Ask {
    Days {
        calendar: Option<String>,
    },
    Recon {
        perps: Option<Contracts>,
        snapshots: Option<String>,
        question: recon::Question,
        now: i64,
    },
    Watch {
        ticker: String,
        calendar: Option<String>,
        pages: Vec<Option<String>>,
        now: i64,
    },
    Contract {
        symbol: String,
        perps: Option<Contracts>,
    },
    Last {
        text: Option<String>,
    },
    Levels {
        question: ticket::FromRisk,
    },
    Plan {
        question: Box<ticket::Question>,
    },
}

/// Binance's four answers about its contracts.
#[derive(Deserialize)]
pub struct Contracts {
    info: String,
    tickers: String,
    premium: String,
    book: String,
}

impl Contracts {
    fn read(self) -> Result<std::collections::BTreeMap<String, instruments::Perp>, String> {
        instruments::equity_perps(&self.info, &self.tickers, &self.premium, &self.book).map_err(|e| e.to_string())
    }
}

fn answered<T>(text: Option<T>) -> Result<T, String> {
    text.ok_or_else(|| "no answer".to_owned())
}

/// The answer as the page gets it, or why there is none.
pub fn answer(ask: Ask) -> Result<Value, String> {
    let to_text = |e: stocks_live::read::Unreadable| e.to_string();
    let value = match ask {
        Ask::Days { calendar } => json!(calendar::trading_days(&answered(calendar)?).map_err(to_text)?),
        Ask::Recon {
            perps,
            snapshots,
            question,
            now,
        } => {
            let perps = answered(perps).and_then(Contracts::read);
            let tape = answered(snapshots).and_then(|text| recon::tape(&text).map_err(to_text));
            json!(recon::recon(question, perps, tape, now))
        }
        Ask::Watch {
            ticker,
            calendar,
            pages,
            now,
        } => {
            let sessions = calendar::sessions(&answered(calendar)?).map_err(to_text)?;
            let sessions = watch::opened(sessions, now).map_err(to_text)?;
            let mut bars = Bars::default();
            for page in pages {
                if bars.add(&answered(page)?).map_err(to_text)?.is_none() {
                    break;
                }
            }
            let mut answer = json!(watch::watch(&ticker, &sessions, &bars, now));
            // What the program would ask the exchange for.
            answer["asked"] = json!([watch::calendar_range(now), sessions[0].open]);
            answer
        }
        Ask::Contract { symbol, perps } => json!(answered(perps)?.read()?.get(&symbol)),
        Ask::Last { text } => json!(instruments::last_price(&answered(text)?).map_err(to_text)?),
        Ask::Levels { question } => json!(ticket::levels_from_risk(question)),
        Ask::Plan { question } => json!(ticket::plan(&question)),
    };
    Ok(value)
}

/// `{ "ok": … }` or `{ "failed": "why" }` for each question.
#[allow(dead_code, reason = "the tests include this file for `answer`")]
fn main() {
    let asks: Vec<Ask> = serde_json::from_reader(std::io::stdin().lock()).expect("a list of questions");
    let answers: Vec<Value> = asks
        .into_iter()
        .map(|ask| match answer(ask) {
            Ok(value) => json!({ "ok": value }),
            Err(why) => json!({ "failed": why }),
        })
        .collect();
    println!("{}", Value::from(answers));
}
