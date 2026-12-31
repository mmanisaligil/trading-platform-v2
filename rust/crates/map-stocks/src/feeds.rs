//! Study H1: what E1, E2 and E3 decide from the prices of all exchanges (SIP) and from IEX alone, which is what the panel sees live.
//!
//! Each side reads only its own bars: prices, average range, usual volume, previous close, and SPY for E2. What a decision would have
//! earned is always counted at SIP prices and without costs, with the entry, the stop and the targets that its own side worked out.
//! Known, failed rules on known years, so nothing here is a reason to change one.

use std::ops::RangeInclusive;

use stocks_live::{
    days::Day,
    strategies::{Signal, Trial, too_thin},
};

use crate::{
    errors::{Mean, difference, mean, quantile},
    page::{Page, percent, with_error},
    trade::{NOTHING, SLIPPAGE, Trade, resolve},
    world::{RULES, World, trades},
};

/// How the two decisions of a day go together. A day without a trade on either side isn't kept.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Both {
    Same,
    /// The same side at another moment.
    OtherMoment,
    Opposite,
    OnlySip,
    OnlyIex,
}

/// Why one side has no trade where the other has one.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Silent {
    /// The day or one of the 15 sessions before has no bar at all.
    NoHistory,
    TooManyMissingBars,
    /// Range, gap or volume-weighted price give no signal.
    NoSignal,
    Volume,
    TooTight,
    TooWide,
    GivenBack,
    SeveralVetoes,
    NoEntry,
}

const SILENT: [(Silent, &str); 9] = [
    (Silent::Volume, "Relative volume below the mark"),
    (Silent::NoSignal, "No signal at all that day"),
    (Silent::TooManyMissingBars, "More than 10% of the bars missing"),
    (Silent::NoHistory, "No bar at all that day or in one of the 15 before"),
    (Silent::TooTight, "Stop too close"),
    (Silent::TooWide, "Stop too far"),
    (Silent::GivenBack, "Half the gap given back"),
    (Silent::SeveralVetoes, "Several of these vetoes"),
    (Silent::NoEntry, "No next bar to enter at"),
];

/// What a rule reads, in parts that can be handed over from SIP to IEX one at a time.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Part {
    /// Highs and lows of the bars that IEX has.
    Extremes,
    /// Opens and closes of the bars that IEX has, except the day's first price.
    Prices,
    /// The day's first price and the previous close.
    Gap,
    Volume,
    Vwap,
    AverageRange,
    MissingBars,
    Spy,
}

const PARTS: [(Part, &str); 8] = [
    (Part::Volume, "Relative volume"),
    (Part::Extremes, "Highs and lows (opening range, stop)"),
    (Part::Prices, "Opens and closes of the bars"),
    (Part::Gap, "First price and previous close"),
    (Part::Vwap, "Volume-weighted price"),
    (Part::AverageRange, "Average range (ATR)"),
    (Part::MissingBars, "Bars that IEX doesn't have"),
    (Part::Spy, "SPY"),
];

/// One rule, ticker and day with a trade on at least one side.
struct Case {
    session: usize,
    /// The moment of the SIP signal, or of the IEX signal where SIP has none.
    slot: usize,
    /// The moment of the IEX trade.
    iex_slot: Option<usize>,
    both: Both,
    /// The return at SIP prices.
    sip: Option<Trade>,
    iex: Option<Trade>,
    silent: Option<Silent>,
    /// Would IEX decide as SIP does if it had this one part from there?
    mended: Option<[bool; PARTS.len()]>,
    /// Usual dollars traded in a day, over all exchanges.
    dollars: f64,
}

/// The numbers that the rules depend on, one value per ticker and day (or bar).
#[derive(Default)]
struct Numbers {
    /// Relative volume on both sides after 15 and after 30 minutes.
    volume: [Vec<(f64, f64)>; 2],
    range: [Vec<f64>; 3],
    vwap: [Vec<f64>; 3],
    first: Vec<f64>,
    before: Vec<f64>,
    gap: Vec<f64>,
    atr: Vec<f64>,
    close: Vec<f64>,
    entry: Vec<f64>,
}

struct Ticker {
    name: &'static str,
    cases: [Vec<Case>; 3],
    /// Days on which SIP can be read, and how many of them IEX can't.
    days: usize,
    unread: usize,
    only_iex_days: usize,
    /// Bars of all exchanges, and how many of them IEX doesn't have, up to 10:00, up to 11:30 and all day.
    bars: [(usize, usize); 3],
    volume: (f64, f64),
    numbers: Numbers,
    /// Signals before the vetoes: on both sides at the same moment, and on either.
    raw: [(usize, usize); 3],
}

