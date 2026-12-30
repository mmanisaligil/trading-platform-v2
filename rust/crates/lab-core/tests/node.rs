//! The judge, the account and the learning models give what Node gives, bit for bit, on data that both make from the
//! same seeds. `rust/oracle/core.mjs` made `core.json`.

#[path = "../../../oracle/saved.rs"]
mod saved;

use std::sync::LazyLock;

use jsnum::Seeded;
use lab_core::{
    account::{Order, Rules, funding_paid, run_account},
    day::DAY,
    judge::{Against, Bet, How, Judge, Look, Terms, Test, against, by_date, mean_test, merge_overlaps, verdict},
    learners::{BoostRules, fit_boost, fit_ridge},
    list::line,
    run::{brief, years},
};
use saved::{bits, lines};
use serde_json::Value;

static NODE: LazyLock<Value> = LazyLock::new(|| serde_json::from_str(include_str!("core.json")).unwrap());

fn made_up_bets(seed: u32, count: usize, with_skill: bool) -> Vec<Bet> {
    let mut g = Seeded::new(seed);
    let mut t = 0;
    let mut bets = Vec::new();
    for i in 0..count {
        if g.draw() < 0.6 {
            t = (g.draw() * count as f64 * 8.0).floor() as i64 * DAY;
        }
        let start = t + (g.draw() * 3.0).floor() as i64 * DAY;
        let side = [1.0, -1.0, 0.5, 0.0][(g.draw() * 4.0).floor() as usize];
        let ret = (g.draw() - 0.48) * if g.draw() < 0.05 { 0.4 } else { 0.05 };
        let cost = g.draw() * 0.001;
        let end = start + (1.0 + g.draw() * 4.0).floor() as i64 * DAY;
        let skill = with_skill.then(|| (g.draw() - 0.45) * 0.03);
        bets.push(Bet {
            t,
            key: format!("K{i}"),
            side,
            ret,
            cost,
            start,
            end,
            skill,
        });
    }
    merge_overlaps(bets)
}

fn test_text(t: &Test) -> String {
    format!("{} {} {} {} {}", t.n, bits(t.mean), bits(t.se), bits(t.t), bits(t.p))
}

fn look_text(look: &Look) -> String {
    let skill = look.skill.as_ref().map_or("-".into(), test_text);
    let (gross, net) = (test_text(&look.gross), test_text(&look.net));
    format!(
        "{} {} {gross} {net} {skill} {} {}",
        look.bets,
        look.dates,
        bits(look.mark),
        look.pass
    )
}

/// None of these results lies near its mark, so the judge of the first tests has to give the same answers.
#[test]
fn both_judges() {
    judge_like_node(Judge::Today);
    judge_like_node(Judge::UntilT27);
}

fn judge_like_node(judge: Judge) {
    let cases = [
        (60, 1, false, 1, 1),
        (15, 1, false, 3, 1),
        (400, 5, true, 12, 2),
        (900, 13, false, 31, 7),
        (900, 40, false, 23, 5),
    ];
    assert_eq!(NODE["judged"].as_object().unwrap().len(), cases.len());
    for (i, (count, block, two_sided, tests, confirms)) in cases.into_iter().enumerate() {
        let find = made_up_bets(100 + i as u32, count, i % 2 == 1);
        let confirm = made_up_bets(200 + i as u32, count / 2, i % 2 == 1);
        let terms = Terms {
            resamples: 4000,
            ..Terms::new(tests, confirms, block, two_sided, judge)
        };
        let v = verdict(&find, Some(&confirm), &terms);
        let dates: Vec<String> = by_date(&find)
            .iter()
            .map(|d| {
                format!(
                    "{} {} {} {} {}",
                    d.t,
                    d.n,
                    bits(d.gross),
                    bits(d.net),
                    d.skill.map_or("-".into(), bits)
                )
            })
            .collect();
        let (second, pooled) = (v.confirm.unwrap(), v.pooled.unwrap());
        let answer = serde_json::json!({
            "dates": lines(&dates),
            "looks": [look_text(&v.find), look_text(&second), look_text(&pooled)],
            "pass": v.pass,
            "brief": line(&Value::Object(brief(&pooled))),
            "years": line(&years(&find)),
        });
        assert_eq!(answer, NODE["judged"][format!("{count} bets, blocks of {block}")]);
    }
}

