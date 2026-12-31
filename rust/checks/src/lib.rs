//! Who may depend on whom (docs/RUST-TAURI-PLAN.md, section 3 and appendix C).
//!
//! The table is the rule. Adding a dependency anywhere means changing it here too, on purpose.
//! The stock and crypto engines never use each other, and nothing in the lab can reach the internet,
//! live prices or a paper book.

use std::{collections::BTreeMap, path::Path, process::Command};

use serde_json::Value;

/// Part, the parts it may use, the outside libraries it may use.
const ALLOWED: &[(&str, &[&str], &[&str])] = &[
    ("jsnum", &[], &["libm", "ryu-js", "serde_json", "sha2"]), // the last two for its tests
    ("us-session", &[], &["jiff", "serde_json", "sha2"]),      // the last two for its tests
    ("lab-core", &["jsnum"], &["rayon", "serde_json", "sha2"]),
    ("store", &["lab-core"], &["serde", "serde_json"]),
    // From here on serde_json and sha2 are for the tests, which compare with saved Node answers.
    (
        "macro-data",
        &["lab-core", "store", "us-session"],
        &["serde_json", "sha2"],
    ),
    (
        "lab-stocks",
        &["jsnum", "lab-core", "store", "macro-data"],
        &["rayon", "serde_json", "sha2"],
    ),
    (
        "lab-crypto",
        &["jsnum", "lab-core", "store", "macro-data"],
        &["rayon", "serde_json", "sha2"],
    ),
    ("net", &[], &["futures-util", "reqwest", "tokio", "tokio-tungstenite"]),
    ("feeds", &["jsnum", "net"], &["serde", "serde_json", "tokio"]),
    (
        "fetch",
        &["jsnum", "lab-core", "net", "us-session"],
        &["flate2", "futures-util", "serde", "serde_json", "sha2", "tokio"], // sha2 for its tests
    ),
    (
        "stocks-live",
        &["jsnum", "us-session"],
        &["serde", "serde_json", "sha2"],
    ),
    // It knows no rules, so the window can show a book without getting the lab. The command line brings both together.
    ("paper", &["feeds", "jsnum"], &["serde", "serde_json", "sha2"]),
    (
        "cli",
        &[
            "fetch",
            "jsnum",
            "lab-core",
            "lab-crypto",
            "lab-stocks",
            "macro-data",
            "net",
            "paper",
            "store",
        ],
        &["rayon", "serde_json", "tokio"],
    ),
    (
        "app",
        &["feeds", "paper", "stocks-live"],
        &[
            "serde",
            "serde_json",
            "tauri",
            "tauri-build",
            "tauri-plugin-single-instance",
        ],
    ),
    // The map (docs/MAP-DESIGN.md) and the recorder.
    ("costs", &[], &["serde", "serde_json"]),
    ("outcomes", &["lab-core"], &["rayon", "serde_json"]),
    (
        "facts",
        &["jsnum", "lab-core", "store", "macro-data", "us-session"],
        &["rayon", "serde_json", "sha2"],
    ),
    (
        "map-core",
        &["jsnum", "lab-core"],
        &["rayon", "serde", "serde_json", "sha2"],
    ),
    (
        "map-crypto",
        &[
            "costs",
            "facts",
            "lab-core",
            "macro-data",
            "map-core",
            "outcomes",
            "store",
        ],
        &["rayon", "serde", "serde_json"],
    ),
    (
        "map-stocks",
        &[
            "costs",
            "facts",
            "lab-core",
            "macro-data",
            "map-core",
            "outcomes",
            "stocks-live",
            "store",
            "us-session",
        ],
        &["rayon", "serde", "serde_json"],
    ),
    (
        "map",
        &["lab-core", "map-core", "map-crypto", "map-stocks", "store"],
        &["rayon", "serde_json"],
    ),
    (
        "recorder",
        &["jsnum", "net", "us-session"],
        &["flate2", "futures-util", "serde", "serde_json", "sha2", "tokio"],
    ),
    ("checks", &[], &["serde_json", "sha2"]),
];

