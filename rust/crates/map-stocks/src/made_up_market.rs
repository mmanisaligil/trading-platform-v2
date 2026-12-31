//! A stock market whose answers are known, for the tests.

use lab_core::day::Day;
use map_core::numbers::Rng;
use us_session::{CalendarRow, Session, normalize_calendar};

use crate::market::{Filing, HALF_HOUR, Index, Listed, MINUTE, Market, SECTORS, Stock};

pub const RESULTS_EVERY: usize = 63;

#[derive(Clone, Copy)]
pub struct Plan {
    pub stocks: usize,
    pub seed: u64,
    /// This share of the first half hour's own move is added until the close: after results,
    pub after_results: f64,
    /// and on every other morning.
    pub otherwise: f64,
    /// The index falls by this many of its usual moves after a sharp turn of the number of rising stocks,
    pub falls: f64,
    /// spread over this many sessions.
    pub lasts: usize,
}

impl Default for Plan {
    fn default() -> Self {
        Self {
            stocks: 150,
            seed: 1,
            after_results: 0.0,
            otherwise: 0.0,
            falls: 0.0,
            lasts: 1,
        }
    }
}

/// Every weekday from 2016-01-04 to the end of 2021.
pub fn sessions() -> Vec<Session> {
    let mut day = Day::of(2016, 1, 4);
    let mut rows = Vec::new();
    while day.year() < 2022 {
        rows.push(CalendarRow {
            date: day.to_string(),
            open: "09:30".into(),
            close: "16:00".into(),
            session_open: None,
            session_close: None,
        });
        day = day.next_weekday();
    }
    rows.pop(); // 2021-12-31, so that the last session isn't the last day
    normalize_calendar(&rows)
}

/// The session whose half hour follows results of company `c`: every quarter, each company on another day.
pub fn has_results(company: u32, session: usize) -> bool {
    session >= 5 && (session + 5 * company as usize).is_multiple_of(RESULTS_EVERY)
}

/// The number at the SEC of a stock. The first two are two share classes of one company, and the third has none.
pub fn company(stock: usize) -> u32 {
    match stock {
        0 | 1 => 1,
        2 => 0,
        s => s as u32,
    }
}

impl Plan {
    /// The index is 1% a day, a sector 0.5% and a stock's own move 0.6% in the first half hour and 1% afterwards.
    pub fn market(self) -> Market {
        let sessions = sessions();
        let mut rng = Rng::new(self.seed);
        let mut market = Market {
            index: Index::default(),
            sectors: vec![Vec::new(); SECTORS.len()],
            ..Market::default()
        };
        let mut index = 200.0;
        let mut funds = [50.0; SECTORS.len()];
        let mut prices = vec![40.0; self.stocks];
        market.stocks = (0..self.stocks)
            .map(|i| Stock {
                sym: format!("S{i}"),
                ..Stock::default()
            })
            .collect();
        // How many stocks rise, whatever the index does. It has to stand out where something depends on it.
        let mut mood: Vec<f64> = Vec::new();
        let strength = if self.falls > 0.0 { 0.03 } else { 0.01 };
        for (i, s) in sessions.iter().enumerate() {
            let turned = |k: usize| k > 4 && mood[k - 1] - mood[k - 4] < -1.5;
            let falling = (0..self.lasts).filter(|&back| i > back && turned(i - back)).count();
            let moves = |rng: &mut Rng, scale: f64| [0.3, 0.4, 0.85].map(|part| scale * part * rng.normal());
            let mut of_index = moves(&mut rng, 0.01);
            of_index[2] -= 0.01 * self.falls * falling as f64 / self.lasts as f64;
            mood.push(rng.normal());
            let open = index * of_index[0].exp();
            let (ten, close) = (open * of_index[1].exp(), open * (of_index[1] + of_index[2]).exp());
            market.index.open.push(open);
            market.index.close.push(close);
            market.index.traded.push(close);
            // Straight lines from price to price.
            let price = |k: i64| {
                let part = |from: f64, to: f64, at: i64, of: i64| from + (to - from) * at as f64 / of as f64;
                if k <= 6 {
                    part(open, ten, k, 6)
                } else {
                    part(ten, close, k - 6, 72)
                }
            };
            market.index.bars.push(
                (0..78)
                    .map(|k| (s.open + k * 5 * MINUTE, price(k), price(k + 1)))
                    .collect(),
            );
            market.index.after.push((s.close, close));
            index = close;

            let of_sectors: Vec<[f64; 3]> = funds.iter().map(|_| moves(&mut rng, 0.005)).collect();
            for ((fund, by), all) in funds.iter_mut().zip(&of_sectors).zip(&mut market.sectors) {
                *fund *= (0..3).map(|k| of_index[k] + by[k]).sum::<f64>().exp();
                all.push(*fund);
            }
            let mut list = Vec::new();
            for (n, price) in prices.iter_mut().enumerate() {
                let share = 0.6 + 0.8 * (n % 7) as f64 / 6.0;
                let results = has_results(company(n), i) && company(n) > 0;
                let own_first = 0.006 * rng.normal() * if results { 2.0 } else { 1.0 };
                let goes_on = if results { self.after_results } else { self.otherwise };
                let own = [
                    0.005 * rng.normal() + strength * mood[i],
                    own_first,
                    0.01 * rng.normal() + goes_on * own_first,
                ];
                let by: Vec<f64> = (0..3)
                    .map(|k| share * of_index[k] + of_sectors[n % 11][k] + own[k])
                    .collect();
                let first = *price * by[0].exp();
                let ten = first * by[1].exp();
                let close = ten * by[2].exp();
                let stock = &mut market.stocks[n];
                stock.high.push(close.max(first).max(ten) * 1.002);
                stock.low.push(close.min(first).min(ten) * 0.998);
                stock.close.push(close);
                stock.traded.push(close);
                stock.dollars.push(1e9 / (n + 1) as f64);
                *price = close;
                list.push(Listed {
                    stock: n as u32,
                    company: company(n),
                    also: 0,
                    first,
                    ten,
                    entry: ten,
                    entered: s.open + HALF_HOUR,
                });
            }
            market.lists.push(if i < 61 { Vec::new() } else { list });
        }
        for c in 1..self.stocks as u32 {
            if (0..self.stocks).all(|n| company(n) != c) {
                continue;
            }
            for (i, s) in sessions.iter().enumerate().filter(|(i, _)| has_results(c, *i)) {
                // Before the opening, after the last close, or while the last session was open.
                let before = &sessions[i - 1];
                let accepted = match (i + c as usize) % 5 {
                    0 | 1 => s.open - 90 * MINUTE,
                    2 => before.open + 20 * MINUTE,
                    _ => before.close + 10 * MINUTE,
                };
                market.filings.push(Filing { company: c, accepted });
            }
        }
        market.sessions = sessions;
        market
    }
}
