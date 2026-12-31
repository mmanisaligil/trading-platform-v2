//! Random numbers for the resamples, and Student's and the normal distribution.

/// SplitMix64. Not `jsnum::Seeded`: that one repeats JavaScript's 32-bit generator, whose signed shift loses a bit in every
/// step, and a careful p-value here takes a hundred million draws.
#[derive(Clone, Debug)]
pub struct Rng(u64);

impl Rng {
    pub fn new(seed: u64) -> Self {
        Self(seed)
    }

    pub fn bits(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        z ^ (z >> 31)
    }

    /// Above 0 and below 1.
    pub fn draw(&mut self) -> f64 {
        ((self.bits() >> 12) as f64 + 0.5) / (1u64 << 52) as f64
    }

    /// A place among `count` items.
    pub fn index(&mut self, count: usize) -> usize {
        ((u128::from(self.bits()) * count as u128) >> 64) as usize
    }

    /// Normally distributed with scatter 1.
    pub fn normal(&mut self) -> f64 {
        normal_quantile(self.draw())
    }

    /// Student's t with whole degrees of freedom, not rescaled.
    pub fn student(&mut self, freedom: u32) -> f64 {
        let z = self.normal();
        let squares: f64 = (0..freedom).map(|_| self.normal().powi(2)).sum();
        z / (squares / f64::from(freedom)).sqrt()
    }
}

/// Logarithm of the gamma function for x > 0 (Lanczos).
fn ln_gamma(x: f64) -> f64 {
    const C: [f64; 6] = [
        76.180_091_729_471_46,
        -86.505_320_329_416_77,
        24.014_098_240_830_91,
        -1.231_739_572_450_155,
        0.120_865_097_386_617_9e-2,
        -0.539_523_938_495_3e-5,
    ];
    let base = x + 5.5;
    let series = C
        .iter()
        .enumerate()
        .fold(1.000_000_000_190_015, |s, (i, c)| s + c / (x + 1.0 + i as f64));
    (x + 0.5) * jsnum::log(base) - base + jsnum::log(2.506_628_274_631_000_5 * series / x)
}

/// The regularised incomplete beta function, by its continued fraction (Lentz).
fn beta(a: f64, b: f64, x: f64) -> f64 {
    if x <= 0.0 {
        return 0.0;
    }
    if x >= 1.0 {
        return 1.0;
    }
    if x > (a + 1.0) / (a + b + 2.0) {
        return 1.0 - beta(b, a, 1.0 - x);
    }
    let front = jsnum::exp(ln_gamma(a + b) - ln_gamma(a) - ln_gamma(b) + a * jsnum::log(x) + b * jsnum::log(1.0 - x));
    let safe = |v: f64| if v.abs() < 1e-300 { 1e-300 } else { v };
    let mut c = 1.0;
    let mut d = 1.0 / safe(1.0 - (a + b) * x / (a + 1.0));
    let mut all = d;
    for m in 1..500 {
        let m = f64::from(m);
        let even = m * (b - m) * x / ((a + 2.0 * m - 1.0) * (a + 2.0 * m));
        d = 1.0 / safe(1.0 + even * d);
        c = safe(1.0 + even / c);
        all *= d * c;
        let odd = -(a + m) * (a + b + m) * x / ((a + 2.0 * m) * (a + 2.0 * m + 1.0));
        d = 1.0 / safe(1.0 + odd * d);
        c = safe(1.0 + odd / c);
        all *= d * c;
        if (d * c - 1.0).abs() < 1e-14 {
            break;
        }
    }
    front * all / a
}

/// The chance that Student's t lies above `t`.
pub fn student_above(t: f64, freedom: f64) -> f64 {
    let tail = 0.5 * beta(freedom / 2.0, 0.5, freedom / (freedom + t * t));
    if t >= 0.0 { tail } else { 1.0 - tail }
}

/// The t that is exceeded with chance `p`.
pub fn student_quantile(p: f64, freedom: f64) -> f64 {
    let (mut low, mut high) = (-1e9, 1e9);
    for _ in 0..200 {
        let middle = 0.5 * (low + high);
        if student_above(middle, freedom) > p {
            low = middle;
        } else {
            high = middle;
        }
    }
    0.5 * (low + high)
}

/// The value below which a normal number falls with chance `p` (Acklam; relative error below 1.2e-9).
pub fn normal_quantile(p: f64) -> f64 {
    const A: [f64; 6] = [
        -3.969_683_028_665_376e1,
        2.209_460_984_245_205e2,
        -2.759_285_104_469_687e2,
        1.383_577_518_672_69e2,
        -3.066_479_806_614_716e1,
        2.506_628_277_459_239,
    ];
    const B: [f64; 5] = [
        -5.447_609_879_822_406e1,
        1.615_858_368_580_409e2,
        -1.556_989_798_598_866e2,
        6.680_131_188_771_972e1,
        -1.328_068_155_288_572e1,
    ];
    const C: [f64; 6] = [
        -7.784_894_002_430_293e-3,
        -3.223_964_580_411_365e-1,
        -2.400_758_277_161_838,
        -2.549_732_539_343_734,
        4.374_664_141_464_968,
        2.938_163_982_698_783,
    ];
    const D: [f64; 4] = [
        7.784_695_709_041_462e-3,
        3.224_671_290_700_398e-1,
        2.445_134_137_142_996,
        3.754_408_661_907_416,
    ];
    let poly = |c: &[f64], x: f64| c.iter().fold(0.0, |s, c| s * x + c);
    let tail = |p: f64| {
        let q = (-2.0 * jsnum::log(p)).sqrt();
        poly(&C, q) / (poly(&D, q) * q + 1.0)
    };
    if p < 0.024_25 {
        tail(p)
    } else if p > 1.0 - 0.024_25 {
        -tail(1.0 - p)
    } else {
        let q = p - 0.5;
        let r = q * q;
        poly(&A, r) * q / (poly(&B, r) * r + 1.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Values from printed tables.
    #[test]
    fn known_quantiles() {
        for (p, freedom, t) in [
            (0.05, 11.0, 1.7959),
            (0.0005, 11.0, 4.4370),
            (0.0005, 3.0, 12.924),
            (0.025, 1.0, 12.706),
            (0.001, 60.0, 3.2317),
        ] {
            assert!((student_quantile(p, freedom) - t).abs() < 2e-3 * t, "{p} {freedom}");
        }
        assert!((normal_quantile(0.975) - 1.959_964).abs() < 1e-6);
        assert!((normal_quantile(0.0005) + 3.290_527).abs() < 1e-6);
        assert!((student_above(-1.0, 5.0) + student_above(1.0, 5.0) - 1.0).abs() < 1e-12);
    }

    #[test]
    fn normal_numbers_are_normal() {
        let mut rng = Rng::new(1);
        let x: Vec<f64> = (0..200_000).map(|_| rng.normal()).collect();
        let n = x.len() as f64;
        let mean = x.iter().sum::<f64>() / n;
        let square = x.iter().map(|v| v * v).sum::<f64>() / n;
        let beyond = x.iter().filter(|v| **v > 3.0).count() as f64 / n;
        assert!(mean.abs() < 0.01 && (square - 1.0).abs() < 0.01, "{mean} {square}");
        assert!((beyond - 0.00135).abs() < 0.0004, "{beyond}");
    }
}
