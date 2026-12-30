//! Known results: the account gives what was published for three finished stock rules and for S1, as in
//! `lab/proof.js`. `rust/oracle/known.mjs` made `known.json` with the old simulator, which isn't needed here.

#[path = "../../../oracle/saved.rs"]
mod saved;

use std::sync::LazyLock;

use lab_core::{
    account::{Order, Rules, run_account},
    sealed::Market,
};
use saved::{bits, from_bits, lines, outside_git};
use serde_json::Value;

static NODE: LazyLock<Value> = LazyLock::new(|| serde_json::from_str(include_str!("known.json")).unwrap());

const BAR: f64 = 300_000.0;

/// The bar on which an order was placed, the bar of its exit unless it never filled, and what it made.
type Saved = (f64, Option<f64>, f64);

/// 40,509 trades of the 5-minute stock test, on $50 with $30 a trade.
#[test]
fn three_stock_rules() {
    let trades = outside_git("results/lab/p2-trades.json");
    let trades = trades.as_array().unwrap();
    let number = |t: &Value, name: &str| t[name].as_f64().unwrap_or_else(|| panic!("a trade without {name}"));
    let seal = Market::Stocks.sealed_from() as f64;
    assert!(
        trades.iter().all(|t| number(t, "exitTime") < seal),
        "a trade from the sealed period"
    );
    for (id, published) in [("E1", 9.74), ("E2", 9.86), ("E3", 33.66)] {
        let node = &NODE["stocks"][id];
        let orders: Vec<Order> = trades
            .iter()
            .filter(|t| t["trial"] == id)
            .map(|t| Order {
                key: t["ticker"].as_str().unwrap().into(),
                placed: number(t, "entryTime"),
                // A stop or target is known at the end of its bar, the close at once.
                released: number(t, "exitTime")
                    + if t["reason"].as_str().unwrap().contains("CLOSE") {
                        0.0
                    } else {
                        BAR
                    },
                filled: true,
                ret: number(t, "ret"),
                notional: None,
                rank: number(t, "relVol"),
            })
            .collect();
        assert_eq!(orders.len(), node["orders"], "{id}");
        let rules = Rules {
            start: 50.0,
            slots: 5,
            notional: 30.0,
            margin: 10.0,
            one_per_key: false,
        };
        let a = run_account(&orders, &rules).unwrap();
        assert_eq!(jsnum::fixed(a.end, 2), published, "{id}");
        assert_eq!(bits(a.end), node["end"], "{id}");
        assert_eq!(
            serde_json::json!([a.taken, a.unfilled, a.no_slot, a.no_margin, a.busy]),
            node["counts"],
            "{id}"
        );
        assert_eq!(bits(a.max_drawdown), node["maxDrawdown"], "{id}");
        let curve: Vec<String> = a
            .curve
            .iter()
            .map(|(t, x)| format!("{} {}", bits(*t), bits(*x)))
            .collect();
        assert_eq!(lines(&curve), node["curve"], "{id}");
    }
}

/// Nine coins on four-hour bars; an order that never fills holds its slot for five or six bars.
#[test]
fn the_s1_scenario() {
    assert!(
        NODE["last"].as_i64().unwrap() < Market::Crypto.sealed_from(),
        "a bar from the sealed period"
    );
    let coins: Vec<(&String, Vec<Saved>)> = NODE["orders"]
        .as_object()
        .unwrap()
        .iter()
        .map(|(coin, text)| (coin, serde_json::from_str(text.as_str().unwrap()).unwrap()))
        .collect();
    assert_eq!(coins.len(), 9);
    for (wait, trades, r) in [(5.0, 1002, 0.0414), (6.0, 987, 0.0329)] {
        let mut all = Vec::new();
        for (coin, orders) in &coins {
            let order = |&(placed, exit, ret): &Saved| Order {
                key: (*coin).clone(),
                placed,
                released: exit.unwrap_or(placed + wait) + 0.5,
                filled: exit.is_some(),
                ret,
                notional: None,
                rank: 0.0,
            };
            let orders: Vec<Order> = orders.iter().map(order).collect();
            let rules = Rules {
                start: 0.0,
                slots: 1,
                notional: 1.0,
                margin: f64::NEG_INFINITY,
                one_per_key: false,
            };
            all.extend(
                run_account(&orders, &rules)
                    .unwrap()
                    .trades
                    .iter()
                    .map(|&i| orders[i].ret),
            );
        }
        let mean = jsnum::sum(&all) / all.len() as f64;
        assert_eq!((all.len(), jsnum::fixed(mean, 4)), (trades, r));
        assert_eq!(mean, from_bits(&NODE["waits"][wait.to_string()]["mean"]));
    }
}
