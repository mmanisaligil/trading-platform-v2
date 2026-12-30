//! Runs a theory, after `lab/core/run.js`.
//!
//! A round is run in two steps, so the order of the theories can't matter: first every locked theory on the
//! first period, then all survivors on the second.

use std::{collections::HashMap, fmt::Debug};

use jsnum::Seeded;
use serde_json::{Map, Value, json};

use crate::{
    clock::{Change, Future, World},
    day::Day,
    judge::{Bet, Judge, Look, Terms, Verdict, by_date, merge_overlaps, verdict},
    list::{Rows, Stage, TestList},
    sealed::{Market, Period, Periods},
};

#[derive(Clone, Copy, Debug)]
pub struct Info {
    pub id: &'static str,
    pub round: u32,
    pub title: &'static str,
    pub market: Market,
    pub periods: Periods,
    /// How many neighbouring dates the judge draws together.
    pub block: usize,
    /// The first period chooses the direction, once.
    pub two_sided: bool,
    /// Whose rules judge it.
    pub judge: Judge,
}

/// One decision. `more` is what the theory needs to work out the return.
#[derive(Clone, Debug)]
pub struct Pick<X> {
    pub key: String,
    /// +1 long, -1 short, 0 nothing.
    pub side: f64,
    pub more: X,
}

/// What became of a decision.
#[derive(Clone, Copy, Debug)]
pub struct Outcome {
    /// What a +1 bet returned. An exit price that is missing falls back to the last price.
    pub ret: f64,
    pub cost: f64,
    /// When the position was entered, if that is later than the decision.
    pub start: Option<i64>,
    pub end: i64,
    /// What a simpler rule would have expected from this bet, known at the decision.
    pub base: Option<f64>,
}

/// The rules of a theory. They never open a file: `store` hands them data that is already cut at the sealed date.
pub trait Theory: Sync {
    /// The reader of its market.
    type Data;
    type World: World;
    type More: Clone + Debug + Send + Sync;

    fn info(&self) -> Info;

    fn load(&self, from: &Self::Data) -> Result<Self::World, String>;

    /// Decision moments, ascending: `plan(world)` in the JavaScript. They must follow from what was known, and the leak
    /// check compares them too. JavaScript also accepts a reason in words (`datesKnown`) and then compares nothing;
    /// here every theory gives its moments, so there is nothing to excuse.
    fn moments(&self, world: &Self::World) -> Vec<i64>;

    /// The decisions at some of these moments, in the same order. All at once, so that a theory which fits
    /// models can share the work and use every core. Nothing known after a moment may change its decisions.
    fn decide(&self, world: &Self::World, moments: &[i64]) -> Vec<Vec<Pick<Self::More>>>;

    /// Another rule that this one must beat on the same dates.
    fn rival(&self, _world: &Self::World, _moments: &[i64]) -> Option<Vec<Vec<Pick<Self::More>>>> {
        None
    }

    fn outcome(&self, world: &Self::World, t: i64, pick: &Pick<Self::More>) -> Option<Outcome>;
}

/// The bets of one period, with overlapping holds on one date.
fn bets_in<T: Theory>(
    theory: &T,
    world: &T::World,
    moments: &[i64],
    decisions: &[Vec<Pick<T::More>>],
    period: Period,
) -> Vec<Bet> {
    let mut bets = Vec::new();
    for (&t, picks) in moments.iter().zip(decisions) {
        if !period.contains(t) {
            continue;
        }
        for pick in picks.iter().filter(|p| p.side != 0.0) {
            let Some(x) = theory.outcome(world, t, pick).filter(|x| x.end <= period.to) else {
                continue;
            };
            bets.push(Bet {
                t,
                key: pick.key.clone(),
                side: pick.side,
                ret: x.ret,
                cost: x.cost,
                start: x.start.unwrap_or(t),
                end: x.end,
                skill: x.base.map(|base| pick.side * (x.ret - base)),
            });
        }
    }
    merge_overlaps(bets)
}

type Decisions<T> = Vec<Vec<Pick<<T as Theory>::More>>>;

