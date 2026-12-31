//! The pages: one for each question and one overview. Plain words, everything before costs, costs in the last column only.

use std::fmt::Write;

use lab_core::day::{DAY, Day, HOUR};

use crate::{
    answers::{Log, Record},
    gate::{Check, Gate, Standing, Use, candidate, clears, gate},
    judge::{Answer, mark},
    register::{Family, Measure, Question, Register, Way},
};

/// Everything below this line belongs to people.
pub const BY_HAND: &str = "<!-- Written by hand from here on. The program keeps it. -->";
pub const OVERVIEW: &str = "OVERVIEW.md";

/// Where a question stands, seen from its whole family.
#[derive(Clone, Debug)]
pub enum State {
    /// Nobody has asked yet.
    Open,
    Void(String),
    /// Asked, but there was too little to judge.
    NoAnswer(String),
    Answered(Box<(Record, Gate)>),
}

/// All questions of the register, each with the first answer, held against the bar of its family.
pub struct Results<'a> {
    pub register: &'a Register,
    pub states: Vec<(&'a Question, State)>,
}

impl<'a> Results<'a> {
    pub fn new(register: &'a Register, log: &Log) -> Result<Self, String> {
        log.belongs_to(register)?;
        let mut firsts = Vec::new();
        for q in &register.questions {
            let void = log.void(&q.id).map(str::to_owned);
            firsts.push((q, log.runs(&q.id)?.into_iter().next(), void));
        }
        let mut passed = vec![false; firsts.len()];
        for family in Family::ALL {
            let of: Vec<usize> = (0..firsts.len()).filter(|&i| firsts[i].0.family == family).collect();
            if of.is_empty() {
                continue;
            }
            // Open, void and unanswerable questions count as 1. They still lengthen the family.
            let all: Vec<(f64, Standing)> = of
                .iter()
                .map(|&i| match &firsts[i] {
                    (q, Some(record), None) => match &record.answer {
                        Some(answer) => (answer.p, candidate(answer, q, record.compared.as_ref())),
                        None => (1.0, Standing::NotReal),
                    },
                    _ => (1.0, Standing::NotReal),
                })
                .collect();
            for (&i, passes) in of.iter().zip(clears(&all, register.shares[&family])) {
                passed[i] = passes;
            }
        }
        let states = (firsts.into_iter().zip(passed))
            .map(|((q, first, void), clears)| {
                let state = match (void, first) {
                    (Some(reason), _) => State::Void(reason),
                    (None, None) => State::Open,
                    (None, Some(record)) => match (&record.answer, &record.too_few) {
                        (Some(answer), _) => {
                            let gate = gate(answer, q, clears, record.compared.as_ref(), record.cost.as_ref());
                            State::Answered(Box::new((record, gate)))
                        }
                        (None, why) => State::NoAnswer(why.as_ref().map_or(String::new(), |t| t.why.clone())),
                    },
                };
                (q, state)
            })
            .collect();
        Ok(Self { register, states })
    }

    pub fn state(&self, id: &str) -> Option<&State> {
        self.states.iter().find(|(q, _)| q.id == id).map(|(_, s)| s)
    }

    /// Questions of a family that nobody has asked yet. Until there are none, a finding may still join.
    pub fn open(&self, family: Family) -> usize {
        (self.states.iter())
            .filter(|(q, s)| q.family == family && matches!(s, State::Open))
            .count()
    }
}

/// A number as short as its size allows.
fn number(x: f64) -> String {
    if x == 0.0 {
        return "0".into();
    }
    let digits = if x.abs() >= 100.0 {
        0
    } else if x.abs() >= 10.0 {
        1
    } else {
        2
    };
    if x.abs() >= 0.1 {
        jsnum::to_fixed(x, digits)
    } else {
        jsnum::to_precision(x, 2)
    }
}

fn signed(x: f64) -> String {
    format!("{}{}", if x > 0.0 { "+" } else { "" }, number(x))
}

fn percent(p: f64) -> String {
    format!(
        "{}%",
        if p >= 0.1 {
            jsnum::to_fixed(p * 100.0, 0)
        } else {
            jsnum::to_precision(p * 100.0, 2)
        }
    )
}

