//! A hidden Markov model with three states (calm, middle, wild) and changing transition chances, for D15.
//!
//! - **What it sees:** the logarithm of a coin's volatility of the last day over that of the last 30 days. All coins share one model.
//! - **Changing chances:** the chance of going from one state to another by tomorrow depends on how trading volume changed over the
//!   last three days (`volume-1d-change-3d`), through a multinomial logit for each state.
//! - **From the past only:** fitted by expectation and maximisation at the beginning of each quarter on all days before it, starting
//!   from what it learned the time before. The states of a day come from the forward pass alone, never from later days.
//! - **What it says:** the chances that tomorrow is a middle or a wild day. The chance of a calm one is the rest.

use rayon::prelude::*;

use super::panel::{Seen, by_quarters};

const STATES: usize = 3;
/// Of a first fit, and of one that begins with the last quarter's model.
const ROUNDS: (usize, usize) = (60, 20);
/// Pulls the weights of the chances towards zero a little, so that a state that is hardly ever left can't run away.
const PULL: f64 = 1.0;

type Row = [f64; STATES];

#[derive(Clone, Debug)]
pub struct Model {
    start: Row,
    pub mean: Row,
    variance: Row,
    /// From, to: constant and weight of z. Staying is the zero that the others are measured against.
    chances: [[[f64; 2]; STATES]; STATES],
}

impl Model {
    /// The chances of tomorrow's states from each of today's.
    pub fn from_to(&self, z: f64) -> [Row; STATES] {
        std::array::from_fn(|i| {
            let size: Row = std::array::from_fn(|j| (self.chances[i][j][0] + self.chances[i][j][1] * z).exp());
            let sum: f64 = size.iter().sum();
            size.map(|s| s / sum)
        })
    }

    fn fits(&self, x: f64) -> Row {
        // The same factor for all states is left out. The tiny floor keeps a day that fits none of them from dividing by zero.
        std::array::from_fn(|i| {
            (-0.5 * (x - self.mean[i]).powi(2) / self.variance[i]).exp() / self.variance[i].sqrt() + 1e-200
        })
    }

    /// Thirds of the days by size.
    fn first(seen: &[Seen], runs: &[&[usize]]) -> Self {
        let mut x: Vec<f64> = runs.iter().flat_map(|run| run.iter().map(|&i| seen[i].x)).collect();
        x.sort_by(f64::total_cmp);
        let variance = spread(&x).max(1e-9);
        let away = [-3.0, 0.0];
        Self {
            start: [1.0 / STATES as f64; STATES],
            mean: std::array::from_fn(|i| x[(2 * i + 1) * x.len() / (2 * STATES)]),
            variance: [variance / 4.0; STATES],
            chances: std::array::from_fn(|i| std::array::from_fn(|j| if i == j { [0.0; 2] } else { away })),
        }
    }

    /// What is known of the states at the end of each day, from that day and those before it.
    fn forward(&self, seen: &[Seen], run: &[usize]) -> Vec<Row> {
        let mut all: Vec<Row> = Vec::with_capacity(run.len());
        for (k, &i) in run.iter().enumerate() {
            let before = match k {
                0 => self.start,
                _ => ahead(&all[k - 1], &self.from_to(seen[run[k - 1]].z)),
            };
            let fits = self.fits(seen[i].x);
            all.push(whole(std::array::from_fn(|s| before[s] * fits[s])));
        }
        all
    }

    /// One round: which states the days were in under this model, and the model that fits those best.
    fn better(&self, seen: &[Seen], runs: &[&[usize]], floor: f64) -> Self {
        let sums: Vec<Sums> = runs.par_iter().map(|run| self.expect(seen, run)).collect();
        // In the order of the runs, whatever the threads did.
        let all = sums.iter().fold(Sums::default(), Sums::plus);
        let mut next = self.clone();
        next.start = whole(all.start);
        for s in 0..STATES {
            let weight = all.weight[s].max(1e-9);
            next.mean[s] = all.x[s] / weight;
            next.variance[s] = (all.xx[s] / weight - next.mean[s].powi(2)).max(floor);
            next.step(s, &all);
        }
        next.in_order()
    }

    fn expect(&self, seen: &[Seen], run: &[usize]) -> Sums {
        let mut sums = Sums::default();
        let forward = self.forward(seen, run);
        let mut later: Row = [1.0; STATES];
        for k in (0..run.len()).rev() {
            let day = seen[run[k]];
            let state = whole(std::array::from_fn(|s| forward[k][s] * later[s]));
            for (s, &share) in state.iter().enumerate() {
                sums.weight[s] += share;
                sums.x[s] += share * day.x;
                sums.xx[s] += share * day.x * day.x;
            }
            if k == 0 {
                sums.start = state;
                break;
            }
            let (z, fits) = (seen[run[k - 1]].z, self.fits(day.x));
            let chances = self.from_to(z);
            let mut both = [[0.0; STATES]; STATES];
            for (i, row) in both.iter_mut().enumerate() {
                for (j, cell) in row.iter_mut().enumerate() {
                    *cell = forward[k - 1][i] * chances[i][j] * fits[j] * later[j];
                }
            }
            let total: f64 = both.iter().flatten().sum();
            for i in 0..STATES {
                let left: f64 = both[i].iter().sum::<f64>() / total;
                for a in 0..STATES {
                    let miss = both[i][a] / total - left * chances[i][a];
                    sums.slope[i][a][0] += miss;
                    sums.slope[i][a][1] += miss * z;
                    for b in 0..STATES {
                        let bend = left * chances[i][a] * (f64::from(u8::from(a == b)) - chances[i][b]);
                        for (n, power) in [1.0, z, z * z].into_iter().enumerate() {
                            sums.bend[i][a][b][n] += bend * power;
                        }
                    }
                }
            }
            later = whole(std::array::from_fn(|i| {
                (0..STATES).map(|j| chances[i][j] * fits[j] * later[j]).sum()
            }));
        }
        sums
    }

