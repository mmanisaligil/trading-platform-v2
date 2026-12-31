//! What a small margin account can really do, after `lab/core/account.js`.
//!
//! A resting order holds its slot from placement until it fills and closes, or is cancelled. A slot is free only
//! once the exit is known. A position needs margin the account still has. Funding is charged once per settlement.

/// Times are in any unit, as long as it is the same one: milliseconds, or bar numbers.
#[derive(Clone, Debug)]
pub struct Order {
    pub key: String,
    /// When it was sent.
    pub placed: f64,
    /// When its slot is known to be free: the exit, or the cancellation if it never filled.
    pub released: f64,
    pub filled: bool,
    /// Net return on the position's size after all costs. Ignored when it never filled.
    pub ret: f64,
    /// Position size, when it differs from the rules'.
    pub notional: Option<f64>,
    /// Higher goes first when two orders arrive together.
    pub rank: f64,
}

#[derive(Clone, Copy, Debug)]
pub struct Rules {
    pub start: f64,
    pub slots: usize,
    pub notional: f64,
    pub margin: f64,
    pub one_per_key: bool,
}

#[derive(Clone, Debug, Default)]
pub struct Account {
    pub end: f64,
    pub max_drawdown: f64,
    pub taken: usize,
    pub unfilled: usize,
    pub no_slot: usize,
    pub no_margin: usize,
    pub busy: usize,
    /// Closed trades, as places in the given orders, in the order in which they closed.
    pub trades: Vec<usize>,
    /// The account after each closed trade.
    pub curve: Vec<(f64, f64)>,
}

pub fn run_account(orders: &[Order], rules: &Rules) -> Result<Account, String> {
    if let Some(o) = orders
        .iter()
        .find(|o| o.placed.is_nan() || o.released.is_nan() || o.released < o.placed)
    {
        return Err(format!("order {} is released before it is placed", o.key));
    }
    let mut queue: Vec<usize> = (0..orders.len()).collect();
    queue.sort_by(|&a, &b| {
        let (a, b) = (&orders[a], &orders[b]);
        jsnum::ascending(&a.placed, &b.placed).then(jsnum::ascending(&b.rank, &a.rank))
    });
    let mut account = Account {
        end: rules.start,
        ..Account::default()
    };
    let mut open: Vec<usize> = Vec::new();
    let mut peak = rules.start;
    let mut settle = |open: &mut Vec<usize>, account: &mut Account, until: f64| {
        let mut closing: Vec<usize> = open.iter().copied().filter(|&i| orders[i].released <= until).collect();
        closing.sort_by(|&a, &b| jsnum::ascending(&orders[a].released, &orders[b].released));
        for i in closing {
            let o = &orders[i];
            if o.filled {
                account.end += o.notional.unwrap_or(rules.notional) * o.ret;
                peak = jsnum::max(peak, account.end);
                account.max_drawdown = jsnum::max(account.max_drawdown, peak - account.end);
                account.curve.push((o.released, account.end));
                account.trades.push(i);
            }
        }
        open.retain(|&i| orders[i].released > until);
    };
    for i in queue {
        let o = &orders[i];
        settle(&mut open, &mut account, o.placed);
        if rules.one_per_key && open.iter().any(|&x| orders[x].key == o.key) {
            account.busy += 1;
        } else if open.len() >= rules.slots {
            account.no_slot += 1;
        } else if account.end < rules.margin * (open.len() + 1) as f64 {
            account.no_margin += 1;
        } else {
            open.push(i);
            if o.filled {
                account.taken += 1;
            } else {
                account.unfilled += 1;
            }
        }
    }
    settle(&mut open, &mut account, f64::INFINITY);
    Ok(account)
}

/// Funding paid by a position (+1 long, -1 short) after `from` and up to `to`. `rows` are (time, rate).
pub fn funding_paid(rows: &[(i64, f64)], side: f64, from: i64, to: i64) -> f64 {
    let crossed = rows.iter().filter(|r| r.0 > from && r.0 <= to);
    crossed.fold(0.0, |sum, r| sum + side * r.1)
}