/// What the theory and its rival decide at these moments.
fn decide<T: Theory>(theory: &T, world: &T::World, moments: &[i64]) -> (Decisions<T>, Option<Decisions<T>>) {
    let (own, rival) = (theory.decide(world, moments), theory.rival(world, moments));
    let complete = own.len() == moments.len() && rival.as_ref().is_none_or(|r| r.len() == moments.len());
    assert!(complete, "{} must answer for every moment", theory.info().id);
    (own, rival)
}

/// A theory's bets in the periods it may open.
pub struct Bets {
    pub find: Vec<Bet>,
    pub confirm: Option<Vec<Bet>>,
}

/// `confirm` asks for the second period too. A theory whose second period is closed gets an error.
pub fn bets<T: Theory>(theory: &T, world: &T::World, confirm: bool) -> Result<Bets, String> {
    let info = theory.info();
    let second = match (confirm, info.periods.confirm) {
        (false, _) => None,
        (true, Some(period)) => Some(period),
        (true, None) => return Err(format!("{} may not open its second period", info.id)),
    };
    let wanted = |t: i64| info.periods.find.contains(t) || second.is_some_and(|p| p.contains(t));
    let moments: Vec<i64> = theory.moments(world).into_iter().filter(|&t| wanted(t)).collect();
    let (decisions, rival) = decide(theory, world, &moments);
    let of = |period| {
        let own = bets_in(theory, world, &moments, &decisions, period);
        match &rival {
            Some(rival) => versus(own, &bets_in(theory, world, &moments, rival, period)),
            None => own,
        }
    };
    Ok(Bets {
        find: of(info.periods.find),
        confirm: second.map(of),
    })
}

/// The comparison uses only dates on which both rules have bets.
fn versus(bets: Vec<Bet>, rival: &[Bet]) -> Vec<Bet> {
    let net: HashMap<i64, f64> = by_date(rival).iter().map(|d| (d.t, d.net)).collect();
    let against = |mut b: Bet| {
        b.skill = Some(b.side * b.ret - b.side.abs() * b.cost - net.get(&b.t)?);
        Some(b)
    };
    bets.into_iter().filter_map(against).collect()
}

/// What must not depend on the future.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum What {
    Decision,
    /// Whether there is a decision at all.
    Moment,
    /// The decision of the rule that a theory is compared with. JavaScript doesn't check it.
    Rival,
}

/// Something that changed although only the future did.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Leak {
    pub what: What,
    pub change: Change,
    pub cut: i64,
    pub t: i64,
}

impl Leak {
    /// As the JavaScript lab says it: "removed" for a decision, "moment removed" for a moment.
    pub fn how(&self) -> &'static str {
        match (self.what, self.change) {
            (What::Decision, Change::Values) => "values",
            (What::Decision, Change::Removed) => "removed",
            (What::Decision, Change::Moved) => "moved",
            (What::Moment, Change::Values) => "moment values",
            (What::Moment, Change::Removed) => "moment removed",
            (What::Moment, Change::Moved) => "moment moved",
            (What::Rival, Change::Values) => "rival values",
            (What::Rival, Change::Removed) => "rival removed",
            (What::Rival, Change::Moved) => "rival moved",
        }
    }
}

/// Sixty moments spread over the first period and six cuts, each at a decision, with the three decisions up to each cut:
/// the same ones as in the JavaScript lab. Rust adds the last decision of the period as a seventh cut, because
/// nothing after the sixth would be checked otherwise.
///
/// Panics when the first period has no decision, because then nothing can be checked.
pub fn leak_check<T: Theory>(theory: &T, world: &T::World) -> Vec<Leak> {
    let info = theory.info();
    let mut inside = theory.moments(world);
    inside.retain(|&t| info.periods.find.contains(t));
    let n = inside.len();
    assert!(n > 0, "{} decides nothing in its first period", info.id);
    let spots = |of: usize| (0..of).map(move |k| (2 * k + 1) * n / (2 * of));
    let mut cuts: Vec<usize> = spots(6).chain([n - 1]).collect();
    cuts.dedup();
    let close = cuts.iter().flat_map(|&i| i.saturating_sub(2)..=i);
    let mut chosen: Vec<usize> = spots(60).chain(close).collect();
    chosen.sort_unstable();
    chosen.dedup();
    let moments = |places: &[usize]| places.iter().map(|&i| inside[i]).collect::<Vec<i64>>();
    future_leaks(theory, world, &moments(&chosen), &moments(&cuts), &mut Seeded::new(17))
}