fn unit(measure: Measure) -> &'static str {
    match measure {
        Measure::Gain => "bp",
        Measure::Risk => "less loss of the volatility forecast (QLIKE)",
        Measure::Chance => "less loss of the stated chance (Brier)",
    }
}

fn span(ms: i64) -> String {
    let (count, name) = match ms {
        _ if ms % (7 * DAY) == 0 => (ms / (7 * DAY), "week"),
        _ if ms % DAY == 0 => (ms / DAY, "day"),
        _ if ms % HOUR == 0 => (ms / HOUR, "hour"),
        _ if ms % 60_000 == 0 => (ms / 60_000, "minute"),
        _ => (ms / 1000, "second"),
    };
    format!("{count} {name}{}", if count == 1 { "" } else { "s" })
}

fn way(q: &Question) -> String {
    match q.way {
        Way::Adds => format!(
            "The same {} with and without the new facts, learned on earlier years only",
            match q.learner {
                Some(crate::Learner::Trees) => "trees",
                _ => "straight line",
            }
        ),
        Way::TreesBeatLine => {
            "Trees against the straight line, with the same facts, learned on earlier years only".into()
        }
        Way::Events => "Each event against its matched equals, nothing learned".into(),
        Way::Own => "Two complete choices, compared at the same moments".into(),
    }
}

fn becomes(use_: Use) -> &'static str {
    match use_ {
        Use::OwnTrade => "a trade of its own: at least 4 times its cost",
        Use::Input => "an input to the trade forecast",
        Use::Timing => "timing: when to send an order and when to pull one",
        Use::PositionSize => "position size",
    }
}

fn standing(standing: Standing) -> &'static str {
    match standing {
        Standing::Real => "**Real.**",
        Standing::Promising => "**Promising, needs more months.** Its scored time is too short for every check.",
        Standing::NotReal => "**Not a finding.**",
    }
}

/// The page of one question. `runs` are all its runs, the first of them counts.
pub fn question(results: &Results, id: &str, runs: &[Record]) -> Result<String, String> {
    let (q, state) = (results.states.iter())
        .find(|(q, _)| q.id == id)
        .ok_or_else(|| format!("{id} isn't in the register"))?;
    let mut page = format!("# {id}: {}\n\n", q.asks);
    let mut put = |text: String| page.push_str(&text);
    put(format!(
        "Written by the program `map`. Study {}, family {}. Everything is before costs.\n\n",
        q.study,
        q.family.name()
    ));
    let mut lines = vec![
        ("Who", q.who.clone()),
        ("When", q.moments.clone()),
        (
            "Outcome",
            format!("{}. Span: {}", q.outcome.trim_end_matches('.'), span(q.span_ms)),
        ),
        ("How", way(q)),
    ];
    if let (Some(event), Some(equals)) = (&q.event, &q.equals) {
        lines.push(("Event", event.clone()));
        lines.push(("Compared with", equals.clone()));
    }
    if !q.new.is_empty() {
        lines.push(("Base facts", q.base.join(", ")));
        lines.push(("New facts", q.new.join(", ")));
    }
    put("| | |\n|---|---|\n".into());
    for (name, text) in lines {
        put(format!("| {name} | {} |\n", text.replace('|', "/")));
    }
    put("\n## Result\n\n".into());
    match state {
        State::Open => put("Not asked yet.\n".into()),
        State::Void(reason) => put(format!(
            "**Void:** {reason}. It still counts for the length of its family.\n"
        )),
        State::NoAnswer(why) => {
            put(format!("**Can't be answered:** {why}.\n"));
            if let Some(compared) = runs.first().and_then(|r| r.compared.as_ref()) {
                let mut text = String::new();
                models(&mut text, q, compared);
                put(text);
            }
        }
        State::Answered(both) => put(answered(results, q, &both.0, &both.1)),
    }
    if let Some(first) = runs.first() {
        put(format!(
            "\nAsked on {}. Register `{}`, program `{}`, {}data `{}` ({}).\n",
            first.day,
            short(&first.register),
            short(&first.sources),
            first
                .commit
                .as_ref()
                .map_or(String::new(), |c| format!("commit `{}`, ", short(c))),
            short(&first.data),
            first.data_words.trim_end_matches('.'),
        ));
    }
    if runs.len() > 1 {
        put("\n## Asked again\n\nThe first answer counts. These don't change it.\n\n| Day | p | Improvement | Data | Program |\n|---|---:|---:|---|---|\n".into());
        for run in &runs[1..] {
            let same = |a: &str, b: &str| if a == b { "the same" } else { "changed" };
            put(format!(
                "| {} | {} | {} | {} | {} |\n",
                run.day,
                run.answer.as_ref().map_or("no answer".into(), |a| percent(a.p)),
                run.answer.as_ref().map_or("–".into(), |a| signed(a.mean)),
                same(&run.data, &runs[0].data),
                same(&run.sources, &runs[0].sources),
            ));
        }
    }
    Ok(page)
}

