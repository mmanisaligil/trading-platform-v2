//! Which company stands behind a price file on a day, after `lab/stocks/company.js`, with one trap more closed.
//!
//! A filing names a company by its number, a price file by its ticker. Tickers change and are used again by others, so both are
//! tied together day by day, from what the companies wrote on their insiders' forms **before** that day. The price files carry
//! today's tickers with the whole history of whoever holds them today: META has Facebook's prices of 2016, and GEN has Symantec's,
//! although Genesis Healthcare wrote GEN on its forms until 2021. So, in this order:
//!
//! 1. A company that writes the ticker later owns the file if its ticker of the day has a file with the same daily moves.
//! 2. Otherwise a company owns it whose last five forms mostly say this ticker. Of several, the one with the most forms in 400
//!    days, and one that never files again only when nobody else is left (Disney's old company in 2019).
//! 3. Otherwise the company whose very last form says it, if there is exactly one: it has just changed its ticker.
//! 4. Otherwise, when nobody wrote the ticker before, the company that takes it later, if there is exactly one and it files already.
//!
//! In 2016, where the records begin, a company's first form counts from the start of the year.
//! The first and the last rule and the word "never" look ahead, on purpose: they only say whose prices a file holds.

use std::collections::{BTreeMap, BTreeSet, HashMap};

use lab_core::day::Day;
use store::Form;

const MEMORY: i32 = 400;
const LAST: usize = 5;

pub struct Owners {
    forms: BTreeMap<u32, Vec<Form>>,
    writers: HashMap<String, BTreeSet<u32>>,
    first_year: i32,
}

/// The company behind a ticker on one day.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Owner {
    /// 0: none is known.
    pub company: u32,
    /// Another one that writes the ticker at that time, such as the partnership of a property trust. 0: none.
    pub also: u32,
}

/// Do the files of two tickers have the same daily moves in the sessions before a day? None when one of them has no prices.
pub type Same<'a> = &'a dyn Fn(&str, &str, Day) -> Option<bool>;

/// BRK.B in the price files is BRKB or BRK-B on the forms.
pub fn plain(ticker: &str) -> String {
    ticker.chars().filter(char::is_ascii_alphanumeric).collect()
}

impl Owners {
    pub fn new(mut forms: BTreeMap<u32, Vec<Form>>, first_year: i32) -> Self {
        let mut writers: HashMap<String, BTreeSet<u32>> = HashMap::new();
        for (&company, forms) in &mut forms {
            forms.sort_by_key(|f| f.day);
            for form in forms {
                for ticker in &mut form.tickers {
                    *ticker = plain(ticker);
                    writers.entry(ticker.clone()).or_default().insert(company);
                }
            }
        }
        Self {
            forms,
            writers,
            first_year,
        }
    }

    /// The other tickers of every company that ever wrote this one.
    pub fn relatives(&self, ticker: &str) -> BTreeSet<&str> {
        let ticker = plain(ticker);
        let writers = self.writers.get(&ticker).into_iter().flatten();
        writers
            .flat_map(|c| &self.forms[c])
            .flat_map(|f| f.tickers.iter().map(String::as_str))
            .filter(|t| *t != ticker)
            .collect()
    }

    /// A company's forms that were known on the morning of a day.
    fn before(&self, company: u32, day: Day) -> &[Form] {
        let forms = &self.forms[&company];
        // A form of the day itself may have come after the opening.
        let known = forms.partition_point(|f| f.day < day);
        if known == 0 && day.year() == self.first_year && forms[0].day.year() == self.first_year {
            return &forms[..1];
        }
        &forms[..known]
    }

    /// The tickers that are most frequent on a company's last five forms.
    fn current(&self, company: u32, day: Day) -> Vec<&str> {
        let forms = self.before(company, day);
        let mut counts: BTreeMap<&str, usize> = BTreeMap::new();
        for ticker in forms[forms.len().saturating_sub(LAST)..]
            .iter()
            .flat_map(|f| &f.tickers)
        {
            *counts.entry(ticker).or_default() += 1;
        }
        let most = counts.values().copied().max().unwrap_or(0);
        counts.into_iter().filter(|c| c.1 == most).map(|c| c.0).collect()
    }

