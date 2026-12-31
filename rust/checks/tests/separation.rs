//! The stock and crypto engines stay apart, the lab stays away from the internet and live prices, and every
//! outside library is there on purpose.

use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
};

use checks::{metadata, violations};

fn workspace() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap().to_owned()
}

#[test]
fn every_part_uses_only_what_it_may() {
    assert_eq!(violations(&metadata(&workspace())), Vec::<String>::new());
}

/// Adds each forbidden dependency to a real copy of the manifests, and the check has to notice.
#[test]
fn a_forbidden_dependency_is_noticed() {
    let attempts = [
        (
            "lab-stocks",
            "[dependencies.lab-crypto]\nworkspace = true",
            &["lab-stocks may not use lab-crypto", "lab-stocks can reach lab-crypto"][..],
        ),
        (
            "lab-crypto",
            "[dev-dependencies.lab-stocks]\nworkspace = true",
            &["lab-crypto may not use lab-stocks", "lab-crypto can reach lab-stocks"],
        ),
        (
            "lab-stocks",
            "[target.'cfg(windows)'.dependencies]\nreqwest.workspace = true",
            &["lab-stocks may not use reqwest"],
        ),
        (
            "macro-data",
            "[build-dependencies]\nfeeds.workspace = true",
            &[
                "macro-data may not use feeds",
                "lab-stocks can reach net",
                "lab-crypto can reach feeds",
            ],
        ),
        (
            "store",
            "hidden = { package = \"paper\", path = \"../paper\" }",
            &["store may not use paper", "lab-stocks can reach paper"],
        ),
        (
            "stocks-live",
            "[target.'cfg(windows)'.dependencies]\nlab-crypto.workspace = true",
            &[
                "stocks-live may not use lab-crypto",
                "stocks-live can reach lab-crypto",
                "stocks-live can reach lab-core",
            ],
        ),
        (
            "us-session",
            "[build-dependencies]\nlab-stocks.workspace = true",
            &["us-session may not use lab-stocks", "stocks-live can reach lab-stocks"],
        ),
        (
            "jsnum",
            "[build-dependencies]\nnet.workspace = true",
            &["jsnum may not use net", "stocks-live can reach net"],
        ),
        (
            "lab-core",
            "tokio = { git = \"https://example.com/tokio\" }",
            &["lab-core takes tokio from somewhere other than crates.io"],
        ),
    ];
    let copy = std::env::temp_dir().join(format!("trading-platform-separation-{}", std::process::id()));
    copy_manifests(&workspace(), &copy);
    assert_eq!(
        violations(&metadata(&copy)),
        Vec::<String>::new(),
        "the copy itself is clean"
    );
    for (part, added, expected) in attempts {
        let manifest = copy.join("crates").join(part).join("Cargo.toml");
        let clean = fs::read_to_string(&manifest).unwrap();
        fs::write(&manifest, format!("{clean}{added}\n")).unwrap();
        let found = violations(&metadata(&copy));
        fs::write(&manifest, clean).unwrap();
        for text in expected {
            assert!(
                found.iter().any(|f| f == text),
                "{part} + {added}: expected \"{text}\", got {found:?}"
            );
        }
    }
    fs::remove_dir_all(copy).unwrap();
}

fn copy_manifests(from: &Path, to: &Path) {
    let mut folders = vec![PathBuf::new(), "app".into(), "checks".into()];
    folders.extend(
        fs::read_dir(from.join("crates"))
            .unwrap()
            .map(|c| Path::new("crates").join(c.unwrap().file_name())),
    );
    for folder in folders {
        fs::create_dir_all(to.join(&folder).join("src")).unwrap();
        for file in ["Cargo.toml", "src/lib.rs", "src/main.rs"] {
            let source = from.join(&folder).join(file);
            if source.exists() {
                fs::copy(source, to.join(&folder).join(file)).unwrap();
            }
        }
    }
}

/// A `rust-toolchain.toml` would make rustup install a second copy of the compiler, so the version is checked
/// here. After an update, decide on purpose: run every comparison again, then change the version in Cargo.toml.
#[test]
fn the_compiler_is_the_pinned_one() {
    let out = Command::new("rustc")
        .arg("--version")
        .current_dir(workspace())
        .output()
        .unwrap();
    let version = String::from_utf8(out.stdout).unwrap();
    let pinned = metadata(&workspace())["metadata"]["rustc"].as_str().unwrap().to_owned();
    assert_eq!(version.split_whitespace().nth(1), Some(pinned.as_str()), "{version}");
}