/// After 15 minutes E1 reads the volume, after 30 minutes E3 does.
const VOLUME_SLOTS: [usize; 2] = [2, 5];
/// 10:30, 12:00 and 14:00.
const VWAP_SLOTS: [usize; 3] = [11, 29, 53];
const BARS_UP_TO: [usize; 3] = [6, 24, 78];

fn bp(iex: f64, sip: f64) -> f64 {
    (iex / sip - 1.0) * 1e4
}

fn high_low(day: &Day, slots: usize) -> (f64, f64) {
    let over = |a: &[f64], pick: fn(f64, f64) -> f64| a[..slots].iter().copied().filter(|x| x.is_finite()).reduce(pick);
    let (h, l) = (over(&day.h, f64::max), over(&day.l, f64::min));
    (h.unwrap_or(f64::NAN), l.unwrap_or(f64::NAN))
}

fn relative_volume(day: &Day, slot: usize) -> f64 {
    day.stats.vol[slot] / day.vol_mean[slot]
}

impl Numbers {
    fn add(&mut self, sip: &Day, iex: &Day) {
        fn keep(list: &mut Vec<f64>, x: f64) {
            if x.is_finite() {
                list.push(x);
            }
        }
        for (list, slot) in self.volume.iter_mut().zip(VOLUME_SLOTS) {
            let pair = (relative_volume(sip, slot), relative_volume(iex, slot));
            if pair.0.is_finite() && pair.1.is_finite() {
                list.push(pair);
            }
        }
        let ((sh, sl), (ih, il)) = (high_low(sip, 3), high_low(iex, 3));
        keep(&mut self.range[0], bp(ih, sh));
        keep(&mut self.range[1], bp(il, sl));
        keep(&mut self.range[2], (ih - il) / (sh - sl));
        for (list, slot) in self.vwap.iter_mut().zip(VWAP_SLOTS) {
            if let (Some(s), Some(i)) = (sip.stats.vwap.get(slot), iex.stats.vwap.get(slot)) {
                keep(list, bp(*i, *s));
            }
        }
        keep(&mut self.first, bp(iex.o[0], sip.o[0]));
        keep(&mut self.before, bp(iex.prev_close, sip.prev_close));
        let gap = |d: &Day| (d.o[0] - d.prev_close) / d.atr;
        keep(&mut self.gap, gap(iex) - gap(sip));
        keep(&mut self.atr, iex.atr / sip.atr);
        for slot in 3..sip.n.min(24) {
            keep(&mut self.close, bp(iex.c[slot], sip.c[slot]));
            keep(&mut self.entry, bp(iex.o[slot], sip.o[slot]));
        }
    }
}

struct Side<'a> {
    day: Option<&'a Day>,
    signal: Option<Signal>,
    /// The trade at SIP prices, if the signal has no veto.
    trade: Option<Trade>,
}

impl<'a> Side<'a> {
    fn of(rule: &Trial, day: Option<&'a Day>, market: Option<&Day>, sip: &Day) -> Self {
        let signal = day.and_then(|day| rule.find(day, SLIPPAGE, market));
        let taken = signal.as_ref().filter(|s| s.vetoes.is_empty());
        Self {
            trade: taken.and_then(|s| resolve(sip, s, NOTHING)),
            day,
            signal,
        }
    }

    /// The signal that is traded.
    fn taken(&self) -> Option<&Signal> {
        self.signal.as_ref().filter(|_| self.trade.is_some())
    }

    /// Why there is no trade here, while the other side trades after the bar `slot`.
    fn silent(&self, slot: usize) -> Silent {
        let Some(day) = self.day else {
            return Silent::NoHistory;
        };
        match self.signal.as_ref().map(|s| &s.vetoes[..]) {
            None if too_thin(day.stats.missing[slot], slot + 1) => Silent::TooManyMissingBars,
            None => Silent::NoSignal,
            Some([]) => Silent::NoEntry,
            Some(["volume"]) => Silent::Volume,
            Some(["too-tight"]) => Silent::TooTight,
            Some(["too-wide"]) => Silent::TooWide,
            Some(["gap-given-back"]) => Silent::GivenBack,
            Some(_) => Silent::SeveralVetoes,
        }
    }
}

fn compare(sip: &Signal, iex: &Signal) -> Both {
    match (sip.dir == iex.dir, sip.slot == iex.slot) {
        (true, true) => Both::Same,
        (true, false) => Both::OtherMoment,
        (false, _) => Both::Opposite,
    }
}

