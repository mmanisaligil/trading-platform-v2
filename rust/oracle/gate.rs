//! Runs a finished test in Rust and compares every bet and every day with what the JavaScript lab gave on the same
//! data (`rust/oracle/lab.mjs`), judged with the counts that the test list had at the time. Both engines' tests
//! include this file by its path.

use std::{collections::BTreeMap, fs, path::Path};

use lab_core::{
    clock::Change,
    day::Day,
    judge::{Bet, Date, by_date},
    list::{Rows, Stage, line},
    rules,
    run::{self, Theory},
    sealed::Market,
};
use serde_json::Value;
use store::Data;

use crate::saved::{bits, lines};

const HERE: &str = env!("CARGO_MANIFEST_DIR");
/// How far T27's days may be from Node's, because it uses powers.
const TOLERANCE: f64 = 1e-12;

/// The market data. Without it these checks fail; they are never skipped.
pub fn data() -> Data {
    Data::find(Path::new(HERE)).unwrap()
}

/// What Node answered for one test.
#[derive(Debug)]
pub struct Saved(pub Value);

impl Saved {
    /// Refuses a file that holds anything from the sealed period.
    pub fn new(text: &str, market: Market) -> Result<Self, String> {
        let saved: Value = serde_json::from_str(text).map_err(|e| e.to_string())?;
        let seal = market.sealed_from();
        let sealed = |what: &str| Err(format!("the comparison file has {what} from the sealed period"));
        for stage in saved["stages"].as_object().ok_or("no stages")?.values() {
            if stage["last"].as_i64().ok_or("it doesn't say when its last bet ended")? >= seal {
                return sealed("a bet");
            }
            let years = |kind: &str| stage[kind].as_object().into_iter().flat_map(|years| years.keys());
            let last_year = Day::at(seal - 1).year();
            if years("bets")
                .chain(years("days"))
                .any(|y| y.parse::<i32>().is_ok_and(|y| y > last_year))
            {
                return sealed("a year");
            }
            if full_days(stage).iter().flatten().any(|d| d.0 >= seal) {
                return sealed("a day");
            }
        }
        Ok(Self(saved))
    }
}

/// Date, bets, gross, net and skill.
type FullDay = (i64, usize, f64, f64, Option<f64>);

fn full_days(stage: &Value) -> Option<Vec<FullDay>> {
    stage["full"].as_str().map(|text| serde_json::from_str(text).unwrap())
}

fn bet_line(b: &Bet) -> String {
    let skill = b.skill.map_or("-".into(), bits);
    format!(
        "{} {} {} {} {} {} {} {skill}",
        b.t,
        b.key,
        bits(b.side),
        bits(b.ret),
        bits(b.cost),
        b.start,
        b.end
    )
}

/// All of a bet but its return.
fn terms_line(b: &Bet) -> String {
    format!(
        "{} {} {} {} {} {}",
        b.t,
        b.key,
        bits(b.side),
        bits(b.cost),
        b.start,
        b.end
    )
}

fn day_line(d: &Date) -> String {
    format!(
        "{} {} {} {} {}",
        d.t,
        d.n,
        bits(d.gross),
        bits(d.net),
        d.skill.map_or("-".into(), bits)
    )
}

/// One fingerprint per year.
fn by_year<R>(rows: &[R], t: impl Fn(&R) -> i64, text: impl Fn(&R) -> String) -> BTreeMap<String, String> {
    let mut years: BTreeMap<String, Vec<String>> = BTreeMap::new();
    for row in rows {
        years
            .entry(Day::at(t(row)).year().to_string())
            .or_default()
            .push(text(row));
    }
    years.into_iter().map(|(year, rows)| (year, lines(&rows))).collect()
}

/// Looks the first difference up in the file that `lab.mjs --dump` writes.
fn first_difference(id: &str, stage: &str, bets: &[Bet], days: &[Date]) -> String {
    let again = format!("node rust/oracle/lab.mjs {id} --dump");
    let Ok(dump) = fs::read_to_string(format!("{HERE}/../../oracle/out/{id}-{stage}.txt")) else {
        return format!("for the first difference, run `{again}` and then this test again");
    };
    let ours = bets
        .iter()
        .map(bet_line)
        .chain([String::new()])
        .chain(days.iter().map(day_line));
    let mut pairs = dump.lines().zip(ours).enumerate();
    match pairs.find(|(_, (node, rust))| node != rust) {
        Some((i, (node, rust))) => format!("line {}:\n  Node {node}\n  Rust {rust}", i + 1),
        None => format!("one list is longer, or the lines are older than the saved file: run `{again}`"),
    }
}

