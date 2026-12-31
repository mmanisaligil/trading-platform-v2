//! Compares every function with what Node 22.14 answered, bit for bit: a million values per case as hashes,
//! and a table of awkward values. `rust/oracle/jsnum.mjs` made `node.json`; the values here are made from the
//! same seeds in the same way. Each case is its own test, so they run side by side.

use std::{fmt::Write, fs, sync::LazyLock};

use jsnum::*;
use serde_json::Value;
use sha2::{Digest, Sha256};

static NODE: LazyLock<Value> = LazyLock::new(|| serde_json::from_str(include_str!("node.json")).unwrap());

/// An answer: a number is compared by its bits (every NaN is the same), a text by its characters.
enum Answer {
    Number(f64),
    Text(String),
}
impl From<f64> for Answer {
    fn from(x: f64) -> Self {
        Answer::Number(x)
    }
}
impl From<f32> for Answer {
    fn from(x: f32) -> Self {
        Answer::Number(f64::from(x))
    }
}
impl From<usize> for Answer {
    fn from(x: usize) -> Self {
        Answer::Number(x as f64)
    }
}
impl From<String> for Answer {
    fn from(x: String) -> Self {
        Answer::Text(x)
    }
}

fn plain_bits(x: f64) -> u64 {
    if x.is_nan() { 0x7ff8_0000_0000_0000 } else { x.to_bits() }
}

fn hash(answers: &[Answer]) -> String {
    let mut sha = Sha256::new();
    for (i, a) in answers.iter().enumerate() {
        match a {
            Answer::Number(x) => sha.update(plain_bits(*x).to_le_bytes()),
            Answer::Text(t) => {
                if i > 0 {
                    sha.update(b"\n");
                }
                sha.update(t);
            }
        }
    }
    sha.finalize().iter().take(8).fold(String::new(), |mut s, b| {
        write!(s, "{b:02x}").unwrap();
        s
    })
}

/// Runs one case: `next(draws, i)` gives the answer number i.
fn compare<A: Into<Answer>>(name: &str, mut next: impl FnMut(&mut Seeded, usize) -> A) {
    let case = &NODE["cases"][name];
    let seed = case["seed"]
        .as_u64()
        .unwrap_or_else(|| panic!("no case {name} in node.json")) as u32;
    let (count, chunk) = (
        NODE["count"].as_u64().unwrap() as usize,
        NODE["chunk"].as_u64().unwrap() as usize,
    );
    let hashes = case["hashes"].as_array().unwrap();
    assert_eq!(
        (count, hashes.len() * chunk),
        (1_000_000, 1_000_000),
        "{name}: a million answers are expected"
    );

    let mut draws = Seeded::new(seed);
    for (c, want) in hashes.iter().enumerate() {
        let answers: Vec<Answer> = (c * chunk..(c + 1) * chunk)
            .map(|i| next(&mut draws, i).into())
            .collect();
        if hash(&answers) != want.as_str().unwrap() {
            panic!(
                "{name}: answers {} to {} differ from Node.\n{}",
                c * chunk,
                (c + 1) * chunk - 1,
                first_difference(name, c * chunk, &answers)
            );
        }
    }
}

/// Looks the answers up in the file that `--dump` writes.
fn first_difference(name: &str, from: usize, answers: &[Answer]) -> String {
    let path = format!("{}/../../oracle/out/{name}.txt", env!("CARGO_MANIFEST_DIR"));
    let Ok(dump) = fs::read_to_string(path) else {
        return format!(
            "For the first difference, run `node rust/oracle/jsnum.mjs --dump \"{name}\"` and then this test again."
        );
    };
    for (i, (line, answer)) in dump.split('\n').skip(from).zip(answers).enumerate() {
        let (inputs, want) = line.split_once('\t').unwrap();
        let got = match answer {
            Answer::Number(x) => format!("{:016x}", plain_bits(*x)),
            Answer::Text(t) => t.clone(),
        };
        if got != want {
            return format!("number {}: input {inputs}, Node {want}, Rust {got}", from + i);
        }
    }
    "The dump agrees with Rust. Is it older than node.json?".to_owned()
}

// ── the values, as in rust/oracle/jsnum.mjs ──