/// The IEX day with one part taken from SIP.
fn mend(iex: &Day, sip: &Day, part: Part) -> Day {
    let mut day = iex.clone();
    let there: Vec<bool> = iex.c.iter().map(|c| c.is_finite()).collect();
    let take = |to: &mut Vec<f64>, from: &[f64], had: bool, first: usize| {
        for i in (first..to.len()).filter(|i| there[*i] == had) {
            to[i] = from[i];
        }
    };
    match part {
        Part::Extremes => {
            take(&mut day.h, &sip.h, true, 0);
            take(&mut day.l, &sip.l, true, 0);
        }
        Part::Prices => {
            take(&mut day.o, &sip.o, true, 1);
            take(&mut day.c, &sip.c, true, 0);
        }
        Part::Gap => {
            day.o[0] = sip.o[0];
            day.prev_close = sip.prev_close;
        }
        Part::Volume => {
            day.stats.vol.clone_from(&sip.stats.vol);
            day.vol_mean = sip.vol_mean;
        }
        Part::Vwap => day.stats.vwap.clone_from(&sip.stats.vwap),
        Part::AverageRange => day.atr = sip.atr,
        Part::MissingBars => {
            for (to, from) in [
                (&mut day.o, &sip.o),
                (&mut day.h, &sip.h),
                (&mut day.l, &sip.l),
                (&mut day.c, &sip.c),
            ] {
                take(to, from, false, 0);
            }
            day.stats.missing.clone_from(&sip.stats.missing);
        }
        Part::Spy => {}
    }
    day
}

/// Does IEX decide as SIP does once it has one part from there?
fn mended(rule: &Trial, sip: (&Day, Option<&Day>), iex: (&Day, Option<&Day>)) -> [bool; PARTS.len()] {
    let key = |s: Option<Signal>| s.filter(|s| s.vetoes.is_empty()).map(|s| (s.slot, s.dir));
    let wanted = key(rule.find(sip.0, SLIPPAGE, sip.1));
    PARTS.map(|(part, _)| {
        let market = if part == Part::Spy { sip.1 } else { iex.1 };
        key(rule.find(&mend(iex.0, sip.0, part), SLIPPAGE, market)) == wanted
    })
}

/// The first session with IEX days: the feed began 14 sessions before.
fn beginning(world: &World) -> Result<usize, String> {
    let days = world.iex("SPY")?;
    days.iter()
        .position(Option::is_some)
        .ok_or_else(|| "IEX has no days for SPY".into())
}

fn ticker(world: &World, name: &'static str, from: usize, market: [&[Option<Day>]; 2]) -> Result<Ticker, String> {
    let (sip_days, iex_days) = (world.sip(name)?, world.iex(name)?);
    let mut found = Ticker {
        name,
        cases: [const { Vec::new() }; 3],
        days: 0,
        unread: 0,
        only_iex_days: 0,
        bars: [(0, 0); 3],
        volume: (0.0, 0.0),
        numbers: Numbers::default(),
        raw: [(0, 0); 3],
    };
    for session in from..world.sessions.len() {
        let iex = iex_days[session].as_ref();
        let Some(sip) = &sip_days[session] else {
            found.only_iex_days += usize::from(iex.is_some());
            continue;
        };
        found.days += 1;
        found.unread += usize::from(iex.is_none());
        if let Some(iex) = iex {
            found.numbers.add(sip, iex);
            for (bars, slots) in found.bars.iter_mut().zip(BARS_UP_TO) {
                let there: Vec<usize> = (0..slots.min(sip.n)).filter(|s| sip.c[*s].is_finite()).collect();
                let missing = there.iter().filter(|s| !iex.c[**s].is_finite()).count();
                *bars = (bars.0 + there.len(), bars.1 + missing);
            }
            let all = |d: &Day| d.v.iter().sum::<f64>();
            found.volume = (found.volume.0 + all(sip), found.volume.1 + all(iex));
        }
        let [sip_market, iex_market] = market.map(|days| days[session].as_ref());
        for (i, rule) in RULES.iter().enumerate().filter(|(_, rule)| trades(rule, name)) {
            let (s, x) = (
                Side::of(rule, Some(sip), sip_market, sip),
                Side::of(rule, iex, iex_market, sip),
            );
            if s.signal.is_some() || x.signal.is_some() {
                let same = s
                    .signal
                    .as_ref()
                    .zip(x.signal.as_ref())
                    .is_some_and(|(s, x)| compare(s, x) == Both::Same);
                found.raw[i].0 += usize::from(same);
                found.raw[i].1 += 1;
            }
            let (both, slot, silent) = match (s.taken(), x.taken()) {
                (None, None) => continue,
                (Some(a), Some(b)) => (compare(a, b), a.slot, None),
                (Some(a), None) => (Both::OnlySip, a.slot, Some(x.silent(a.slot))),
                (None, Some(b)) => (Both::OnlyIex, b.slot, Some(s.silent(b.slot))),
            };
            found.cases[i].push(Case {
                session,
                slot,
                iex_slot: x.taken().map(|s| s.slot),
                both,
                sip: s.trade,
                iex: x.trade,
                silent,
                mended: iex
                    .filter(|_| both != Both::Same)
                    .map(|iex| mended(rule, (sip, sip_market), (iex, iex_market))),
                dollars: sip.vol_mean[sip.n.min(78) - 1] * sip.prev_close,
            });
        }
    }
    Ok(found)
}

