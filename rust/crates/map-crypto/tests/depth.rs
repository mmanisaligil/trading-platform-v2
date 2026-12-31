//! C11 and C12 on made-up coins whose answer is known.

mod common;

use std::{fs, path::PathBuf, sync::Arc};

use common::{found_leaks, judge, question, slope};
use facts::{
    disk::deepen,
    inputs::{Deep, Hourly, Inputs, RawCoin},
};
use lab_core::day::{DAY, Day, HOUR};
use map_core::{Study, Work, numbers::Rng};
use map_crypto::depth::{Asked, Orders, Snapshot, Source, Trick, by_the_hour, level};
use store::Data;

const PART: &str = include_str!("../../../../docs/research/map/register/C-depth.json");
const FROM: i64 = Day::of(2022, 11, 1).start();
const TO: i64 = Day::of(2024, 1, 1).start();
const MINUTE: i64 = 60_000;

struct Made(Arc<Inputs>);

impl Source for Made {
    fn inputs(&self) -> Result<Arc<Inputs>, String> {
        Ok(self.0.clone())
    }
    fn words(&self) -> Result<String, String> {
        Ok("made up".into())
    }
}

/// Twelve coins that walk at random by 50 bp an hour. In the hour after a snapshot a coin moves `below` bp more for each scatter of the
/// depth below the price, and `back` bp for each scatter of what came back.
fn inputs(below: f64, back: f64) -> Inputs {
    let names = [
        "BTCUSDT", "ETHUSDT", "AAAUSDT", "BBBUSDT", "CCCUSDT", "DDDUSDT", "EEEUSDT", "FFFUSDT", "GGGUSDT", "HHHUSDT",
        "IIIUSDT", "JJJUSDT",
    ];
    let coins = names.iter().enumerate().map(|(k, name)| {
        let mut rng = Rng::new(k as u64);
        let mut coin = RawCoin {
            name: (*name).into(),
            ..RawCoin::default()
        };
        let (mut price, mut expected) = (100.0f64, 0.0);
        for hour in (FROM / HOUR) as i32..(TO / HOUR) as i32 {
            let open = price;
            price *= ((expected + 50.0 * rng.normal()) / 10_000.0).exp();
            let dollars = 1e6 * (0.5 * rng.normal()).exp();
            coin.futures.push(Hourly {
                hour,
                o: open as f32,
                h: open.max(price) as f32,
                l: open.min(price) as f32,
                c: price as f32,
                dollars: dollars as f32,
                trades: 100.0,
                bought: (dollars * rng.draw()) as f32,
            });
            let (z, b) = (rng.normal(), rng.normal());
            expected = below * z + back * b;
            if i64::from(hour) * HOUR >= Day::of(2023, 1, 1).start() {
                coin.depth.push(Deep {
                    hour,
                    below: (1e6 * (0.3 * z).exp()) as f32,
                    above: (1e6 * (0.3 * rng.normal()).exp()) as f32,
                    back: (0.5 + 0.2 * b) as f32,
                });
            }
        }
        coin
    });
    Inputs {
        from: FROM,
        to: TO,
        coins: coins.collect(),
    }
}

fn made(inputs: Inputs) -> Arc<dyn Source> {
    Arc::new(Made(Arc::new(inputs)))
}

#[test]
fn a_planted_effect_of_depth_is_found() {
    let source = made(inputs(8.0, 0.0));
    let study = Orders::new(Asked::Depth, source.clone());
    let work = study.work(None).unwrap();
    // One scatter of the planted signal is 0.3 in the logarithm of the depth below.
    assert!((slope(&work, 0) * 0.3 - 8.0).abs() < 1.0, "{}", slope(&work, 0) * 0.3);
    assert!((slope(&work, 1) * 0.3).abs() < 1.0);
    let judged = judge(&study, &question(PART, "C11"));
    assert!(
        judged.answer.p < 0.001 && judged.answer.mean > 4.0,
        "{:?}",
        judged.answer
    );
    assert_eq!(judged.answer.days, 184);
    let other = judge(&Orders::new(Asked::Back, source), &question(PART, "C12"));
    assert!(other.answer.p > 0.01, "{}", other.answer.p);
}