/// Every bet and every day of every period this theory may open, and the recorded rows, letter for letter.
pub fn same_as_node<T: Theory>(theory: &T, world: &T::World, saved: &Saved) {
    let info = theory.info();
    let id = info.id;
    assert_eq!(saved.0["id"], id);
    let root = rules::repository(Path::new(HERE)).unwrap();
    let list = Rows::parse(&fs::read_to_string(root.join("lab/tests.jsonl")).unwrap()).unwrap();
    let opened = |stage: Stage| !saved.0["stages"][stage.name()].is_null();
    assert_eq!(
        (opened(Stage::Find), opened(Stage::Confirm)),
        (true, info.periods.confirm.is_some())
    );
    let bets = run::bets(theory, world, opened(Stage::Confirm)).unwrap();

    let compare = |stage: Stage, bets: &[Bet], pass: bool, result: &Value| {
        let name = stage.name();
        let node = &saved.0["stages"][name];
        // The list as it was: the marks depend on how many tests there were.
        let then = list.before(id, stage).unwrap();
        assert_eq!(
            (then.tests(), then.confirms()),
            counts(node),
            "{id} {name}: tests and survivors at the time"
        );
        let days = by_date(bets);
        let terms = serde_json::json!(by_year(bets, |b| b.t, terms_line));
        assert_eq!(terms, node["terms"], "{id} {name}: dates, names, sides and costs");
        match full_days(node) {
            Some(full) => near(id, name, &days, &full),
            None => {
                let ours = (by_year(bets, |b| b.t, bet_line), by_year(&days, |d| d.t, day_line));
                let same = serde_json::json!([ours.0, ours.1]) == serde_json::json!([node["bets"], node["days"]]);
                assert!(same, "{id} {name}: {}", first_difference(id, name, bets, &days));
            }
        }
        assert_eq!(line(result), node["result"], "{id} {name}");
        assert_eq!(
            line(result),
            line(&list.find(name, id).unwrap()["result"]),
            "{id} {name}: the recorded row"
        );
        assert_eq!(pass, node["pass"] == true, "{id} {name}: the verdict");
        assert_eq!(
            pass,
            list.find(name, id).unwrap()["pass"] == true,
            "{id} {name}: the recorded verdict"
        );
        println!(
            "{id} {name}: {} bets, {} days, {} tests at the time",
            bets.len(),
            days.len(),
            then.tests()
        );
    };
    let (find, first) = run::judge_find(&info, &bets.find);
    compare(Stage::Find, &bets.find, find.find.pass, &first);
    if let Some(confirm) = &bets.confirm {
        let then = list.before(id, Stage::Confirm).unwrap();
        let (both, second) = run::judge_confirm(&info, &bets, first["flip"].as_f64().unwrap(), &then).unwrap();
        compare(Stage::Confirm, confirm, both.pass, &second);
    }
}

fn counts(node: &Value) -> (usize, usize) {
    let count = |name: &str| node[name].as_u64().unwrap() as usize;
    (count("tests"), count("confirms"))
}

fn near(id: &str, stage: &str, days: &[Date], node: &[FullDay]) {
    assert_eq!(days.len(), node.len(), "{id} {stage}: days");
    let mut largest: f64 = 0.0;
    for (d, &(t, n, gross, net, skill)) in days.iter().zip(node) {
        assert_eq!((d.t, d.n, d.skill.is_some()), (t, n, skill.is_some()), "{id} {stage}");
        let pairs = [
            (d.gross, gross),
            (d.net, net),
            (d.skill.unwrap_or(0.0), skill.unwrap_or(0.0)),
        ];
        let off = pairs.iter().fold(0.0, |m: f64, (a, b)| m.max((a - b).abs()));
        assert!(
            off < TOLERANCE,
            "{id} {stage}: {} is {off:e} away from Node",
            Day::at(t)
        );
        largest = largest.max(off);
    }
    println!("{id} {stage}: at most {largest:e} away from Node");
}

/// A saved file is refused exactly from the sealed moment on.
pub fn refuses_sealed_files(good: &str, market: Market) {
    let seal = market.sealed_from();
    let with = |change: &dyn Fn(&mut Value)| {
        let mut file: Value = serde_json::from_str(good).unwrap();
        change(&mut file["stages"]["find"]);
        Saved::new(&file.to_string(), market)
    };
    let must_fail = |result: Result<Saved, String>| assert!(result.unwrap_err().contains("sealed"));
    with(&|stage| stage["last"] = (seal - 1).into()).unwrap();
    must_fail(with(&|stage| stage["last"] = seal.into()));
    let year = Day::at(seal - 1).year();
    with(&|stage| stage["bets"][year.to_string()] = "x".into()).unwrap();
    must_fail(with(&|stage| stage["bets"][(year + 1).to_string()] = "x".into()));
    must_fail(with(&|stage| stage["days"][(year + 1).to_string()] = "x".into()));
    with(&|stage| stage["full"] = format!("[[{},1,0,0,null]]", seal - 1).into()).unwrap();
    must_fail(with(&|stage| stage["full"] = format!("[[{seal},1,0,0,null]]").into()));
    assert!(
        with(&|stage| stage["last"] = Value::Null).is_err(),
        "a file without its last date is refused too"
    );
}

/// Changed future: in which kinds of other future did an earlier decision change?
pub fn leaks<T: Theory>(theory: &T, world: &T::World) -> Vec<Change> {
    let found = run::leak_check(theory, world);
    let kinds = [Change::Values, Change::Dates].into_iter();
    kinds
        .filter(|&kind| found.iter().any(|leak| leak.change == kind))
        .collect()
}
