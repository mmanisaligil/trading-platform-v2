//! G: who must trade. Three old rules of the lab, rebuilt from the raw prices with outcomes and costs of the map.

use std::{
    collections::{BTreeMap, BTreeSet},
    sync::Arc,
};

use costs::{Account, Order, Venue};
use facts::inputs::{Gap, Hourly};
use lab_core::day::{DAY, Day, HOUR};
use outcomes::{Bars, Order as Waiting, Plan, Side, funding::paid, resting};

use super::{
    super::market::{Source, World, bars, contract, held},
    Sheet, sum,
};

fn cost(venue: Venue, coin: &str, dollars: f64, t: i64, entry: Order) -> f64 {
    let dollars = Some(dollars).filter(|x| x.is_finite());
    let cost = Account::OURS.round_trip(venue, coin, dollars, t, entry, Order::Market);
    cost.total()
}

pub const WAVES: &str = "T29's rule. Every hour a buy order waits 10% below the last price, on each of the 50 busiest coins that are at least 30 days old and \
     trade $20 million a day. It is filled when the price goes 0.1% beyond it, and what was bought is sold at the first price of the fifth \
     hour after the hour of the fill began. A coin that is held gets no order. **A wave** is an hour in which five coins or more are filled. \
     Rebound: from the order's price to the sale. Funding: what the holder paid. Net: without funding and costs (a resting order in, a \
     market order out). Unlike the lab, a young or quiet coin among the 50 isn't replaced by the next one.";

struct Fill {
    t: i64,
    rebound: f64,
    funding: f64,
    cost: f64,
}

/// `2021 Q3`
fn quarter(t: i64) -> String {
    let (year, month, _) = Day::at(t).parts();
    format!("{year} Q{}", (month + 2) / 3)
}

fn fills(world: &World) -> Vec<Fill> {
    let table = &world.table;
    let get = |name: &str| table.compute(name).expect("a fact of the table");
    let (age, dollars) = (get("age-days"), get("dollars-30d"));
    let mut fills = Vec::new();
    for (coin, name) in table.coins.iter().enumerate() {
        let bars = world.bars(coin);
        let raw = world.inputs().coins.iter().find(|c| c.name == contract(name));
        let settled: Vec<(i64, f64)> =
            raw.map_or(Vec::new(), |c| c.funding.iter().map(|s| (s.t, s.rate.into())).collect());
        let (mut free, mut listed) = (i64::MIN, None);
        for (hour, &t) in table.hours.iter().enumerate() {
            let i = table.at(coin, hour);
            if t % DAY == 0 {
                let usual = 10_f64.powf(dollars[i].into());
                listed = (table.busy(coin, hour) && age[i] >= 30.0 && usual >= 2e7).then_some(usual);
            }
            let Some(usual) = listed.filter(|_| t >= free) else {
                continue;
            };
            // The hour before must have traded: its close is the price that the order hangs on.
            let before = bars.rows().partition_point(|b| b.t < t);
            let Some(last) = before
                .checked_sub(1)
                .map(|k| bars.rows()[k])
                .filter(|b| b.t == t - HOUR)
            else {
                continue;
            };
            let order = Waiting {
                price: last.c * 0.9,
                wait_ms: HOUR,
                past_bp: 10.0,
            };
            // The span begins at the end of the hour of the fill.
            let Ok(done) = resting(&bars, t, &order, &Plan::hold(Side::Long, 4 * HOUR)) else {
                continue;
            };
            let Some(after) = done.after else { continue };
            free = done.free_at;
            fills.push(Fill {
                t,
                rebound: after.ret.into(),
                funding: 1e4 * paid(&settled, true, t, done.free_at),
                cost: cost(Venue::BinanceFutures, name, usual, t, Order::Resting),
            });
        }
    }
    fills
}

pub fn waves(source: &Arc<dyn Source>) -> Result<Vec<Sheet>, String> {
    let fills = fills(&World::load(&**source)?);
    let mut at: BTreeMap<i64, usize> = BTreeMap::new();
    fills.iter().for_each(|f| *at.entry(f.t).or_default() += 1);
    let mut sheet = Sheet::new(
        "T29 by quarter",
        &[
            "waves",
            "fills in waves",
            "rebound",
            "±",
            "other fills",
            "their rebound",
            "± of that",
            "funding paid",
            "costs",
            "net of all",
        ],
    );
    let mut row = |name: String, only: &dyn Fn(i64) -> bool| {
        let chosen: Vec<&Fill> = fills.iter().filter(|f| only(f.t)).collect();
        let of = |wave: bool| {
            sum(chosen
                .iter()
                .filter(|f| (at[&f.t] >= 5) == wave)
                .map(|f| (f.t, f.rebound)))
        };
        let mean = |x: fn(&Fill) -> f64| sum(chosen.iter().map(|f| (f.t, x(f)))).mean;
        let waves = at.iter().filter(|&(&t, &n)| n >= 5 && only(t)).count();
        let (together, alone) = (of(true), of(false));
        sheet.push(
            name,
            vec![
                waves as f64,
                together.events,
                together.mean,
                together.error,
                alone.events,
                alone.mean,
                alone.error,
                mean(|f| f.funding),
                mean(|f| f.cost),
                mean(|f| f.rebound - f.funding - f.cost),
            ],
        );
    };
    let quarters: BTreeSet<String> = fills.iter().map(|f| quarter(f.t)).collect();
    for name in quarters {
        row(name.clone(), &|t| quarter(t) == name);
    }
    row("all".into(), &|_| true);
    Ok(vec![sheet])
}