/// The session with the first IEX days, and every ticker that has SIP days after it.
fn all_tickers(world: &World) -> Result<(usize, Vec<Ticker>), String> {
    let from = beginning(world)?;
    let market = [world.sip("SPY")?, world.iex("SPY")?];
    let mut tickers = world.each(|name| ticker(world, name, from, [&market[0], &market[1]]))?;
    tickers.retain(|t| t.days > 0);
    Ok((from, tickers))
}

/// Every day with a trade on either side as a line of text, to check the tables with another program. Returns are shares of the
/// price, at SIP prices and before costs. The last column names the parts that would each make IEX decide as SIP does.
pub fn list(world: &World) -> Result<String, String> {
    let mut lines = String::from("rule,ticker,date,both,slot,iexSlot,sip,iex,silent,dollars,mended\n");
    for t in all_tickers(world)?.1 {
        for (rule, cases) in RULES.iter().zip(&t.cases) {
            for c in cases {
                let ret = |t: Option<Trade>| t.map_or(String::new(), |t| t.ret.to_string());
                let parts = PARTS.iter().zip(c.mended.unwrap_or_default()).filter(|p| p.1);
                let cells = [
                    format!("{:?}", rule.code),
                    t.name.to_owned(),
                    world.sessions[c.session].date.clone(),
                    format!("{:?}", c.both),
                    c.slot.to_string(),
                    c.iex_slot.map_or(String::new(), |s| s.to_string()),
                    ret(c.sip),
                    ret(c.iex),
                    c.silent.map_or(String::new(), |s| format!("{s:?}")),
                    format!("{:.0}", c.dollars),
                    parts.map(|p| format!("{:?}", p.0.0)).collect::<Vec<_>>().join(" "),
                ];
                lines.push_str(&cells.join(","));
                lines.push('\n');
            }
        }
    }
    Ok(lines)
}

/// The tables of the page.
pub fn report(world: &World) -> Result<String, String> {
    let (from, tickers) = all_tickers(world)?;
    let mut page = Page::default();
    decisions(world, &tickers, from, &mut page);
    reasons(&tickers, &mut page);
    numbers(&tickers, &mut page);
    marks(&tickers, &mut page);
    results(&tickers, &mut page);
    order(&tickers, &mut page);
    groups(world, &tickers, &mut page);
    Ok(page.done())
}

fn cases(tickers: &[Ticker], rule: usize) -> Vec<&Case> {
    tickers.iter().flat_map(|t| &t.cases[rule]).collect()
}

fn count(cases: &[&Case], both: Both) -> usize {
    cases.iter().filter(|c| c.both == both).count()
}

fn decisions(world: &World, tickers: &[Ticker], from: usize, page: &mut Page) {
    let sum = |f: fn(&Ticker) -> usize| tickers.iter().map(f).sum::<usize>();
    let (days, unread) = (sum(|t| t.days), sum(|t| t.unread));
    let (all, iex) = tickers
        .iter()
        .fold((0.0, 0.0), |(a, b), t| (a + t.volume.0, b + t.volume.1));
    page.text(&format!(
        "{} tickers, {} to {}, {days} ticker days. On {unread} of them IEX can't be read, because that day or one of the 15 sessions before has no bar. On {} \
         days only IEX can be read. IEX has {:.2}% of the shares traded.",
        tickers.len(),
        world.sessions[from].date,
        world.sessions.last().expect("sessions").date,
        sum(|t| t.only_iex_days),
        100.0 * iex / all
    ));
    page.text("### Decisions");
    page.table(
        "|SIP trades|IEX trades|Same side and moment|Same side, other moment|Opposite side|Only SIP|Only IEX|Same, of all days with a trade|SIP trades that IEX has too, any moment|IEX trades that SIP has too, any moment|Same signal before the vetoes",
        1,
    );
    for (i, rule) in RULES.iter().enumerate() {
        let cases = cases(tickers, i);
        let [same, moment, opposite, sip, iex] = [
            Both::Same,
            Both::OtherMoment,
            Both::Opposite,
            Both::OnlySip,
            Both::OnlyIex,
        ]
        .map(|b| count(&cases, b));
        let (on_sip, on_iex) = (cases.len() - iex, cases.len() - sip);
        let raw = tickers.iter().fold((0, 0), |r, t| (r.0 + t.raw[i].0, r.1 + t.raw[i].1));
        let mut row = vec![format!("{:?}", rule.code)];
        row.extend([on_sip, on_iex, same, moment, opposite, sip, iex].map(|n| n.to_string()));
        row.push(percent(same, cases.len()));
        row.push(percent(same + moment, on_sip));
        row.push(percent(same + moment, on_iex));
        row.push(percent(raw.0, raw.1));
        page.row(&row);
    }
    page.end();
}