fn short(hash: &str) -> &str {
    hash.get(..12).unwrap_or(hash)
}

fn answered(results: &Results, q: &Question, record: &Record, gate: &Gate) -> String {
    let a = record.answer.as_ref().expect("answered");
    let (length, share) = (results.register.length(q.family), results.register.shares[&q.family]);
    let hardest = mark(1, length, share);
    let mut text = String::new();
    let _ = write!(text, "{}", standing(gate.standing));
    if let Some(use_) = gate.becomes {
        let _ = write!(text, " It may become {}.", becomes(use_));
    }
    let open = results.open(q.family);
    if open > 0 {
        let _ = write!(
            text,
            " Provisional: {open} of the {length} questions of its family are still open, and each answer moves the bar."
        );
    }
    let _ = write!(
        text,
        "\n\n| Improvement ({}) | Error | p | Quarters positive | The best of its family needs | Independent dates | Smallest effect it could have seen | Cost of trading it once |\n|---:|---:|---:|---:|---:|---:|---:|---:|\n",
        unit(q.measure)
    );
    let cost = match (&record.cost, q.measure) {
        (Some(cost), Measure::Gain) => format!("{} bp", number(cost.bp)),
        _ => "–".into(),
    };
    let _ = writeln!(
        text,
        "| {} | {} | {} | {} of {} | {} | {} | {} | {cost} |",
        signed(a.mean),
        number(a.error),
        percent(a.p),
        a.quarters.0,
        a.quarters.1,
        percent(hardest),
        a.dates,
        number(a.smallest(hardest)),
    );
    if let Some(cost) = &record.cost {
        let _ = write!(text, "\nCost: {}.\n", cost.source.trim_end_matches('.'));
        if record.compared.is_none() && cost.alone.is_none() {
            text.push_str(
                "\nWhat the trade earns by itself wasn't measured, so it can't be called a trade of its own.\n",
            );
        }
    }
    text.push_str("\n| Check | |\n|---|---|\n");
    for (name, check) in &gate.checks {
        let word = match check {
            Check::Yes => "yes",
            Check::No => "**no**",
            Check::NotPossible => "not possible",
        };
        let _ = writeln!(text, "| {name} | {word} |");
    }
    text.push_str("\n## Year by year\n\n");
    years(&mut text, a);
    text.push_str("\n## Errors\n\n| Blocks of | How many | Filled | Error | p |\n|---:|---:|---:|---:|---:|\n");
    for b in &a.blocks {
        let _ = writeln!(
            text,
            "| {} days | {} | {:.0} | {} | {} |",
            b.days,
            b.count,
            b.effective,
            number(b.error),
            percent(b.p)
        );
    }
    let _ = writeln!(
        text,
        "\n{} moments on {} days, {} counting every coin.",
        a.moments, a.days, a.points
    );
    if q.measure == Measure::Gain && a.mean > 0.0 {
        let _ = writeln!(
            text,
            "\nThe worst moment gave {} bp. A loss that never came up in these years can't be seen here: a single one of {} bp would take the whole improvement away.",
            signed(a.worst),
            number(a.mean * a.moments as f64)
        );
    }
    if let Some(c) = &record.compared {
        models(&mut text, q, c);
    }
    text
}

