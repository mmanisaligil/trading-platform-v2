//! Made-up test histories on a copy of the real list: Rust accepts and refuses the same steps as the JavaScript lab
//! and adds the same lines. `rust/oracle/histories.mjs` made `histories.json` and describes the theories.

#[path = "../../../oracle/saved.rs"]
mod saved;

use std::{
    fs,
    panic::{AssertUnwindSafe, catch_unwind},
    path::{Path, PathBuf},
    sync::LazyLock,
};

use jsnum::Seeded;
use lab_core::{
    clock::{Future, Row, Series, World},
    day::DAY,
    judge::Judge,
    list::{TestList, line},
    run::{Info, Outcome, Pick, Theory, run_confirm, run_find},
    sealed::{Market, Period, Periods},
};
use serde_json::Value;

static NODE: LazyLock<Value> = LazyLock::new(|| serde_json::from_str(include_str!("histories.json")).unwrap());
static LIST: LazyLock<String> = LazyLock::new(|| {
    let file = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../lab/tests.jsonl");
    let text = fs::read_to_string(file).unwrap().replace("\r\n", "\n");
    // The list only grows. The marks depend on how many tests it holds, so both languages begin with the same lines.
    let lines = NODE["lines"].as_u64().unwrap() as usize;
    text.split_inclusive('\n').take(lines).collect()
});

const AHEAD: i64 = DAY;
const MIDDLE: i64 = 400;
const DAYS: i64 = 700;

#[derive(Clone, Copy, Debug)]
struct Turn {
    known: i64,
    r: f64,
    side: f64,
}

impl Row for Turn {
    fn known(&self) -> i64 {
        self.known
    }
    fn scaled(&self, factor: &mut dyn FnMut() -> f64) -> Self {
        Self {
            r: self.r * factor(),
            side: self.side * factor(),
            ..*self
        }
    }
    fn moved(&self, by: i64) -> Self {
        Self {
            known: self.known + by,
            ..*self
        }
    }
}

struct Turns(Series<Turn>);

impl World for Turns {
    fn next(&self, cut: i64) -> Option<i64> {
        self.0.next(cut)
    }
    fn with_future(&self, future: &mut Future) -> Self {
        Self(self.0.with_future(future))
    }
}

struct MadeUp {
    id: &'static str,
    crash: bool,
}

impl MadeUp {
    fn setting(&self, name: &str) -> &'static Value {
        &NODE["theories"][self.id][name]
    }

    fn made_up(&self) -> Turns {
        let number = |name| self.setting(name).as_f64().unwrap();
        let mut g = Seeded::new(number("seed") as u32);
        let mut before = 0.0;
        let row = |i: i64| {
            let effect = number(if i < MIDDLE { "find" } else { "confirm" });
            let r = (g.draw() + g.draw() - 1.0) * 0.02 + before * effect;
            before = if g.draw() < 0.5 { -1.0 } else { 1.0 };
            Turn {
                known: (i + 1) * DAY,
                r,
                side: before,
            }
        };
        Turns(Series::new(Market::Stocks, (0..DAYS).map(row).collect()))
    }
}

impl Theory for MadeUp {
    type Data = ();
    type World = Turns;
    type More = ();

    fn info(&self) -> Info {
        let day = |d: i64| d * DAY;
        Info {
            id: self.id,
            round: 99,
            title: format!("Made up: {}", self.id).leak(),
            market: Market::Stocks,
            periods: Periods {
                find: Period {
                    from: 0,
                    to: day(MIDDLE),
                },
                confirm: Some(Period {
                    from: day(MIDDLE),
                    to: day(DAYS + 1),
                }),
            },
            block: 5,
            two_sided: *self.setting("sided") == 2,
            judge: Judge::Today,
        }
    }

    fn load(&self, _: &()) -> Result<Turns, String> {
        Ok(self.made_up())
    }

    fn moments(&self, world: &Turns) -> Vec<i64> {
        let rows = world.0.finished();
        rows[..rows.len() - 1].iter().map(Row::known).collect()
    }