fn reasons(tickers: &[Ticker], page: &mut Page) {
    page.text("### What kept the other side out");
    page.table(
        "|E1: IEX silent|E1: SIP silent|E2: IEX silent|E2: SIP silent|E3: IEX silent|E3: SIP silent",
        1,
    );
    let all: [Vec<&Case>; 3] = std::array::from_fn(|i| cases(tickers, i));
    for (why, name) in SILENT {
        let mut row = vec![name.to_owned()];
        for cases in &all {
            for both in [Both::OnlySip, Both::OnlyIex] {
                let those = cases.iter().filter(|c| c.both == both && c.silent == Some(why));
                row.push(percent(those.count(), count(cases, both)));
            }
        }
        page.row(&row);
    }
    page.end();
    page.text("### Which single part, taken from SIP, would settle it");
    page.table(
        "|E1: SIP's trade comes back|E1: extra IEX trade goes away|E2: comes back|E2: goes away|E3: comes back|E3: goes away",
        1,
    );
    // Days on which SIP trades and IEX doesn't do the same, and days on which only IEX trades.
    let different: Vec<Vec<&Case>> = all
        .iter()
        .flat_map(|cases| {
            let some = |extra: bool| {
                let those = cases
                    .iter()
                    .filter(|c| c.both != Both::Same && (c.both == Both::OnlyIex) == extra);
                those.copied().collect::<Vec<_>>()
            };
            [some(false), some(true)]
        })
        .collect();
    let mut line = |name: &str, settled: &dyn Fn([bool; PARTS.len()]) -> bool| {
        let share = |d: &Vec<&Case>| percent(d.iter().filter(|c| c.mended.is_some_and(settled)).count(), d.len());
        page.row(&[vec![name.to_owned()], different.iter().map(share).collect()].concat());
    };
    for (at, (_, name)) in PARTS.iter().enumerate() {
        line(name, &|m| m[at]);
    }
    line("At least one of them", &|m| m.contains(&true));
    let mut row = vec!["Days".to_owned()];
    row.extend(different.iter().map(|d| d.len().to_string()));
    page.row(&row);
    page.end();
}

fn numbers(tickers: &[Ticker], page: &mut Page) {
    page.text("### How far apart the numbers are");
    page.table("IEX against SIP|One in ten is below|Middle|One in ten is above", 1);
    let mut line = |name: &str, unit: &str, digits: usize, of: &dyn Fn(&Numbers) -> Vec<f64>| {
        let mut values: Vec<f64> = tickers.iter().flat_map(|t| of(&t.numbers)).collect();
        let mut row = vec![name.to_owned()];
        row.extend([0.1, 0.5, 0.9].map(|q| format!("{:.digits$}{unit}", quantile(&mut values, q))));
        page.row(&row);
    };
    let ratio = |pairs: &[(f64, f64)]| {
        pairs
            .iter()
            .filter(|p| p.0 > 0.0)
            .map(|p| p.1 / p.0)
            .collect::<Vec<_>>()
    };
    line("Relative volume after 15 minutes", "×", 2, &|n| ratio(&n.volume[0]));
    line("Relative volume after 30 minutes", "×", 2, &|n| ratio(&n.volume[1]));
    line("High of the first 15 minutes", " bp", 1, &|n| n.range[0].clone());
    line("Low of the first 15 minutes", " bp", 1, &|n| n.range[1].clone());
    line("Width of that range", "×", 2, &|n| n.range[2].clone());
    line("Volume-weighted price at 10:30", " bp", 1, &|n| n.vwap[0].clone());
    line("Volume-weighted price at 12:00", " bp", 1, &|n| n.vwap[1].clone());
    line("Volume-weighted price at 14:00", " bp", 1, &|n| n.vwap[2].clone());
    line("First price of the day", " bp", 1, &|n| n.first.clone());
    line("Previous close", " bp", 1, &|n| n.before.clone());
    line("Gap, in average ranges", "", 3, &|n| n.gap.clone());
    line("Average range", "×", 3, &|n| n.atr.clone());
    line("Close of a bar, 09:45 to 11:30", " bp", 1, &|n| n.close.clone());
    line("Open of a bar, 09:45 to 11:30", " bp", 1, &|n| n.entry.clone());
    page.end();
    let missing = |at: usize| {
        let (sip, missing) = tickers
            .iter()
            .fold((0, 0), |b, t| (b.0 + t.bars[at].0, b.1 + t.bars[at].1));
        percent(missing, sip)
    };
    page.text(&format!(
        "Bars that SIP has and IEX doesn't: {} up to 10:00, {} up to 11:30, {} over the whole day.",
        missing(0),
        missing(1),
        missing(2)
    ));
    let [high, low] = [0, 1].map(|at| {
        tickers
            .iter()
            .flat_map(|t| t.numbers.range[at].iter().copied())
            .collect::<Vec<_>>()
    });
    let beyond = high.iter().filter(|x| **x > 0.0).count() + low.iter().filter(|x| **x < 0.0).count();
    page.text(&format!(
        "A high or low of the first 15 minutes lies beyond SIP's in {} of the cases.",
        percent(beyond, high.len() + low.len())
    ));
    // A split counted on one side only would show here.
    let middle = |t: &Ticker| quantile(&mut t.numbers.before.clone(), 0.5).abs();
    let worst = tickers
        .iter()
        .filter(|t| !t.numbers.before.is_empty())
        .max_by(|a, b| middle(a).total_cmp(&middle(b)))
        .expect("tickers");
    page.text(&format!(
        "The middle difference of the previous close is at most {:.1} bp for any ticker ({}). It is more than 5% on {} ticker days, so \
         both sides count splits alike.",
        middle(worst),
        worst.name,
        tickers.iter().flat_map(|t| &t.numbers.before).filter(|x| x.abs() > 500.0).count()
    ));
}