pub const GAPS: &str = "T33's moments: a contract so far below its coin that shorts must pay longs 0.5% or more at the next settlement. The payment is estimated as \
     Binance does it, from the hourly closes of the premium since the last one, later ones counting more; cycles of 2, 4 and 8 hours, \
     $10 million traded in 24 hours, a day of age. **An hour before the payment** the contract is bought and left at the settlement. \
     The same is shown for hours with the same gap and no payment at their end. Hourly prices, 2020 to 2023: the lab entered in the second \
     minute and left in the last but one. **Two legs** also sell the coin itself, borrowed. What the loan costs isn't known: \
     \"left for the loan\" says what it may cost at most.";

struct Moment {
    t: i64,
    coin: usize,
    estimate: f64,
    /// The payment comes at the end of this hour.
    due: bool,
    contract: f64,
    spot: Option<f64>,
    /// Both legs for two hours, with what the settlement in between paid.
    through: Option<f64>,
    costs: f64,
}

/// The next payment as it is estimated at `t`, in bp: negative when shorts pay. And the hours until it is due.
fn estimate(settled: &[(i64, f64)], premium: &[Gap], t: i64) -> Option<(f64, i64)> {
    let hour = |t: i64| (t + HOUR / 2).div_euclid(HOUR);
    let now = t / HOUR;
    // One at this very moment isn't known yet.
    let known = settled.partition_point(|s| hour(s.0) < now);
    let (last, before) = (
        hour(settled[..known].last()?.0),
        hour(settled.get(known.checked_sub(2)?)?.0),
    );
    let cycle = last - before;
    if ![2, 4, 8].contains(&cycle) || last + cycle <= now {
        return None;
    }
    let from = premium.partition_point(|g| i64::from(g.hour) < last);
    let (mut all, mut weights) = (0.0, 0.0);
    for g in premium[from..].iter().take_while(|g| i64::from(g.hour) < now) {
        let weight = (i64::from(g.hour) - last + 1) as f64;
        all += weight * f64::from(g.c);
        weights += weight;
    }
    (weights > 0.0).then(|| (1e4 * all / weights, last + cycle - now))
}

fn moments(source: &dyn Source) -> Result<(Vec<Moment>, Vec<String>), String> {
    let inputs = source.inputs()?;
    let kept: Vec<(String, Vec<Hourly>, Vec<Gap>)> = (inputs.coins.iter())
        .map(|c| (c.name.clone(), c.spot.clone(), c.premium.clone()))
        .collect();
    let until = inputs.to;
    let world = World::new(inputs);
    let ages = world.table.compute("age-days").expect("a fact of the table");
    let mut found = Vec::new();
    for (coin, name) in world.table.coins.iter().enumerate() {
        let Some(k) = kept.iter().position(|c| c.0 == contract(name)) else {
            continue;
        };
        let raw = &world.inputs().coins[k];
        let settled: Vec<(i64, f64)> = raw.funding.iter().map(|s| (s.t, s.rate.into())).collect();
        let (own, spot) = (world.bars(coin), bars(&kept[k].1, 0..i64::MAX, until));
        for (hour, &t) in world.table.hours.iter().enumerate() {
            let old = ages[world.table.at(coin, hour)] >= 1.0;
            let Some((bp, hours)) = (old.then(|| estimate(&settled, &kept[k].2, t)).flatten()).filter(|e| e.0 <= -50.0)
            else {
                continue;
            };
            let day = raw.futures.partition_point(|b| i64::from(b.hour) < t / HOUR - 24);
            let day = raw.futures[day..].iter().take_while(|b| i64::from(b.hour) < t / HOUR);
            let dollars: f64 = day.map(|b| f64::from(b.dollars)).sum();
            if dollars < 1e7 {
                continue;
            }
            let ret = |bars: &Bars, span: i64| Some(f64::from(held(bars, t, span)?.1.x));
            let Some(bought) = ret(&own, HOUR) else { continue };
            let through =
                || Some(ret(&own, 2 * HOUR)? - ret(&spot, 2 * HOUR)? - 1e4 * paid(&settled, true, t, t + 2 * HOUR));
            found.push(Moment {
                t,
                coin,
                estimate: bp,
                due: hours == 1,
                contract: bought,
                spot: ret(&spot, HOUR),
                through: through(),
                costs: cost(Venue::BinanceFutures, name, dollars, t, Order::Market)
                    + cost(Venue::BinanceSpot, name, dollars, t, Order::Market),
            });
        }
    }
    Ok((found, world.table.coins.clone()))
}