#[test]
fn what_came_back_is_found_against_its_direction_too() {
    let source = made(inputs(0.0, -8.0));
    let study = Orders::new(Asked::Back, source);
    let judged = judge(&study, &question(PART, "C12"));
    assert!((slope(&study.work(None).unwrap(), 0) * 0.2 + 8.0).abs() < 1.0);
    assert!(
        judged.answer.p < 0.001 && judged.answer.mean > 4.0,
        "{:?}",
        judged.answer
    );
    assert_eq!(judged.compared.unwrap().direction, Some(-1));
}

#[test]
fn nothing_is_found_where_nothing_is_and_no_leak() {
    let source = made(inputs(0.0, 0.0));
    for (asked, id) in [(Asked::Depth, "C11"), (Asked::Back, "C12")] {
        let q = question(PART, id);
        let mut study = Orders::new(asked, source.clone());
        let judged = judge(&study, &q);
        assert!(judged.answer.p > 0.01, "{id}: {}", judged.answer.p);
        assert_eq!(found_leaks(&study, &q), Vec::<String>::new());
        study.trick = Trick::NextHour;
        assert!(found_leaks(&study, &q).iter().any(|l| l.contains("a fact")), "{id}");
    }
}

/// The y of one coin at one moment.
fn result(inputs: Inputs, coin: usize, t: i64) -> Option<(i64, f32)> {
    let Work::Rows(rows) = Orders::new(Asked::Depth, made(inputs)).work(None).unwrap() else {
        panic!()
    };
    let view = rows.view();
    let row = view.iter().find(|r| r.t == t && (r.key / 16) as usize == coin)?;
    Some((row.end - t, row.y))
}

#[test]
fn entry_is_at_the_first_price_after_the_decision() {
    let t = Day::of(2023, 5, 3).start() + 7 * HOUR;
    let hour = ((t - FROM) / HOUR) as usize;
    let changed = |f: &dyn Fn(&mut Vec<Hourly>)| {
        let mut all = inputs(0.0, 0.0);
        f(&mut all.coins[3].futures);
        result(all, 3, t).unwrap()
    };
    let (end, usual) = changed(&|_| {});
    assert_eq!(end, HOUR);
    // The bar before the decision ends far away from the first price after it: that price counts.
    let jumped = changed(&|bars| {
        bars[hour - 1].c *= 2.0;
        bars[hour - 1].h *= 2.0;
    });
    assert_eq!(jumped, (HOUR, usual));
    // No trade in the hour in which it should be sold: sold an hour later.
    let late = changed(&|bars| {
        bars.remove(hour + 1);
    });
    assert_eq!(late.0, 2 * HOUR);
    // No trade in the hour in which it should be bought.
    assert!(
        changed(&|bars| {
            bars.remove(hour);
        })
        .1
        .is_nan()
    );
}

#[test]
fn nobody_buys_the_old_contract_and_sells_the_new_one() {
    let halt = ((Day::of(2023, 8, 3).start() - FROM) / HOUR) as usize;
    let mut all = inputs(0.0, 0.0);
    let bars = &mut all.coins[4].futures;
    for b in &mut bars[halt + 100..] {
        for x in [&mut b.o, &mut b.h, &mut b.l, &mut b.c] {
            *x /= 100.0;
        }
    }
    bars.drain(halt..halt + 100);
    let Work::Rows(rows) = Orders::new(Asked::Depth, made(all)).work(None).unwrap() else {
        panic!()
    };
    let units: Vec<(u32, f32)> = (rows.view().iter())
        .filter(|r| r.key / 16 == 4)
        .map(|r| (r.key % 16, r.y))
        .collect();
    assert!(units.iter().any(|u| u.0 == 2), "the new contract is there");
    assert!(units.iter().all(|u| u.1.is_nan() || u.1.abs() < 1000.0));
}

fn snapshots(change: impl Fn(&mut Vec<Snapshot>)) -> Deep {
    // 100 on each side; at minute 20 half of both is gone, at 30 half of that is back; at minute 55 nearly all is gone.
    let mut rows: Vec<Snapshot> = (0..60)
        .map(|m| match m {
            20..=29 => (50.0, 50.0),
            30..=54 => (75.0, 75.0),
            55.. => (1.0, 2.0),
            _ => (100.0, 100.0),
        })
        .collect();
    change(&mut rows);
    by_the_hour(FROM, &rows)[0]
}

