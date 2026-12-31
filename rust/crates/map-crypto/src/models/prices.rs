//! What trading costs, from the crate `costs`.

use costs::{Account, Order, Venue};
use map_core::Cost;

use super::{
    cells::{Another, Need},
    rows::{DOLLARS, Desk, folds, moments, scored},
};

/// In and out of a contract with market orders, or in with a resting one, bp. `size` is the column with the power of ten of the dollars
/// traded a day, as known at the decision.
pub fn round_trip(coin: &str, size: f32, t: i64, entry: Order) -> costs::Cost {
    let dollars = size.is_finite().then(|| 10_f64.powf(size.into()));
    Account::OURS.round_trip(Venue::BinanceFutures, coin, dollars, t, entry, Order::Market)
}

/// Over all scored moments, each counting the same: market orders in and out.
pub fn usual(desk: &Desk, another: &Another, alone: Option<f64>) -> Option<Cost> {
    let cells = another.cells;
    let folds = folds(desk.ask.folds);
    let size = cells.need(&Need::now(DOLLARS));
    let (mut sum, mut n) = (0.0, 0.0);
    let mut sources: Vec<&str> = Vec::new();
    for (t, mine) in moments(another).filter(|(t, mine)| scored(&folds, *t) && !mine.is_empty()) {
        let mut all = 0.0;
        for &k in &mine {
            let coin = &cells.coins[cells.cells[k].coin as usize].name;
            let cost = round_trip(coin, another.value(k, size).unwrap_or(f32::NAN), t, Order::Market);
            all += cost.total();
            for source in cost.sources() {
                if !sources.contains(&source) {
                    sources.push(source);
                }
            }
        }
        sum += all / mine.len() as f64;
        n += 1.0;
    }
    (n > 0.0).then(|| Cost {
        bp: sum / n,
        source: format!(
            "Market orders in and out on Binance's futures, average of the scored moments, without funding: {}",
            sources.join("; ")
        ),
        alone,
    })
}