const VOLUMES: [(f64, f64); 8] = [
    (0.0, 0.75),
    (0.75, 1.0),
    (1.0, 1.25),
    (1.25, 1.5),
    (1.5, 1.75),
    (1.75, 2.0),
    (2.0, 3.0),
    (3.0, f64::INFINITY),
];

fn marks(tickers: &[Ticker], page: &mut Page) {
    page.text("### The 1.5 mark of the relative volume");
    page.table(
        "SIP says|Ticker days, 15 minutes|IEX says 1.5 or more|Ticker days, 30 minutes|IEX says 1.5 or more",
        1,
    );
    let pairs = [0, 1].map(|at| {
        tickers
            .iter()
            .flat_map(|t| t.numbers.volume[at].iter().copied())
            .collect::<Vec<_>>()
    });
    for (low, high) in VOLUMES {
        let name = if high.is_finite() {
            format!("{low} to {high}")
        } else {
            format!("{low} or more")
        };
        let mut row = vec![name];
        for pairs in &pairs {
            let here: Vec<_> = pairs.iter().filter(|p| (low..high).contains(&p.0)).collect();
            row.push(here.len().to_string());
            row.push(percent(here.iter().filter(|p| p.1 >= 1.5).count(), here.len()));
        }
        page.row(&row);
    }
    page.end();
    let said = pairs.map(|pairs| {
        let (over, both) = (
            pairs.iter().filter(|p| p.1 >= 1.5),
            pairs.iter().filter(|p| p.0 >= 1.5 && p.1 >= 1.5),
        );
        percent(both.count(), over.count())
    });
    page.text(&format!(
        "Where IEX says 1.5 or more, SIP agrees in {} of the cases after 15 minutes and in {} after 30.",
        said[0], said[1]
    ));
}

/// Returns in bp with the day they belong to.
fn returns<'a>(cases: impl IntoIterator<Item = &'a &'a Case>, side: fn(&Case) -> Option<Trade>) -> Vec<(i64, f64)> {
    let trade = |c: &&&Case| side(c).map(|t| (c.session as i64, t.ret * 1e4));
    cases.into_iter().filter_map(|c| trade(&c)).collect()
}

