use std::path::PathBuf;

use lab_core::{day::HOUR, sealed::Market};

use crate::{Figures, names, table};

const SEAL: i64 = Market::Crypto.sealed_from();

/// Binance's coin contracts up to 3 September 2026.
#[derive(Clone, Debug)]
pub struct Crypto {
    root: PathBuf,
}

impl Crypto {
    pub(crate) fn new(root: PathBuf) -> Self {
        Self { root }
    }

    /// Every contract with hourly bars, in order. Not all of them are coins.
    pub fn contracts(&self) -> Result<Vec<String>, String> {
        names(&self.root.join("vision/1h"))
    }

    /// Hourly bars that had closed: time, open, high, low, close, dollar volume, trades, dollars bought at market.
    pub fn hours(&self, contract: &str) -> Result<Vec<[f64; 8]>, String> {
        let path = self.root.join(format!("vision/1h/{contract}.bin"));
        let mut rows: Vec<[f64; 8]> = table(&path)?.ok_or_else(|| format!("{} is missing", path.display()))?;
        rows.retain(|r| r[0] as i64 + HOUR <= SEAL);
        Ok(rows)
    }

    /// Funding settlements, three numbers each; the first two are time and rate. Empty when there is no record.
    pub fn funding(&self, contract: &str) -> Result<Vec<[f64; 3]>, String> {
        let path = self.root.join(format!("vision/funding/{contract}.bin"));
        let mut rows: Vec<[f64; 3]> = table(&path)?.unwrap_or_default();
        rows.retain(|r| (r[0] as i64) < SEAL);
        Ok(rows)
    }

    pub fn figures(&self) -> Figures {
        Figures::new(self.root.clone(), Market::Crypto)
    }
}
