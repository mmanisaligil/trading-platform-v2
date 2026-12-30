use ryu_js::Buffer;

/// `String(x)`.
pub fn to_text(x: f64) -> String {
    Buffer::new().format(x).to_owned()
}

/// `JSON.stringify(x)`: NaN and the infinities become null.
pub fn json(x: f64) -> String {
    if x.is_finite() { to_text(x) } else { "null".to_owned() }
}

/// `x.toFixed(digits)`, with 0 to 100 digits.
pub fn to_fixed(x: f64, digits: u8) -> String {
    assert!(digits <= 100, "toFixed takes 0 to 100 digits");
    Buffer::new().format_to_fixed(x, digits).to_owned()
}

/// `+x.toFixed(digits)`: rounded to that many digits after the point.
pub fn fixed(x: f64, digits: u8) -> f64 {
    number(&to_fixed(x, digits))
}

/// `x.toPrecision(digits)`, with 1 to 100 digits.
pub fn to_precision(x: f64, digits: u8) -> String {
    assert!((1..=100).contains(&digits), "toPrecision takes 1 to 100 digits");
    if !x.is_finite() {
        return to_text(x);
    }
    let count = usize::from(digits);
    let sign = if x < 0.0 { "-" } else { "" };
    let (figures, exponent) = if x == 0.0 {
        ("0".repeat(count), 0)
    } else {
        significant(x.abs(), count)
    };

    let with_point = |at: usize| {
        let (whole, rest) = figures.split_at(at);
        if rest.is_empty() {
            whole.to_owned()
        } else {
            format!("{whole}.{rest}")
        }
    };
    if exponent < -6 || exponent >= i32::from(digits) {
        format!("{sign}{}e{exponent:+}", with_point(1))
    } else if exponent < 0 {
        format!("{sign}0.{}{figures}", "0".repeat(exponent.unsigned_abs() as usize - 1))
    } else {
        format!("{sign}{}", with_point(exponent as usize + 1))
    }
}

/// `+x.toPrecision(digits)`: rounded to that many significant digits.
pub fn precise(x: f64, digits: u8) -> f64 {
    number(&to_precision(x, digits))
}

fn number(text: &str) -> f64 {
    text.parse().expect("a number printed by this module")
}

/// The first `count` significant figures of a positive number, and the power of ten of the first one.
/// An exact half goes up. Rust's own formatting would send it to the even digit.
fn significant(x: f64, count: usize) -> (String, i32) {
    // Twenty more figures settle everything except what looks like an exact half, which needs them all.
    let (mut figures, mut exponent) = scientific(x, count + 20);
    if figures[count] == b'5' && figures[count + 1..].iter().all(|&f| f == b'0') {
        (figures, exponent) = scientific(x, count + 800);
    }
    let up = figures[count] >= b'5';
    figures.truncate(count);
    if up {
        match figures.iter().rposition(|&f| f != b'9') {
            Some(last) => {
                figures[last] += 1;
                figures[last + 1..].fill(b'0');
            }
            None => {
                figures.fill(b'0');
                figures[0] = b'1';
                exponent += 1;
            }
        }
    }
    (String::from_utf8(figures).expect("digits only"), exponent)
}

/// `count` significant figures, exactly rounded.
fn scientific(x: f64, count: usize) -> (Vec<u8>, i32) {
    let text = format!("{x:.*e}", count - 1);
    let (figures, exponent) = text.split_once('e').expect("scientific notation");
    (
        figures.bytes().filter(|&b| b != b'.').collect(),
        exponent.parse().expect("an exponent"),
    )
}
