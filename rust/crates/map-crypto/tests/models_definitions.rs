//! The words of the questions, computed a second time in the slow way, and the part of the register.

mod common;

use std::{collections::BTreeSet, fs, path::Path};

use common::models::shelf;
use facts::{Table, columns, full_years::FULL_YEARS, inputs::Inputs};
use lab_core::day::{DAY, HOUR};
use map_core::{Study, Work};
use map_crypto::models::{
    ask::{ALL, After, ask},
    described::{ENTRIES, kinds},
    made_up::{self, BACK, DEAD, Plant, QUIET, market},
    market::Shelf,
    register,
    rows::{Compared, columns as columns_of},
};

/// Bitcoin, Ether, B..., C...: the coins stand in the order of their names, as in the table.
fn raw<'a>(inputs: &'a Inputs, name: &str) -> &'a facts::inputs::RawCoin {
    let contract = name.split('#').next().unwrap();
    inputs.coins.iter().find(|c| c.name == contract).unwrap()
}

#[test]
fn a_move_begins_with_the_first_price_after_the_decision() {
    let inputs = market(Plant::Nothing, 4);
    let table = Table::build(&inputs);
    let study = Compared::new(ask("C03"), Shelf::given(inputs.clone()));
    let Work::Rows(rows) = study.work(None).unwrap() else {
        panic!()
    };
    let (mut quiet, mut late, mut checked) = (0, 0, 0);
    for row in rows.view().iter().step_by(7) {
        let name = &table.coins[row.key as usize];
        let bars = &raw(&inputs, name).futures;
        // The bar that begins at the decision. Without a trade in it there is no price in time.
        let hour = (row.t / HOUR) as i32;
        let at = |hour: i32| bars.binary_search_by_key(&hour, |b| b.hour).ok().map(|i| &bars[i]);
        let entry = at(hour).filter(|b| b.trades > 0.0);
        if entry.is_none() {
            assert!(row.y.is_nan(), "{name}: an old price counted as a new one at {}", row.t);
            quiet += 1;
            continue;
        }
        // The first price from four hours later on. A contract that never comes back is worth its last one.
        let new_units = name == &made_up::name(BACK) && !name.contains('#');
        let halt = (row.t.max(0) / HOUR) as i32;
        let next = (hour + 4..)
            .take(60 * 24)
            .find_map(|h| at(h).filter(|b| b.trades > 0.0));
        let Some(next) = next else { continue };
        if new_units && next.hour > halt + 30 {
            assert!(row.y.abs() < 3000.0, "{name} was held into its new units: {}", row.y);
            continue;
        }
        let gain = (f64::from(next.o) / f64::from(entry.unwrap().o) - 1.0) * 1e4;
        assert!(
            (gain - f64::from(row.y)).abs() < 0.02,
            "{name} at {}: {} and {gain}",
            row.t,
            row.y
        );
        assert_eq!(row.end, i64::from(next.hour) * HOUR, "{name} at {}", row.t);
        late += usize::from(next.hour > hour + 4);
        checked += 1;
    }
    assert!(
        quiet > 100 && late > 100 && checked > 50_000,
        "{quiet}, {late} and {checked}"
    );
    assert!(table.coins.contains(&made_up::name(QUIET)));
}

/// A week's volatility among the 90 days before the decision, and a fall of more than one unit.
#[test]
fn chances() {
    let inputs = market(Plant::Volume(0.3), 4);
    let table = Table::build(&inputs);
    let shelf = Shelf::given(inputs);
    let rows = |id: &str| match Compared::new(ask(id), shelf.clone()).work(None).unwrap() {
        Work::Rows(rows) => rows,
        Work::Points(_) => panic!(),
    };
    let week = table.fact("volatility-7d").unwrap();
    let mut happened = 0;
    let weeks = rows("D02");
    for row in weeks.view().iter().step_by(31).filter(|r| !r.y.is_nan()) {
        let now = table.at(row.key as usize, table.hour(row.t).unwrap());
        let next = week[now + 168];
        let before = &week[now + 1 - 2160..=now];
        let known = before.iter().filter(|x| !x.is_nan()).count();
        let lower = before.iter().filter(|x| **x < next).count();
        assert_eq!(row.y == 1.0, lower as f64 / known as f64 >= 0.8, "at {}", row.t);
        assert_eq!(row.end, row.t + 7 * DAY);
        happened += usize::from(row.y == 1.0);
    }
    assert!(happened > 20, "{happened}");
    let (unit, moved) = (table.fact("unit-1d").unwrap(), table.fact("move-1d").unwrap());
    let falls = rows("D03");
    let mut differ = 0;
    for row in falls.view().iter().filter(|r| !r.y.is_nan()) {
        let now = table.at(row.key as usize, table.hour(row.t).unwrap());
        // From close to close instead of from the first price on: nearly always the same.
        differ += usize::from((row.y == 1.0) != (moved[now + 24] < -unit[now]));
    }
    assert!(differ * 100 < falls.len(), "{differ} of {}", falls.len());
}

