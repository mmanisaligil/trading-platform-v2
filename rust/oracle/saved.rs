//! Reads what Node 22.14 answered. The tests of several crates include this file by its path, so that it is no part
//! of any program.
#![allow(dead_code, reason = "each test uses a part of it")]

use std::{fs, path::Path};

use serde_json::Value;
use sha2::{Digest, Sha256};

/// A number as 16 hex digits. Every NaN counts as the same one.
pub fn bits(x: f64) -> String {
    let bits = if x.is_nan() { 0x7ff8_0000_0000_0000 } else { x.to_bits() };
    format!("{bits:016x}")
}

pub fn from_bits(text: &Value) -> f64 {
    f64::from_bits(u64::from_str_radix(text.as_str().expect("16 hex digits"), 16).expect("16 hex digits"))
}

pub fn hash(data: impl AsRef<[u8]>) -> String {
    Sha256::digest(data)
        .iter()
        .take(8)
        .map(|b| format!("{b:02x}"))
        .collect()
}

/// The fingerprint of a list of lines.
pub fn lines(rows: &[String]) -> String {
    hash(rows.join("\n"))
}

/// A file of the main checkout that isn't in git. Missing data is a failure, never a reason to skip the check.
pub fn outside_git(name: &str) -> Value {
    let here = Path::new(env!("CARGO_MANIFEST_DIR"));
    let file = here.ancestors().map(|dir| dir.join(name)).find(|file| file.is_file());
    let file = file.unwrap_or_else(|| panic!("this check needs {name} in the main checkout, and it isn't there"));
    serde_json::from_slice(&fs::read(file).unwrap()).unwrap()
}