fn results(tickers: &[Ticker], page: &mut Page) {
    page.text("### What the decisions would have earned, bp a trade at SIP prices, before costs");
    page.table("|Which days|Trades|Days|As SIP decides|As IEX decides", 2);
    let mut later = Vec::new();
    for (i, rule) in RULES.iter().enumerate() {
        let all = cases(tickers, i);
        let (sip, iex) = (|c: &Case| c.sip, |c: &Case| c.iex);
        let cell = |values: &[(i64, f64)]| with_error(mean(values.iter().copied()), 1);
        for (both, name) in [
            (Both::Same, "same side and moment"),
            (Both::OtherMoment, "same side, other moment"),
            (Both::Opposite, "opposite side"),
            (Both::OnlySip, "only SIP"),
            (Both::OnlyIex, "only IEX"),
        ] {
            let some: Vec<&Case> = all.iter().copied().filter(|c| c.both == both).collect();
            let (a, b) = (returns(&some, sip), returns(&some, iex));
            let days: Mean = mean(some.iter().map(|c| (c.session as i64, 0.0)));
            page.row(&[
                format!("{:?}", rule.code),
                name.into(),
                some.len().to_string(),
                days.groups.to_string(),
                cell(&a),
                cell(&b),
            ]);
        }
        let (a, b) = (returns(&all, sip), returns(&all, iex));
        page.row(&[
            format!("**{:?}**", rule.code),
            "**all**".into(),
            format!("{} and {}", a.len(), b.len()),
            String::new(),
            cell(&a),
            cell(&b),
        ]);
        let same: Vec<&Case> = all.iter().copied().filter(|c| c.both == Both::Same).collect();
        let only = |both: Both, side: fn(&Case) -> Option<Trade>| -> String {
            let some: Vec<&Case> = all.iter().copied().filter(|c| c.both == both).collect();
            with_error(difference(&returns(&some, side), &returns(&same, side)), 1)
        };
        let mut apart: Vec<f64> = same
            .iter()
            .filter_map(|c| Some((c.sip?.ret - c.iex?.ret).abs() * 1e4))
            .collect();
        later.push(vec![
            format!("{:?}", rule.code),
            with_error(difference(&b, &a), 1),
            only(Both::OnlySip, sip),
            only(Both::OnlyIex, iex),
            format!("{:.1}", quantile(&mut apart, 0.5)),
            format!("{:.1}", quantile(&mut apart, 0.9)),
        ]);
    }
    page.end();
    page.table(
        "|All IEX trades minus all SIP trades|Only SIP minus same|Only IEX minus same|Same signal: results apart by, middle|one in ten by more than",
        1,
    );
    for row in later {
        page.row(&row);
    }
    page.end();
}

/// Who is first on the days with the same side at another moment, and what IEX's trades earn there.
fn order(tickers: &[Ticker], page: &mut Page) {
    page.text("Same side, other moment, by who trades first:");
    page.table("|First|Trades|As SIP decides|As IEX decides", 2);
    for (i, rule) in RULES.iter().enumerate().take(2) {
        for (name, iex_first) in [("IEX", true), ("SIP", false)] {
            let all = cases(tickers, i).into_iter().filter(|c| c.both == Both::OtherMoment);
            let some: Vec<&Case> = all
                .filter(|c| c.iex_slot.is_some_and(|x| x < c.slot) == iex_first)
                .collect();
            page.row(&[
                format!("{:?}", rule.code),
                name.into(),
                some.len().to_string(),
                with_error(mean(returns(&some, |c| c.sip)), 1),
                with_error(mean(returns(&some, |c| c.iex)), 1),
            ]);
        }
    }
    page.end();
}

const DOLLARS: [(f64, f64, &str); 5] = [
    (0.0, 1e8, "below $100 million a day"),
    (1e8, 3e8, "$100 to 300 million"),
    (3e8, 1e9, "$300 million to 1 billion"),
    (1e9, 3e9, "$1 to 3 billion"),
    (3e9, f64::INFINITY, "over $3 billion"),
];
/// The slots of a signal, and when its bar closes.
const TIMES: [(RangeInclusive<usize>, &str); 5] = [
    (3..=5, "09:50 to 10:00"),
    (6..=11, "10:05 to 10:30"),
    (12..=23, "10:35 to 11:30"),
    (24..=41, "11:35 to 13:00"),
    (42..=78, "after 13:00"),
];

