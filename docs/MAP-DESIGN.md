# The map: design shared by every session

Belongs to [ROADMAP](ROADMAP.md), stages 1 and 2 (approved by the user on 2026-12-31). This page fixes what several sessions rely on. Change it only through the coordinating session.

## Rules that bite

1. **No study result before the register is frozen.** Until `map/register.json` says `"frozen": true`, nobody prints, plots or reads how a fact goes together with what came after it. Counting events, coverage, gaps, spreads of a single fact and timing are fine.
2. **Years.** Crypto: 2020-01-01 to 2024-01-01 (end not included). Stocks: 2016-01-01 to 2022-01-01. Later prices stay shut for the map, sealed ones (stocks from 2025-01-01, crypto from 2026-09-04) for everybody. The only exceptions are written in the
   roadmap: study H compares feeds up to 2025-01-01, T33's extreme gaps up to 2025-01-01, and study 0 repeats known results of known rules.
3. **Scoring.** Crypto learns on 2020 and is scored on 2021; learns on 2020 and 2021, scored on 2022; learns on 2020 to 2022, scored on 2023. Stocks: first scored year 2018. Settings are chosen inside the learning years. A learning row whose outcome ends after the border is dropped.
4. **A fact has a moment at which it could be known.** A bar counts from its close. Published figures count from their publication. A trade starts at the first price **after** the moment of decision.
5. **Before costs** in the map. `costs` is used in the last column of a page only.
6. Existing files in `data/` are never changed or replaced. New data has its own folders (below). Nothing in `data/` is committed.

## Who owns what

| Part | What it is | Owner |
|---|---|---|
| `crates/recorder` | Records liquidations, best prices and depth from Binance, and IEX prices. Writes to `data/recorded/` | session `recorder` |
| `crates/fetch`, `crates/net`, `crates/store` | Downloads and readers for the new archives. Writes to `data/map/` | session `map-data` |
| `crates/costs`, `crates/outcomes`, `crates/facts` | The common table, the outcomes, the costs | session `map-table` |
| `crates/map-core`, `crates/map` | Register, years, statistics, models, pages, the command | session `map-judge` |
| `crates/map-stocks` | Studies H and 0 (E1 to E3) | session `stock-feeds` |
| `crates/map-crypto` | One module for each crypto study, one session each, from the first wave on | later |
| `Cargo.toml`, `Cargo.lock`, `checks/src/lib.rs`, `map/register.json`, this page | Shared | the coordinating session. A session that needs a library asks first or states it in its report |

`recorder` needs streams: it puts them in its own crate or in a **new** file `net/src/streams.rs`, and touches nothing else in `net`.

## Interfaces

Fixed names and meanings; the owner may add to them.

```rust
// map-core
pub enum Market { Crypto, Stocks }
pub struct Fold { pub learn: (i64, i64), pub score: (i64, i64) }          // milliseconds UTC, end not included
pub fn folds(market: Market) -> Vec<Fold>;

pub enum Measure { Gain, Risk, Chance }                                    // bp; loss of a volatility forecast; loss of a stated probability
pub struct Question { pub id: String, pub study: char, pub asks: String, pub measure: Measure,
                      pub side: i8,                                        // +1 or -1 expected, 0 both ways
                      pub span_ms: i64, pub who: String, pub least: usize } // fewest independent dates for an answer
/// One scored moment: how much better it went WITH the new information than with the plain base alone.
pub struct Point { pub t: i64, pub end: i64, pub key: u32, pub better: f64 }
pub struct Answer { pub points: usize, pub dates: usize, pub mean: f64, pub error: f64, pub p: f64,   // the worst of blocks of 14, 30, 90 days
                    pub by_year: Vec<(i32, usize, f64, f64)>, pub without_year: Vec<(i32, f64)>, pub last_year_kept: f64 }
pub fn answer(points: &[Point], question: &Question) -> Result<Answer, TooFew>;
pub fn bar(ps: &[f64], share: f64) -> Vec<bool>;                           // Benjamini-Yekutieli over the whole register

/// Straight line (ridge) and boosted trees. Base facts and new facts come apart, so that both models are learned the same way.
pub struct Row<'a> { pub t: i64, pub end: i64, pub key: u32, pub base: &'a [f32], pub new: &'a [f32], pub y: f32 }
pub fn compare(rows: &[Row], folds: &[Fold], model: Model, question: &Question) -> Vec<Point>;

// facts: one column for each fact, coin after coin, hour after hour. NAN means not known.
pub struct Table { pub hours: Vec<i64>, pub coins: Vec<String> }
impl Table { pub fn fact(&self, name: &str) -> Option<&[f32]>;             // [coin * hours + hour]
             pub fn busy(&self, coin: usize, hour: usize) -> bool; }       // among the 50 busiest by the 30 days before; dead coins included

// outcomes: for a decision at t, entered at the first price after it
pub struct Outcome { pub ret: f32, pub best: f32, pub worst: f32, pub target_first: Option<bool>, pub held_ms: i64, pub vol_after: f32 }   // bp
pub struct Resting { pub filled_at: Option<i64>, pub after: Option<Outcome> }   // filled only if the price goes THROUGH the order

// costs
pub fn round_trip(venue: Venue, contract: &str, day: i64, entry: Order, exit: Order) -> Cost;   // bp, with fee and spread apart and the source named
```

**Gain** of a comparison: both models trade the same moments with the same money; a model's position is its forecast divided by its usual size in the learning years, cut at ±1. `better` is the difference of the two results in bp.
For an event study without a model, `better` is the event's result in the expected direction minus the average of its matched equals.

**Base facts,** the same in all crypto studies: last move over the span, move over a day and a week, volatility, Bitcoin's and Ether's move over the span, trading volume against usual, hour of the day.

## Data folders

| Folder | What | Written by |
|---|---|---|
| `data/map/open-interest/<COIN>.json` | Every 5 minutes: open interest, long/short ratios | `map-data` |
| `data/map/depth/<COIN>/` | Book depth, one row a minute, 2023 | `map-data` |
| `data/map/premium-1m/`, `spot-1s/`, `coinbase-1m/` | Gap by the minute; seconds of Bitcoin and Ether; Coinbase by the minute | `map-data` |
| `data/map/first-days/` | Tardis, first day of each month: liquidations, best five prices | `map-data` |
| `data/map/macro/` | Inflation forecasts, first published figures, positions of large traders | `map-data` |
| `data/map/iex/`, `data/map/sip-1m/` | IEX bars; QQQ and UUP by the minute | `stock-feeds`, `map-data` |
| `data/recorded/<day>/` | What the recorder saw | `recorder` |

Formats belong to the owner and are described at the top of the reader in `store`. Downloads for the map stop at the end of its years.

## Pages

A study ends in `docs/research/map/<id>.md`: what was asked, independent events, what it adds before costs, year by year, what it could be used for, and what went wrong. Written by the program, with a few words by hand under it.