    fn decide(&self, world: &Turns, moments: &[i64]) -> Vec<Vec<Pick<()>>> {
        assert!(!self.crash, "the power went off");
        let ahead = if *self.setting("peek") == true { AHEAD } else { 0 };
        let side = |t: i64| world.0.at((t + ahead).min(DAYS * DAY)).last().unwrap().side;
        moments
            .iter()
            .map(|&t| {
                vec![Pick {
                    key: "X".into(),
                    side: side(t),
                    more: (),
                }]
            })
            .collect()
    }

    fn rival(&self, _: &Turns, moments: &[i64]) -> Option<Vec<Vec<Pick<()>>>> {
        let long = || {
            vec![Pick {
                key: "X".into(),
                side: 1.0,
                more: (),
            }]
        };
        (*self.setting("rival") == true).then(|| moments.iter().map(|_| long()).collect())
    }

    fn outcome(&self, world: &Turns, t: i64, _: &Pick<()>) -> Option<Outcome> {
        let ret = world.0.finished()[(t / DAY) as usize].r;
        Some(Outcome {
            ret,
            cost: 0.0002,
            start: None,
            end: t + DAY,
            base: None,
        })
    }
}

/// A folder with a copy of the real list and a file of rules for each theory.
struct Lab {
    dir: PathBuf,
    list: TestList,
}

fn rules(file: &str) -> String {
    format!("the rules of {file}\nand more of them\n")
}

