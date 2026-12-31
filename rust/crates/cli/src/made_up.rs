//! Made-up rules on made-up prices, to rehearse a paper book before there is a real one.
//!
//! After a day on which the price fell they buy at the next close, unless the price ran away by more than 3%. They
//! sell half a day later and the rest after another day. The prices are in `prices.json` in the book's folder:
//! `{"from": "2027-01-25", "closes": [100, 99, ...], "rates": [0.0001, ...]}`, a close and a funding rate for the end
//! of each day.

use std::{fs, path::Path};

use lab_core::day::{DAY, Day};
use paper::{Close, Fill, Funding, Payment, Rules, Seen, Trade, earned};
use serde_json::{Map, Value, json};

pub const NAME: &str = "made-up";

/// The value of each position, as a share of the account.
const SIZE: f64 = 0.1;

pub struct MadeUp {
    /// The end of the day before the first close.
    from: i64,
    closes: Vec<f64>,
    rates: Vec<f64>,
    cost: f64,
}

impl MadeUp {
    pub fn new(folder: &Path, settings: &Map<String, Value>) -> Result<Self, String> {
        let cost = settings.get("cost").and_then(Value::as_f64).filter(|c| *c > 0.0);
        let file = fs::read(folder.join("prices.json")).map_err(|e| format!("prices.json: {e}"))?;
        let prices: Value = serde_json::from_slice(&file).map_err(|e| format!("prices.json: {e}"))?;
        let list = |name: &str| {
            let numbers = prices[name]
                .as_array()
                .and_then(|a| a.iter().map(Value::as_f64).collect());
            numbers.ok_or(format!("prices.json: no {name}"))
        };
        Ok(Self {
            from: prices["from"].as_str().unwrap_or_default().parse::<Day>()?.start(),
            closes: list("closes")?,
            rates: list("rates")?,
            cost: cost.ok_or("the settings need a cost above 0")?,
        })
    }

    fn end(&self, day: usize) -> i64 {
        self.from + (day as i64 + 1) * DAY
    }
}

impl Rules for MadeUp {
    fn trades(&self, start: i64, now: i64) -> Result<Seen, String> {
        let known = (0..self.closes.len()).take_while(|&i| self.end(i) <= now).count();
        let closes = &self.closes[..known];
        if known == 0 {
            return Err("there is no price yet".into());
        }
        let rates = self.rates.iter().take(known).enumerate();
        let funding = Funding {
            payments: rates
                .map(|(i, &rate)| Payment {
                    at: self.end(i),
                    rate,
                    price: closes[i],
                })
                .collect(),
            through: self.end(self.rates.len().min(known)) - DAY,
        };
        let mut trades = Vec::new();
        for i in (1..known).filter(|&i| self.end(i) >= start && closes[i] < closes[i - 1]) {
            let limit = closes[i] * 1.03;
            let ran_away = closes.get(i + 1).is_some_and(|&price| price > limit);
            let qty = |share: f64| share * SIZE / closes[i + 1];
            let fills: Vec<Fill> = [(1, 1.0), (2, -0.5), (3, -0.5)]
                .into_iter()
                .filter(|(later, _)| !ran_away && i + later < known)
                .map(|(later, share)| Fill {
                    at: self.end(i + later),
                    price: closes[i + later],
                    qty: qty(share),
                    cost: self.cost,
                })
                .collect();
            let close = |at: i64, why: &str, earned| Close {
                at,
                why: why.into(),
                earned,
            };
            let close = if ran_away {
                Some(close(self.end(i + 1), "ran away", None))
            } else if fills.len() == 3 {
                earned(&fills, Some(&funding))?.map(|result| close(self.end(i + 3), "time", Some(result)))
            } else {
                None
            };
            let plan = json!({ "contract": "MADE-UP", "side": "long", "limit": limit });
            trades.push(Trade {
                key: format!("MADE-UP {}", Day::at(self.end(i))),
                decided: self.end(i),
                plan: plan.as_object().expect("written as an object").clone(),
                fills,
                close,
            });
        }
        Ok(Seen {
            through: self.end(known - 1),
            trades,
        })
    }
}
