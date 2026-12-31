//! One trade, and what it earned after fees and funding.

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

/// Moments are milliseconds since 1970.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Trade {
    /// Names this trade for good, for example contract and moment.
    pub key: String,
    /// When the rules knew enough to decide it.
    pub decided: i64,
    /// What was decided then: contract, side, stop, target, whatever the rules have.
    pub plan: Map<String, Value>,
    /// What was bought and sold, in order. Empty when nothing was, or when the rules deal in returns without a price.
    pub fills: Vec<Fill>,
    /// Once nothing more can change, funding included.
    pub close: Option<Close>,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct Fill {
    pub at: i64,
    pub price: f64,
    /// Bought is positive, sold is negative. Times the price it is the value, as a share of the account or in
    /// units of risk, whichever the protocol names.
    pub qty: f64,
    /// Fee and slippage as a share of the value.
    pub cost: f64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Close {
    pub at: i64,
    /// Target, stop, time, not filled.
    pub why: String,
    /// None: it never traded.
    pub earned: Option<Earned>,
}

/// All three have to be stated. The book checks gross and fees against the fills. It can't check the funding, nor anything
/// of a trade without fills: there the rules are taken at their word.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct Earned {
    pub gross: f64,
    pub fees: f64,
    /// Positive when it was paid, negative when it was received. None: this market has no funding.
    pub funding: Option<f64>,
}

impl Earned {
    pub fn net(&self) -> f64 {
        self.gross - self.fees - self.funding.unwrap_or(0.0)
    }
}

/// A contract's funding payments, in order, and up to when all of them are known.
#[derive(Clone, Debug)]
pub struct Funding {
    pub payments: Vec<Payment>,
    pub through: i64,
}

#[derive(Clone, Copy, Debug)]
pub struct Payment {
    pub at: i64,
    /// Positive: those who bought pay those who sold.
    pub rate: f64,
    /// The contract's price at that moment.
    pub price: f64,
}

/// What the fills of a finished trade earned. None while the funding up to its last fill isn't known yet.
///
/// A payment counts for the position held just before it: a trade that begins at that moment doesn't pay, one that
/// ends at that moment does.
pub fn earned(fills: &[Fill], funding: Option<&Funding>) -> Result<Option<Earned>, String> {
    let last = fills.last().ok_or("a trade without fills earned nothing")?.at;
    let (gross, fees) = without_funding(fills)?;
    if funding.is_some_and(|f| f.through < last) {
        return Ok(None);
    }
    let paid = |p: &Payment| {
        let held: f64 = fills.iter().filter(|f| f.at < p.at).map(|f| f.qty).sum();
        held * p.price * p.rate
    };
    let funding = funding.map(|f| f.payments.iter().filter(|p| p.at <= last).map(paid).sum());
    Ok(Some(Earned { gross, fees, funding }))
}

fn without_funding(fills: &[Fill]) -> Result<(f64, f64), String> {
    let left: f64 = fills.iter().map(|f| f.qty).sum();
    let moved: f64 = fills.iter().map(|f| f.qty.abs()).sum();
    if left.abs() > 1e-9 * moved {
        return Err(format!("a part of the position is still open: {left}"));
    }
    let gross = fills.iter().map(|f| -f.qty * f.price).sum();
    let fees = fills.iter().map(|f| f.qty.abs() * f.price * f.cost).sum();
    Ok((gross, fees))
}

