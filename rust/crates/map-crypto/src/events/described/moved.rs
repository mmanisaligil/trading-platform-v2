//! C and E: the event studies' own machinery with other conditions.

use std::{collections::HashMap, sync::Arc};

use lab_core::day::{Day, HOUR};
use outcomes::funding::paid;

use crate::equals::Limit;

use super::{
    super::{
        Asked, Condition, Events, Judged, LIMIT_FREE_DAYS, Large, Rule, Trick,
        asked::{BACK, Forced, HOURLY, HOURLY_FALL, ON, TOP, along, asked, of_the_rest},
        market::{BITCOIN, ETHER, Eye, Source, World, contract},
    },
    Sheet, sum,
};

pub const CANDLES: &str = "Candle A: a large move that spot **and** futures buyers (after a fall: sellers) carried, while contracts were opened. It should go on. \
     Candle B: one that futures alone carried, while contracts were closed and longs were sold by force. It should come back. Each step adds a \
     condition to the one before. The gain is that of the coin over 4 hours in the expected direction, by itself and against five equal \
     moves without the step's conditions. Open interest begins in December 2021; forced sales are known on the free first days of the months \
     only, and only those of longs, so the last steps are about falls.";

const SPOT_AND_FUTURES: [&str; 2] = ["spot-demand-1h-place", "futures-demand-1h-place"];
const WITH_CONTRACTS: [&str; 3] = [SPOT_AND_FUTURES[0], SPOT_AND_FUTURES[1], "open-interest-change-1h"];
const WITH_FORCED: [&str; 4] = [
    WITH_CONTRACTS[0],
    WITH_CONTRACTS[1],
    WITH_CONTRACTS[2],
    "forced-sales-1h",
];