impl Lab {
    fn new(name: &str) -> Self {
        let dir = std::env::temp_dir().join(format!("histories {} {name}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("tests.jsonl"), &*LIST).unwrap();
        for id in ["shared"]
            .into_iter()
            .chain(NODE["theories"].as_object().unwrap().keys().map(String::as_str))
        {
            fs::write(dir.join(format!("{id}.txt")), rules(&format!("{id}.txt"))).unwrap();
        }
        Self {
            list: TestList::new(&dir.join("tests.jsonl"), &dir, None),
            dir,
        }
    }

    fn text(&self) -> String {
        fs::read_to_string(self.dir.join("tests.jsonl")).unwrap()
    }

    /// Takes one step. An error, or a panic in a theory, is a refusal.
    fn take(&self, what: &str, on: &'static str) -> Result<(), String> {
        let theory = MadeUp {
            id: on,
            crash: what == "crash",
        };
        let write = |text: String| fs::write(self.dir.join(on), text).map_err(|e| e.to_string());
        match what {
            "lock" => self
                .list
                .lock(&theory.info(), &["shared.txt".into(), format!("{on}.txt")])
                .map(drop),
            "find" => run_find(&theory, &theory.made_up(), &self.list).map(drop),
            "confirm" => run_confirm(&theory, &theory.made_up(), &self.list).map(drop),
            "crash" => catch_unwind(AssertUnwindSafe(|| {
                run_find(&theory, &theory.made_up(), &self.list).map(drop)
            }))
            .unwrap_or_else(|_| Err("it stopped".into())),
            "void" => self.list.void(on, "made up").map(drop),
            "note" => self.list.note(on, "made up").map(drop),
            "edit" => write(format!("{}changed\n", rules(on))),
            "endings" => write(rules(on).replace('\n', "\r\n")),
            "restore" => write(rules(on)),
            "remove" => fs::remove_file(self.dir.join(on)).map_err(|e| e.to_string()),
            "half" => self.write_list(self.text() + "{\"event\":\"find\",\"id\":\"strong\",\"ha"),
            "mend" => self.write_list(self.text().rsplit_once('\n').unwrap().0.to_owned() + "\n"),
            _ => panic!("no such step: {what}"),
        }
    }

    fn write_list(&self, text: String) -> Result<(), String> {
        fs::write(self.dir.join("tests.jsonl"), text).map_err(|e| e.to_string())
    }
}

/// What Rust adds beyond the JavaScript line, apart from the time: the language of a lock.
fn without_extras(added: &str) -> String {
    let mut row: serde_json::Map<String, Value> = serde_json::from_str(added).unwrap();
    row.shift_remove("at").expect("every line has its time");
    if row["event"] == "lock" {
        assert_eq!(row.shift_remove("lang"), Some("rust".into()));
    }
    line(&Value::Object(row))
}

#[test]
fn the_comparison_started_from_the_same_list() {
    assert_eq!(
        saved::hash(&*LIST),
        NODE["list"],
        "an old line of the test list has changed"
    );
}

/// Every history of the file, side by side.
#[test]
fn the_same_steps_are_accepted_and_refused() {
    let histories = NODE["histories"].as_object().unwrap();
    assert_eq!(histories.len(), 14);
    std::thread::scope(|scope| {
        for (name, steps) in histories {
            scope.spawn(move || walk(name, steps.as_array().unwrap()));
        }
    });
}

/// Does something else as soon as it is asked for its decisions.
struct Meanwhile<F: Fn() + Sync>(MadeUp, F);

impl<F: Fn() + Sync> Theory for Meanwhile<F> {
    type Data = ();
    type World = Turns;
    type More = ();

    fn info(&self) -> Info {
        self.0.info()
    }
    fn load(&self, _: &()) -> Result<Turns, String> {
        self.0.load(&())
    }
    fn moments(&self, world: &Turns) -> Vec<i64> {
        self.0.moments(world)
    }
    fn decide(&self, world: &Turns, moments: &[i64]) -> Vec<Vec<Pick<()>>> {
        self.1();
        self.0.decide(world, moments)
    }
    fn outcome(&self, world: &Turns, t: i64, pick: &Pick<()>) -> Option<Outcome> {
        self.0.outcome(world, t, pick)
    }
}

/// The JavaScript lab works the second period out again before it refuses. Here nothing is worked out at all.
#[test]
fn a_repeated_run_is_refused_before_it_computes() {
    let lab = Lab::new("repeated");
    for step in ["lock", "find", "confirm"] {
        lab.take(step, "strong").unwrap();
    }
    let never = Meanwhile(
        MadeUp {
            id: "strong",
            crash: false,
        },
        || panic!("it computed all the same"),
    );
    let world = never.load(&()).unwrap();
    let before = lab.text();
    assert!(
        run_find(&never, &world, &lab.list)
            .unwrap_err()
            .contains("already has a find result")
    );
    assert!(
        run_confirm(&never, &world, &lab.list)
            .unwrap_err()
            .contains("already has a confirm result")
    );
    assert_eq!(lab.text(), before);
    fs::remove_dir_all(lab.dir).unwrap();
}

/// Another theory is locked while this one works on its second period: the result has to wait for it.
#[test]
fn a_theory_locked_in_the_meantime_comes_first() {
    let lab = Lab::new("meantime");
    lab.take("lock", "strong").unwrap();
    lab.take("find", "strong").unwrap();
    let locks = Meanwhile(
        MadeUp {
            id: "strong",
            crash: false,
        },
        || drop(lab.take("lock", "other")),
    );
    let world = locks.load(&()).unwrap();
    let refused = run_confirm(&locks, &world, &lab.list).unwrap_err();
    assert!(refused.contains("first period of other"), "{refused}");
    assert!(lab.list.read().unwrap().find("confirm", "strong").is_none());
    lab.take("find", "other").unwrap();
    lab.take("confirm", "strong").unwrap();
    fs::remove_dir_all(lab.dir).unwrap();
}

fn walk(name: &str, steps: &'static [Value]) {
    let lab = Lab::new(name);
    for step in steps {
        let (what, on) = step["step"]
            .as_str()
            .unwrap()
            .split_once(' ')
            .unwrap_or((step["step"].as_str().unwrap(), ""));
        let before = lab.text();
        let done = lab.take(what, on);
        let after = lab.text();
        assert_eq!(
            done.is_err(),
            step["refused"] == true,
            "{name}: {what} {on} gave {done:?}"
        );
        assert!(after.starts_with(&*LIST), "{name}: {what} {on} changed an old line");
        if done.is_err() {
            assert_eq!(
                before, after,
                "{name}: {what} {on} was refused and still changed the list"
            );
        }
        if let Some(line) = step["added"].as_str() {
            assert_eq!(without_extras(&after[before.len()..]), line, "{name}: {what} {on}");
        } else if !["half", "mend"].contains(&what) {
            assert_eq!(before, after, "{name}: {what} {on}");
        }
    }
    fs::remove_dir_all(lab.dir).unwrap();
}
