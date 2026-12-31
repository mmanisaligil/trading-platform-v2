use crate::{
    bars::Bars,
    trade::{Exits, Missing, Outcome, Plan, Walk},
};

/// An order that waits at a price.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Order {
    pub price: f64,
    /// How long it waits, from the decision on. A whole number of bars, counted exactly: the old simulator waited six when
    /// five were asked for.
    pub wait_ms: i64,
    /// How far beyond the order the price must go before it counts as filled. At 0 any price beyond it is enough, a touch
    /// never is. Our place in the queue is unknown.
    pub past_bp: f64,
}

impl Order {
    /// Away from the last price known at `t`, by so many bp: below it for a buy, above it for a sale. None before the
    /// first bar.
    pub fn away(bars: &Bars, t: i64, plan: &Plan, bp: f64, wait_ms: i64) -> Option<Self> {
        Some(Self {
            price: bars.known(t)? * (1.0 - plan.side.sign() * bp / 1e4),
            wait_ms,
            past_bp: 0.0,
        })
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Resting {
    /// The end of the bar that went through the order: only then is it certain.
    pub filled_at: Option<i64>,
    /// What came after the fill, counted from the order's own price, never a better one. The span begins at `filled_at`.
    pub after: Option<Outcome>,
    /// When its place in the account is free again: at the exit, or when the order ran out. An order that is never filled
    /// blocks its place all the same.
    pub free_at: i64,
}

/// What became of an order placed at `t`. Stop and target of the plan count from the fill on.
///
/// NotYet for every order whose wait and span together end after the last known price, filled or not.
pub fn resting(bars: &Bars, t: i64, order: &Order, plan: &Plan) -> Result<Resting, Missing> {
    let width = bars.width();
    assert!(
        plan.span_ms > 0 && plan.span_ms % width == 0 && order.wait_ms > 0 && order.wait_ms % width == 0,
        "wait and span are whole numbers of bars"
    );
    let sign = plan.side.sign();
    if let Some(Exits { stop, target }) = plan.exits {
        assert!(
            sign * (order.price - stop) > 0.0 && sign * (target - order.price) > 0.0,
            "the order lies between stop and target"
        );
    }
    let over = t + order.wait_ms;
    if over + plan.span_ms >= bars.until() {
        return Err(Missing::NotYet);
    }
    let bad = |b: &crate::Bar| if sign > 0.0 { b.l } else { b.h };
    let good = |b: &crate::Bar| if sign > 0.0 { b.h } else { b.l };
    let edge = order.price * (1.0 - sign * order.past_bp / 1e4);
    let from = bars.from(t);
    let waiting = bars.rows()[from..].iter().take_while(|b| b.t + width <= over);
    let Some((k, bar)) = waiting.enumerate().find(|(_, b)| sign * (bad(b) - edge) < 0.0) else {
        return Ok(Resting {
            filled_at: None,
            after: None,
            free_at: over,
        });
    };
    let filled_at = bar.t + width;
    let mut walk = Walk {
        bars,
        plan,
        entry: order.price,
        entered_at: filled_at,
        from: from + k + 1,
        best: 0.0,
        worst: 0.0,
        both: false,
        before: bar.c,
        squares: (bar.c / order.price).ln().powi(2),
    };
    // Of the bar of the fill: its worst point and its close came after the fill or at it, its best point perhaps before.
    walk.worst = walk.gain(bad(bar)).min(0.0);
    walk.best = walk.gain(bar.c).max(0.0);
    let mut early = None;
    if let Some(Exits { stop, target }) = plan.exits {
        walk.both = sign * (good(bar) - target) > 0.0;
        if sign * (bad(bar) - stop) <= 0.0 {
            let gapped = sign * (bar.o - stop) <= 0.0;
            let price = if gapped { bar.o } else { stop };
            (walk.best, walk.worst) = (0.0, walk.gain(price));
            early = Some((filled_at, price, Some(false), false));
        }
    }
    let after = walk.finish(early)?;
    Ok(Resting {
        filled_at: Some(filled_at),
        free_at: filled_at + after.held_ms,
        after: Some(after),
    })
}

/// Which of these orders could be placed if there is one place: `(placed at, free at)` in order of time. An order is
/// placed when the one before it has left, whether that one was filled or not.
///
/// The old S1 backtest skipped orders by looking at which of the earlier ones would be filled later.
pub fn in_turn(orders: &[(i64, i64)]) -> Vec<bool> {
    let mut free = i64::MIN;
    let mut place = |&(at, until): &(i64, i64)| {
        let yes = at >= free;
        if yes {
            free = until;
        }
        yes
    };
    orders.iter().map(&mut place).collect()
}
