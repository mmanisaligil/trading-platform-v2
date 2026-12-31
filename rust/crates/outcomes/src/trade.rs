use rayon::prelude::*;

use crate::bars::{Bars, Exit};

const BP: f64 = 10_000.0;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Side {
    Long,
    Short,
}

impl Side {
    pub fn sign(self) -> f64 {
        match self {
            Side::Long => 1.0,
            Side::Short => -1.0,
        }
    }
}

/// Stop and target as prices, fixed at the decision. They never move with the entry.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Exits {
    pub stop: f64,
    pub target: f64,
}

impl Exits {
    /// So many bp against and for us, from a price known at the decision.
    pub fn around(price: f64, side: Side, stop_bp: f64, target_bp: f64) -> Self {
        let away = |bp: f64| price * (1.0 + side.sign() * bp / BP);
        Self {
            stop: away(-stop_bp),
            target: away(target_bp),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Plan {
    pub side: Side,
    /// How long it is held from the entry, unless stop or target come first. A whole number of bars.
    pub span_ms: i64,
    pub exits: Option<Exits>,
    /// How long after the decision the first price may come. Without one by then there is no trade.
    pub patience_ms: i64,
    /// How far beyond the target the price must go before the target counts as filled. At 0 any price beyond it is enough.
    pub past_bp: f64,
}

impl Plan {
    /// Held for the span and nothing else. The first price has to come within an hour.
    pub fn hold(side: Side, span_ms: i64) -> Self {
        Self {
            side,
            span_ms,
            exits: None,
            patience_ms: lab_core::day::HOUR,
            past_bp: 0.0,
        }
    }

    pub fn with(self, exits: Exits) -> Self {
        Self {
            exits: Some(exits),
            ..self
        }
    }
}

/// All in bp of the entry price, seen from our side, before every cost.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Outcome {
    pub ret: f32,
    /// Best and worst point while it was held. In the bar in which a trade ends, only what is certain counts for the best
    /// point, and everything counts for the worst.
    pub best: f32,
    pub worst: f32,
    /// None when the span ran out first, or when the plan had no stop and target.
    pub target_first: Option<bool>,
    pub held_ms: i64,
    /// Root of the summed squares of the moves from bar to bar over the whole span, also when the trade ended earlier.
    /// Divided by the root of the hours it compares with an hourly volatility.
    pub vol_after: f32,
    /// One bar touched both stop and target (or a resting order's own bar went beyond the target), so the order is unknown.
    pub both: bool,
    /// The contract stopped trading. It left at its last price.
    pub stopped_trading: bool,
    pub entered_at: i64,
    pub entry: f64,
}

/// Why there is no outcome. Every reason is counted, none is passed over.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Missing {
    /// The span ends after the last known price. Also when a stop came before: counting only the trades that ended early
    /// would flatter or hurt the average.
    NotYet,
    /// No price in time after the decision.
    NoPrice,
    /// The first price was already beyond the target: that trade doesn't exist.
    TargetPassed,
}

/// The trade while it is open.
pub(crate) struct Walk<'a> {
    pub bars: &'a Bars,
    pub plan: &'a Plan,
    pub entry: f64,
    pub entered_at: i64,
    /// The first bar that lies wholly after the entry.
    pub from: usize,
    pub best: f64,
    pub worst: f64,
    pub both: bool,
    /// The price before `from`, and the squared moves so far.
    pub before: f64,
    pub squares: f64,
}

/// Where it ended: moment, price, target first?, contract stopped?
pub(crate) type End = (i64, f64, Option<bool>, bool);

