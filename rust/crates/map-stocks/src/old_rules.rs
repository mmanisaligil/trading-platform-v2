//! Study 0, the stock half: what E1, E2 and E3 earned before any costs, how much of it is the entry and how much the exit, and how
//! that compares with random entries. Known rules on known years: it changes no verdict and no rule.

use std::collections::BTreeMap;

use stocks_live::{sizing::Side, strategies::Signal};

use crate::{
    errors::{Mean, mean},
    page::{Page, with_error},
    random::{Against, MEASURES, Matched, Measures, Shape, against, repeats},
    trade::{NOTHING, Paid, REGISTERED, SLIPPAGE, Trade, resolve},
    world::{RULES, World, trades},
};

/// The seed of the registered test.
const SEED: u32 = 20_261_228;
const STREAMS: u32 = 20;
const EACH: usize = 500;

/// A trade of the published test.
pub struct Done {
    pub ticker: &'static str,
    pub session: usize,
    pub signal: Signal,
    /// The stop distance in average ranges.
    pub ranges: f64,
    pub gross: Trade,
    pub net: Trade,
    /// Without costs, against random entries.
    matched: Matched,
    /// The registered comparison, with costs.
    matched_net: Matched,
}

/// Every trade of the three rules from 2016 to 2024, ticker after ticker in the order of the research list.
pub fn all_trades(world: &World) -> Result<[Vec<Done>; 3], String> {
    let market = world.sip("SPY")?;
    let found = world.each(|ticker| {
        let days = world.sip(ticker)?;
        Ok(RULES.map(|rule| {
            let mut done = Vec::new();
            for (session, day) in days.iter().enumerate().filter(|_| trades(&rule, ticker)) {
                let Some(day) = day else { continue };
                let signal = rule.find(day, SLIPPAGE, market[session].as_ref());
                let Some(signal) = signal.filter(|s| s.vetoes.is_empty()) else {
                    continue;
                };
                let both = resolve(day, &signal, NOTHING).zip(resolve(day, &signal, REGISTERED));
                let Some((gross, net)) = both else { continue };
                let ranges = (signal.close - signal.stop).abs() / day.atr;
                let shape = Shape {
                    slot: signal.slot,
                    side: signal.dir,
                    ranges,
                };
                let near = |trade: &Trade, paid: Paid| {
                    Matched::new(session, measures(trade), &shape, &days, |day, signal| {
                        resolve(day, signal, paid).map(|t| measures(&t))
                    })
                };
                done.push(Done {
                    ticker,
                    session,
                    ranges,
                    matched: near(&gross, NOTHING),
                    matched_net: near(&net, REGISTERED),
                    signal,
                    gross,
                    net,
                });
            }
            done
        }))
    })?;
    let mut all = [const { Vec::new() }; 3];
    for ticker in found {
        for (all, done) in all.iter_mut().zip(ticker) {
            all.extend(done);
        }
    }
    Ok(all)
}

/// The whole trade, the same entry held until the last bar, what stop and targets change, and the whole trade in planned risks.
fn measures(trade: &Trade) -> Measures {
    [trade.ret, trade.held, trade.ret - trade.held, trade.r()]
}
const NAMES: [&str; MEASURES] = [
    "Whole trade, bp",
    "Held to the close, bp",
    "What stop and targets change, bp",
    "Whole trade, R",
];
const SCALE: Measures = [1e4, 1e4, 1e4, 1.0];

/// The figures of the registered test and of the failure analysis, or the same figures computed here.
#[derive(Clone, Copy, Debug)]
pub struct Figures {
    pub trades: usize,
    pub days: usize,
    pub net_r: f64,
    pub gross_r: f64,
    pub gross_bp: f64,
    pub costs_bp: f64,
    pub random_r: f64,
    pub p: f64,
}

pub const PUBLISHED: [Figures; 3] = [
    Figures {
        trades: 7758,
        days: 2022,
        net_r: -0.0725,
        gross_r: 0.0154,
        gross_bp: 5.70,
        costs_bp: 15.90,
        random_r: -0.0864,
        p: 0.0818,
    },
    Figures {
        trades: 3626,
        days: 1624,
        net_r: -0.1238,
        gross_r: 0.0033,
        gross_bp: 0.17,
        costs_bp: 14.61,
        random_r: -0.1264,
        p: 0.4391,
    },
    Figures {
        trades: 1896,
        days: 1072,
        net_r: -0.0241,
        gross_r: 0.0752,
        gross_bp: 11.37,
        costs_bp: 15.20,
        random_r: -0.0987,
        p: 0.0040,
    },
];

