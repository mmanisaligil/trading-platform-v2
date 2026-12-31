//! Which files decide a result, and their fingerprint.
//!
//! A lock covers the whole engine of its market and everything shared: sources, manifests, build settings and
//! library versions. That is more than the JavaScript lab hashes, because a program is built from all of it. The
//! compiler and target are written beside the fingerprint in the lock.

use std::{
    fmt, fs, io,
    path::{Path, PathBuf},
};

use sha2::{Digest, Sha256};

use crate::sealed::Market;

const SHARED: &[&str] = &["jsnum", "us-session", "lab-core", "store", "macro-data"];
const SETTINGS: &[&str] = &["rust/.cargo/config.toml", "rust/Cargo.lock", "rust/Cargo.toml"];

/// What a program was built from. The command line stores it at build time (`cli/build.rs`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Built {
    pub hash: &'static str,
    pub rustc: &'static str,
    pub target: &'static str,
}

/// Every file that can change a result of this market's engine, sorted, with `/` between folders.
pub fn files(root: &Path, market: Market) -> io::Result<Vec<String>> {
    let engine = match market {
        Market::Stocks => "lab-stocks",
        Market::Crypto => "lab-crypto",
    };
    parts(root, SHARED.iter().chain([&engine]))
}

/// Every file that the command line can be built from. A paper book is tied to the whole program, not to one engine.
pub fn everything(root: &Path) -> io::Result<Vec<String>> {
    let names =
        fs::read_dir(root.join("rust/crates"))?.map(|entry| Ok(entry?.file_name().to_string_lossy().into_owned()));
    parts(root, names.collect::<io::Result<Vec<_>>>()?)
}

fn parts(root: &Path, names: impl IntoIterator<Item = impl fmt::Display>) -> io::Result<Vec<String>> {
    let mut found: Vec<String> = SETTINGS.iter().map(|&s| s.to_owned()).collect();
    for name in names {
        let part = format!("rust/crates/{name}");
        found.push(format!("{part}/Cargo.toml"));
        found.extend(Some(format!("{part}/build.rs")).filter(|file| root.join(file).is_file()));
        collect(root, &format!("{part}/src"), &mut found)?;
    }
    found.sort();
    Ok(found)
}

fn collect(root: &Path, folder: &str, found: &mut Vec<String>) -> io::Result<()> {
    for entry in fs::read_dir(root.join(folder))? {
        let entry = entry?;
        let name = entry
            .file_name()
            .into_string()
            .map_err(|n| io::Error::other(format!("{n:?}")))?;
        let path = format!("{folder}/{name}");
        if entry.file_type()?.is_dir() {
            collect(root, &path, found)?;
        } else {
            found.push(path);
        }
    }
    Ok(())
}

/// The same fingerprint as `TestList.hash` in `lab/core/register.js`: names and contents, line endings ignored.
pub fn hash(root: &Path, files: &[String]) -> Result<String, String> {
    let mut sha = Sha256::new();
    for file in files {
        let text = fs::read_to_string(root.join(file)).map_err(|e| format!("{file}: {e}"))?;
        sha.update(format!("{file}\n{}\n", text.replace("\r\n", "\n")));
    }
    Ok(sha.finalize().iter().take(8).map(|b| format!("{b:02x}")).collect())
}

/// The nearest folder at or above `from` that holds the test list.
pub fn repository(from: &Path) -> Option<PathBuf> {
    from.ancestors()
        .find(|dir| dir.join("lab/tests.jsonl").is_file())
        .map(Path::to_owned)
}