/// Never reachable, however long the chain and whatever the table above says.
const THE_LAB: &[&str] = &[
    "lab-core",
    "store",
    "macro-data",
    "lab-stocks",
    "lab-crypto",
    "fetch",
    "cli",
    "costs",
    "outcomes",
    "facts",
    "map-core",
    "map-crypto",
    "map-stocks",
    "map",
];
const OUTSIDE_THE_LAB: &[&str] = &["net", "feeds", "fetch", "stocks-live", "paper", "app", "cli"];
/// Everything that can reach the internet or belongs to a paper book.
const ONLINE: &[&str] = &["net", "feeds", "fetch", "paper", "app", "cli", "recorder"];
const NEVER: &[(&str, &[&str])] = &[
    ("lab-core", OUTSIDE_THE_LAB),
    ("store", OUTSIDE_THE_LAB),
    ("macro-data", OUTSIDE_THE_LAB),
    ("lab-stocks", OUTSIDE_THE_LAB),
    ("lab-stocks", &["lab-crypto"]),
    ("lab-crypto", OUTSIDE_THE_LAB),
    ("lab-crypto", &["lab-stocks"]),
    // The map reads stored data only, and its two halves stay apart like the two engines.
    ("facts", ONLINE),
    ("outcomes", ONLINE),
    ("map-core", ONLINE),
    ("map-crypto", ONLINE),
    ("map-crypto", &["map-stocks", "stocks-live"]),
    ("map-stocks", ONLINE),
    ("map-stocks", &["map-crypto"]),
    ("map", ONLINE),
    ("recorder", THE_LAB),
    // The stock hub shows live prices, and nothing of the research or of crypto.
    ("stocks-live", THE_LAB),
    ("stocks-live", &["net", "feeds", "paper", "app"]),
];

const CRATES_IO: &str = "registry+https://github.com/rust-lang/crates.io-index";

/// What `cargo metadata` says about the workspace in `dir`: every part and its declared dependencies.
pub fn metadata(dir: &Path) -> Value {
    let out = Command::new("cargo")
        .args(["metadata", "--format-version", "1", "--no-deps", "--offline"])
        .current_dir(dir)
        .output()
        .expect("cargo runs");
    assert!(out.status.success(), "{}", String::from_utf8_lossy(&out.stderr));
    serde_json::from_slice(&out.stdout).expect("cargo writes JSON")
}

/// Every broken rule, in words. Normal, build, test and platform-specific dependencies all count.
pub fn violations(metadata: &Value) -> Vec<String> {
    let mut broken = Vec::new();
    let mut uses: BTreeMap<&str, Vec<&str>> = BTreeMap::new();
    for part in metadata["packages"].as_array().expect("packages") {
        let name = part["name"].as_str().expect("a name");
        let mut inside = Vec::new();
        let rule = ALLOWED.iter().find(|(n, ..)| *n == name);
        if rule.is_none() {
            broken.push(format!("{name} is not in the table"));
        }
        for dependency in part["dependencies"].as_array().expect("dependencies") {
            let other = dependency["name"].as_str().expect("a name");
            let is_part = dependency["path"].is_string();
            if is_part {
                inside.push(other);
            } else if dependency["source"] != CRATES_IO {
                broken.push(format!("{name} takes {other} from somewhere other than crates.io"));
            }
            if let Some((_, parts, libraries)) = rule
                && !(if is_part { parts } else { libraries }).contains(&other)
            {
                broken.push(format!("{name} may not use {other}"));
            }
        }
        uses.insert(name, inside);
    }
    for (name, ..) in ALLOWED {
        if !uses.contains_key(name) {
            broken.push(format!("{name} is missing from the workspace"));
        }
    }
    for (from, never) in NEVER {
        let reached = reach(&uses, from);
        for to in never.iter().filter(|to| reached.contains(to)) {
            broken.push(format!("{from} can reach {to}"));
        }
    }
    broken
}

/// Everything `from` uses, directly or through others.
fn reach<'a>(uses: &BTreeMap<&'a str, Vec<&'a str>>, from: &str) -> Vec<&'a str> {
    let mut found: Vec<&str> = uses.get(from).cloned().unwrap_or_default();
    let mut next = 0;
    while next < found.len() {
        for other in uses.get(found[next]).into_iter().flatten() {
            if !found.contains(other) {
                found.push(other);
            }
        }
        next += 1;
    }
    found
}
