use store::Stocks;

use crate::{Session, calendar};

const SLOT: i64 = 300_000;

/// One regular US session of one ticker, from its five-minute bars. Known at the close.
#[derive(Clone, Debug)]
pub struct DaySession {
    pub session: Session,
    /// The first price of the day; not a number when nothing traded in the first five minutes.
    pub open: f64,
    pub close: f64,
    pub volume: f64,
    pub dollars: f64,
    /// The price at 09:30 plus five minutes times k: the open of that bar. Not a number when nothing traded in it.
    pub prices: Vec<f64>,
}

/// Every session with at least one trade. Empty when the ticker was never fetched.
pub fn sessions(from: &Stocks, ticker: &str) -> Result<Vec<DaySession>, String> {
    let Some(bars) = from.five_minutes(ticker)? else {
        return Ok(Vec::new());
    };
    let slot = |ms: i64| ((ms as f64) / SLOT as f64).round() as usize;
    let mut next = 0;
    let mut found = Vec::new();
    for session in calendar(from)? {
        next += bars[next..].iter().take_while(|b| b.t < session.open).count();
        let inside = bars[next..].iter().take_while(|b| b.t < session.close).count();
        let today = &bars[next..next + inside];
        next += inside;
        let Some(last) = today.last() else { continue };
        let mut prices = vec![f64::NAN; slot(session.close - session.open)];
        for b in today {
            if let Some(price) = prices.get_mut(slot(b.t - session.open)) {
                *price = b.o;
            }
        }
        let (volume, dollars) = today.iter().fold((0.0, 0.0), |(v, d), b| (v + b.v, d + b.v * b.c));
        found.push(DaySession {
            open: prices[0],
            close: last.c,
            volume,
            dollars,
            prices,
            session,
        });
    }
    Ok(found)
}