impl Walk<'_> {
    /// In bp, from our side.
    pub fn gain(&self, price: f64) -> f64 {
        self.plan.side.sign() * (price / self.entry - 1.0) * BP
    }

    /// `early` is an end that came before the first whole bar.
    pub fn finish(mut self, early: Option<End>) -> Result<Outcome, Missing> {
        let end = self.entered_at + self.plan.span_ms;
        if end >= self.bars.until() {
            return Err(Missing::NotYet);
        }
        let (at, price, stopped) = match self.bars.exit(end) {
            Exit::At(at, price) => (at, price, false),
            Exit::Stopped(at, price) => (at.max(self.entered_at), price, true),
            Exit::NotYet => return Err(Missing::NotYet),
        };
        let to = self.bars.from(end);
        let held = &self.bars.rows()[self.from.min(to)..to];
        for bar in held {
            self.squares += (bar.c / self.before).ln().powi(2);
            self.before = bar.c;
        }
        let end = match early {
            Some(end) => end,
            None => {
                let found = held.iter().find_map(|bar| self.step(bar));
                found.unwrap_or((at, price, None, stopped))
            }
        };
        let (at, price, target_first, stopped_trading) = end;
        let ret = self.gain(price);
        Ok(Outcome {
            ret: ret as f32,
            best: self.best.max(ret) as f32,
            worst: self.worst.min(ret) as f32,
            target_first,
            held_ms: at - self.entered_at,
            vol_after: (self.squares.sqrt() * BP) as f32,
            both: self.both,
            stopped_trading,
            entered_at: self.entered_at,
            entry: self.entry,
        })
    }

    /// One bar that lies wholly after the entry.
    fn step(&mut self, bar: &crate::Bar) -> Option<End> {
        let sign = self.plan.side.sign();
        let (good, bad) = match self.plan.side {
            Side::Long => (bar.h, bar.l),
            Side::Short => (bar.l, bar.h),
        };
        let ends = bar.t + self.bars.width();
        if let Some(Exits { stop, target }) = self.plan.exits {
            let through = sign * (good - target * (1.0 + sign * self.plan.past_bp / BP)) > 0.0;
            if sign * (bad - stop) <= 0.0 {
                self.both |= through;
                self.best = self.best.max(self.gain(bar.o));
                let gapped = sign * (bar.o - stop) <= 0.0;
                return Some(if gapped {
                    (bar.t, bar.o, Some(false), false)
                } else {
                    (ends, stop, Some(false), false)
                });
            }
            if through {
                self.worst = self.worst.min(self.gain(bad));
                return Some((ends, target, Some(true), false));
            }
        }
        self.best = self.best.max(self.gain(good));
        self.worst = self.worst.min(self.gain(bad));
        None
    }
}

/// What came after a decision at `t`, entered with a market order.
pub fn outcome(bars: &Bars, t: i64, plan: &Plan) -> Result<Outcome, Missing> {
    assert!(
        plan.span_ms > 0 && plan.span_ms % bars.width() == 0,
        "the span is a whole number of bars"
    );
    let from = bars.from(t);
    let Some(first) = bars.rows().get(from).filter(|b| b.t < t + plan.patience_ms) else {
        let not_yet = t + plan.patience_ms > bars.until();
        return Err(if not_yet { Missing::NotYet } else { Missing::NoPrice });
    };
    let sign = plan.side.sign();
    let mut early = None;
    if let Some(Exits { stop, target }) = plan.exits {
        assert!(sign * (target - stop) > 0.0, "stop and target on the wrong sides");
        if sign * (first.o - target) >= 0.0 {
            return Err(Missing::TargetPassed);
        }
        // Already beyond the stop: in and out at once.
        early = (sign * (first.o - stop) <= 0.0).then_some((first.t, first.o, Some(false), false));
    }
    let walk = Walk {
        bars,
        plan,
        entry: first.o,
        entered_at: first.t,
        from,
        best: 0.0,
        worst: 0.0,
        both: false,
        before: first.o,
        squares: 0.0,
    };
    walk.finish(early)
}

/// Many decisions, each with its own plan or none, in the order given.
pub fn all(
    bars: &Bars,
    moments: &[i64],
    plan: impl Fn(i64) -> Option<Plan> + Sync,
) -> Vec<Option<Result<Outcome, Missing>>> {
    let one = |&t: &i64| plan(t).map(|plan| outcome(bars, t, &plan));
    moments.par_iter().map(one).collect()
}

/// How many ended how. `both` is the share of answers that the bars were too coarse for.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Tally {
    pub targets: usize,
    pub stops: usize,
    /// The span ran out.
    pub timed_out: usize,
    /// Among the stops and the rest: the bar couldn't say what came first.
    pub both: usize,
    pub stopped_trading: usize,
    pub not_yet: usize,
    pub no_price: usize,
    pub target_passed: usize,
}

impl Tally {
    pub fn of<'a>(outcomes: impl IntoIterator<Item = &'a Result<Outcome, Missing>>) -> Self {
        let mut tally = Self::default();
        for outcome in outcomes {
            match outcome {
                Ok(o) => {
                    let how = match o.target_first {
                        Some(true) => &mut tally.targets,
                        Some(false) => &mut tally.stops,
                        None => &mut tally.timed_out,
                    };
                    *how += 1;
                    tally.both += usize::from(o.both);
                    tally.stopped_trading += usize::from(o.stopped_trading);
                }
                Err(Missing::NotYet) => tally.not_yet += 1,
                Err(Missing::NoPrice) => tally.no_price += 1,
                Err(Missing::TargetPassed) => tally.target_passed += 1,
            }
        }
        tally
    }

    /// Trades with an outcome.
    pub fn known(&self) -> usize {
        self.targets + self.stops + self.timed_out
    }

    /// Share of the outcomes in which one bar touched both. To be shown wherever target before stop is.
    pub fn both_share(&self) -> f64 {
        self.both as f64 / self.known() as f64
    }
}