fn whole(g: &mut Seeded) -> u32 {
    (g.draw() * 4_294_967_296.0) as u32
}
fn from_bits(high: u32, low: u32) -> f64 {
    f64::from_bits((u64::from(high) << 32) | u64::from(low))
}
fn any(g: &mut Seeded) -> f64 {
    let high = whole(g);
    from_bits(high, whole(g))
}
fn scaled(g: &mut Seeded) -> f64 {
    let high = (963 + whole(g) % 121) * 1_048_576 + whole(g) / 4096;
    from_bits(high, whole(g))
}
fn near(g: &mut Seeded) -> f64 {
    0.5 + g.draw() * 1.5
}
fn power(g: &mut Seeded, i: usize) -> f64 {
    if i % 2 == 1 {
        g.draw() * 1500.0 - 750.0
    } else {
        g.draw() * 80.0 - 40.0
    }
}
fn decimal(g: &mut Seeded, i: usize) -> f64 {
    let sign = if i % 2 == 1 { 1.0 } else { -1.0 };
    sign * (g.draw() * 1e9).floor() / [1.0, 10.0, 100.0, 1e3, 1e4, 1e5, 1e6][i % 7]
}
fn half(g: &mut Seeded, i: usize) -> f64 {
    (g.draw() * 4e6 - 2e6).floor() / [2.0, 4.0, 8.0, 16.0, 32.0, 64.0][i % 6]
}
fn mixed(g: &mut Seeded, i: usize) -> f64 {
    match i % 4 {
        0 => decimal(g, i),
        1 => half(g, i),
        2 => scaled(g),
        _ => any(g),
    }
}
fn special(g: &mut Seeded) -> f64 {
    let k = (g.draw() * 14.0) as usize;
    let x = any(g);
    *[0.0, -0.0, f64::NAN, f64::INFINITY, f64::NEG_INFINITY, 1.0, -1.0]
        .get(k)
        .unwrap_or(&x)
}
fn ties(g: &mut Seeded) -> f64 {
    if g.draw() < 0.1 { f64::NAN } else { whole_ties(g) }
}
fn whole_ties(g: &mut Seeded) -> f64 {
    (g.draw() * 600.0).floor() / 8.0
}

/// Lists of 1,000 values, one answer per item.
fn lists<A: Into<Answer> + Clone>(
    value: impl Fn(&mut Seeded, usize) -> f64,
    answers: impl Fn(&[f64]) -> Vec<A>,
) -> impl FnMut(&mut Seeded, usize) -> A {
    let mut out = Vec::new();
    move |g, i| {
        if i % 1000 == 0 {
            let list: Vec<f64> = (0..1000).map(|k| value(g, k)).collect();
            out = answers(&list);
        }
        out[i % 1000].clone()
    }
}

