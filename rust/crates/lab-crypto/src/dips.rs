//! T29: resting buy orders far below the price, after `lab/crypto/dips.js`, which gives the reason and where the numbers
//! come from.
//!
//! At midnight UTC the fifty busiest coins are chosen: at least 30 days old and $20 million a day. At the start of every
//! hour each gets one buy order 10% below the last price, for a fiftieth of the money. It fills only when the price goes at
//! least 0.1% below the order, and it is sold at the first trade of the fifth hour after. What is held at midnight and
//! has left the list keeps its place, and the least busy coins of the new list get no order that day.
//!
//! One bet is a whole day of the whole book. A coin sold on the next day counts for the day it was bought.

use lab_core::{
    day::{DAY, Day},
    judge::Judge,
    run::{Info, Outcome, Pick, Theory},
    sealed::{self, Market, Period},
};
use rayon::prelude::*;
use store::Crypto;

use crate::panel::{Coin, Panel, PanelView};

const BELOW: f64 = 0.10;
const THROUGH: f64 = 0.001;
/// Hours from the start of the hour of the fill to the sale.
const HOLD: usize = 5;
/// Hours without a trade after which a coin counts as settled at its last price.
const HALT: usize = 24;
const PLACES: usize = 50;
/// With fewer coins than this there is no bet.
const FEWEST: usize = 10;
const AGE: usize = 720;
const MONTH: usize = 720;
const VOLUME: f64 = 2e7;
const BUSY: f64 = 1e8;
/// Cost of a resting order, and of a market order for a busy coin and for the others.
const IN: f64 = 0.0002;
const OUT: [f64; 2] = [0.0010, 0.0015];

/// One filled order. Hours are counted from the coin's first one.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Fill {
    pub bought: usize,
    pub sold: usize,
    /// What a dollar earned, funding included, before costs.
    pub ret: f64,
}

/// The fills of one coin, and the first hour without a holding.
#[derive(Clone, Debug, PartialEq)]
pub struct Fills {
    pub fills: Vec<Fill>,
    pub free: usize,
}

/// One coin for `hours` hours from hour `from`, nothing before hour `free`. Each order uses only the hour before it.
pub fn dips(coin: &Coin, from: usize, hours: usize, mut free: usize) -> Fills {
    let (bars, n) = (&coin.bars, coin.hours());
    let price = |x: &[f32], i: usize| f64::from(x[i]);
    let traded = |i: usize| bars.trades[i] > 0.0;
    let mut fills = Vec::new();
    let mut i = from.max(1).max(free);
    while i < n.min(from + hours) {
        let order = price(&bars.c, i - 1) * (1.0 - BELOW);
        let filled = traded(i - 1) && price(&bars.l, i) < order * (1.0 - THROUGH);
        if !filled {
            i += 1;
            continue;
        }
        // Halted: held until it trades again. If it doesn't within a day: the last price.
        let due = i + HOLD;
        let opens = (due..n.min(due + HALT + 1)).find(|&b| traded(b) && bars.o[b] > 0.0);
        let sold = opens.unwrap_or(due + HALT).min(n);
        let last = || (i..sold).rev().find(|&j| traded(j) && bars.c[j] > 0.0);
        let exit = opens.map_or_else(|| last().map_or(f64::NAN, |j| price(&bars.c, j)), |b| price(&bars.o, b));
        let funding = (coin.bill()[sold] - coin.bill()[i]) / order;
        fills.push(Fill {
            bought: i,
            sold,
            ret: exit / order - 1.0 - funding,
        });
        free = sold;
        i = sold;
    }
    Fills { fills, free }
}

/// A coin that gets orders, and what a round trip costs.
#[derive(Clone, Debug, PartialEq)]
pub struct Place {
    pub sym: String,
    pub fee: f64,
}

/// The coins that get orders today, busiest first.
pub fn choose(view: &PanelView) -> Vec<Place> {
    let mut able: Vec<(&Coin, f64)> = view
        .live(AGE)
        .map(|coin| (coin, view.volume(coin, MONTH) / 30.0))
        .filter(|(coin, volume)| *volume >= VOLUME && view.funding_age(coin).is_some_and(|hours| hours <= 24))
        .collect();
    able.sort_by(|a, b| b.1.total_cmp(&a.1).then_with(|| a.0.sym.cmp(&b.0.sym)));
    able.truncate(PLACES);
    let place = |(coin, volume): (&Coin, f64)| Place {
        sym: coin.sym.clone(),
        fee: IN + if volume >= BUSY { OUT[0] } else { OUT[1] },
    };
    able.into_iter().map(place).collect()
}