fn differ<T: Ord>(all: impl Iterator<Item = T>) -> f64 {
    all.collect::<BTreeSet<T>>().len() as f64
}

/// The average of the worst tenth, at least one.
fn worst(mut x: Vec<f64>) -> f64 {
    x.sort_by(f64::total_cmp);
    let n = (x.len() / 10).max(1).min(x.len());
    x[..n].iter().sum::<f64>() / n as f64
}

pub fn gaps(source: &Arc<dyn Source>) -> Result<Vec<Sheet>, String> {
    let (all, coins) = moments(&**source)?;
    let mut who = Sheet::new(
        "Who they are: hours before a large payment",
        &[
            "events",
            "coins",
            "days",
            "share of the three most frequent coins, %",
            "estimated payment",
        ],
    );
    let due: Vec<&Moment> = all.iter().filter(|m| m.due).collect();
    let mut years: Vec<(String, Vec<&Moment>)> = (2020..=2023)
        .map(|year| {
            (
                year.to_string(),
                due.iter().filter(|m| Day::at(m.t).year() == year).copied().collect(),
            )
        })
        .collect();
    years.push(("all".into(), due.clone()));
    let often = |of: &[&Moment]| -> Vec<(usize, usize)> {
        let mut n: BTreeMap<usize, usize> = BTreeMap::new();
        of.iter().for_each(|m| *n.entry(m.coin).or_default() += 1);
        let mut n: Vec<(usize, usize)> = n.into_iter().map(|(coin, n)| (n, coin)).collect();
        n.sort_by(|a, b| b.cmp(a));
        n
    };
    for (name, of) in &years {
        let most: usize = often(of).iter().take(3).map(|x| x.0).sum();
        let numbers = vec![
            of.len() as f64,
            differ(of.iter().map(|m| m.coin)),
            differ(of.iter().map(|m| Day::at(m.t))),
            100.0 * most as f64 / of.len() as f64,
            sum(of.iter().map(|m| (m.t, m.estimate))).mean,
        ];
        who.push(name.clone(), numbers);
    }
    let mut names = Sheet::new("The most frequent coins", &["events"]);
    for (n, coin) in often(&due).into_iter().take(10) {
        names.push(coins[coin].clone(), vec![n as f64]);
    }

    let mut same = Sheet::new(
        "The next hour with a payment at its end and without, by the size of the gap",
        &["events", "days", "contract", "±", "gap closed", "± of that"],
    );
    let sizes = [
        ("0.5 to 1%", 50.0, 100.0),
        ("1 to 2%", 100.0, 200.0),
        ("2% and more", 200.0, f64::INFINITY),
    ];
    for (size, from, to) in sizes {
        for (kind, due) in [("payment", true), ("none", false)] {
            let of = || {
                all.iter()
                    .filter(move |m| m.due == due && (from..to).contains(&-m.estimate))
            };
            let bought = sum(of().map(|m| (m.t, m.contract)));
            let closed = sum(of().filter_map(|m| Some((m.t, m.contract - m.spot?))));
            let numbers = vec![
                bought.events,
                bought.days,
                bought.mean,
                bought.error,
                closed.mean,
                closed.error,
            ];
            same.push(format!("{size}, {kind}"), numbers);
        }
    }

    let mut legs = Sheet::new(
        "Two legs before a payment",
        &[
            "events",
            "both legs",
            "±",
            "an hour longer, payment kept",
            "± of that",
            "four fees and spreads",
            "left for the loan, best way",
            "only the contract filled: worst tenth",
            "only the coin sold: average",
            "its worst tenth",
        ],
    );
    let two: Vec<(&Moment, f64, f64)> = due.iter().filter_map(|m| Some((*m, m.spot?, m.through?))).collect();
    if !two.is_empty() {
        let hour = sum(two.iter().map(|(m, spot, _)| (m.t, m.contract - spot)));
        let through = sum(two.iter().map(|(m, _, through)| (m.t, *through)));
        let costs = sum(two.iter().map(|(m, ..)| (m.t, m.costs))).mean;
        let sold = sum(two.iter().map(|(m, spot, _)| (m.t, -spot)));
        let numbers = vec![
            hour.events,
            hour.mean,
            hour.error,
            through.mean,
            through.error,
            costs,
            hour.mean.max(through.mean) - costs,
            worst(two.iter().map(|x| x.0.contract).collect()),
            sold.mean,
            worst(two.iter().map(|x| -x.1).collect()),
        ];
        legs.push("contract bought, coin sold", numbers);
    }
    Ok(vec![who, names, same, legs])
}

