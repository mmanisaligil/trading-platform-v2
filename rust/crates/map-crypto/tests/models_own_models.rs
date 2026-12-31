//! The hidden Markov model of D15 and the break points of D16, on days whose states are known.

use lab_core::day::{DAY, Day};
use map_core::numbers::Rng;
use map_crypto::models::{
    breaks, hidden,
    panel::{self, Seen},
};

const COINS: u32 = 30;
const DAYS: i64 = 900;

/// `day` gives x and z of a coin's day, and its truth.
fn days<T>(mut day: impl FnMut(u32, i64) -> (f64, f64, T)) -> (Vec<Seen>, Vec<T>) {
    let start = Day::of(2020, 1, 1).start();
    let mut all = (Vec::new(), Vec::new());
    for d in 0..DAYS {
        for coin in 0..COINS {
            let (x, z, truth) = day(coin, d);
            all.0.push(Seen {
                coin,
                t: start + d * DAY,
                x,
                z,
            });
            all.1.push(truth);
        }
    }
    all
}

/// Three states at -1, 0 and 1. The middle one is left for the wild one more often when z is high.
fn states() -> (Vec<Seen>, Vec<usize>) {
    let mut rng = Rng::new(5);
    let mut state = [0_usize; COINS as usize];
    let mut z = [0.0; COINS as usize];
    days(|coin, _| {
        let c = coin as usize;
        let up = 1.0 / (1.0 + f64::exp(3.0 - 2.0 * z[c]));
        let draw = rng.draw();
        state[c] = match state[c] {
            0 if draw < 0.1 => 1,
            1 if draw < up => 2,
            1 if draw > 0.95 => 0,
            2 if draw < 0.2 => 1,
            same => same,
        };
        z[c] = rng.normal();
        (state[c] as f64 - 1.0 + 0.3 * rng.normal(), z[c], state[c])
    })
}

#[test]
fn the_states_are_found() {
    let (seen, truth) = states();
    let runs = panel::runs(&seen);
    let runs: Vec<&[usize]> = runs.iter().map(|r| &r[..]).collect();
    let model = hidden::learn(&seen, &runs, None);
    for (mean, true_mean) in model.mean.iter().zip([-1.0, 0.0, 1.0]) {
        assert!((mean - true_mean).abs() < 0.05, "{:?}", model.mean);
    }
    let up = |z: f64| model.from_to(z)[1][2];
    for z in [-1.0, 0.0, 1.0, 2.0] {
        let real = 1.0 / (1.0 + f64::exp(3.0 - 2.0 * z));
        assert!((up(z) - real).abs() < 0.05, "at {z}: {} instead of {real}", up(z));
    }
    // What it says about tomorrow happens about as often.
    let said = hidden::tomorrow(&seen);
    let next = COINS as usize;
    for (from, to) in [(0.0, 0.1), (0.1, 0.3), (0.3, 0.6), (0.6, 1.0)] {
        let days: Vec<usize> = (0..seen.len() - next)
            .filter(|&i| said[i][1] >= from && said[i][1] < to)
            .collect();
        let stated = days.iter().map(|&i| f64::from(said[i][1])).sum::<f64>() / days.len() as f64;
        let came = days.iter().filter(|&&i| truth[i + next] == 2).count() as f64 / days.len() as f64;
        assert!(
            days.len() > 100 && (stated - came).abs() < 0.05,
            "{} days: {stated} and {came}",
            days.len()
        );
    }
}

/// Nothing is said before a quarter began with enough days behind it, and a hole in a coin's days ends its story.
#[test]
fn nothing_before_the_first_fit() {
    let (mut seen, _) = states();
    seen.iter_mut()
        .filter(|s| s.coin == 3 && s.t == Day::of(2021, 5, 5).start())
        .for_each(|s| s.x = f64::NAN);
    let said = hidden::tomorrow(&seen);
    let april = Day::of(2020, 4, 1).start();
    assert!(
        seen.iter()
            .zip(&said)
            .all(|(s, p)| p[0].is_nan() == (s.t < april || !s.x.is_finite()))
    );
    assert_eq!(panel::runs(&seen).len(), COINS as usize + 1);
}

#[test]
fn a_new_level_is_noticed_within_days() {
    let mut rng = Rng::new(6);
    let mut level = [0.0; COINS as usize];
    let (seen, broke) = days(|coin, d| {
        let c = coin as usize;
        let broke = d > 0 && rng.draw() < 1.0 / 40.0;
        if broke || d == 0 {
            level[c] = rng.normal();
        }
        (level[c] + 0.2 * rng.normal(), 0.0, broke)
    });
    let runs = panel::runs(&seen);
    let runs: Vec<&[usize]> = runs.iter().map(|r| &r[..]).collect();
    let model = breaks::learn(&seen, &runs);
    assert!([20.0, 40.0, 80.0].contains(&model.apart), "{model:?}");
    let said = breaks::lately(&seen);
    let lately = |i: usize| (0..3).any(|d| i >= d * COINS as usize && broke[i - d * COINS as usize]);
    let average = |wanted: bool| {
        let p: Vec<f64> = (0..seen.len())
            .filter(|&i| !said[i][0].is_nan() && lately(i) == wanted)
            .map(|i| said[i][0].into())
            .collect();
        p.iter().sum::<f64>() / p.len() as f64
    };
    // A small step can't be told from an ordinary day, so not all of them are noticed.
    let (after, otherwise) = (average(true), average(false));
    assert!(after > 0.6 && otherwise < 0.05, "{after} and {otherwise}");
}