/// The published figures again, with the 500 random repeats of the registered test.
pub fn figures(world: &World, done: &[Done]) -> Figures {
    let trades: Vec<Matched> = done.iter().map(|d| d.matched_net.clone()).collect();
    let test: Against = against(&trades, &world.on_threads(|| repeats(&trades, SEED, 1, 500)))[3];
    let average = |f: fn(&Done) -> f64| mean(done.iter().map(|d| (d.session as i64, f(d))));
    let gross = average(|d| d.gross.ret);
    Figures {
        trades: done.len(),
        days: gross.groups,
        net_r: test.real,
        gross_r: average(|d| d.gross.r()).mean,
        gross_bp: gross.mean * 1e4,
        costs_bp: average(paid).mean,
        random_r: test.random,
        p: test.p,
    }
}

/// What a trade paid in the registered test, in bp.
fn paid(done: &Done) -> f64 {
    (done.gross.ret - done.net.ret) * 1e4
}

type Grouping<'a> = &'a dyn Fn(usize) -> i64;

/// The average of one measure over some trades.
fn earned(done: &[&Done], measure: usize, group: Grouping) -> Mean {
    mean(
        done.iter()
            .map(|d| (group(d.session), d.matched.real[measure] * SCALE[measure])),
    )
}

/// How much more than the same trade on the sessions around it.
fn beyond(done: &[&Done], measure: usize, group: Grouping) -> Mean {
    let more = |d: &&Done| (d.matched.real[measure] - d.matched.usual()[measure]) * SCALE[measure];
    let placed = done.iter().filter(|d| d.matched.alternatives() > 0);
    mean(placed.map(|d| (group(d.session), more(d))))
}

/// What the same trades give on the sessions around them, on average.
fn usual(done: &[&Done], measure: usize) -> f64 {
    let placed = done.iter().filter(|d| d.matched.alternatives() > 0);
    mean(placed.map(|d| (0, d.matched.usual()[measure] * SCALE[measure]))).mean
}

/// The tables of the page.
pub fn report(world: &World) -> Result<String, String> {
    let all = all_trades(world)?;
    let all: [&[Done]; 3] = std::array::from_fn(|i| &all[i][..]);
    let mut page = Page::default();
    again(world, all, &mut page);
    parts(world, all, &mut page);
    years(world, all, &mut page);
    sides(all, &mut page);
    break_even(world, all, &mut page);
    Ok(page.done())
}

const BY_DAY: Grouping = &|session| session as i64;

fn again(world: &World, all: [&[Done]; 3], page: &mut Page) {
    page.text("### The published figures again");
    page.table(
        "|Trades|Days|Net R|Gross R|Gross, bp|Costs, bp|Random net R|p against random",
        1,
    );
    for ((rule, done), published) in RULES.iter().zip(all).zip(PUBLISHED) {
        for (name, f) in [("published", published), ("here", figures(world, done))] {
            page.row(&[
                format!("{:?} {name}", rule.code),
                f.trades.to_string(),
                f.days.to_string(),
                format!("{:+.4}", f.net_r),
                format!("{:+.4}", f.gross_r),
                format!("{:+.2}", f.gross_bp),
                format!("{:.2}", f.costs_bp),
                format!("{:+.4}", f.random_r),
                format!("{:.4}", f.p),
            ]);
        }
    }
    page.end();
}

fn parts(world: &World, all: [&[Done]; 3], page: &mut Page) {
    let by_month = |session: usize| world.month(session);
    page.text("### Entry and exit against random entries, without costs");
    page.table(
        "||Rule, ± by day|Random entries|Rule minus random, ± by day|Error by month|Scatter of the random repeats|Random repeats at least as good",
        2,
    );
    for (rule, done) in RULES.iter().zip(all) {
        let trades: Vec<Matched> = done.iter().map(|d| d.matched.clone()).collect();
        let result = against(&trades, &world.on_threads(|| repeats(&trades, SEED, STREAMS, EACH)));
        let done: Vec<&Done> = done.iter().collect();
        for m in 0..MEASURES {
            let digits = if m == 3 { 3 } else { 1 };
            let more = beyond(&done, m, BY_DAY);
            page.row(&[
                format!("{:?}", rule.code),
                NAMES[m].into(),
                with_error(earned(&done, m, BY_DAY), digits),
                format!("{:+.digits$}", usual(&done, m)),
                with_error(more, digits),
                format!("{:.digits$}", beyond(&done, m, &by_month).error),
                format!("{:.digits$}", result[m].scatter * SCALE[m]),
                format!("{:.4}", result[m].p),
            ]);
        }
    }
    page.end();
    page.text(&format!(
        "{} random repeats. Their scatter is one standard deviation of their averages.",
        STREAMS as usize * EACH
    ));
}

