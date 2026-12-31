//! Equal moves (docs/research/map/QUESTIONS.md, "Words with a fixed meaning"), found here once for all event studies.
//!
//! **An event is compared with the five earlier moves** in the same direction, without the condition that is asked about, whose outcome
//! was over when the event was decided on: the nearest in size, volatility before the move and Bitcoin's move, each in units. Near means
//! the straight distance over the three numbers as they are. The same distance twice: the earlier one, then the first name.
//! None may be too far away ([`Near`]). With fewer than five the event is left out.
//!
//! **Nothing here sees an outcome.** A move only says when its outcome was over, so a choice can't depend on a gain.
//!
//! **One comparison isn't used too often** ([`Limit`]). Otherwise distant events share the same few comparisons, their errors go together,
//! and the judge's blocks of days don't see it.

/// Is the condition that a question asks about true for this move?
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Kind {
    Event,
    /// The condition is known, and false.
    Plain,
    /// Nobody can say. Neither an event nor a comparison.
    Unknown,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Candidate {
    /// The decision.
    pub t: i64,
    /// The coin. Names are sorted, so the lower number is the first name.
    pub key: u32,
    /// Moves are only compared within their pool.
    pub pool: u8,
    pub rising: bool,
    pub kind: Kind,
    /// Size, volatility before it and Bitcoin's move, each in units. NAN when not known: then it is compared with nothing.
    pub at: [f32; 3],
    /// The moment at which its outcome was over. None without an outcome.
    pub over: Option<i64>,
}

impl Candidate {
    fn known(&self) -> bool {
        self.at.iter().all(|x| x.is_finite())
    }
}

/// How far a comparison may be from its event, in units.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Near {
    /// The size may differ by so much, or by this share of the event's own size if that is more. Without the share the largest moves would
    /// have no comparisons at all.
    pub size: (f32, f32),
    pub volatility: f32,
    pub bitcoin: f32,
}

impl Near {
    pub const ANY: Self = Self {
        size: (f32::INFINITY, 0.0),
        volatility: f32::INFINITY,
        bitcoin: f32::INFINITY,
    };

    fn holds(self, event: &Candidate, other: &Candidate) -> bool {
        let reach = [
            self.size.0.max(self.size.1 * event.at[0]),
            self.volatility,
            self.bitcoin,
        ];
        (0..3).all(|i| (event.at[i] - other.at[i]).abs() <= reach[i])
    }
}

/// Which moves may serve as a comparison, and how often.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Limit {
    /// For so many moments. Several coins at one moment are one date for the judge, so they are one use here.
    pub moments: u32,
    /// And only for events at most so many milliseconds after it.
    pub age: i64,
    pub near: Near,
}

impl Limit {
    pub const NONE: Self = Self {
        moments: u32::MAX,
        age: i64::MAX,
        near: Near::ANY,
    };
}

pub const EQUALS: usize = 5;

/// An event and its comparisons, as places in the list that was handed in, the nearest first.
#[derive(Clone, Debug, PartialEq)]
pub struct Choice {
    pub event: usize,
    pub equals: [usize; EQUALS],
    /// Average distance of the five.
    pub distance: f32,
    /// The limit took at least one nearer move away.
    pub limited: bool,
}

/// What became of the events. Counts only.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Tally {
    pub events: usize,
    /// Size, volatility or Bitcoin's move wasn't known.
    pub unknown: usize,
    /// Fewer than five earlier moves of the kind, however far.
    pub too_few: usize,
    /// Five were there, but fewer were near enough.
    pub too_far: usize,
    /// Five were near enough, but age and uses left fewer.
    pub too_few_by_limit: usize,
    /// Kept, with another five than without the limit on age and uses.
    pub limited: usize,
    pub kept: usize,
    /// How many different moves were used, and the largest number of moments one was used for.
    pub used: usize,
    pub most: u32,
    /// The average number of moments a used move served.
    pub average: f64,
    /// Average distance of the comparisons, and the average of event minus its five in size, volatility and Bitcoin's move.
    pub distance: f64,
    pub apart: [f64; 3],
}