fn years(text: &mut String, a: &Answer) {
    text.push_str("| Year | Moments | Improvement | Error | Without this year |\n|---:|---:|---:|---:|---:|\n");
    for (i, (year, moments, mean, error)) in a.by_year.iter().enumerate() {
        let _ = writeln!(
            text,
            "| {year} | {moments} | {} | {} | {} |",
            signed(*mean),
            error.map_or("–".into(), number),
            a.without_year.get(i).map_or("not possible".into(), |(_, m)| signed(*m)),
        );
    }
    let kept = match a.last_year_kept {
        _ if a.without_year.is_empty() => "Only one year was scored, so nothing can be said about fading.".into(),
        None => "The years before the last one gave nothing to keep.".into(),
        Some(kept) if kept < 0.5 => format!(
            "**Fading:** the last year keeps {} of the average of the years before.",
            jsnum::to_fixed(kept * 100.0, 0) + "%"
        ),
        Some(kept) => format!(
            "The last year keeps {} of the average of the years before.",
            jsnum::to_fixed(kept * 100.0, 0) + "%"
        ),
    };
    let _ = writeln!(text, "\n{kept}");
}

fn models(text: &mut String, q: &Question, c: &crate::Compared) {
    let day = |t: i64| Day::at(t).to_string();
    let _ = write!(
        text,
        "\n## The two models\n\n| Scored | Learning rows | Without: settings | Result | With: settings | Result |{}\n|---|---:|---|---:|---|---:|{}\n",
        if q.measure == Measure::Gain {
            " Average position, without and with |"
        } else {
            ""
        },
        if q.measure == Measure::Gain { "---|" } else { "" },
    );
    for f in &c.folds {
        let _ = write!(
            text,
            "| {} to {} | {} | {} | {} | {} | {} |",
            day(f.fold.score.0),
            day(f.fold.score.1 - 1),
            f.learned,
            f.plain.settings,
            number(f.plain.result),
            f.with.settings,
            number(f.with.result),
        );
        if let (Some(a), Some(b)) = (f.plain.money, f.with.money) {
            let _ = write!(text, " {} and {} |", number(a), number(b));
        }
        text.push('\n');
    }
    if q.measure == Measure::Gain {
        text.push_str("\nThe result is the gain of each model for one moment, coins averaged, at nearly the same money: the average positions show how near.\n");
    }
    if let Some(better) = c.not_through_size {
        let _ = writeln!(
            text,
            "\nOf this, not through size: {} bp. Here both models hold the smaller of their two positions at every moment, so only the direction can differ. Described, without a p.",
            signed(better)
        );
    }
    for f in &c.skipped {
        let _ = writeln!(
            text,
            "\n{} to {} wasn't scored: too little to learn from, or nothing to score.",
            day(f.score.0),
            day(f.score.1 - 1)
        );
    }
    if c.missing > 0 {
        let _ = writeln!(
            text,
            "\n{} rows were left out because a fact or the outcome is missing.",
            c.missing
        );
    }
    if c.no_outcome > 0 {
        let _ = writeln!(
            text,
            "\n**{} of them have every fact and no outcome.** A coin that vanished may be among them, and then the result is too good.",
            c.no_outcome
        );
    }
    if let Some(better) = c.over_line {
        let better = if q.measure == Measure::Gain {
            format!("{} bp", signed(better))
        } else {
            signed(better)
        };
        let _ = writeln!(text, "\nTrees against the straight line with the same facts: {better}.");
    }
    if let Some(direction) = c.direction {
        let _ = writeln!(
            text,
            "\nThe outcome goes {} the new fact.",
            if direction > 0 { "with" } else { "against" }
        );
    }
    if !c.stated.is_empty() {
        text.push_str("\n| Stated chance | Moments | Average stated | Happened |\n|---|---:|---:|---:|\n");
        for s in &c.stated {
            let _ = writeln!(
                text,
                "| {:.0}% to {:.0}% | {} | {} | {} |",
                s.from * 100.0,
                s.from * 100.0 + 10.0,
                s.count,
                percent(s.stated),
                percent(s.happened)
            );
        }
        if let Some((without, with)) = c.log_loss {
            let _ = writeln!(
                text,
                "\nLog loss: {} without, {} with the new facts.",
                number(without),
                number(with)
            );
        }
    }
}