    pub fn of(&self, ticker: &str, day: Day, same: Same) -> Owner {
        let name = plain(ticker);
        let Some(writers) = self.writers.get(&name) else {
            return Owner::default();
        };
        let alone = |company| Owner { company, also: 0 };
        // Company, forms with this ticker within the memory, whether it still files later.
        let mut now: Vec<(u32, u32, bool)> = Vec::new();
        let mut takers = Vec::new();
        for &company in writers {
            let current = self.current(company, day);
            if current.contains(&&name[..]) {
                let known = self.before(company, day);
                let of = known
                    .iter()
                    .filter(|f| day.since(f.day) <= MEMORY && f.tickers.contains(&name));
                let count = of.map(|f| f.count).sum();
                if count > 0 {
                    let files_on = self.forms[&company].last().is_some_and(|f| f.day >= day);
                    now.push((company, count, files_on));
                }
            } else if self.forms[&company]
                .iter()
                .any(|f| f.day >= day && f.tickers.contains(&name))
            {
                if current.iter().any(|t| same(ticker, t, day) == Some(true)) {
                    return alone(company);
                }
                takers.push((company, !current.is_empty()));
            }
        }
        if now.iter().any(|c| c.2) {
            now.retain(|c| c.2);
        }
        now.sort_by_key(|c| std::cmp::Reverse(c.1)); // stable: the smaller number wins a tie
        if let Some(first) = now.first() {
            return Owner {
                company: first.0,
                also: now.get(1).map_or(0, |c| c.0),
            };
        }
        let mut new = (writers.iter()).filter(|&&c| {
            let last = self.before(c, day).last();
            last.is_some_and(|f| day.since(f.day) <= MEMORY && f.tickers.contains(&name))
        });
        if let (Some(&company), None) = (new.next(), new.next()) {
            return alone(company);
        }
        let used = (writers.iter()).any(|&c| self.before(c, day).iter().any(|f| f.tickers.contains(&name)));
        match takers[..] {
            [(company, true)] if !used => alone(company),
            _ => Owner::default(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn form(day: &str, ticker: &str, count: u32) -> Form {
        Form {
            day: day.parse().unwrap(),
            tickers: vec![ticker.into()],
            count,
        }
    }

    fn owners() -> Owners {
        let forms = BTreeMap::from([
            // Renamed in 2021.
            (
                1,
                vec![
                    form("2016-02-01", "FB", 3),
                    form("2020-05-01", "FB", 3),
                    form("2021-11-01", "META", 3),
                ],
            ),
            // Used OLD until 2018, and company 3 took it in 2020.
            (2, vec![form("2016-03-01", "OLD", 2), form("2018-01-10", "OLD", 2)]),
            (3, vec![form("2020-06-01", "OLD", 1), form("2020-07-01", "OLD", 4)]),
            // A new holding with the same ticker, and somebody's slip of the pen.
            (4, vec![form("2018-06-01", "DIS", 9)]),
            (5, vec![form("2019-03-20", "DIS", 2), form("2020-03-20", "DIS", 2)]),
            (
                6,
                vec![
                    form("2018-05-01", "BRKB", 1),
                    form("2018-06-15", "BRKB", 1),
                    form("2018-07-01", "DIS", 20),
                ],
            ),
            // GEN was one company's ticker while the file of that name holds the prices of another, then called SYMC.
            (7, vec![form("2017-11-20", "GEN", 5), form("2021-05-28", "GEN", 5)]),
            (8, vec![form("2017-11-20", "SYMC", 5), form("2022-12-02", "GEN", 5)]),
        ]);
        Owners::new(forms, 2016)
    }

    fn of(ticker: &str, day: &str) -> (u32, u32) {
        let same = |a: &str, b: &str, _: Day| (b == "SYMC").then_some(a == "GEN");
        let o = owners().of(ticker, day.parse().unwrap(), &same);
        (o.company, o.also)
    }

    #[test]
    fn a_ticker_belongs_to_the_company_that_mostly_writes_it() {
        assert_eq!(
            of("DIS", "2018-06-01"),
            (0, 0),
            "a form counts from the next day on, and several took it later"
        );
        assert_eq!(
            of("DIS", "2018-08-01"),
            (4, 0),
            "a slip of the pen on others' forms changes nothing"
        );
        assert_eq!(of("BRK.B", "2018-07-02"), (6, 0));
        assert_eq!(of("NEVER", "2018-02-01"), (0, 0));
    }

    #[test]
    fn a_new_holding_takes_over_with_its_first_form() {
        assert_eq!(of("DIS", "2019-03-20"), (4, 0));
        assert_eq!(of("DIS", "2019-03-21"), (5, 0));
    }

    #[test]
    fn a_renamed_company_is_found_under_its_later_ticker() {
        assert_eq!(of("META", "2018-01-02"), (1, 0));
        assert_eq!(
            of("META", "2021-11-02"),
            (1, 0),
            "only one form of three says META, but it is the last one"
        );
    }

    #[test]
    fn a_file_with_the_prices_of_another_company_goes_to_that_one() {
        assert_eq!(of("GEN", "2018-01-02"), (8, 0));
        assert_eq!(of("SYMC", "2018-01-02"), (8, 0));
        let unknown = |_: &str, _: &str, _: Day| None;
        assert_eq!(owners().of("GEN", "2018-01-02".parse().unwrap(), &unknown).company, 7);
    }

    #[test]
    fn a_ticker_used_again_changes_its_company() {
        assert_eq!(
            of("OLD", "2016-01-04"),
            (2, 0),
            "the first form counts from the start of 2016"
        );
        assert_eq!(of("OLD", "2018-02-01").0, 2);
        assert_eq!(of("OLD", "2020-01-02"), (0, 0), "between the two nobody is known");
        assert_eq!(of("OLD", "2020-06-20").0, 3);
    }

    #[test]
    fn relatives_are_all_tickers_of_all_writers() {
        assert_eq!(owners().relatives("GEN").into_iter().collect::<Vec<_>>(), ["SYMC"]);
        assert!(owners().relatives("NEVER").is_empty());
    }
}
