/// `Math.exp`. V8 answers exactly `Math.E` for 1, where the method itself is off by one in the last digit.
pub fn exp(x: f64) -> f64 {
    if x == 1.0 { std::f64::consts::E } else { libm::exp(x) }
}

/// `x ** y`, but not bit for bit: about one answer in 25 differs from Node's in the last digit. Only for theories
/// with a written tolerance (T27). `x ** 2` is exactly `x * x`; write that instead.
pub fn nearly_pow(x: f64, y: f64) -> f64 {
    libm::pow(x, y)
}

/// `Math.log`, after V8's copy of fdlibm (`e_log.c`, Copyright (C) 1993 by Sun Microsystems, Inc. All
/// rights reserved. Permission to use, copy, modify, and distribute this software is freely granted,
/// provided that this notice is preserved). Rust's `ln` and the `libm` crate both differ from it in the
/// last digit of some values.
#[allow(clippy::excessive_precision, reason = "the constants are written as in fdlibm")]
pub fn log(x: f64) -> f64 {
    const LN2_HI: f64 = 6.93147180369123816490e-01;
    const LN2_LO: f64 = 1.90821492927058770002e-10;
    const TWO54: f64 = 1.80143985094819840000e+16;
    const LG1: f64 = 6.666666666666735130e-01;
    const LG2: f64 = 3.999999999940941908e-01;
    const LG3: f64 = 2.857142874366239149e-01;
    const LG4: f64 = 2.222219843214978396e-01;
    const LG5: f64 = 1.818357216161805012e-01;
    const LG6: f64 = 1.531383769920937332e-01;
    const LG7: f64 = 1.479819860511658591e-01;

    let mut x = x;
    let mut high = (x.to_bits() >> 32) as i32;
    let mut k = 0;
    if high < 0x0010_0000 {
        if x == 0.0 {
            return f64::NEG_INFINITY;
        }
        if x < 0.0 || x.is_nan() {
            return f64::NAN;
        }
        k -= 54; // a subnormal number, scaled up
        x *= TWO54;
        high = (x.to_bits() >> 32) as i32;
    }
    if high >= 0x7ff0_0000 {
        return x; // infinity or NaN
    }

    // x = 2^k * (1 + f), with 1 + f between sqrt(2)/2 and sqrt(2)
    k += (high >> 20) - 1023;
    high &= 0x000f_ffff;
    let i = (high + 0x95f64) & 0x0010_0000;
    let mantissa_high = (high | (i ^ 0x3ff0_0000)) as u32;
    x = f64::from_bits((u64::from(mantissa_high) << 32) | (x.to_bits() & 0xffff_ffff));
    k += i >> 20;
    let f = x - 1.0;
    let dk = f64::from(k);

    if (0x000f_ffff & (2 + high)) < 3 {
        // |f| < 2^-20
        if f == 0.0 {
            return if k == 0 { 0.0 } else { dk * LN2_HI + dk * LN2_LO };
        }
        let r = f * f * (0.5 - 0.33333333333333333 * f);
        return if k == 0 {
            f - r
        } else {
            dk * LN2_HI - ((r - dk * LN2_LO) - f)
        };
    }

    let s = f / (2.0 + f);
    let z = s * s;
    let w = z * z;
    let t1 = w * (LG2 + w * (LG4 + w * LG6));
    let t2 = z * (LG1 + w * (LG3 + w * (LG5 + w * LG7)));
    let r = t2 + t1;
    if ((high - 0x6147a) | (0x6b851 - high)) > 0 {
        let half = 0.5 * f * f;
        if k == 0 {
            f - (half - s * (half + r))
        } else {
            dk * LN2_HI - ((half - (s * (half + r) + dk * LN2_LO)) - f)
        }
    } else if k == 0 {
        f - s * (f - r)
    } else {
        dk * LN2_HI - ((s * (f - r) - dk * LN2_LO) - f)
    }
}

/// `Math.round`: halves go up, so -1.5 becomes -1. Rust's `round` gives -2.
pub fn round(x: f64) -> f64 {
    // Not `(x + 0.5).floor()`, which rounds 0.49999999999999994 up.
    let down = x.floor();
    let rounded = if x - down >= 0.5 { down + 1.0 } else { down };
    if rounded == 0.0 { rounded.copysign(x) } else { rounded }
}

/// `Math.max(a, b)`: NaN wins, and 0 is larger than -0. Rust's `max` ignores NaN.
pub fn max(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        f64::NAN
    } else if a > b || (a == b && b.is_sign_negative()) {
        a
    } else {
        b
    }
}

/// `Math.min(a, b)`: NaN wins, and -0 is smaller than 0.
pub fn min(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        f64::NAN
    } else if a < b || (a == b && a.is_sign_negative()) {
        a
    } else {
        b
    }
}

/// `a || b` for numbers: 0, -0 and NaN count as missing.
pub fn or(a: f64, b: f64) -> f64 {
    if a == 0.0 || a.is_nan() { b } else { a }
}

/// Adds from left to right, starting at 0, as `reduce((s, x) => s + x, 0)` does.
/// Never add in parallel or in another order: the last digits would change.
pub fn sum(values: &[f64]) -> f64 {
    values.iter().fold(0.0, |s, x| s + x)
}