pub const FADING: &str = "T19 and T20: an hour with a large move leaves the 24-hour change that every exchange ranks by. The bet goes against that move for one hour. \
     The hour must have been the largest in its direction since, the coin 30 days old. T19: moves of 10% and $240 million in the last 24 \
     hours. T20: from 5% and $24 million; its learned choice among them isn't rebuilt. By half-years, entered when the large hour is 22 to 26 \
     hours old: the rule's own is 24, and the reason says that the others show nothing. Before costs.";

const AGES: [i64; 5] = [22, 23, 24, 25, 26];

/// Moments at which a coin's large hour began `age` hours ago, with the gain of the next hour against it and what it costs.
fn leaving(world: &World, size: f64, volume: f64) -> Vec<(i64, i64, f64, f64)> {
    let mut found = Vec::new();
    for (coin, name) in world.table.coins.iter().enumerate() {
        let bars = world.bars(coin);
        let Some(raw) = world.inputs().coins.iter().find(|c| c.name == contract(name)) else {
            continue;
        };
        let rows = bars.rows();
        let dollars: BTreeMap<i64, f64> = raw
            .futures
            .iter()
            .map(|b| (i64::from(b.hour) * HOUR, b.dollars.into()))
            .collect();
        // The change over each hour that followed another one.
        let change = |i: usize| (i > 0 && rows[i - 1].t == rows[i].t - HOUR).then(|| rows[i].c / rows[i - 1].c - 1.0);
        for (i, bar) in rows.iter().enumerate() {
            let Some(large) = change(i).filter(|x| x.abs() >= size) else {
                continue;
            };
            for age in AGES {
                let t = bar.t + age * HOUR;
                if t < world.first(coin) * HOUR + 30 * DAY {
                    continue;
                }
                let since = (i + 1..rows.len()).take_while(|&k| rows[k].t < t).filter_map(change);
                let traded: f64 = dollars.range(t - DAY..t).map(|d| d.1).sum();
                if traded < volume || since.fold(0.0, |most: f64, x| most.max(x * large.signum())) >= large.abs() {
                    continue;
                }
                if let Some((_, after, _)) = held(&bars, t, HOUR) {
                    let gain = -large.signum() * f64::from(after.x);
                    found.push((
                        t,
                        age,
                        gain,
                        cost(Venue::BinanceFutures, name, traded, t, Order::Market),
                    ));
                }
            }
        }
    }
    found
}

pub fn fading(source: &Arc<dyn Source>) -> Result<Vec<Sheet>, String> {
    let world = World::load(&**source)?;
    let half = |t: i64| {
        let (year, month, _) = Day::at(t).parts();
        format!("{year} {}", if month <= 6 { "first half" } else { "second half" })
    };
    let one = |(title, size, volume): (&str, f64, f64)| {
        let all = leaving(&world, size, volume);
        let mut sheet = Sheet::new(
            title,
            &[
                "events",
                "days",
                "22 h",
                "23 h",
                "24 h",
                "± of 24 h",
                "25 h",
                "26 h",
                "costs",
            ],
        );
        let mut names: Vec<String> = all
            .iter()
            .map(|x| half(x.0))
            .collect::<BTreeSet<_>>()
            .into_iter()
            .collect();
        names.push("all".into());
        for name in names {
            let of = |age: i64| {
                sum(all
                    .iter()
                    .filter(|x| x.1 == age && (name == "all" || half(x.0) == name))
                    .map(|x| (x.0, x.2)))
            };
            let costs = sum(all
                .iter()
                .filter(|x| x.1 == 24 && (name == "all" || half(x.0) == name))
                .map(|x| (x.0, x.3)));
            let own = of(24);
            let numbers = vec![
                own.events,
                own.days,
                of(22).mean,
                of(23).mean,
                own.mean,
                own.error,
                of(25).mean,
                of(26).mean,
                costs.mean,
            ];
            sheet.push(name.clone(), numbers);
        }
        sheet
    };
    let rules = [
        ("T19: 10%, $240 million a day", 0.10, 2.4e8),
        ("T20 without its learned choice: 5%, $24 million a day", 0.05, 2.4e7),
    ];
    Ok(rules.into_iter().map(one).collect())
}