/// The conditions, one more with each step.
type Steps = [(&'static str, Large); 4];

fn both(up: bool, x: &[f64]) -> bool {
    along(up, x[0]) >= TOP && along(up, x[1]) >= TOP
}

fn futures_alone(up: bool, x: &[f64]) -> bool {
    along(up, x[0]) <= 0.5 && along(up, x[1]) >= TOP
}

/// Events, days, what they earned by themselves, and against their equal moves.
fn numbers(judged: &[Judged]) -> Vec<f64> {
    let own = sum(judged.iter().map(|j| (j.point.t, j.own)));
    let better = sum(judged.iter().map(|j| (j.point.t, j.point.better)));
    vec![own.events, own.days, own.mean, own.error, better.mean, better.error]
}

const NUMBERS: [&str; 6] = ["events", "days", "gain", "±", "against equal moves", "± of that"];

fn of(asked: Asked, source: &Arc<dyn Source>) -> Result<Vec<Judged>, String> {
    Ok(Events::new(asked, source.clone()).judged(None)?.0)
}

pub fn candles(source: &Arc<dyn Source>) -> Result<Vec<Sheet>, String> {
    let step = |facts: &'static [&'static str], condition: Condition| Large {
        facts,
        condition: Some(condition),
        ..HOURLY
    };
    let last = |condition: Condition| Large {
        rising: Some(false),
        forced: Some(Forced::Own),
        ..step(&WITH_FORCED, condition)
    };
    let candles: [(&str, f64, Steps); 2] = [
        (
            "Candle A, bet that it goes on",
            ON,
            [
                ("large move", HOURLY),
                ("and spot and futures demand", step(&SPOT_AND_FUTURES, both)),
                (
                    "and contracts opened",
                    step(&WITH_CONTRACTS, |up, x| both(up, x) && x[2] > 0.0),
                ),
                (
                    "and no wave of forced sales (falls, free days)",
                    last(|up, x| both(up, x) && x[2] > 0.0 && x[3] == 0.0),
                ),
            ],
        ),
        (
            "Candle B, bet that it comes back",
            BACK,
            [
                ("large move", HOURLY),
                (
                    "and futures demand without spot",
                    step(&SPOT_AND_FUTURES, futures_alone),
                ),
                (
                    "and contracts closed",
                    step(&WITH_CONTRACTS, |up, x| futures_alone(up, x) && x[2] < 0.0),
                ),
                (
                    "and a wave of forced sales (falls, free days)",
                    last(|up, x| futures_alone(up, x) && x[2] < 0.0 && x[3] > 0.0),
                ),
            ],
        ),
    ];
    let mut sheets = Vec::new();
    for (title, with, steps) in candles {
        let mut sheet = Sheet::new(title, &NUMBERS);
        for (name, large) in steps {
            let mut judged = of(asked("C-candles", Rule::Large(large), 4 * HOUR, with), source)?;
            if large.condition.is_none() {
                // Nothing to compare it with.
                judged.iter_mut().for_each(|j| j.point.better = f64::NAN);
            }
            sheet.push(name, numbers(&judged));
        }
        sheets.push(sheet);
    }
    Ok(sheets)
}

pub const FORCED_SALES: &str = "Forced sales are published for the free days only. Can they be told from what is known every day? For every hour of the busy coins on the \
     free days: the estimate from fewer open contracts, from one-sided selling with market orders, and from both multiplied, against the \
     dollars of longs that were really closed by force, against usual trading. \"Alike\" is the correlation of the ranks. \"Found\" is the \
     share of the hours in the top 5% of real forced sales that the estimate from both has in its own top 5%; by chance it would be 5%. \
     Open interest begins in December 2021, for Bitcoin in September 2020.";

/// Ranks from 0 on, equal numbers sharing their average.
fn ranks(x: &[f64]) -> Vec<f64> {
    let mut order: Vec<usize> = (0..x.len()).collect();
    order.sort_by(|&a, &b| x[a].total_cmp(&x[b]));
    let mut ranks = vec![0.0; x.len()];
    let mut from = 0;
    for same in order.chunk_by(|&a, &b| x[a] == x[b]) {
        let rank = from as f64 + (same.len() - 1) as f64 / 2.0;
        same.iter().for_each(|&i| ranks[i] = rank);
        from += same.len();
    }
    ranks
}

fn alike(x: &[f64], y: &[f64]) -> f64 {
    let (x, y) = (ranks(x), ranks(y));
    let mean = (x.len() - 1) as f64 / 2.0;
    let with = |a: &[f64], b: &[f64]| a.iter().zip(b).map(|(a, b)| (a - mean) * (b - mean)).sum::<f64>();
    with(&x, &y) / (with(&x, &x) * with(&y, &y)).sqrt()
}

/// The share of the top twentieth of `real` that lies in the top twentieth of `estimate`.
fn found(real: &[f64], estimate: &[f64]) -> f64 {
    let (real, estimate) = (ranks(real), ranks(estimate));
    let mark = 0.95 * (real.len() - 1) as f64;
    let top = real.iter().zip(&estimate).filter(|(r, _)| **r >= mark);
    let both = top.clone().filter(|(_, e)| **e >= mark).count();
    both as f64 / top.count() as f64
}

pub fn forced_sales(source: &Arc<dyn Source>) -> Result<Vec<Sheet>, String> {
    let world = World::load(&**source)?;
    let table = &world.table;
    let get = |name: &str| table.compute(name).expect("a fact of the table");
    let (forced, contracts, sided) = (
        get("forced-sales-1h"),
        get("open-interest-change-1h"),
        get("one-sided-1h"),
    );
    // Year, day, real, fewer contracts, one-sided selling.
    let mut hours: Vec<(i32, i64, [f64; 3])> = Vec::new();
    for coin in 0..table.coins.len() {
        for (hour, &t) in table.hours.iter().enumerate() {
            let i = table.at(coin, hour);
            let x = [f64::from(forced[i]), -f64::from(contracts[i]), -f64::from(sided[i])];
            if x.iter().all(|x| x.is_finite()) && table.busy(coin, hour) {
                let start = Day::at(t - HOUR);
                hours.push((start.year(), start.start(), x));
            }
        }
    }
    let mut sheet = Sheet::new(
        "Forced sales and their estimate",
        &[
            "hours",
            "days",
            "alike: contracts",
            "alike: selling",
            "alike: both",
            "found",
        ],
    );
    let mut row = |name: String, only: &dyn Fn(i32) -> bool| {
        let chosen: Vec<&(i32, i64, [f64; 3])> = hours.iter().filter(|h| only(h.0)).collect();
        if chosen.len() < 100 {
            return;
        }
        let mut days: Vec<i64> = chosen.iter().map(|h| h.1).collect();
        days.sort_unstable();
        days.dedup();
        let column = |f: &dyn Fn(&[f64; 3]) -> f64| -> Vec<f64> { chosen.iter().map(|h| f(&h.2)).collect() };
        let real = column(&|x| x[0]);
        let both = column(&|x| x[1].max(0.0) * x[2].max(0.0));
        sheet.push(
            name,
            vec![
                chosen.len() as f64,
                days.len() as f64,
                alike(&real, &column(&|x| x[1])),
                alike(&real, &column(&|x| x[2])),
                alike(&real, &both),
                found(&real, &both),
            ],
        );
    };
    for year in 2020..=2023 {
        row(year.to_string(), &|y| y == year);
    }
    row("all".into(), &|_| true);
    Ok(vec![sheet])
}

pub const LIQUIDATIONS: &str = "E05 asks about hours in which many coins fall together. Here the hour is told by what really happened: at least five coins with a wave of \
     forced sales, as in C15. Only free first days of the months, so there are few. Below it E05's own condition on the same days. The bet is \
     that the rest comes back within 4 hours; equal falls are those of other hours, one serving at most 5 moments, however long ago.";

pub fn liquidations(source: &Arc<dyn Source>) -> Result<Vec<Sheet>, String> {
    let large = Large {
        facts: &["forced-sales-1h"],
        condition: Some(|_, x| x[0] >= 5.0),
        forced: Some(Forced::Coins),
        ..HOURLY_FALL
    };
    let asked = of_the_rest("E05-liquidations", Rule::Large(large), 4 * HOUR, BACK);
    let limit = Limit {
        near: Asked::of("E05").limit().near,
        ..LIMIT_FREE_DAYS
    };
    let real = Events::with(asked, source.clone(), limit, Trick::default());
    let mut sheet = Sheet::new("Falls in hours of many forced sales", &NUMBERS);
    sheet.push("five coins with a wave of forced sales", numbers(&real.judged(None)?.0));
    let mut falls = of(Asked::of("E05"), source)?;
    falls.retain(|j| Day::at(j.point.t).parts().2 == 1);
    sheet.push("five coins that fall together, the same days", numbers(&falls));
    Ok(vec![sheet])
}

pub const HEDGED: &str = "What is left of E01 to E05 when the hedge is really traded: the coin, and contracts on Bitcoin and Ether against it by the shares of the \
     decision, all with market orders. Paid funding is that of all three. \"Net\" is the hedged gain without funding and costs. The shares at the \
     end say how strongly the result still goes with Bitcoin's and Ether's moves of the same hours: 0 is a perfect hedge.";

/// How strongly `y` goes with two others at once, by least squares with an intercept. Not from a handful of events.
fn shares(y: &[f64], a: &[f64], b: &[f64]) -> (f64, f64) {
    if y.len() < 20 {
        return (f64::NAN, f64::NAN);
    }
    let mean = |x: &[f64]| x.iter().sum::<f64>() / x.len() as f64;
    let with = |x: &[f64], z: &[f64]| {
        let (mx, mz) = (mean(x), mean(z));
        x.iter().zip(z).map(|(x, z)| (x - mx) * (z - mz)).sum::<f64>()
    };
    let (aa, bb, ab, ay, by) = (with(a, a), with(b, b), with(a, b), with(a, y), with(b, y));
    let all = aa * bb - ab * ab;
    ((bb * ay - ab * by) / all, (aa * by - ab * ay) / all)
}

pub fn hedged(source: &Arc<dyn Source>) -> Result<Vec<Sheet>, String> {
    let inputs = source.inputs()?;
    let bills: HashMap<String, Vec<(i64, f64)>> = (inputs.coins.into_iter())
        .map(|c| (c.name, c.funding.iter().map(|s| (s.t, s.rate.into())).collect()))
        .collect();
    let mut sheet = Sheet::new(
        "The hedge really traded, bp of the coin's position",
        &[
            "events",
            "days",
            "coin alone",
            "hedged",
            "funding paid",
            "costs",
            "net",
            "± of net",
            "Bitcoin's share before",
            "after",
            "Ether's share before",
            "after it",
        ],
    );
    for id in ["E01", "E02", "E03", "E04", "E05"] {
        let study = Events::new(Asked::of(id), source.clone());
        let judged = study.judged(None)?.0;
        let all = study.loaded()?;
        let rows: HashMap<(i64, u32), usize> = (all.rows.iter().enumerate()).map(|(i, r)| ((r.t, r.key), i)).collect();
        // Moment, coin alone, hedged, funding, costs, Bitcoin, Ether.
        let mut trades: Vec<(i64, [f64; 6])> = Vec::new();
        for j in &judged {
            let row = &all.rows[rows[&(j.point.t, j.point.key)]];
            let after = row.after.expect("it was judged");
            let (bitcoin, ether) = study.shares(all, row, Eye(None)).expect("it was judged");
            let coin = &all.coins[row.key as usize];
            let span = (after.entered, after.entered + study.asked.span);
            let bill = |name: &str| bills.get(name).map_or(0.0, |b| 1e4 * paid(b, true, span.0, span.1));
            let funding = j.position() * (bill(contract(coin)) - bitcoin * bill(BITCOIN) - ether * bill(ETHER));
            let numbers = [
                j.position() * f64::from(after.coin.x),
                j.own,
                funding,
                j.cost,
                after.bitcoin.x.into(),
                after.ether.x.into(),
            ];
            trades.push((row.t, numbers));
        }
        let column = |k: usize| -> Vec<f64> { trades.iter().map(|t| t.1[k]).collect() };
        let mean = |k: usize| sum(trades.iter().map(|t| (t.0, t.1[k]))).mean;
        let net = sum(trades.iter().map(|t| (t.0, t.1[1] - t.1[2] - t.1[3])));
        let (before, left) = (
            shares(&column(0), &column(4), &column(5)),
            shares(&column(1), &column(4), &column(5)),
        );
        let numbers = vec![
            net.events,
            net.days,
            mean(0),
            mean(1),
            mean(2),
            mean(3),
            net.mean,
            net.error,
            before.0,
            left.0,
            before.1,
            left.1,
        ];
        sheet.push(id, numbers);
    }
    Ok(vec![sheet])
}
