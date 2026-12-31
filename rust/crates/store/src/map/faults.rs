//! Stretches in which Binance's archive has a number for the open interest that can't be true. `lab fetch map faults` makes the
//! list by one rule, from open interest alone (docs/research/map/DATA.md). It is part of the program, so nobody can read
//! open interest without it.

use lab_core::day::Day;

use super::{Interest, MINUTE, Series};

const LIST: &str = include_str!("open-interest-faults.csv");

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Reason {
    /// The archive says zero.
    Zero,
    /// The same number of contracts again and again.
    Frozen,
    /// After an outage, before all positions were counted again: far below the number before it, and back later.
    PartlySummed,
    /// The same, but far above it.
    TooHigh,
    /// The same outage put so many other contracts wrong that this one isn't believed either.
    Miscounted,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Fault {
    pub contract: String,
    /// Stamps of the first and the last faulty row.
    pub first: i64,
    pub last: i64,
    pub reason: Reason,
}

/// A line of the list: `BTCUSDT,2021-05-21 16:15,2021-05-22 04:20,frozen`, in UTC.
impl std::str::FromStr for Fault {
    type Err = String;
    fn from_str(line: &str) -> Result<Self, String> {
        let bad = || format!("not a line of the faults: {line}");
        let [contract, first, last, reason] = line.split(',').collect::<Vec<_>>()[..] else {
            return Err(bad());
        };
        let reason = Reason::ALL.into_iter().find(|r| r.name() == reason).ok_or_else(bad)?;
        let fault = Self {
            contract: contract.to_owned(),
            first: stamp(first).ok_or_else(bad)?,
            last: stamp(last).ok_or_else(bad)?,
            reason,
        };
        if fault.first > fault.last {
            return Err(bad());
        }
        Ok(fault)
    }
}

impl std::fmt::Display for Fault {
    fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
        let text = |t: i64| {
            let day = Day::at(t);
            let minute = (t - day.start()) / MINUTE;
            format!("{day} {:02}:{:02}", minute / 60, minute % 60)
        };
        let (first, last) = (text(self.first), text(self.last));
        write!(f, "{},{first},{last},{}", self.contract, self.reason.name())
    }
}

impl Reason {
    const ALL: [Self; 5] = [
        Self::Zero,
        Self::Frozen,
        Self::PartlySummed,
        Self::TooHigh,
        Self::Miscounted,
    ];

    pub fn name(self) -> &'static str {
        match self {
            Self::Zero => "zero",
            Self::Frozen => "frozen",
            Self::PartlySummed => "partly summed",
            Self::TooHigh => "too high",
            Self::Miscounted => "miscounted",
        }
    }
}

fn stamp(text: &str) -> Option<i64> {
    let (day, time) = text.split_once(' ')?;
    let (hour, minute) = time.split_once(':')?;
    let (hour, minute): (i64, i64) = (hour.parse().ok()?, minute.parse().ok()?);
    let inside = (0..24).contains(&hour) && (0..60).contains(&minute);
    inside.then_some(day.parse::<Day>().ok()?.start() + (60 * hour + minute) * MINUTE)
}

/// Every faulty stretch, by contract and time.
pub fn open_interest_faults() -> Result<Vec<Fault>, String> {
    LIST.lines().skip(1).map(str::parse).collect()
}

/// The open interest of faulty rows is no number. The ratios come from another count and stay.
pub(super) fn leave_out(series: &mut Series<Interest>, faults: &[Fault]) {
    let (start, step) = (series.start, series.step);
    for fault in faults {
        let from = (fault.first - start).div_euclid(step).max(0) as usize;
        let to = ((fault.last - start).div_euclid(step) + 1).max(0) as usize;
        for row in series.rows.iter_mut().take(to).skip(from) {
            row.contracts = f32::NAN;
            row.dollars = f32::NAN;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_list_is_in_order_and_nothing_is_named_twice() {
        let all = open_interest_faults().unwrap();
        for pair in all.windows(2) {
            let place = |f: &Fault| (f.contract.clone(), f.first);
            assert!(place(&pair[0]) < place(&pair[1]), "{}", pair[1]);
            assert!(
                pair[0].contract != pair[1].contract || pair[0].last < pair[1].first,
                "{}",
                pair[1]
            );
        }
        let lines: Vec<String> = all.iter().map(Fault::to_string).collect();
        assert_eq!(lines, LIST.lines().skip(1).collect::<Vec<_>>());
    }

    #[test]
    fn a_faulty_stretch_is_left_out_and_the_ratios_stay() {
        let row = Interest {
            contracts: 5.0,
            dollars: 6.0,
            top_accounts: 1.0,
            top_positions: 2.0,
            all_accounts: 3.0,
            taker: 4.0,
        };
        let start = Day::of(2022, 3, 10).start();
        let step = 5 * MINUTE;
        let mut series = Series {
            start,
            step,
            delay: step,
            rows: vec![row; 5],
        };
        // One begins before the table, one ends after it.
        let fault = |line: &str| line.parse::<Fault>().unwrap();
        leave_out(
            &mut series,
            &[
                fault("A,2022-03-09 23:00,2022-03-10 00:00,zero"),
                fault("A,2022-03-10 00:15,2022-03-10 09:00,partly summed"),
            ],
        );
        let there: Vec<bool> = series
            .rows
            .iter()
            .map(|r| r.contracts == 5.0 && r.dollars == 6.0)
            .collect();
        assert_eq!(there, [false, true, true, false, false]);
        assert!(series.rows.iter().all(|r| r.all_accounts == 3.0));
        for bad in [
            "A,2022-03-10 00:15,2022-03-10 00:10,zero",
            "A,2022-03-10 00:15,2022-03-10 00:20,odd",
            "A,2022-03-10 25:00,2022-03-11 00:00,zero",
        ] {
            assert!(bad.parse::<Fault>().is_err(), "{bad}");
        }
    }
}
