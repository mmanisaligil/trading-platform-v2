//! How many rows can the judge take? Made-up numbers only: `cargo run --release -p map-crypto --example room -- <moments> <coins> <step in seconds>`.
//! It goes the way of `map ask`: the checks, ten other futures, the comparison and the answer.

use std::{env, time::Instant};

use lab_core::day::Day;
use map_core::{
    Future, Register, Row, Rows, Study, Work, answer, compare_fully,
    numbers::Rng,
    sees,
    study::{fits, leaks},
};

struct Made {
    moments: i64,
    coins: u32,
    step: i64,
}

impl Study for Made {
    fn id(&self) -> &str {
        "A04"
    }

    fn facts(&self) -> (Vec<String>, Vec<String>) {
        let base = (0..5).map(|i| format!("base-{i}")).collect();
        (base, vec!["new".into()])
    }

    fn work(&self, future: Option<&Future>) -> Result<Work, String> {
        let mut rows = Rows::new(5, 1);
        let start = Day::of(2020, 1, 1).start();
        for i in 0..self.moments {
            let t = start + i * self.step;
            for key in 0..self.coins {
                let mut rng = Rng::new((i * 64) as u64 + u64::from(key));
                let facts: [f32; 6] = std::array::from_fn(|_| rng.normal() as f32);
                let end = t + self.step;
                let y = sees(future, end, 0, 10.0 * rng.normal());
                rows.push(Row {
                    t,
                    end,
                    key,
                    base: &facts[..5],
                    new: &facts[5..],
                    y: y.map_or(f32::NAN, |y| y as f32),
                });
            }
        }
        Ok(Work::Rows(rows))
    }

    fn data(&self) -> String {
        "made up".into()
    }
}

fn main() {
    let words: Vec<i64> = env::args().skip(1).map(|w| w.parse().expect("a number")).collect();
    let [moments, coins, step] = words[..] else {
        panic!("moments, coins, step in seconds")
    };
    let study = Made {
        moments,
        coins: coins as u32,
        step: step * 1000,
    };
    let register = Register::parse(include_str!("../../map-core/tests/made-up/register.json")).expect("a register");
    let mut question = register.question("A04").expect("there").clone();
    (question.base, question.new) = study.facts();
    let pool = rayon::ThreadPoolBuilder::new().num_threads(3).build().expect("threads");
    pool.install(|| {
        let mut last = Instant::now();
        let mut said = |what: &str| {
            println!("{what}: {:.1} s", last.elapsed().as_secs_f64());
            last = Instant::now();
        };
        let work = study.work(None).expect("work");
        said("work");
        fits(&study, &question, &work).expect("fits");
        said("fits");
        let found = leaks(&study, &question, &work).expect("leaks");
        said(&format!("leaks ({})", found.len()));
        let Work::Rows(rows) = &work else { unreachable!() };
        let all = compare_fully(
            &rows.view(),
            &question.folds,
            question.model().expect("a model"),
            &question,
        );
        said("compare");
        let answer = answer(&all.points, &question).expect("an answer");
        said(&format!("answer of {} moments", answer.moments));
    });
}