/// Today's list and yesterday's, which says what may still be held. Both busiest first: the order decides who gets
/// no place, and in which order the fills are added up.
#[derive(Clone, Debug, PartialEq)]
pub struct Book {
    pub now: Vec<Place>,
    pub before: Vec<Place>,
}

/// A day of the whole book: a fiftieth of the money on every fill.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct BookDay {
    pub ret: f64,
    pub cost: f64,
    /// With the place of its coin in today's list.
    pub fills: Vec<(usize, Fill)>,
}

pub fn day(panel: &Panel, t: i64, book: &Book) -> BookDay {
    const HOURS: usize = 24;
    let coin = |sym: &str| panel.coin(sym).expect("a coin of the panel");
    let hour = Panel::hour(t);
    let today = |coin: &Coin| coin.place(hour).expect("a coin on the list has traded for a month");
    // The first hour without a holding from yesterday.
    let free = |coin: &Coin| dips(coin, today(coin) - HOURS, HOURS, 0).free;
    let listed = |list: &[Place], sym: &str| list.iter().any(|p| p.sym == sym);
    let still_held = |p: &&Place| !listed(&book.now, &p.sym) && free(coin(&p.sym)) > today(coin(&p.sym));
    let kept = book.before.iter().filter(still_held).count();
    let mut all = BookDay::default();
    for (place, p) in book.now.iter().enumerate().take(PLACES - kept) {
        let coin = coin(&p.sym);
        let free = if listed(&book.before, &p.sym) { free(coin) } else { 0 };
        for fill in dips(coin, today(coin), HOURS, free).fills {
            all.ret += fill.ret / PLACES as f64;
            all.cost += p.fee / PLACES as f64;
            all.fills.push((place, fill));
        }
    }
    all
}

fn periods() -> impl Iterator<Item = Period> {
    [Some(sealed::CRYPTO.find), sealed::CRYPTO.confirm]
        .into_iter()
        .flatten()
}

pub struct Dips;

impl Theory for Dips {
    type Data = Crypto;
    type World = Panel;
    type More = Book;

    fn info(&self) -> Info {
        Info {
            id: "T29",
            round: 16,
            title: "Resting buy orders 10% below the price on the 50 busiest coins, sold five hours later",
            market: Market::Crypto,
            periods: sealed::CRYPTO,
            block: 14,
            two_sided: false,
            judge: Judge::Today,
        }
    }

    fn load(&self, from: &Crypto) -> Result<Panel, String> {
        Panel::load(from)
    }

    /// Every midnight UTC but the last of each period, whose holdings could end in the next one.
    fn moments(&self, panel: &Panel) -> Vec<i64> {
        let end = panel.until.min(Market::Crypto.sealed_from()) - 2 * DAY;
        let last = |t: &i64| periods().any(|p| p.to - DAY == *t);
        (Day::of(2019, 10, 1).start()..end)
            .step_by(DAY as usize)
            .filter(|t| !last(t))
            .collect()
    }

    fn decide(&self, panel: &Panel, moments: &[i64]) -> Vec<Vec<Pick<Book>>> {
        let decide = |&t: &i64| {
            let now = choose(&panel.at(t));
            if now.len() < FEWEST {
                return Vec::new();
            }
            // Each period begins with an empty book.
            let before = if periods().any(|p| p.from == t) {
                Vec::new()
            } else {
                choose(&panel.at(t - DAY))
            };
            vec![Pick {
                key: "BOOK".into(),
                side: 1.0,
                more: Book { now, before },
            }]
        };
        moments.par_iter().map(decide).collect()
    }

    fn outcome(&self, panel: &Panel, t: i64, pick: &Pick<Book>) -> Option<Outcome> {
        let BookDay { ret, cost, .. } = day(panel, t, &pick.more);
        Some(Outcome {
            ret,
            cost,
            start: None,
            end: t + DAY,
            base: None,
        })
    }
}