fn years(world: &World, all: [&[Done]; 3], page: &mut Page) {
    page.text("### Year by year, whole trade, bp before costs");
    page.table(
        "Year|E1 trades|E1|E1 minus random|E2 trades|E2|E2 minus random|E3 trades|E3|E3 minus random",
        1,
    );
    for year in 2016..=2024 {
        let mut cells = vec![year.to_string()];
        for done in all {
            let some: Vec<&Done> = done.iter().filter(|d| world.year(d.session) == year).collect();
            cells.push(some.len().to_string());
            cells.push(with_error(earned(&some, 0, BY_DAY), 1));
            cells.push(with_error(beyond(&some, 0, BY_DAY), 1));
        }
        page.row(&cells);
    }
    page.end();
}

fn sides(all: [&[Done]; 3], page: &mut Page) {
    page.text("### Long and short, bp before costs");
    page.table(
        "|Side|Trades|Whole trade|Minus random|Held to the close|Minus random",
        2,
    );
    for (rule, done) in RULES.iter().zip(all) {
        for (name, side) in [("long", Side::Long), ("short", Side::Short)] {
            let some: Vec<&Done> = done.iter().filter(|d| d.signal.dir == side).collect();
            page.row(&[
                format!("{:?}", rule.code),
                name.into(),
                some.len().to_string(),
                with_error(earned(&some, 0, BY_DAY), 1),
                with_error(beyond(&some, 0, BY_DAY), 1),
                with_error(earned(&some, 1, BY_DAY), 1),
                with_error(beyond(&some, 1, BY_DAY), 1),
            ]);
        }
    }
    page.end();
}

fn break_even(world: &World, all: [&[Done]; 3], page: &mut Page) {
    let by_month = |session: usize| world.month(session);
    page.text("### The cost at which nothing is left");
    page.table(
        "|Breaks even at, bp a round trip|95% range by day|95% range by month|Without its best day|Paid in the test|Years with a net gain",
        1,
    );
    let range = |m: Mean| format!("{:+.1} to {:+.1}", m.mean - 1.96 * m.error, m.mean + 1.96 * m.error);
    for (rule, done) in RULES.iter().zip(all) {
        let refs: Vec<&Done> = done.iter().collect();
        let day = earned(&refs, 0, BY_DAY);
        let net = |year| -> f64 {
            let some = done.iter().filter(|d| world.year(d.session) == year);
            some.map(|d| d.net.ret).sum()
        };
        page.row(&[
            format!("{:?}", rule.code),
            format!("{:.1}", day.mean),
            range(day),
            range(earned(&refs, 0, &by_month)),
            format!("{:.1}", without_best_day(&refs)),
            format!("{:.1}", mean(done.iter().map(|d| (0, paid(d)))).mean),
            format!("{} of 9", (2016..=2024).filter(|y| net(*y) > 0.0).count()),
        ]);
    }
    page.end();
}

/// The average return in bp without the day that adds the most.
fn without_best_day(done: &[&Done]) -> f64 {
    let mut days: BTreeMap<usize, f64> = BTreeMap::new();
    for d in done {
        *days.entry(d.session).or_default() += d.gross.ret;
    }
    let best = days.into_iter().max_by(|a, b| a.1.total_cmp(&b.1)).map(|d| d.0);
    let rest = done.iter().filter(|d| Some(d.session) != best);
    mean(rest.map(|d| (0, d.gross.ret * 1e4))).mean
}

/// Every trade as a line of text, to compare with the export of the JavaScript test. The last two are the averages of the same
/// trade on the sessions around it, whole and held to the close.
pub fn list(world: &World) -> Result<String, String> {
    const TITLES: &str =
        "rule,ticker,date,session,slot,side,relVol,riskAtr,net,risk,gross,held,entry,exit,why,usualGross,usualHeld";
    let mut lines = format!("{TITLES}\n");
    for (rule, done) in RULES.iter().zip(all_trades(world)?) {
        for d in done {
            let (s, g, usual) = (&d.signal, d.gross, d.matched.usual());
            let cells = [
                format!("{:?}", rule.code),
                d.ticker.to_owned(),
                world.sessions[d.session].date.clone(),
                d.session.to_string(),
                s.slot.to_string(),
                if s.dir.is_long() { "LONG" } else { "SHORT" }.to_owned(),
                s.rel_vol.to_string(),
                d.ranges.to_string(),
                d.net.ret.to_string(),
                g.risk.to_string(),
                g.ret.to_string(),
                g.held.to_string(),
                g.entry.to_string(),
                g.exit.to_string(),
                format!("{:?}", g.why),
                usual[0].to_string(),
                usual[1].to_string(),
            ];
            lines.push_str(&cells.join(","));
            lines.push('\n');
        }
    }
    Ok(lines)
}