macro_rules! cases {
    ($($test:ident $name:literal => $next:expr;)*) => {
        $(#[test] fn $test() { compare($name, $next); })*

        /// Every case in the file has a test, and the other way round.
        #[test]
        fn every_case_is_tested() {
            let mut here = vec![$($name),*];
            let mut there: Vec<&str> = NODE["cases"].as_object().unwrap().keys().map(String::as_str).collect();
            here.sort_unstable();
            there.sort_unstable();
            assert_eq!(here, there);
        }
    };
}

cases! {
    log_near "log near" => |g, _| log(near(g));
    log_scaled "log scaled" => |g, _| log(scaled(g));
    log_any "log any" => |g, _| log(any(g));
    log_grid "log grid" => |_, i| log((i + 1) as f64 / 1000.0);
    exp_power "exp power" => |g, i| exp(power(g, i));
    exp_any "exp any" => |g, _| exp(any(g));
    exp_grid "exp grid" => |_, i| exp((i as f64 - 500_000.0) / 1000.0);
    round_half "round half" => |g, i| round(half(g, i));
    round_any "round any" => |g, _| round(any(g));
    floor_any "floor any" => |g, _| any(g).floor();
    ceil_any "ceil any" => |g, _| any(g).ceil();
    trunc_any "trunc any" => |g, _| any(g).trunc();
    sqrt_any "sqrt any" => |g, _| any(g).sqrt();
    square_any "square any" => |g, _| { let x = any(g); x * x };
    fround_any "fround any" => |g, _| any(g) as f32;
    fround_scaled "fround scaled" => |g, _| scaled(g) as f32;
    max_special "max special" => |g, _| { let a = special(g); max(a, special(g)) };
    min_special "min special" => |g, _| { let a = special(g); min(a, special(g)) };
    or_special "or special" => |g, _| { let a = special(g); or(a, special(g)) };
    text_mixed "text mixed" => |g, i| to_text(mixed(g, i));
    text_any "text any" => |g, _| to_text(any(g));
    json_special "json special" => |g, _| json(special(g));
    to_fixed_mixed "toFixed mixed" => |g, i| to_fixed(mixed(g, i), (i % 9) as u8);
    fixed_mixed "fixed mixed" => |g, i| fixed(mixed(g, i), (i % 9) as u8);
    to_precision_3_mixed "toPrecision(3) mixed" => |g, i| to_precision(mixed(g, i), 3);
    to_precision_3_any "toPrecision(3) any" => |g, _| to_precision(any(g), 3);
    to_precision_mixed "toPrecision mixed" => |g, i| to_precision(mixed(g, i), 1 + (i % 21) as u8);
    precise_3_mixed "precise(3) mixed" => |g, i| precise(mixed(g, i), 3);
    draw "draw" => |g, _| g.draw();
    index "index" => |g, i| g.index(1 + i % 5000);
    ranks_ties "ranks ties" => lists(|g, _| ties(g), ranks);
    sort_ties "sort ties" => lists(|g, _| whole_ties(g), |v| {
        let mut order: Vec<usize> = (0..v.len()).collect();
        order.sort_by(|&a, &b| ascending(&v[a], &v[b]));
        order
    });
    sum_decimal "sum decimal" => lists(decimal, |v| (1..=v.len()).map(|n| sum(&v[..n])).collect());
    slice_places "slice" => |_, i| {
        let list: Vec<usize> = (0..i % 13).collect();
        let place = |k: usize| (k % 31) as isize - 15;
        slice(&list, place(i / 13), place(i / 403)).iter().map(ToString::to_string).collect::<Vec<_>>().join(",")
    };
}

#[test]
fn awkward_values() {
    let table = NODE["table"].as_array().unwrap();
    assert!(table.len() > 60);
    let hex = |x: f64| format!("{:016x}", plain_bits(x));
    for row in table {
        let x = f64::from_bits(u64::from_str_radix(row["bits"].as_str().unwrap(), 16).unwrap());
        let texts = |key: &str| {
            row[key]
                .as_array()
                .unwrap()
                .iter()
                .map(|t| t.as_str().unwrap().to_owned())
                .collect::<Vec<_>>()
        };
        assert_eq!(to_text(x), row["text"], "String");
        assert_eq!(json(x), row["json"], "JSON of {x:?}");
        assert_eq!(hex(log(x)), row["log"], "log of {x:?}");
        assert_eq!(hex(exp(x)), row["exp"], "exp of {x:?}");
        assert_eq!(hex(round(x)), row["round"], "round of {x:?}");
        assert_eq!(
            [0, 1, 2, 4, 6, 20].map(|d| to_fixed(x, d)).to_vec(),
            texts("fixed"),
            "toFixed of {x:?}"
        );
        assert_eq!(
            [1, 2, 3, 6, 17, 21, 100].map(|d| to_precision(x, d)).to_vec(),
            texts("precision"),
            "toPrecision of {x:?}"
        );
    }
}

/// The table in appendix B of docs/RUST-TAURI-PLAN.md, written out.
#[test]
fn the_traps_in_the_plan() {
    assert_eq!(round(-1.5), -1.0);
    assert_eq!(round(0.49999999999999994), 0.0);
    assert_eq!(to_fixed(-0.0, 2), "0.00");
    assert_eq!(to_precision(0.00163, 3), "0.00163");
    assert_eq!(to_precision(2.5, 1), "3"); // Rust's own formatting says 2
    assert!(max(1.0, f64::NAN).is_nan() && min(f64::NAN, 1.0).is_nan());
    assert!(max(-0.0, 0.0).is_sign_positive() && min(0.0, -0.0).is_sign_negative());
    assert_eq!((or(0.0, 7.0), or(f64::NAN, 7.0), or(3.0, 7.0)), (7.0, 7.0, 3.0));
    assert_eq!(slice(&[1, 2, 3], -2, 9), [2, 3]);
    assert_eq!(slice(&[1, 2, 3], 2, 1), [0; 0]);
    assert_eq!(ranks(&[5.0, f64::NAN, 5.0, 1.0]), [0.25, 0.0, 0.25, -0.5]);
    assert_ne!(sum(&[0.1, 0.2, 0.3]), sum(&[0.3, 0.2, 0.1])); // so the order is part of the result
}
