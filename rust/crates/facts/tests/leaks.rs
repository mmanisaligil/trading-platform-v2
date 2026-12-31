//! Nothing knows the future. Everything after a moment is changed, cut off or moved, the table is built again, and no row up to
//! that moment may be another one. For every fact and for the list of busy coins, on made-up coins and on the real ones.

mod common;

use std::{collections::BTreeSet, path::Path, sync::LazyLock};

use common::{CHANGES, Change, DAY, HOUR, Rand, made_up, other};
use facts::{
    Table,
    coin::{At, Coin},
    columns::{self, Fact, Known},
    disk,
    inputs::Inputs,
    leaks::compare,
};

static REAL: LazyLock<Inputs> =
    LazyLock::new(|| disk::read(Path::new(env!("CARGO_MANIFEST_DIR"))).expect("the market data is there"));

/// How much of the past every fact needs, and some more, so that all of them are known at the cut.
const BEFORE: i64 = 130 * DAY;
const AFTER: i64 = 10 * DAY;

/// Builds a piece of the table around `cut` with several futures. Leaks stop it; the facts that a new future changed come back.
fn check(all: &Inputs, cut: i64, changes: &[Change], seed: u64) -> BTreeSet<String> {
    let midnight = cut.div_euclid(DAY) * DAY;
    let piece = all.slice((midnight - BEFORE).max(all.from), (midnight + AFTER).min(all.to));
    let table = Table::build(&piece);
    let mut moved = BTreeSet::new();
    for &change in changes {
        let found = compare(&table, &Table::build(&other(&piece, cut, change, &mut Rand(seed))), cut);
        assert_eq!(found.leaks, Vec::<String>::new(), "{change:?} from {cut} on");
        moved.extend(found.moved);
    }
    moved
}

/// Every fact but the clock's must answer to another future, or the check has looked at nothing.
fn all_moved(moved: &BTreeSet<String>) {
    let still: Vec<String> = columns::all()
        .into_iter()
        .filter(|f| f.known != Known::Clock && !moved.contains(&f.name))
        .map(|f| f.name)
        .collect();
    assert_eq!(still, Vec::<String>::new(), "never changed after the cut");
    assert!(moved.contains("the busy coins"));
}

#[test]
fn made_up_coins_in_every_future() {
    let inputs = made_up(16, 140);
    let mut moved = BTreeSet::new();
    for (i, hours) in [130 * 24, 131 * 24 + 7, 132 * 24 + 8, 133 * 24 + 23]
        .into_iter()
        .enumerate()
    {
        moved.extend(check(&inputs, inputs.from + hours * HOUR, &CHANGES, i as u64));
    }
    all_moved(&moved);
}

/// A random hour in each of eight stretches of the real years.
fn random_moments(part: u64) {
    let mut rand = Rand(20_261_231 + part);
    let mut moved = BTreeSet::new();
    for i in 0..4 {
        let days = 1461 - 10 - 125;
        let day = 125 + (days * (2 * i as usize + part as usize)) / 8 + rand.below(days / 8);
        let cut = disk::FROM + day as i64 * DAY + rand.below(24) as i64 * HOUR;
        moved.extend(check(
            &REAL,
            cut,
            &[Change::Values, CHANGES[1 + i as usize % 3]],
            part * 100 + i,
        ));
    }
    all_moved(&moved);
}

#[test]
fn real_coins_at_random_moments() {
    random_moments(0);
}

#[test]
fn real_coins_at_other_random_moments() {
    random_moments(1);
}