/// All questions on one page: what is real, what is promising, and the rest.
pub fn overview(results: &Results) -> String {
    let mut page = String::from("# The map: overview\n\nWritten by the program `map`. Everything is before costs.\n\n");
    page.push_str("| Family | Questions | Answered | Can't be answered | Void | Open | The best needs p below |\n|---|---:|---:|---:|---:|---:|---:|\n");
    for family in Family::ALL {
        let of: Vec<&State> = (results.states.iter())
            .filter(|(q, _)| q.family == family)
            .map(|(_, s)| s)
            .collect();
        if of.is_empty() {
            continue;
        }
        let count = |is: fn(&State) -> bool| of.iter().filter(|s| is(s)).count();
        let _ = writeln!(
            page,
            "| {} | {} | {} | {} | {} | {} | {} |",
            family.name(),
            of.len(),
            count(|s| matches!(s, State::Answered(_))),
            count(|s| matches!(s, State::NoAnswer(_))),
            count(|s| matches!(s, State::Void(_))),
            count(|s| matches!(s, State::Open)),
            percent(results.register.hardest_mark(family)),
        );
    }
    if results.states.iter().any(|(_, s)| matches!(s, State::Open)) {
        page.push_str(
            "\n**Provisional:** each answer moves the bar of its family, so this can change until nothing is open.\n",
        );
    }
    for (title, wanted) in [
        ("Real", Standing::Real),
        ("Promising, needs more months", Standing::Promising),
        ("Not a finding", Standing::NotReal),
    ] {
        let _ = write!(page, "\n## {title}\n\n");
        let mut rows = String::new();
        for (q, state) in &results.states {
            let State::Answered(both) = state else { continue };
            let (record, gate) = &**both;
            let Some(a) = record.answer.as_ref().filter(|_| gate.standing == wanted) else {
                continue;
            };
            let failed: Vec<&str> = (gate.checks.iter())
                .filter(|(_, c)| *c == Check::No)
                .map(|(name, _)| *name)
                .collect();
            let what = match gate.becomes {
                Some(use_) => becomes(use_).to_owned(),
                None => format!("Not met: {}", failed.join("; ").to_lowercase()),
            };
            let measure = match q.measure {
                Measure::Gain => "bp",
                Measure::Risk => "QLIKE",
                Measure::Chance => "Brier",
            };
            let cost = match (&record.cost, q.measure) {
                (Some(cost), Measure::Gain) => format!("{} bp", number(cost.bp)),
                _ => "–".into(),
            };
            let _ = writeln!(
                rows,
                "| [{}]({}.md) | {} | {} ± {} {measure} | {} | {} of {} | {} | {what} | {cost} |",
                q.id,
                q.id,
                q.asks.replace('|', "/"),
                signed(a.mean),
                number(a.error),
                percent(a.p),
                a.quarters.0,
                a.quarters.1,
                a.last_year_kept
                    .map_or("–".into(), |k| jsnum::to_fixed(k * 100.0, 0) + "%"),
            );
        }
        if rows.is_empty() {
            page.push_str("Nothing.\n");
        } else {
            page.push_str("| | Question | Improvement | p | Quarters positive | Last year keeps | What it may become, or why not | Cost |\n|---|---|---:|---:|---:|---:|---|---:|\n");
            page.push_str(&rows);
        }
    }
    page.push_str("\n## Without an answer\n\n");
    let mut none = true;
    for (q, state) in &results.states {
        let why = match state {
            State::Open => continue,
            State::Answered(_) => continue,
            State::Void(reason) => format!("void: {reason}"),
            State::NoAnswer(why) => format!("can't be answered: {why}"),
        };
        none = false;
        let _ = writeln!(page, "- [{}]({}.md) {why}", q.id, q.id);
    }
    if none {
        page.push_str("None.\n");
    }
    page
}

/// The new page, with what people wrote under the old one.
pub fn keep_by_hand(new: &str, old: Option<&str>) -> String {
    let by_hand = old.and_then(|o| o.split_once(BY_HAND)).map_or("\n", |(_, words)| words);
    format!("{}\n\n{BY_HAND}{by_hand}", new.trim_end())
}