fn distance(a: &Candidate, b: &Candidate) -> f32 {
    let square = |i: usize| (a.at[i] - b.at[i]).powi(2);
    (square(0) + square(1) + square(2)).sqrt()
}

/// Comparisons for every event at a scored moment. `all` is in the order of time, then of coins, and holds each coin once at a moment.
pub fn choose(all: &[Candidate], scored: impl Fn(i64) -> bool, limit: Limit) -> (Vec<Choice>, Tally) {
    assert!(
        all.windows(2).all(|w| (w[0].t, w[0].key) < (w[1].t, w[1].key)),
        "moves out of order"
    );
    let mut tally = Tally::default();
    let mut chosen = Vec::new();
    // For how many moments each was used, and the last of them.
    let mut uses = vec![(0_u32, i64::MIN); all.len()];
    let mut near: Vec<(f32, usize)> = Vec::new();
    for (e, event) in all.iter().enumerate() {
        if event.kind != Kind::Event || !scored(event.t) {
            continue;
        }
        tally.events += 1;
        if !event.known() {
            tally.unknown += 1;
            continue;
        }
        near.clear();
        near.extend(all[..e].iter().enumerate().filter_map(|(i, c)| {
            let fits = c.kind == Kind::Plain
                && (c.pool, c.rising) == (event.pool, event.rising)
                && c.known()
                && c.over.is_some_and(|over| over < event.t);
            fits.then(|| (distance(c, event), i))
        }));
        if near.len() < EQUALS {
            tally.too_few += 1;
            continue;
        }
        near.retain(|&(_, i)| limit.near.holds(event, &all[i]));
        if near.len() < EQUALS {
            tally.too_far += 1;
            continue;
        }
        // The list is in the order of time and names, so its places break ties.
        let order = |a: &(f32, usize), b: &(f32, usize)| a.0.total_cmp(&b.0).then(a.1.cmp(&b.1));
        let free = |&(_, i): &(f32, usize)| {
            let (moments, last) = uses[i];
            event.t - all[i].t <= limit.age && (moments < limit.moments || last == event.t)
        };
        let nearest = |list: &mut Vec<(f32, usize)>| {
            if list.len() > EQUALS {
                list.select_nth_unstable_by(EQUALS - 1, order);
                list.truncate(EQUALS);
            }
            list.sort_unstable_by(order);
        };
        let mut five: Vec<(f32, usize)> = near.iter().filter(|x| free(x)).copied().collect();
        nearest(&mut five);
        nearest(&mut near);
        if five.len() < EQUALS {
            tally.too_few_by_limit += 1;
            continue;
        }
        let equals: [usize; EQUALS] = std::array::from_fn(|k| five[k].1);
        for &i in &equals {
            if uses[i].1 != event.t {
                uses[i] = (uses[i].0 + 1, event.t);
            }
        }
        let distance = five.iter().map(|x| x.0).sum::<f32>() / EQUALS as f32;
        let limited = five != near;
        tally.kept += 1;
        tally.limited += usize::from(limited);
        tally.distance += f64::from(distance);
        for (k, apart) in tally.apart.iter_mut().enumerate() {
            let theirs: f32 = equals.iter().map(|&i| all[i].at[k]).sum();
            *apart += f64::from(event.at[k] - theirs / EQUALS as f32);
        }
        chosen.push(Choice {
            event: e,
            equals,
            distance,
            limited,
        });
    }
    let used: Vec<u32> = uses.iter().map(|u| u.0).filter(|&n| n > 0).collect();
    tally.used = used.len();
    tally.most = used.iter().copied().max().unwrap_or(0);
    tally.average = f64::from(used.iter().sum::<u32>()) / used.len().max(1) as f64;
    let kept = tally.kept.max(1) as f64;
    tally.distance /= kept;
    tally.apart.iter_mut().for_each(|x| *x /= kept);
    (chosen, tally)
}