#[test]
fn the_register_fits_the_code_and_the_table() {
    let file = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../docs/research/map/register/models.json");
    let on_disk = fs::read_to_string(&file).unwrap().replace("\r\n", "\n");
    assert!(
        on_disk == register::part(),
        "write it again: cargo run -p map-crypto --example models -- register"
    );
    let register = register::read();
    let ids: Vec<&str> = register.questions.iter().map(|q| &q.id[..]).collect();
    let studies = map_crypto::models::studies();
    assert_eq!(ids, studies.iter().map(|s| s.id()).collect::<Vec<_>>());
    assert_eq!(ids.len(), 35);
    let table: BTreeSet<String> = columns::all().into_iter().map(|f| f.name).collect();
    for (study, question) in studies.iter().zip(&register.questions) {
        assert_eq!(
            study.facts(),
            (question.base.clone(), question.new.clone()),
            "{}",
            question.id
        );
        for column in question.base.iter().chain(&question.new).flat_map(|f| columns_of(f)) {
            assert!(table.contains(column), "{}: {column}", question.id);
        }
        assert_eq!(question.model(), register::model(ask(&question.id)), "{}", question.id);
    }
    let described: Vec<&str> = register.described.iter().map(|d| &d.id[..]).collect();
    assert_eq!(described, ENTRIES.map(|e| e.0));
    let written = map_crypto::models::described();
    assert_eq!(described, written.iter().map(|d| d.id()).collect::<Vec<_>>());
}

/// Study Z holds every fact with full years once, and none without. So do the kinds.
#[test]
fn all_full_years_and_nothing_else() {
    let full: BTreeSet<&str> = FULL_YEARS.iter().copied().collect();
    for a in ALL.iter().filter(|a| a.study() == 'Z' || a.after == After::Trades) {
        let plain: Vec<&String> = a.facts().filter(|f| !f.starts_with("rank(")).collect();
        assert_eq!(plain.len(), full.len(), "{}", a.id);
        assert_eq!(plain.iter().map(|f| &f[..]).collect::<BTreeSet<_>>(), full, "{}", a.id);
    }
    for a in ALL.iter().filter(|a| ["C16", "C17"].contains(&a.id)) {
        assert!(
            a.new.iter().all(|f| full.contains(&f[..])) && a.new.len() == 15,
            "{:?}",
            a.new
        );
    }
    let kinds = kinds();
    let names: Vec<&str> = kinds.iter().flatten().map(|n| &n[..]).collect();
    assert_eq!(names.len(), full.len());
    assert_eq!(names.into_iter().collect::<BTreeSet<_>>(), full);
}

#[test]
fn a_market_of_its_own_for_every_test() {
    // The same seed gives the same market, another one another.
    let (a, b, c) = (
        market(Plant::Nothing, 1),
        market(Plant::Nothing, 1),
        market(Plant::Nothing, 2),
    );
    assert!(a.coins == b.coins && a.coins != c.coins);
    drop(shelf(Plant::Nothing, 1));
}

/// The market has an outcome on every day, whatever coin happens to stand first: here one that dies, and after it one that began in
/// October 2020 and has no 90 days behind it for a long time.
#[test]
fn the_market_doesn_t_hang_on_one_coin() {
    let mut inputs = market(Plant::Nothing, 4);
    for (k, first) in [(DEAD, "A0USDT"), (QUIET, "A1USDT")] {
        let coin = inputs.coins.iter_mut().find(|c| c.name == made_up::name(k)).unwrap();
        first.clone_into(&mut coin.name);
    }
    inputs.coins.sort_by(|a, b| a.name.cmp(&b.name));
    let shelf = Shelf::given(inputs);
    for id in ["D09", "D10", "D14"] {
        let Work::Rows(rows) = Compared::new(ask(id), shelf.clone()).work(None).unwrap() else {
            panic!()
        };
        let rows = rows.view();
        let whole = || {
            rows.iter()
                .filter(|r| r.base.iter().chain(r.new).all(|x| x.is_finite()))
        };
        assert_eq!(
            whole().filter(|r| r.y.is_nan()).count(),
            0,
            "{id}, of {}",
            whole().count()
        );
        assert!(whole().count() > 1300, "{id}: {}", whole().count());
    }
}