/// 49 means at, near and far from their mark: some settle after more resamples, some stay a tie. The last one goes up to
/// the real ceiling of 1.6 million.
#[test]
fn means_near_their_mark() {
    let node = NODE["near"].as_array().unwrap();
    assert_eq!(node.len(), 49);
    let text = |mark: f64, a: &Against| {
        let Against { test, resamples, .. } = a;
        format!("{} {} {resamples} {} {}", bits(mark), test_text(test), a.tie, a.good)
    };
    let sample = |seed, n, lift| {
        let mut rand = Seeded::new(seed);
        (0..n).map(|_| rand.draw() - lift).collect::<Vec<f64>>()
    };
    let how = |block, resamples| How {
        block,
        resamples,
        ..How::default()
    };
    let (mut settled, mut ties) = (0, 0);
    for k in 0..48 {
        let x = sample(300 + k as u32, 30 + 17 * k, 0.47);
        let (block, most) = (1 + 3 * (k % 5), 64_000);
        let away = [1.0, 0.5, 0.9, 1.02, 0.97, 1.1, 1.3, 3.0][k % 8];
        let mark = mean_test(&x, &how(block, most)).p * away;
        let first = 500 * (1 + k % 4);
        let a = against(&x, mark, &how(block, first), most);
        assert_eq!(text(mark, &a), node[k], "{k}");
        settled += usize::from(a.resamples > first && !a.tie);
        ties += usize::from(a.tie);
    }
    assert!(settled > 9 && ties > 9, "{settled} settled, {ties} ties");

    let x = sample(400, 60, 0.42);
    let mark = mean_test(&x, &how(6, 1_600_000)).p;
    let a = against(&x, mark, &how(6, 20_000), 1_600_000);
    assert_eq!(text(mark, &a), node[48]);
    assert_eq!((a.resamples, a.tie), (1_600_000, true));
}

/// A tie of the result, of what it earned beyond the simpler rule, or of neither.
#[test]
fn looks_near_their_mark() {
    let kinds = NODE["close"].as_object().unwrap();
    assert_eq!(kinds.len(), 6);
    for (kind, node) in kinds {
        let seed = node["seed"].as_u64().unwrap() as u32;
        let bets = made_up_bets(seed, 150, seed % 2 == 1);
        let terms = Terms {
            resamples: 1000,
            most: 16_000,
            ..Terms::new(1, 1, 2, false, Judge::Today)
        };
        let look = verdict(&bets, None, &terms).find;
        assert_eq!(look_text(&look), node["look"], "{kind}");
        assert_eq!(look.tie, node["tie"] == true, "{kind}");
        assert_eq!(line(&Value::Object(brief(&look))), node["brief"], "{kind}");
        let first_judge = Terms {
            judge: Judge::UntilT27,
            ..terms
        };
        assert!(!verdict(&bets, None, &first_judge).find.tie, "{kind}");
    }
}

/// T27's real days, date by date as Node had them. Its second period lies near the mark, so today's judge draws more.
#[test]
fn real_days_near_their_mark() {
    type FullDay = (i64, usize, f64, f64, f64);
    let file: Value = serde_json::from_str(include_str!("../../lab-stocks/tests/T27.json")).unwrap();
    let days = |stage: &str| -> Vec<Bet> {
        let full: Vec<FullDay> = serde_json::from_str(file["stages"][stage]["full"].as_str().unwrap()).unwrap();
        let bet = |&(t, _, _, net, skill): &FullDay| Bet {
            t,
            key: "BOND".into(),
            side: 1.0,
            ret: net,
            cost: 0.0,
            start: t,
            end: t,
            skill: Some(skill),
        };
        full.iter().map(bet).collect()
    };
    let (find, confirm) = (days("find"), days("confirm"));
    let v = verdict(&find, Some(&confirm), &Terms::new(31, 7, 12, false, Judge::Today));
    let looks = [&v.find, v.confirm.as_ref().unwrap(), v.pooled.as_ref().unwrap()];
    for (look, node) in looks.into_iter().zip(NODE["real"].as_array().unwrap()) {
        let node = node.as_str().unwrap();
        assert!(
            node.starts_with(&format!("{} {} ", look_text(look), look.tie)),
            "{look:?}\n{node}"
        );
    }
    let drawn = NODE["real"][1].as_str().unwrap().rsplit(' ').next().unwrap();
    assert!(
        drawn.parse::<u32>().unwrap() > 20_000,
        "it was meant to be a close call"
    );
}

#[test]
fn the_test_of_a_mean() {
    let spread = [vec![0.01; 19], vec![-0.18]].concat();
    let how = How {
        resamples: 4000,
        ..How::default()
    };
    let answers = [
        mean_test(&spread, &how),
        mean_test(&spread, &How { two_sided: true, ..how }),
        mean_test(&[0.25; 30], &How::default()),
        mean_test(&[], &How::default()),
        mean_test(&[1.0, 2.0, 3.0], &How::default()),
    ];
    let node: Vec<&str> = NODE["tests"]
        .as_array()
        .unwrap()
        .iter()
        .map(|t| t.as_str().unwrap())
        .collect();
    assert_eq!(answers.iter().map(test_text).collect::<Vec<_>>(), node);
}

