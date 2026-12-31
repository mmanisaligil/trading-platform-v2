//! Reads the market data, and cuts sealed data off while reading.
//!
//! Every value from the sealed date on is dropped here, before any lab code sees it. There is no option to go
//! past it, and no function takes a date. The lab's own crates open no market data (`checks/tests/separation.rs`).
//!
//! A value is cut by the date it belongs to, and by the date it was published where the file has one.

mod crypto;
mod figures;
mod iex;
pub mod map;
mod stock_studies;
mod stocks;

use std::{
    env, fs, io,
    path::{Path, PathBuf},
};

pub use crypto::Crypto;
pub use figures::{Figure, Figures};
pub use map::Map;
pub use stock_studies::{Form, Morning};
pub use stocks::{Bar, CalendarDay, Stocks};

/// A folder with this file is a market data folder.
const PROOF: &str = "equity/calendar.json";

/// Where the market data lies.
#[derive(Clone, Debug)]
pub struct Data(PathBuf);

impl Data {
    /// The folder in `VIVIENNE_DATA_DIR`, or the nearest `data` folder at or above `from` with market data in it.
    /// A worktree inside the main checkout finds the main checkout's data that way. Missing data is an error.
    pub fn find(from: &Path) -> Result<Self, String> {
        if let Some(dir) = env::var_os("VIVIENNE_DATA_DIR") {
            return Self::at(Path::new(&dir));
        }
        let near = from
            .ancestors()
            .map(|dir| dir.join("data"))
            .find(|data| data.join(PROOF).is_file());
        let missing = || format!("no market data at or above {}: set VIVIENNE_DATA_DIR", from.display());
        near.map(Self).ok_or_else(missing)
    }

    pub fn at(dir: &Path) -> Result<Self, String> {
        if dir.join(PROOF).is_file() {
            Ok(Self(dir.to_owned()))
        } else {
            Err(format!("no market data in {}", dir.display()))
        }
    }

    pub fn open_stocks(&self) -> Stocks {
        Stocks::new(self.0.clone())
    }

    pub fn open_crypto(&self) -> Crypto {
        Crypto::new(self.0.clone())
    }

    /// The data of the map, which ends with 2023.
    pub fn open_map(&self) -> Map {
        Map::new(self.0.clone())
    }
}

fn json<T: serde::de::DeserializeOwned>(path: &Path) -> Result<T, String> {
    let bytes = fs::read(path).map_err(|e| format!("{}: {e}", path.display()))?;
    serde_json::from_slice(&bytes).map_err(|e| format!("{}: {e}", path.display()))
}

/// The file of a ticker or contract. The name may not lead into another folder, where another sealed date applies.
fn file(folder: PathBuf, name: &str) -> Result<PathBuf, String> {
    if name.is_empty() || name.contains(['/', '\\', ':']) {
        return Err(format!("not a ticker or contract: {name}"));
    }
    Ok(folder.join(format!("{name}.bin")))
}

/// Rows of N little-endian numbers, as a JavaScript `Float64Array` stores them. None when there is no such file.
fn table<const N: usize>(path: &Path) -> Result<Option<Vec<[f64; N]>>, String> {
    let bytes = match fs::read(path) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(format!("{}: {e}", path.display())),
    };
    let (numbers, rest) = bytes.as_chunks::<8>();
    let (rows, half) = numbers.as_chunks::<N>();
    if !rest.is_empty() || !half.is_empty() {
        return Err(format!("{} ends in the middle of a row", path.display()));
    }
    Ok(Some(rows.iter().map(|row| row.map(f64::from_le_bytes)).collect()))
}

/// Names of the `.bin` files in a folder, in order. `read_dir` promises no order, and the order of names decides
/// the order of sums.
fn names(dir: &Path) -> Result<Vec<String>, String> {
    let text = |e: io::Error| format!("{}: {e}", dir.display());
    let mut names = Vec::new();
    for entry in fs::read_dir(dir).map_err(text)? {
        let name = entry.map_err(text)?.file_name();
        let name = name
            .into_string()
            .map_err(|n| format!("a file name that isn't text: {n:?}"))?;
        if let Some(name) = name.strip_suffix(".bin") {
            names.push(name.to_owned());
        }
    }
    names.sort();
    Ok(names)
}
