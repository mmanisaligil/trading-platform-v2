//! A study that looks into the future is noticed, however little it sees of it.

use lab_core::day::{DAY, Day, HOUR};
use map_core::{
    Future, Point, Question, Register, Row, Rows, Study, Trade, Work,
    numbers::Rng,
    sees,
    study::{fingerprint, fits, leaks},
};

fn question(id: &str) -> Question {
    let register = Register::parse(include_str!("made-up/register.json")).unwrap();
    Question {
        base: vec!["last".into()],
        new: vec!["new".into()],
        ..register.question(id).unwrap().clone()
    }
}

#[derive(Clone, Copy, PartialEq)]
enum Fault {
    None,
    /// The new fact becomes known a second after the decision.
    SecondLate,
    /// The fact is scaled with the scatter of all four years.
    WholePeriod,
    /// Moments are chosen by what came after them.
    Chosen,
    /// The study ignores the future it is given.
    Deaf,
}

struct Made(Fault);

/// Every three hours, one coin.
impl Study for Made {
    fn id(&self) -> &str {
        "A04"
    }

    fn facts(&self) -> (Vec<String>, Vec<String>) {
        (vec!["last".into()], vec!["new".into()])
    }

    fn work(&self, future: Option<&Future>) -> Result<Work, String> {
        let future = future.filter(|_| self.0 != Fault::Deaf);
        let start = Day::of(2020, 1, 1).start();
        let price = |i: i64| {
            let known = start + i * 3 * HOUR;
            let price = 100.0 * f64::exp(0.02 * Rng::new(i as u64).normal());
            sees(future, known, 0, price)
        };
        let count = 1460 * 8;
        let scatter = match self.0 {
            Fault::WholePeriod => (0..count).filter_map(price).map(|v| v * v).sum::<f64>(),
            _ => 1.0,
        };
        let mut rows = Rows::new(1, 1);
        for i in 1..count - 1 {
            let t = start + i * 3 * HOUR;
            let Some(last) = price(i) else { continue };
            let late = i64::from(self.0 == Fault::SecondLate) * 1000;
            let new = sees(future, t + late, 1, Rng::new(!i as u64).normal());
            let next = price(i + 1).map(|next| next / last - 1.0);
            if self.0 == Fault::Chosen && next.is_some_and(|n| n < 0.0) {
                continue;
            }
            rows.push(Row {
                t,
                end: t + 3 * HOUR,
                key: 0,
                base: &[(last / scatter) as f32],
                new: &[new.map_or(f32::NAN, |v| v as f32)],
                y: next.map_or(f32::NAN, |v| v as f32),
            });
        }
        Ok(Work::Rows(rows))
    }

    fn data(&self) -> String {
        "made up".into()
    }
}

#[test]
fn every_kind_of_leak_is_noticed() {
    for (fault, words) in [
        (Fault::SecondLate, "a fact"),
        (Fault::WholePeriod, "a fact"),
        (Fault::Chosen, "decision"),
        (Fault::Deaf, "nothing at all"),
    ] {
        let study = Made(fault);
        let found = leaks(&study, &study.work(None).unwrap()).unwrap();
        assert!(found.iter().any(|f| f.contains(words)), "{words}: {found:?}");
    }
    let clean = Made(Fault::None);
    assert_eq!(leaks(&clean, &clean.work(None).unwrap()).unwrap(), Vec::<String>::new());
}

/// Buys or sells for three hours by a fact that becomes known `late` milliseconds after the decision.
struct Sided {
    late: i64,
}

impl Study for Sided {
    fn id(&self) -> &str {
        "F01"
    }

    fn work(&self, future: Option<&Future>) -> Result<Work, String> {
        let start = Day::of(2020, 1, 1).start();
        let trade = |i: i64| {
            let t = start + i * 3 * HOUR;
            let side = sees(future, t + self.late, 0, Rng::new(i as u64).normal())?.signum();
            let gain = sees(future, t + 3 * HOUR, 1, Rng::new(!i as u64).normal())?;
            let point = Point {
                t,
                end: t + 3 * HOUR,
                key: 0,
                better: side * gain,
            };
            let decided = vec![side];
            Some(Trade { point, decided })
        };
        Ok(Work::Trades((0..1460 * 8).filter_map(trade).collect()))
    }

    fn data(&self) -> String {
        "made up".into()
    }
}

/// Its result shows a late fact only when the trade is over, and the fact is known by then. What it decided shows it at once.
#[test]
fn a_trade_that_knows_its_side_too_late_is_noticed() {
    let found = |late: i64| {
        let study = Sided { late };
        leaks(&study, &study.work(None).unwrap()).unwrap()
    };
    assert_eq!(found(0), Vec::<String>::new());
    assert!(found(1000).iter().any(|f| f.contains("a fact")), "{:?}", found(1000));
}

#[test]
fn work_that_does_not_fit_is_refused() {
    let q = question("A04");
    let study = Made(Fault::None);
    let work = study.work(None).unwrap();
    fits(&study, &q, &work).unwrap();
    let renamed = Question {
        new: vec!["other".into()],
        ..q.clone()
    };
    assert!(fits(&study, &renamed, &work).unwrap_err().contains("aren't the ones"));
    let swapped = Question {
        new: q.base.clone(),
        base: q.new.clone(),
        ..q.clone()
    };
    assert!(fits(&study, &swapped, &work).is_err(), "the order counts too");

    let events = question("F01");
    let at = |t: i64, better: f64| Trade {
        point: Point {
            t,
            end: t + DAY,
            key: 0,
            better,
        },
        decided: vec![1.0],
    };
    let day = |y, m, d| Day::of(y, m, d).start();
    let check = |trades: Vec<Trade>| fits(&study, &events, &Work::Trades(trades));
    check(vec![at(day(2020, 5, 5), 1.0)]).unwrap();
    let silent = Trade {
        decided: Vec::new(),
        ..at(day(2020, 5, 5), 1.0)
    };
    for (trades, why) in [
        (vec![silent], "what was decided"),
        (vec![at(day(2024, 1, 1), 1.0)], "outside"),
        (vec![at(day(2019, 12, 31), 1.0)], "outside"),
        (vec![at(day(2023, 12, 31) + 1, 1.0)], "after the years"),
        (vec![at(day(2020, 5, 5), 1.0), at(day(2020, 5, 5), 2.0)], "twice"),
        (vec![at(day(2020, 5, 5), f64::NAN)], "number"),
        (vec![], "no moments"),
    ] {
        assert!(check(trades).unwrap_err().contains(why), "{why}");
    }
    assert!(fits(&study, &events, &work).unwrap_err().contains("wrong kind"));
    assert!(fits(&study, &q, &Work::Trades(vec![at(day(2020, 5, 5), 1.0)])).is_err());
}

#[test]
fn the_fingerprint_sees_every_number() {
    let print = |better: f64, side: f64| {
        let point = Point {
            t: 0,
            end: 1,
            key: 0,
            better,
        };
        let decided = vec![side];
        fingerprint(&Work::Trades(vec![Trade { point, decided }]))
    };
    assert_eq!(print(1.0, 1.0), print(1.0, 1.0));
    assert_ne!(print(1.0, 1.0), print(1.0 + f64::EPSILON, 1.0));
    assert_ne!(print(1.0, 1.0), print(1.0, -1.0));
}
