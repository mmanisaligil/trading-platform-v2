//! The prices of one market, thinned while they are read to what the questions need: a price at the end of every ten seconds or
//! minute, the dollars in between, and the first trade of every second or minute for entries and exits.

use lab_core::day::{DAY, Day, HOUR};
use store::map::{Candle, Row};

pub const SECOND: i64 = 1000;
pub const MINUTE: i64 = 60 * SECOND;
/// The years of the map, end not included.
pub const FROM: i64 = Day::of(2020, 1, 1).start();
pub const SHUT: i64 = Day::of(2024, 1, 1).start();

/// Stands for a price that the source doesn't have. NAN stands for "nothing traded", which is an answer.
pub const LOST: f32 = -1.0;

/// Cells of equal width without a gap. The first one begins at `from`.
#[derive(Clone, Debug, PartialEq)]
pub struct Track {
    pub from: i64,
    pub step: i64,
    /// The last price of the cell: positive, NAN when nothing traded in its last second or minute, or [`LOST`].
    pub last: Vec<f32>,
    /// NAN when more than a tenth of the cell is lost.
    pub dollars: Vec<f32>,
}

impl Track {
    pub fn lost(from: i64, to: i64, step: i64) -> Self {
        let n = ((to - from) / step) as usize;
        Self {
            from,
            step,
            last: vec![LOST; n],
            dollars: vec![f32::NAN; n],
        }
    }

    /// The cell that ends at `t`.
    pub fn ending(&self, t: i64) -> Option<usize> {
        let place = usize::try_from((t - self.from).div_euclid(self.step) - 1).ok()?;
        (place < self.last.len()).then_some(place)
    }
}

/// The first price of every second or minute.
#[derive(Clone, Debug, PartialEq)]
pub struct Opens {
    pub from: i64,
    pub step: i64,
    pub price: Vec<f32>,
    /// From here on the contract didn't exist any more, so nothing traded. The map's end when it lived on.
    pub until: i64,
}

impl Opens {
    /// The first price of the second or minute that begins at `t`: positive, NAN or [`LOST`].
    pub fn at(&self, t: i64) -> f32 {
        if t >= SHUT {
            return LOST;
        }
        if t >= self.until {
            return f32::NAN;
        }
        let place = usize::try_from((t - self.from).div_euclid(self.step)).ok();
        place.and_then(|i| self.price.get(i)).copied().unwrap_or(LOST)
    }
}

/// What trading at the bid and at the ask does to the prices of one year. Made of trades alone: we have no quotes of these years.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Bounce {
    /// Seconds or minutes in which somebody bought and somebody sold at market, and the sum of ln(average price of the buyers ÷
    /// average price of the sellers).
    pub both: f64,
    pub apart: f64,
    /// Pairs of moves that follow each other, and the sum of their products (Roll 1984).
    pub pairs: f64,
    pub products: f64,
}

impl Bounce {
    pub fn add(&mut self, other: &Self) {
        self.both += other.both;
        self.apart += other.apart;
        self.pairs += other.pairs;
        self.products += other.products;
    }

    /// Bp between buyers and sellers of the same second or minute.
    pub fn apart_bp(&self) -> f64 {
        self.apart / self.both * 1e4
    }

    /// Bp between bid and ask after Roll. None when moves rather go on than turn back.
    pub fn roll_bp(&self) -> Option<f64> {
        let turn = -self.products / self.pairs;
        (turn > 0.0).then(|| 2.0 * turn.sqrt() * 1e4)
    }
}

/// One market. A part that nobody asked for is None.
#[derive(Clone, Debug, Default)]
pub struct Market {
    /// Tells its values from those of other markets in another future.
    pub id: u64,
    pub tens: Option<Track>,
    pub minutes: Option<Track>,
    pub opens: Option<Opens>,
    /// Moments from which on the contract traded in new units.
    pub breaks: Vec<i64>,
    /// By year.
    pub bounce: Vec<(i32, Bounce)>,
}

/// Which parts of a market a question needs. Minutes are always there.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub struct Needs {
    pub tens: bool,
    pub opens: bool,
}

impl Market {
    /// A market without any price yet, for rows of `step` (a second or a minute) between two midnights.
    pub fn empty(id: u64, step: i64, from: i64, to: i64, needs: Needs) -> Self {
        assert!(from % DAY == 0 && to % DAY == 0 && from <= to, "whole days");
        Self {
            id,
            tens: needs.tens.then(|| Track::lost(from, to, 10 * SECOND)),
            minutes: Some(Track::lost(from, to, MINUTE)),
            opens: needs.opens.then(|| Opens {
                from,
                step,
                price: vec![LOST; ((to - from) / step) as usize],
                until: SHUT,
            }),
            breaks: Vec::new(),
            bounce: Vec::new(),
        }
    }