    /// One step of Newton's method for the chances of leaving a state.
    fn step(&mut self, from: usize, all: &Sums) {
        let others: Vec<usize> = (0..STATES).filter(|&j| j != from).collect();
        let n = 2 * others.len();
        let mut a = vec![vec![0.0; n + 1]; n];
        for (p, row) in a.iter_mut().enumerate() {
            let (to, k) = (others[p / 2], p % 2);
            for (q, cell) in row.iter_mut().take(n).enumerate() {
                *cell = all.bend[from][to][others[q / 2]][k + q % 2];
            }
            row[p] += PULL;
            row[n] = all.slope[from][to][k] - PULL * self.chances[from][to][k];
        }
        for (p, step) in solve(a).into_iter().enumerate() {
            let weight = &mut self.chances[from][others[p / 2]][p % 2];
            *weight = (*weight + step.clamp(-1.0, 1.0)).clamp(-12.0, 12.0);
        }
    }

    /// Calm first, wild last.
    fn in_order(self) -> Self {
        let mut order = [0, 1, 2];
        order.sort_by(|&a, &b| self.mean[a].total_cmp(&self.mean[b]));
        Self {
            start: order.map(|s| self.start[s]),
            mean: order.map(|s| self.mean[s]),
            variance: order.map(|s| self.variance[s]),
            chances: order.map(|i| order.map(|j| self.chances[i][j])),
        }
    }
}

#[derive(Clone, Default)]
struct Sums {
    start: Row,
    weight: Row,
    x: Row,
    xx: Row,
    slope: [[[f64; 2]; STATES]; STATES],
    /// For 1, z and z².
    bend: [[[[f64; 3]; STATES]; STATES]; STATES],
}

impl Sums {
    fn plus(mut self, other: &Self) -> Self {
        for i in 0..STATES {
            self.start[i] += other.start[i];
            self.weight[i] += other.weight[i];
            self.x[i] += other.x[i];
            self.xx[i] += other.xx[i];
            for j in 0..STATES {
                (0..2).for_each(|n| self.slope[i][j][n] += other.slope[i][j][n]);
                for k in 0..STATES {
                    (0..3).for_each(|n| self.bend[i][j][k][n] += other.bend[i][j][k][n]);
                }
            }
        }
        self
    }
}

fn whole(row: Row) -> Row {
    let sum: f64 = row.iter().sum();
    row.map(|x| x / sum)
}

fn ahead(today: &Row, chances: &[Row; STATES]) -> Row {
    std::array::from_fn(|j| (0..STATES).map(|i| today[i] * chances[i][j]).sum())
}

fn spread(x: &[f64]) -> f64 {
    let n = x.len() as f64;
    let mean = x.iter().sum::<f64>() / n;
    x.iter().map(|x| (x - mean).powi(2)).sum::<f64>() / n
}

/// Gauss, without looking for a pivot: the matrix has [`PULL`] on its diagonal and is positive definite.
fn solve(mut a: Vec<Vec<f64>>) -> Vec<f64> {
    let n = a.len();
    for i in 0..n {
        let pivot = a[i].clone();
        for row in &mut a[i + 1..] {
            let f = row[i] / pivot[i];
            (i..=n).for_each(|c| row[c] -= f * pivot[c]);
        }
    }
    let mut x = vec![0.0; n];
    for i in (0..n).rev() {
        let rest = (i + 1..n).fold(a[i][n], |s, c| s - a[i][c] * x[c]);
        x[i] = rest / a[i][i];
    }
    x
}

pub fn learn(seen: &[Seen], runs: &[&[usize]], before: Option<&Model>) -> Model {
    let x: Vec<f64> = runs.iter().flat_map(|run| run.iter().map(|&i| seen[i].x)).collect();
    let floor = 0.01 * spread(&x).max(1e-9);
    let (mut model, rounds) = match before {
        Some(model) => (model.clone(), ROUNDS.1),
        None => (Model::first(seen, runs), ROUNDS.0),
    };
    for _ in 0..rounds {
        model = model.better(seen, runs, floor);
    }
    model
}

/// For each day the chances that tomorrow is middle and wild. NAN before the first fit.
pub fn tomorrow(seen: &[Seen]) -> Vec<[f32; 2]> {
    by_quarters(
        seen,
        |runs, before| learn(seen, runs, before),
        |model, runs| {
            let one = |run: &&[usize]| -> Vec<(usize, [f32; 2])> {
                let forward = model.forward(seen, run);
                let say = |(&i, today): (&usize, &Row)| {
                    let next = ahead(today, &model.from_to(seen[i].z));
                    (i, [next[1] as f32, next[2] as f32])
                };
                run.iter().zip(&forward).map(say).collect()
            };
            runs.par_iter().flat_map_iter(one).collect()
        },
    )
}
