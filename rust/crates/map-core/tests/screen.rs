//! `map/results.json`, which the panel's Research screen shows, says what the answers say.

use std::{collections::BTreeMap, fs, path::Path};

use serde_json::Value;

#[path = "../examples/screen.rs"]
#[allow(dead_code)]
mod screen;

#[test]
fn the_file_for_the_screen_is_up_to_date() {
    let root = lab_core::rules::repository(Path::new(env!("CARGO_MANIFEST_DIR"))).unwrap();
    let written = fs::read_to_string(root.join(screen::FILE))
        .unwrap()
        .replace("\r\n", "\n");
    let fresh = screen::text(&root).unwrap();
    assert!(
        written == fresh,
        "{} is older than the answers. Write it again: cargo run --release -p map-core --example screen",
        screen::FILE
    );
    // The figures of docs/research/map/GATE-2.md.
    let file: Value = serde_json::from_str(&fresh).unwrap();
    let mut counts = BTreeMap::new();
    let mut imprecise = Vec::new();
    for q in file["questions"].as_array().unwrap() {
        let word = |field: &str| q[field].as_str().unwrap();
        *counts
            .entry(format!("{} {}", word("family"), word("standing")))
            .or_insert(0) += 1;
        if q["family"] == "money" && q["too_imprecise"] == true {
            imprecise.push(word("id"));
        }
    }
    let expected = [
        ("money none", 2),
        ("money not", 50),
        ("risk not", 18),
        ("risk void", 1),
        ("timing not", 8),
        ("timing real", 9),
    ];
    assert_eq!(counts, expected.map(|(k, n)| (k.to_owned(), n)).into());
    let known = "A14 A24 B04 C02 E02 E03 E04 E05 F01 G01 G02 I02 Z02";
    assert_eq!(imprecise.join(" "), known);
}