impl Trade {
    /// Could this have happened, in a book that starts at `start` and knows everything up to `through`?
    pub(crate) fn check(&self, start: i64, through: i64) -> Result<(), String> {
        let bad = |why: &str| Err(format!("trade {}: {why}", self.key));
        if self.key.is_empty() {
            return bad("it has no name");
        }
        if self.decided < start {
            return bad("it was decided before the book started");
        }
        let mut latest = self.decided;
        for f in &self.fills {
            if f.at < latest {
                return bad("its fills are not in order");
            }
            latest = f.at;
            let numbers = f.price > 0.0 && f.price.is_finite() && f.qty != 0.0 && f.qty.is_finite();
            if !numbers {
                return bad("a fill needs a price and a size");
            }
            if !(f.cost >= 0.0 && f.cost.is_finite()) {
                return bad("a fill needs its cost");
            }
        }
        if let Some(close) = &self.close {
            if close.at < latest {
                return bad("it closed before its last fill");
            }
            latest = close.at;
            match close.earned {
                None if !self.fills.is_empty() => return bad("it traded, so it earned or lost something"),
                None => {}
                Some(e) => {
                    let finite = [e.gross, e.fees, e.funding.unwrap_or(0.0)]
                        .iter()
                        .all(|x| x.is_finite());
                    if !finite || e.fees < 0.0 {
                        return bad("its result is not a number");
                    }
                    if !self.fills.is_empty() {
                        let own = without_funding(&self.fills).map_err(|why| format!("trade {}: {why}", self.key))?;
                        if own != (e.gross, e.fees) {
                            return bad("its result doesn't follow from its fills");
                        }
                    }
                }
            }
        }
        if latest > through {
            return bad("it knows more than there was to know");
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fill(at: i64, price: f64, qty: f64) -> Fill {
        Fill {
            at,
            price,
            qty,
            cost: 0.001,
        }
    }

    fn pays(at: i64) -> Funding {
        let payment = |at| Payment {
            at,
            rate: 0.01,
            price: 100.0,
        };
        Funding {
            payments: vec![payment(at)],
            through: 100,
        }
    }

    /// Bought for 1.00, half sold at 110 and half at 120.
    #[test]
    fn a_trade_in_parts() {
        let fills = [fill(10, 100.0, 0.01), fill(20, 110.0, -0.005), fill(30, 120.0, -0.005)];
        let e = earned(&fills, None).unwrap().unwrap();
        assert!((e.gross - 0.15).abs() < 1e-12);
        assert!((e.fees - 0.00215).abs() < 1e-12);
        assert_eq!(e.funding, None);
        assert!((e.net() - 0.14785).abs() < 1e-12);
    }

    /// The same edges as `fundingForTrade` in JavaScript and `funding_paid` in the lab: after the entry, up to the exit.
    #[test]
    fn funding_is_paid_by_who_held_before() {
        let fills = [fill(10, 100.0, 0.01), fill(20, 110.0, -0.005), fill(30, 120.0, -0.005)];
        let paid = |at| earned(&fills, Some(&pays(at))).unwrap().unwrap().funding.unwrap();
        for (at, share) in [
            (9, 0.0),
            (10, 0.0),
            (11, 1.0),
            (20, 1.0),
            (21, 0.5),
            (30, 0.5),
            (31, 0.0),
        ] {
            assert!((paid(at) - share * 0.01).abs() < 1e-15, "{at}: {}", paid(at));
        }
        let short = fills.map(|f| Fill { qty: -f.qty, ..f });
        let got = earned(&short, Some(&pays(11))).unwrap().unwrap();
        assert!((got.funding.unwrap() + 0.01).abs() < 1e-15);
        assert!((got.net() - (-0.15 - 0.00215 + 0.01)).abs() < 1e-12);
    }

    #[test]
    fn a_result_waits_for_its_funding() {
        let fills = [fill(10, 100.0, 0.01), fill(101, 110.0, -0.01)];
        assert_eq!(earned(&fills, Some(&pays(11))).unwrap(), None);
        assert!(earned(&fills[..1], None).unwrap_err().contains("still open"));
        assert!(earned(&[], None).is_err());
    }

    fn whole() -> Trade {
        let fills = vec![fill(10, 100.0, 0.01), fill(20, 110.0, -0.01)];
        let result = earned(&fills, Some(&pays(11))).unwrap();
        Trade {
            key: "a".into(),
            decided: 5,
            plan: Map::new(),
            fills,
            close: Some(Close {
                at: 20,
                why: "time".into(),
                earned: result,
            }),
        }
    }

    #[test]
    fn what_cannot_have_happened_is_refused() {
        assert_eq!(whole().check(5, 20), Ok(()));
        type Change = fn(&mut Trade);
        fn result(t: &mut Trade) -> &mut Earned {
            t.close.as_mut().unwrap().earned.as_mut().unwrap()
        }
        let cases: [(Change, &str); 18] = [
            (|t| t.key.clear(), "no name"),
            (|t| t.decided = 4, "before the book started"),
            (|t| t.decided = 11, "not in order"),
            (|t| t.fills.swap(0, 1), "not in order"),
            (|t| t.fills[0].price = 0.0, "a price and a size"),
            (|t| t.fills[0].price = f64::NAN, "a price and a size"),
            (|t| t.fills[0].qty = 0.0, "a price and a size"),
            (|t| t.fills[0].qty = f64::INFINITY, "a price and a size"),
            (|t| t.fills[0].cost = -0.001, "needs its cost"),
            (|t| t.fills[0].cost = f64::NAN, "needs its cost"),
            (|t| t.close.as_mut().unwrap().at = 19, "before its last fill"),
            (|t| t.close.as_mut().unwrap().at = 21, "more than there was to know"),
            (|t| t.close.as_mut().unwrap().earned = None, "earned or lost"),
            (|t| t.fills.truncate(1), "still open"),
            (|t| result(t).gross += 0.001, "doesn't follow"),
            (|t| result(t).fees = 0.0, "doesn't follow"),
            (|t| result(t).funding = Some(f64::NAN), "not a number"),
            (
                |t| {
                    t.fills.clear();
                    result(t).fees = -1.0;
                },
                "not a number",
            ),
        ];
        for (i, (change, words)) in cases.into_iter().enumerate() {
            let mut trade = whole();
            change(&mut trade);
            let why = trade.check(5, 20).expect_err(&format!("case {i}"));
            assert!(why.contains(words), "case {i}: {why}");
        }
        let mut open = whole();
        open.close = None;
        assert!(open.check(5, 19).unwrap_err().contains("more than there was to know"));
    }

    /// Four shapes from the lab and the old engine: returns without a price (T27), a day's basket whose parts are held
    /// for hours (T29), two legs (T32), and an order that never filled (S2).
    #[test]
    fn every_kind_of_rule_fits() {
        let trade = |key: &str, fills: Vec<Fill>, result| Trade {
            key: key.into(),
            decided: 5,
            plan: Map::new(),
            close: Some(Close {
                at: 40,
                why: "time".into(),
                earned: result,
            }),
            fills,
        };
        let yields = Earned {
            gross: 0.004,
            fees: 0.0002,
            funding: None,
        };
        let coin = vec![fill(10, 100.0, 0.002), fill(20, 104.0, -0.002)];
        let (stocks, bonds) = (
            vec![fill(10, 500.0, 0.0006), fill(40, 505.0, -0.0006)],
            vec![fill(10, 90.0, -0.003), fill(40, 91.0, 0.003)],
        );
        let result = |fills: &[Fill], funding| earned(fills, funding).unwrap();
        let all = [
            trade("T27 2027-02", vec![], Some(yields)),
            trade("T29 2027-02-01 COIN", coin.clone(), result(&coin, Some(&pays(15)))),
            trade("T32 2027-02-01 stocks", stocks.clone(), result(&stocks, None)),
            trade("T32 2027-02-01 bonds", bonds.clone(), result(&bonds, None)),
            trade("S2 COIN 2027-02-01", vec![], None),
        ];
        for t in all {
            assert_eq!(t.check(5, 40), Ok(()));
        }
    }
}