    /// Cuts the empty market into stretches that can be filled side by side. `borders`: moments between them, in order.
    pub fn stretches(&mut self, borders: &[i64]) -> Vec<Stretch<'_>> {
        fn cut<'a>(mut of: &'a mut [f32], from: i64, step: i64, borders: &[i64]) -> Vec<&'a mut [f32]> {
            let mut all = Vec::with_capacity(borders.len() + 1);
            let mut at = from;
            for border in borders {
                let (one, rest) = of.split_at_mut(((border - at) / step) as usize);
                all.push(one);
                (of, at) = (rest, *border);
            }
            all.push(of);
            all
        }
        fn track<'a>(t: Option<&'a mut Track>, borders: &[i64]) -> Vec<Option<Cells<'a>>> {
            let Some(t) = t else {
                return (0..=borders.len()).map(|_| None).collect();
            };
            let last = cut(&mut t.last, t.from, t.step, borders);
            let dollars = cut(&mut t.dollars, t.from, t.step, borders);
            (last.into_iter().zip(dollars))
                .map(|(last, dollars)| Some(Cells { last, dollars }))
                .collect()
        }
        let tens = track(self.tens.as_mut(), borders);
        let minutes = track(self.minutes.as_mut(), borders);
        let opens: Vec<Option<&mut [f32]>> = match self.opens.as_mut() {
            None => (0..=borders.len()).map(|_| None).collect(),
            Some(o) => cut(&mut o.price, o.from, o.step, borders)
                .into_iter()
                .map(Some)
                .collect(),
        };
        (tens.into_iter().zip(minutes).zip(opens))
            .map(|((tens, minutes), opens)| Stretch { tens, minutes, opens })
            .collect()
    }

    /// Adds what a stretch says about the bounce.
    pub fn bounced(&mut self, year: i32, bounce: &Bounce) {
        match self.bounce.iter_mut().find(|b| b.0 == year) {
            Some((_, all)) => all.add(bounce),
            None => self.bounce.push((year, *bounce)),
        }
    }
}

struct Cells<'a> {
    last: &'a mut [f32],
    dollars: &'a mut [f32],
}

pub struct Stretch<'a> {
    tens: Option<Cells<'a>>,
    minutes: Option<Cells<'a>>,
    opens: Option<&'a mut [f32]>,
}

impl Stretch<'_> {
    /// Rows from the beginning of the stretch on, one a second or one a minute.
    pub fn fill(&mut self, rows: &[Candle], step: i64) -> Bounce {
        if let Some(opens) = &mut self.opens {
            for (open, row) in opens.iter_mut().zip(rows) {
                *open = if traded(row) {
                    row.open
                } else if row.is_there() {
                    f32::NAN
                } else {
                    LOST
                };
            }
        }
        // Ten seconds end with their last second: a price from the second before is already old.
        if let Some(tens) = &mut self.tens {
            tens.fill(rows, (10 * SECOND / step) as usize, 1);
        }
        if let Some(minutes) = &mut self.minutes {
            let width = (MINUTE / step) as usize;
            minutes.fill(rows, width, width);
        }
        bounce(rows)
    }
}

impl Cells<'_> {
    /// Cells of `width` rows. The last price has to come from the last `fresh` of them.
    fn fill(&mut self, rows: &[Candle], width: usize, fresh: usize) {
        for ((last, dollars), rows) in (self.last.iter_mut().zip(self.dollars.iter_mut())).zip(rows.chunks_exact(width))
        {
            let there = rows.iter().filter(|r| r.is_there()).count();
            let enough = there * 10 >= width * 9;
            if enough {
                let sum = rows
                    .iter()
                    .filter(|r| r.is_there())
                    .fold(0.0, |s, r| s + f64::from(r.dollars));
                *dollars = sum as f32;
            }
            let end = &rows[width - fresh..];
            *last = match end.iter().rfind(|r| traded(r)) {
                Some(row) => row.close,
                None if enough && end.iter().all(|r| r.is_there()) => f32::NAN,
                None => LOST,
            };
        }
    }
}

fn traded(row: &Candle) -> bool {
    row.trades > 0.0
}

fn bounce(rows: &[Candle]) -> Bounce {
    let mut all = Bounce::default();
    let (mut before, mut moved): (Option<f64>, Option<f64>) = (None, None);
    for row in rows {
        if !traded(row) {
            (before, moved) = (None, None);
            continue;
        }
        let [dollars, coins, bought_for, bought] =
            [row.dollars, row.coins, row.dollars_bought, row.coins_bought].map(f64::from);
        // 32-bit numbers: a rest of a millionth is rounding, not a sale.
        if bought > 1e-6 * coins && coins - bought > 1e-6 * coins && dollars > bought_for {
            all.both += 1.0;
            all.apart += ((bought_for / bought) / ((dollars - bought_for) / (coins - bought))).ln();
        }
        let price = f64::from(row.close);
        let now = before.map(|b| (price / b).ln());
        if let (Some(now), Some(then)) = (now, moved) {
            all.pairs += 1.0;
            all.products += now * then;
        }
        (before, moved) = (Some(price), now);
    }
    all
}

/// Where a contract came back in new units: after more than six hours without a trade, at less than 60% or more than 1.67 times its old
/// price. The table of facts has the same rule (`facts::coin`).
pub fn breaks(rows: &[Candle], from: i64, step: i64) -> Vec<i64> {
    let mut found = Vec::new();
    let mut last: Option<(usize, f32)> = None;
    for (i, row) in rows.iter().enumerate().filter(|(_, r)| traded(r)) {
        if let Some((at, close)) = last
            && (i - at) as i64 * step > 6 * HOUR
            && (f64::from(row.open) / f64::from(close)).ln().abs() > 0.5
        {
            found.push(from + i as i64 * step);
        }
        last = Some((i, row.close));
    }
    found
}