fn groups(world: &World, tickers: &[Ticker], page: &mut Page) {
    const TITLES: &str = "Days with a trade, E1|same|E2|same|E3|same";
    let all: [Vec<&Case>; 3] = std::array::from_fn(|i| cases(tickers, i));
    let cells = |pick: &dyn Fn(&Case) -> bool| -> Vec<String> {
        let one = |cases: &Vec<&Case>| {
            let some: Vec<&Case> = cases.iter().copied().filter(|c| pick(c)).collect();
            [some.len().to_string(), percent(count(&some, Both::Same), some.len())]
        };
        all.iter().flat_map(one).collect()
    };
    let row = |page: &mut Page, name: &str, cells: Vec<String>| {
        page.row(&[vec![name.to_owned()], cells].concat());
    };
    page.text("### Same side and moment, by year, trading volume and time of the signal");
    page.table(&format!("|{TITLES}"), 1);
    for year in 2020..=2024 {
        row(page, &year.to_string(), cells(&|c| world.year(c.session) == year));
    }
    for (low, high, name) in DOLLARS {
        row(page, name, cells(&|c| (low..high).contains(&c.dollars)));
    }
    for (slots, name) in TIMES {
        row(page, name, cells(&|c| slots.contains(&c.slot)));
    }
    page.end();
    page.text("### By ticker");
    page.table(&format!("|IEX share of the volume|IEX bars missing|{TITLES}"), 1);
    for t in tickers {
        let mut line = vec![
            t.name.to_owned(),
            if t.volume.0 > 0.0 {
                format!("{:.1}%", 100.0 * t.volume.1 / t.volume.0)
            } else {
                "–".into()
            },
            percent(t.bars[2].1, t.bars[2].0),
        ];
        for cases in &t.cases {
            let refs: Vec<&Case> = cases.iter().collect();
            line.extend([refs.len().to_string(), percent(count(&refs, Both::Same), refs.len())]);
        }
        page.row(&line);
    }
    page.end();
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::made_up::{day, signal};
    use stocks_live::sizing::Side as Direction;

    fn flat_then(bars: &[[f64; 4]]) -> Day {
        day(&[bars, &[[100.0; 4]; 30][..]].concat())
    }

    #[test]
    fn decisions_are_the_same_only_at_the_same_moment() {
        let a = signal(4, Direction::Long, 100.0, 99.0);
        for (b, both) in [
            (signal(4, Direction::Long, 100.1, 98.0), Both::Same),
            (signal(5, Direction::Long, 100.0, 99.0), Both::OtherMoment),
            (signal(4, Direction::Short, 100.0, 101.0), Both::Opposite),
        ] {
            assert_eq!(compare(&a, &b), both);
        }
    }

    #[test]
    fn each_part_is_taken_alone() {
        let nan = [f64::NAN; 4];
        let sip = flat_then(&[[101.0, 105.0, 99.0, 102.0], [102.0, 103.0, 101.0, 102.5], [102.0; 4]]);
        let iex = flat_then(&[[101.5, 104.0, 100.0, 102.1], nan, [102.2; 4]]);
        let is = |a: f64, b: f64| a == b || a.is_nan() && b.is_nan();

        let d = mend(&iex, &sip, Part::Extremes);
        assert!(is(d.h[0], 105.0) && is(d.l[0], 99.0) && is(d.h[1], f64::NAN) && is(d.c[0], 102.1));
        let d = mend(&iex, &sip, Part::Prices);
        assert!(is(d.c[0], 102.0) && is(d.o[0], 101.5) && is(d.o[2], 102.0) && is(d.c[1], f64::NAN));
        let d = mend(&iex, &sip, Part::MissingBars);
        assert!(is(d.c[1], 102.5) && is(d.h[1], 103.0) && is(d.c[0], 102.1));
        assert_eq!(d.stats.missing, sip.stats.missing);
        assert!(is(mend(&iex, &sip, Part::Gap).o[0], 101.0));
        assert_eq!(mend(&iex, &sip, Part::Volume).stats.vol, sip.stats.vol);
        assert_eq!(mend(&iex, &sip, Part::Vwap).stats.vwap, sip.stats.vwap);
    }

    /// All parts together are the SIP day, so nothing a rule reads was left out.
    #[test]
    fn all_parts_together_make_the_sip_day() {
        let sip = flat_then(&[[101.0, 105.0, 99.0, 102.0], [102.0, 103.0, 101.0, 102.5], [102.0; 4]]);
        let mut day = flat_then(&[[101.5, 104.0, 100.0, 102.1], [f64::NAN; 4], [102.2; 4]]);
        (day.atr, day.prev_close, day.vol_mean) = (9.0, 90.0, [1.0; 78]);
        for part in [
            Part::Extremes,
            Part::Prices,
            Part::Gap,
            Part::Volume,
            Part::Vwap,
            Part::AverageRange,
            Part::MissingBars,
        ] {
            day = mend(&day, &sip, part);
        }
        assert_eq!((&day.o, &day.h, &day.l, &day.c), (&sip.o, &sip.h, &sip.l, &sip.c));
        assert_eq!((day.atr, day.prev_close), (sip.atr, sip.prev_close));
        assert_eq!(day.vol_mean[..sip.n], sip.vol_mean[..sip.n]);
        assert_eq!((&day.stats.vol, &day.stats.vwap), (&sip.stats.vol, &sip.stats.vwap));
        assert_eq!(day.stats.missing, sip.stats.missing);
    }

    #[test]
    fn a_silent_side_says_why() {
        let day = flat_then(&[[100.0; 4], [f64::NAN; 4], [100.0; 4]]);
        let side = |vetoes: Option<Vec<&'static str>>, day| Side {
            day,
            signal: vetoes.map(|vetoes| Signal {
                vetoes,
                ..signal(4, Direction::Long, 100.0, 99.0)
            }),
            trade: None,
        };
        for (vetoes, slot, why) in [
            (None, 4, Silent::TooManyMissingBars),
            (None, 20, Silent::NoSignal),
            (Some(vec!["volume"]), 4, Silent::Volume),
            (Some(vec!["volume", "too-wide"]), 4, Silent::SeveralVetoes),
            (Some(vec![]), 4, Silent::NoEntry),
        ] {
            assert_eq!(side(vetoes, Some(&day)).silent(slot), why);
        }
        assert_eq!(side(None, None).silent(4), Silent::NoHistory);
    }
}