#[test]
fn the_loss_and_its_return_both_end_before_the_decision() {
    let deep = snapshots(|_| {});
    // The larger loss at minute 55 can't be followed for ten minutes before the hour ends.
    assert_eq!((deep.below, deep.above, deep.back), (1.0, 2.0, 0.5));
    assert_eq!(i64::from(deep.hour) * HOUR, FROM);
    // At minute 49 it can: ten minutes later is the last snapshot of the hour.
    let last = snapshots(|r| r[49..].fill((1.0, 1.0)));
    assert_eq!(last.back, 0.0);
    // Six missing snapshots are few enough, seven aren't.
    assert_eq!(snapshots(|r| r[..6].fill((f32::NAN, f32::NAN))).back, 0.5);
    assert!(snapshots(|r| r[..7].fill((f32::NAN, f32::NAN))).back.is_nan());
    assert!(snapshots(|r| r.fill((5.0, 5.0))).back.is_nan(), "nothing was lost");
}

#[test]
fn an_empty_level_is_missing_and_not_zero() {
    // One side is empty for a minute: that isn't a loss of everything, and not a return of everything either.
    let empty = snapshots(|r| r[40] = (level(0.0), 75.0));
    assert_eq!(empty.back, 0.5);
    let at_the_end = snapshots(|r| r[59] = (level(0.0), 2.0));
    assert!(at_the_end.below.is_nan() && at_the_end.above == 2.0);

    let mut all = inputs(0.0, 0.0);
    let t = Day::of(2023, 9, 5).start() + 5 * HOUR;
    let place = all.coins[2]
        .depth
        .iter()
        .position(|d| i64::from(d.hour) * HOUR == t - HOUR)
        .unwrap();
    all.coins[2].depth[place].below = level(0.0);
    let Work::Rows(rows) = Orders::new(Asked::Depth, made(all)).work(None).unwrap() else {
        panic!()
    };
    let facts = |t: i64| -> Vec<bool> {
        let view = rows.view();
        let row = view.iter().find(|r| r.t == t && r.key / 16 == 2).unwrap();
        row.new.iter().map(|x| x.is_nan()).collect()
    };
    assert_eq!(facts(t), [true, false, true, false]);
    assert_eq!(facts(t + HOUR), [false, false, true, false]);
}

struct Folder(PathBuf);

impl Drop for Folder {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

/// Where no level is empty, these are the numbers of the common table. Where one is, the table takes it for zero.
#[test]
fn the_same_as_the_common_table_but_for_empty_levels() {
    let folder = Folder(std::env::temp_dir().join(format!("map depth {}", std::process::id())));
    fs::create_dir_all(folder.0.join("equity")).unwrap();
    fs::create_dir_all(folder.0.join("map/depth")).unwrap();
    fs::write(folder.0.join("equity/calendar.json"), "{}").unwrap();
    let start = Day::of(2023, 1, 1).start();
    let read = |empty: bool| {
        let mut rng = Rng::new(5);
        let mut bytes = b"MAPGRID1".to_vec();
        bytes.extend([start, MINUTE, 21].into_iter().flat_map(i64::to_le_bytes));
        for m in 0..3 * DAY / MINUTE {
            let gone = m % 97 == 0;
            let mut row = [0f32; 21];
            row[0] = if gone { f32::NAN } else { 31.0 };
            for x in &mut row[1..] {
                *x = if gone {
                    f32::NAN
                } else {
                    (1e5 * rng.normal().exp()) as f32
                };
            }
            if empty && m % 60 == 59 {
                row[15] = 0.0;
            }
            bytes.extend(row.into_iter().flat_map(f32::to_le_bytes));
        }
        fs::write(folder.0.join("map/depth/AAAUSDT.bin"), bytes).unwrap();
        let map = Data::at(&folder.0).unwrap().open_map();
        let series = map.depth("AAAUSDT").unwrap().unwrap();
        let minutes: Vec<Snapshot> = (series.rows().iter())
            .map(|r| (level(r.dollars_below[0]), level(r.dollars_above[0])))
            .collect();
        let bits = |all: Vec<Deep>| -> Vec<_> {
            (all.iter())
                .map(|d| (d.hour, d.below.to_bits(), d.above.to_bits(), d.back.to_bits()))
                .collect()
        };
        (bits(by_the_hour(start, &minutes)), bits(deepen(&series)))
    };
    let (mine, table) = read(false);
    assert_eq!(mine.len(), 72);
    assert_eq!(mine, table);
    let (mine, table) = read(true);
    assert_eq!(
        (f32::from_bits(table[3].1), f32::from_bits(mine[3].1).is_nan()),
        (0.0, true)
    );
}