/// One after the other, as Node draws the numbers for the funding after those for the accounts.
#[test]
fn the_account_and_funding() {
    let mut g = Seeded::new(77);
    let mut accounts = Vec::new();
    for k in 0..40 {
        let orders: Vec<Order> = (0..300)
            .map(|i| {
                let placed = (g.draw() * 200.0).floor();
                Order {
                    key: format!("K{}", (g.draw() * 12.0).floor()),
                    placed,
                    released: placed + (g.draw() * 9.0).floor() / 2.0,
                    filled: g.draw() < 0.8,
                    ret: (g.draw() - 0.5) * 0.4,
                    rank: (g.draw() * 5.0).floor(),
                    notional: (i % 7 == 0).then(|| 10.0 + g.draw() * 40.0),
                }
            })
            .collect();
        let margin = if k % 3 == 0 { 0.0 } else { 10.0 };
        let rules = Rules {
            start: 50.0,
            slots: 1 + k % 6,
            notional: 30.0,
            margin,
            one_per_key: k % 2 == 1,
        };
        let a = run_account(&orders, &rules).unwrap();
        let trades: Vec<String> = a.trades.iter().map(usize::to_string).collect();
        let curve: Vec<String> = a
            .curve
            .iter()
            .map(|(t, x)| format!("{},{}", bits(*t), bits(*x)))
            .collect();
        accounts.push(format!(
            "{} {} {} {} {} {} {} {} {}",
            bits(a.end),
            bits(a.max_drawdown),
            a.taken,
            a.unfilled,
            a.no_slot,
            a.no_margin,
            a.busy,
            trades.join(","),
            curve.join(",")
        ));
    }
    assert_eq!(accounts[0][..60], *NODE["firstAccount"].as_str().unwrap());
    assert_eq!(lines(&accounts), NODE["accounts"]);

    let rows: Vec<(i64, f64)> = (0..500).map(|i| (i * 8, (g.draw() - 0.4) * 1e-3)).collect();
    let paid = |i: i64| funding_paid(&rows, if i % 2 == 1 { 1.0 } else { -1.0 }, i * 16, i * 16 + 8 * (i % 9));
    assert_eq!(
        lines(&(0..200).map(|i| bits(paid(i))).collect::<Vec<_>>()),
        NODE["funding"]
    );
}

struct Lesson {
    cols: Vec<Vec<f32>>,
    y: Vec<f32>,
}

static LESSON: LazyLock<Lesson> = LazyLock::new(|| {
    const ROWS: usize = 30_000;
    let mut h = Seeded::new(5);
    let mut cols = vec![vec![0f32; ROWS]; 6];
    let mut y = vec![0f32; ROWS];
    for i in 0..ROWS {
        for (j, c) in cols.iter_mut().enumerate() {
            c[i] = if j == 5 {
                (h.draw() * 9.0).floor()
            } else {
                h.draw() - 0.5
            } as f32;
        }
        let x = |j: usize| f64::from(cols[j][i]);
        let bend = if x(1) > 0.1 { x(2) } else { 0.0 };
        y[i] = (0.02 * x(0) + bend * 0.05 + (h.draw() + h.draw() - 1.0) * 0.1) as f32;
    }
    Lesson { cols, y }
});

fn predictions(predict: impl Fn(usize) -> f64) -> String {
    lines(&(0..2000).map(|i| bits(predict(i))).collect::<Vec<_>>())
}

fn all_bits(values: &[f64]) -> Value {
    values.iter().copied().map(bits).collect()
}

#[test]
fn ridge_regression() {
    let Lesson { cols, y } = &*LESSON;
    let ridge = fit_ridge(cols, y, 0.01);
    assert_eq!(all_bits(&ridge.weights), NODE["learners"]["ridge"]["weights"]);
    assert_eq!(
        predictions(|i| ridge.predict(|j| cols[j][i])),
        NODE["learners"]["ridge"]["predictions"]
    );
}

fn trees(name: &str, rules: &BoostRules) {
    let Lesson { cols, y } = &*LESSON;
    let boost = fit_boost(cols, y, rules);
    assert_eq!(all_bits(&boost.gain), NODE["learners"][name]["gain"]);
    assert_eq!(
        predictions(|i| boost.predict(|j| cols[j][i])),
        NODE["learners"][name]["predictions"]
    );
}

#[test]
fn trees_on_all_rows() {
    trees(
        "all rows",
        &BoostRules {
            trees: 40,
            min_leaf: 500,
            rows: 1.0,
            ..BoostRules::default()
        },
    );
}

#[test]
fn trees_on_half_the_rows() {
    trees(
        "half the rows",
        &BoostRules {
            trees: 40,
            min_leaf: 200,
            depth: 4,
            rate: 0.1,
            seed: 3,
            ..BoostRules::default()
        },
    );
}
