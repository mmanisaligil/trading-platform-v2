//! T19 and T29 give in Rust what they gave in JavaScript, day by day, and T29 fill by fill.

#[path = "../../../oracle/gate.rs"]
mod gate;
#[path = "../../../oracle/saved.rs"]
mod saved;

use std::sync::LazyLock;

use gate::{Saved, data, leaks, refuses_sealed_files, same_as_node};
use jsnum::Seeded;
use lab_core::{
    clock::{Change, Future, World},
    day::{DAY, HOUR},
    judge::Judge,
    list::Stage,
    run::Theory,
    sealed::Market,
};
use lab_crypto::{
    dips::{Dips, Place, day},
    panel::Panel,
    rollout::Rollout,
};
use saved::bits;

const T19: &str = include_str!("T19.json");
const T29: &str = include_str!("T29.json");

static PANEL: LazyLock<Panel> = LazyLock::new(|| Rollout.load(&data().open_crypto()).unwrap());

fn saved(text: &str) -> Saved {
    Saved::new(text, Market::Crypto).unwrap()
}

#[test]
fn t19_every_bet_and_day() {
    same_as_node(&Rollout, &PANEL, &saved(T19));
}

/// The known result for today's judge.
#[test]
fn t29_every_day() {
    assert_eq!(Dips.info().judge, Judge::Today);
    same_as_node(&Dips, &PANEL, &saved(T29));
}

/// Which coins got orders on each day, busiest first, and every order that was filled.
#[test]
fn t29_every_list_and_fill() {
    let node = saved(T29);
    let periods = Dips.info().periods;
    let mut total = 0;
    for (stage, period) in [(Stage::Find, periods.find), (Stage::Confirm, periods.confirm.unwrap())] {
        let mut moments = Dips.moments(&PANEL);
        moments.retain(|&t| period.contains(t));
        let (mut lists, mut fills) = (Vec::new(), Vec::new());
        for (&t, picks) in moments.iter().zip(Dips.decide(&PANEL, &moments)) {
            for pick in picks {
                let join = |list: &[Place], text: &dyn Fn(&Place) -> String| {
                    list.iter().map(text).collect::<Vec<String>>().join(",")
                };
                let now = join(&pick.more.now, &|p| format!("{}:{}", p.sym, bits(p.fee)));
                let before = join(&pick.more.before, &|p| p.sym.clone());
                lists.push((t, format!("{t} {now} {before}")));
                for (place, f) in day(&PANEL, t, &pick.more).fills {
                    let Place { sym, fee } = &pick.more.now[place];
                    let text = format!("{t} {sym} {} {} {} {}", bits(*fee), f.bought, f.sold, bits(f.ret));
                    fills.push((t, text));
                }
            }
        }
        let name = stage.name();
        let node = &node.0["stages"][name];
        let years = |rows: &[(i64, String)]| serde_json::json!(gate::by_year(rows, |r| r.0, |r| r.1.clone()));
        assert_eq!(years(&lists), node["lists"], "{name}: the lists");
        assert_eq!(fills.len() as u64, node["fillCount"], "{name}");
        assert_eq!(years(&fills), node["fills"], "{name}: the fills");
        total += fills.len();
    }
    assert_eq!(total, 5185);
}

#[test]
fn t29_sees_no_future() {
    assert_eq!(leaks(&Dips, &PANEL), Vec::<&str>::new());
}

/// Both periods begin with an empty book, and the last day of each is left out.
#[test]
fn t29_keeps_its_periods_apart() {
    let periods = Dips.info().periods;
    let second = periods.confirm.unwrap();
    let moments = Dips.moments(&PANEL);
    assert_eq!(moments.len() as u64, saved(T29).0["moments"]);
    for t in [periods.find.to - DAY, second.to - DAY] {
        assert!(!moments.contains(&t));
    }
    let book = |t: i64| Dips.decide(&PANEL, &[t]).remove(0).remove(0).more;
    assert!(moments.contains(&second.from) && book(second.from).before.is_empty());
    assert!(!book(second.from + DAY).before.is_empty());
}

/// Every contract with its first hour and its number of hours, relisted ones apart.
#[test]
fn the_loaded_coins() {
    let coins: Vec<String> = PANEL
        .coins
        .iter()
        .map(|c| format!("{} {} {}", c.sym, c.first, c.hours()))
        .collect();
    for text in [T19, T29] {
        let node = saved(text).0["data"].clone();
        assert_eq!(coins.len() as u64, node["coins"].as_u64().unwrap());
        assert_eq!(saved::lines(&coins), node["hash"]);
    }
}

/// The leak check compares with other futures. These are the same ones as in the JavaScript, to the last bit: two in
/// a row, because they share their random numbers.
#[test]
fn the_other_futures_of_all_coins() {
    let node: serde_json::Value = serde_json::from_str(include_str!("futures.json")).unwrap();
    let mut rand = Seeded::new(17);
    for other in node["futures"].as_array().unwrap() {
        let cut = other["cut"].as_i64().unwrap();
        let world = PANEL.with_future(&mut Future::of(&*PANEL, cut, Change::Values, &mut rand));
        let mut bytes = Vec::new();
        for c in &world.coins {
            for list in [&c.bars.o, &c.bars.l, &c.bars.c, &c.bars.volume, &c.bars.trades] {
                bytes.extend(list.iter().flat_map(|x| x.to_le_bytes()));
            }
            bytes.extend(c.bill().iter().flat_map(|x| x.to_le_bytes()));
        }
        assert_eq!(saved::hash(bytes), other["hash"], "{cut}");
    }
}

#[test]
fn t19_sees_no_future() {
    assert_eq!(leaks(&Rollout, &PANEL), Vec::<&str>::new());
}

/// "Hours back" can't become hours ahead, however large the number.
#[test]
fn a_view_only_looks_back() {
    let (view, coin) = (PANEL.at(Panel::moment(20_000)), &PANEL.coins[0]);
    for ahead in [usize::MAX, usize::MAX - 5] {
        std::panic::catch_unwind(|| view.price(coin, ahead)).unwrap_err();
        std::panic::catch_unwind(|| view.volume(coin, ahead)).unwrap_err();
    }
}

#[test]
fn a_comparison_file_with_sealed_data_is_refused() {
    refuses_sealed_files(T19, Market::Crypto);
    refuses_sealed_files(T29, Market::Crypto);
}

#[test]
fn the_loaded_data_ends_before_the_sealed_date() {
    let seal = Market::Crypto.sealed_from();
    assert!(
        PANEL
            .coins
            .iter()
            .all(|c| Panel::moment(c.first + c.hours() as i64) <= seal)
    );
    assert!(Rollout.moments(&PANEL).iter().all(|t| t + HOUR < seal));
    assert!(Dips.moments(&PANEL).iter().all(|t| t + 2 * DAY < seal));
}