/// What changes at these moments when only the future after a cut does: in its values, with days missing, and with
/// everything a day later. An empty list is a pass.
///
/// Up to the cut, the list of decision moments has to stay the same as well, before the first period too.
pub fn future_leaks<T: Theory>(
    theory: &T,
    world: &T::World,
    moments: &[i64],
    cuts: &[i64],
    rand: &mut Seeded,
) -> Vec<Leak> {
    // As text, a missing number equals a missing number.
    let texts = |picks: Decisions<T>| picks.iter().map(|p| format!("{p:?}")).collect::<Vec<String>>();
    let decided = |world: &T::World, moments: &[i64]| {
        let (own, rival) = decide(theory, world, moments);
        (texts(own), rival.map(texts))
    };
    let before = decided(world, moments);
    let plan = theory.moments(world);
    let mut own_rand = Seeded::new(18);
    let mut leaks = Vec::new();
    for &cut in cuts {
        for change in [Change::Values, Change::Removed, Change::Moved] {
            let shared = change == Change::Values || T::World::DATES_IN_JAVASCRIPT;
            let rand = if shared { &mut *rand } else { &mut own_rand };
            let other = world.with_future(&mut Future::of(world, cut, change, rand));
            let past = |plan: &[i64]| plan.iter().copied().filter(|&t| t <= cut).collect::<Vec<i64>>();
            let (then, now) = (past(&plan), past(&theory.moments(&other)));
            // A moment that is gone is a leak already, and the rule isn't asked about it.
            let gone = |t: &i64| now.binary_search(t).is_err() && then.binary_search(t).is_ok();
            let asked: Vec<usize> = (0..moments.len())
                .filter(|&i| moments[i] <= cut && !gone(&moments[i]))
                .collect();
            let after = decided(&other, &asked.iter().map(|&i| moments[i]).collect::<Vec<i64>>());
            let mut leak = |what: What, t: i64| leaks.push(Leak { what, change, cut, t });
            let differs = |before: &[String], after: &[String]| -> Vec<i64> {
                let pairs = asked.iter().zip(after);
                pairs
                    .filter(|(i, text)| before[**i] != **text)
                    .map(|(&i, _)| moments[i])
                    .collect()
            };
            differs(&before.0, &after.0)
                .into_iter()
                .for_each(|t| leak(What::Decision, t));
            let only_in = |a: &[i64], b: &[i64]| -> Vec<i64> {
                a.iter().copied().filter(|t| b.binary_search(t).is_err()).collect()
            };
            let changed = [only_in(&then, &now), only_in(&now, &then)].concat();
            changed.into_iter().for_each(|t| leak(What::Moment, t));
            if let (Some(before), Some(after)) = (&before.1, &after.1) {
                differs(before, after).into_iter().for_each(|t| leak(What::Rival, t));
            }
        }
    }
    leaks
}

/// The average day of each year, in basis points.
pub fn years(bets: &[Bet]) -> Value {
    let mut years: Vec<(i32, u32, f64)> = Vec::new();
    for d in by_date(bets) {
        let year = Day::at(d.t).year();
        if years.last().is_none_or(|y| y.0 != year) {
            years.push((year, 0, 0.0));
        }
        let y = years.last_mut().expect("just added");
        y.1 += 1;
        y.2 += 1e4 * d.net;
    }
    let row = |&(year, dates, sum): &(i32, u32, f64)| {
        let average = jsnum::fixed(sum / f64::from(dates), 1);
        (year.to_string(), json!({ "dates": dates, "netBp": average }))
    };
    Value::Object(years.iter().map(row).collect())
}

/// Basis points and p-values, rounded for the list.
pub fn brief(look: &Look) -> Map<String, Value> {
    let bp = |x: f64| Value::from(jsnum::fixed(1e4 * x, 2));
    let p = |x: f64| Value::from(jsnum::precise(x, 3));
    let mut row = Map::new();
    let mut set = |name: &str, value: Value| row.insert(name.into(), value);
    set("bets", look.bets.into());
    set("dates", look.dates.into());
    set("grossBp", bp(look.gross.mean));
    set("netBp", bp(look.net.mean));
    set("errorBp", bp(look.net.se));
    set("pGross", p(look.gross.p));
    set("p", p(look.net.p));
    if let Some(skill) = &look.skill {
        set("skillBp", bp(skill.mean));
        set("pSkill", p(skill.p));
    }
    set("mark", p(look.mark));
    set("pass", look.pass.into());
    if look.tie {
        set("tie", true.into());
    }
    row
}

