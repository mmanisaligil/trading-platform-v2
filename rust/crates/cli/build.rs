//! Stores in the program what it was built from, so that it can refuse to run a test that was locked on other rules, or a
//! paper book that another program opened.

use std::{env, path::Path, process::Command};

use lab_core::{rules, sealed::Market};

fn main() {
    let here = env::var("CARGO_MANIFEST_DIR").expect("set by cargo");
    let root = rules::repository(Path::new(&here)).expect("the repository, with lab/tests.jsonl");
    let stored = [
        ("RULES_STOCKS", rules::files(&root, Market::Stocks)),
        ("RULES_CRYPTO", rules::files(&root, Market::Crypto)),
        ("SOURCES", rules::everything(&root)),
    ];
    for (name, files) in stored {
        let files = files.expect("the source files");
        for file in &files {
            println!("cargo:rerun-if-changed={}", root.join(file).display());
        }
        println!(
            "cargo:rustc-env={name}={}",
            rules::hash(&root, &files).expect("the source files")
        );
    }
    // A new file in one of these folders changes the rules too.
    println!("cargo:rerun-if-changed={}", root.join("rust/crates").display());
    let rustc = env::var("RUSTC").expect("set by cargo");
    let version = Command::new(rustc)
        .arg("--version")
        .output()
        .expect("the compiler answers");
    println!(
        "cargo:rustc-env=RUSTC_VERSION={}",
        String::from_utf8_lossy(&version.stdout).trim()
    );
    println!(
        "cargo:rustc-env=BUILD_TARGET={}",
        env::var("TARGET").expect("set by cargo")
    );
}
