//! Stores in the program a fingerprint of the sources it was built from. Every answer is written down with it.

use std::{env, path::Path};

use lab_core::rules;

/// Parts that no answer can depend on.
const APART: &[&str] = &[
    "cli",
    "feeds",
    "fetch",
    "lab-crypto",
    "lab-stocks",
    "net",
    "paper",
    "recorder",
];

fn main() {
    let here = env::var("CARGO_MANIFEST_DIR").expect("set by cargo");
    let root = rules::repository(Path::new(&here)).expect("the repository, with lab/tests.jsonl");
    let mut files = rules::everything(&root).expect("the source files");
    println!("cargo:rustc-env=APART={}", APART.join(","));
    files.retain(|f| !APART.iter().any(|part| f.starts_with(&format!("rust/crates/{part}/"))));
    for file in &files {
        println!("cargo:rerun-if-changed={}", root.join(file).display());
    }
    // A new file in one of these folders changes the sources too.
    println!("cargo:rerun-if-changed={}", root.join("rust/crates").display());
    println!(
        "cargo:rustc-env=SOURCES={}",
        rules::hash(&root, &files).expect("the source files")
    );
}
