use lab_core::sealed::Market;

use crate::{Bar, Data, file, table};

const SEAL: i64 = Market::Stocks.sealed_from();

impl Data {
    /// Five-minute bars of regular hours from IEX alone, adjusted for splits, from mid-2020 on. None when the ticker was never
    /// fetched, and an empty list when IEX has nothing for it.
    ///
    /// `map/iex/<TICKER>.bin` has the format of `equity/rth`: rows of `[time, open, high, low, close, volume]`, ascending, the
    /// time in milliseconds at which the bar opens. `lab fetch iex` writes it, and `<TICKER>.json` says where it comes from.
    pub fn iex_five_minutes(&self, ticker: &str) -> Result<Option<Vec<Bar>>, String> {
        let rows = table(&file(self.0.join("map/iex"), &ticker.replacen('.', "-", 1))?)?;
        let bar = |[t, o, h, l, c, v]: [f64; 6]| Bar {
            t: t as i64,
            o,
            h,
            l,
            c,
            v,
        };
        Ok(rows.map(|rows| rows.into_iter().map(bar).filter(|b| b.t < SEAL).collect()))
    }
}