fn turned(bets: &[Bet], flip: f64) -> Vec<Bet> {
    bets.iter()
        .map(|b| Bet {
            side: b.side * flip,
            ..b.clone()
        })
        .collect()
}

/// The first period, judged. The result also holds the direction: -1 when a two-sided theory lost money the way
/// it was written.
pub fn judge_find(info: &Info, find: &[Bet]) -> (Verdict, Value) {
    let lost = || by_date(find).iter().fold(0.0, |s, d| s + d.gross) < 0.0;
    let flip = if info.two_sided && lost() { -1.0 } else { 1.0 };
    let find = turned(find, flip);
    // The mark of the first period doesn't depend on how many tests there are.
    let judged = verdict(&find, None, &Terms::new(1, 1, info.block, info.two_sided, info.judge));
    let mut result = Map::new();
    result.insert("flip".into(), flip.into());
    result.extend(brief(&judged.find));
    result.insert("years".into(), years(&find));
    (judged, Value::Object(result))
}

/// Both periods, judged with the counts of `list`.
pub fn judge_confirm(info: &Info, bets: &Bets, flip: f64, list: &Rows) -> Result<(Verdict, Value), String> {
    let confirm = bets.confirm.as_deref().ok_or("the second period was not opened")?;
    let (find, confirm) = (turned(&bets.find, flip), turned(confirm, flip));
    let terms = Terms::new(list.tests(), list.confirms(), info.block, info.two_sided, info.judge);
    let judged = verdict(&find, Some(&confirm), &terms);
    let (Some(second), Some(pooled)) = (&judged.confirm, &judged.pooled) else {
        unreachable!("both periods were given")
    };
    let result = json!({ "confirm": brief(second), "pooled": brief(pooled), "years": years(&confirm) });
    Ok((judged, result))
}

/// Step 1 for one locked theory.
pub fn run_find<T: Theory>(theory: &T, world: &T::World, list: &TestList) -> Result<Map<String, Value>, String> {
    let info = theory.info();
    list.check(info.id, Stage::Find)?;
    let leaks = leak_check(theory, world);
    if !leaks.is_empty() {
        return Err(format!(
            "{}: {} decisions changed when only the future changed",
            info.id,
            leaks.len()
        ));
    }
    let find = bets(theory, world, false)?.find;
    list.record(info.id, Stage::Find, |_| {
        let (judged, result) = judge_find(&info, &find);
        Ok((judged.find.pass, result))
    })
}

/// May this theory open its second period now, for the first and only time?
pub fn may_confirm(id: &str, list: &TestList) -> Result<(), String> {
    list.check(id, Stage::Confirm)?;
    direction(id, &list.read()?).map(|_| ())
}

/// The direction that the first period chose. An error while another theory still owes its first period.
fn direction(id: &str, rows: &Rows) -> Result<f64, String> {
    let waiting = rows.waiting();
    if !waiting.is_empty() {
        return Err(format!(
            "run the first period of {} before any second period",
            waiting.join(", ")
        ));
    }
    let first = rows.find("find", id).and_then(|r| r["result"]["flip"].as_f64());
    first.ok_or_else(|| format!("{id}: the first result has no direction"))
}

/// Step 2 for one survivor. Call it only when every theory of the round has had step 1.
pub fn run_confirm<T: Theory>(theory: &T, world: &T::World, list: &TestList) -> Result<Map<String, Value>, String> {
    let info = theory.info();
    may_confirm(info.id, list)?;
    let bets = bets(theory, world, true)?;
    list.record(info.id, Stage::Confirm, |rows| {
        // Asked again, because another theory may have been locked in the meantime.
        let flip = direction(info.id, rows)?;
        let (judged, result) = judge_confirm(&info, &bets, flip, rows)?;
        Ok((judged.pass, result))
    })
}