/// The hours at which a reader could know too much: just before a coin dies, inside a halt, when it comes back in new units, at a
/// settlement, at midnight when the busy coins are chosen anew, and an hour before that.
#[test]
fn real_coins_at_awkward_moments() {
    let table = Table::build(&REAL);
    let last_trade = |name: &str| {
        let coin = REAL.coins.iter().find(|c| c.name == name).unwrap();
        i64::from(coin.futures.iter().rfind(|b| b.trades > 0.0).unwrap().hour) * HOUR
    };
    let back = |name: &str| {
        let coin = table
            .coin(name)
            .unwrap_or_else(|| panic!("{name} came back in new units"));
        let price = table.fact("price-place-90d").unwrap();
        assert!((0..100).all(|h| price[table.at(coin, h)].is_nan()));
        let moves = table.fact("age-days").unwrap();
        let first = (0..table.hours.len())
            .find(|&h| !moves[table.at(coin, h)].is_nan())
            .unwrap();
        table.hours[first] - HOUR
    };
    let relisted = back("BNXUSDT#2");
    let settlement = disk::FROM + 700 * DAY + 8 * HOUR;
    let changes = [Change::Values, Change::Halts];
    for cut in [
        last_trade("LUNAUSDT") - 5 * HOUR,
        last_trade("LUNAUSDT") + 12 * HOUR,
        relisted - 20 * HOUR,
        relisted,
        settlement,
        settlement + 16 * HOUR,
        settlement + 15 * HOUR,
    ] {
        check(&REAL, cut, &changes, cut as u64);
    }
}

/// All years at once, with every third coin: a mean over all years would show in 2020 already.
#[test]
fn all_years_with_another_last_one() {
    let cut = disk::FROM + 1200 * DAY + 5 * HOUR;
    let mut third = REAL.clone();
    let mut k = 0;
    third.coins.retain(|c| {
        k += 1;
        k % 3 == 0 || ["BTCUSDT", "ETHUSDT"].contains(&c.name.as_str())
    });
    let found = compare(
        &Table::build(&third),
        &Table::build(&other(&third, cut, Change::Values, &mut Rand(5))),
        cut,
    );
    assert_eq!(found.leaks, Vec::<String>::new());
}

/// The same check on facts that do know too much. It has to find every one of them.
#[test]
fn planted_leaks_are_found() {
    fn tomorrow(list: Vec<f32>, hours: usize) -> Vec<f32> {
        (0..list.len())
            .map(|m| list.get(m + hours).copied().unwrap_or(f32::NAN))
            .collect()
    }
    let clean = |_: &facts::world::World, c: &Coin| c.moves(1);
    let planted = || {
        vec![
            Fact::planted("clean", clean),
            Fact::planted("next price", |_, c| tomorrow(c.moves(1), 1)),
            Fact::planted("next volume", |_, c| tomorrow(c.volume(24), 1)),
            Fact::planted("next futures buyers", |_, c| tomorrow(c.demand(At::Futures, 1), 1)),
            Fact::planted("next spot buyers", |_, c| tomorrow(c.demand(At::Spot, 1), 1)),
            Fact::planted("next spot price", |_, c| tomorrow(c.ahead_of_spot(1), 1)),
            Fact::planted("next premium", |_, c| tomorrow(c.premium(1), 1)),
            Fact::planted("next open interest", |_, c| tomorrow(c.open_interest_change(1), 1)),
            Fact::planted("next long/short ratio", |_, c| tomorrow(c.long_short(), 1)),
            Fact::planted("next settlement", |w, c| tomorrow(c.funding(w.start), 1)),
            Fact::planted("still trades in ten hours", |_, c| {
                let later = tomorrow(c.trade_count(1), 10);
                later.iter().map(|x| f32::from(x.is_nan())).collect()
            }),
            Fact::planted("average of all years", |_, c| {
                let list = c.moves(24);
                let known: Vec<f32> = list.iter().copied().filter(|x| !x.is_nan()).collect();
                let mean = known.iter().sum::<f32>() / known.len() as f32;
                list.iter().map(|x| x - mean).collect()
            }),
            Fact::planted("how old it will get", |_, c| {
                let last = c.moves(1).iter().rposition(|x| !x.is_nan()).unwrap_or(0);
                vec![last as f32; c.len()]
            }),
        ]
    };
    let inputs = made_up(12, 60);
    let cut = inputs.from + 50 * DAY + 8 * HOUR; // the settlement of 8 o'clock isn't known yet: it is stamped at 8 or just after
    let table = Table::with(&inputs, planted());
    let mut leaks = BTreeSet::new();
    for change in CHANGES {
        let found = compare(
            &table,
            &Table::with(&other(&inputs, cut, change, &mut Rand(3)), planted()),
            cut,
        );
        leaks.extend(found.leaks.iter().map(|l| l.split(',').next().unwrap().to_owned()));
    }
    let wanted: BTreeSet<String> = planted().into_iter().map(|f| f.name).filter(|n| n != "clean").collect();
    assert_eq!(leaks, wanted);
}
