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
| `crates/map-stocks` | Studies H and 0 (E1 to E3), merged | session `stock-feeds` |
| `crates/map-crypto` | One module for each crypto study, one session each, from the first wave on | later |
| `Cargo.toml`, `Cargo.lock`, `checks/src/lib.rs`, `map/register.json`, this page | Shared | the coordinating session. A session that needs a library asks first or states it in its report |

`recorder` needs streams: it puts them in its own crate or in a **new** file `net/src/streams.rs`, and touches nothing else in `net`.

## Interfaces

Fixed names and meanings; the owner may add to them.

```rust
// map-core, built and merged on 2026-12-31. The sources are the truth, this is the shape:
// register.rs  Question { id, study, family, asks, measure, way, side, direction, span, who, market, moments, outcome, folds, least, least_days }
// study.rs     Study { id, facts, work, cost, data }: every value passes through sees(future, known_at, which, value), or the leak check refuses
// model.rs     Row, compare_fully -> Compared { points, folds, over_line, direction, not_through_size, ... }
// judge.rs     Point, answer -> Answer { mean, error, p (the worst of blocks of 14, 30, 90 days), by_year, without_year, last_year_kept, quarters, ... }, bar
// gate.rs      Cost { bp, source, alone }, Gate: real, promising or not real, and what it may become
// A study is listed in one line of crates/map/src/studies.rs and works its cost out itself, with `costs`.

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

**Gain** of a comparison: both models trade the same moments with the same money; a model's position is its forecast divided by its usual size in the learning years, cut at ±1. `better` is the difference of the two results in bp. How it is judged, and how far that can be trusted: [JUDGE](research/map/JUDGE.md).
For an event study without a model, `better` is the event's result in the expected direction minus the average of its matched equals.

**Base facts,** the same in all crypto studies except A (there without any move of the leader, see [QUESTIONS](research/map/QUESTIONS.md)): last move over the span, move over a day and a week, volatility, Bitcoin's and Ether's move over the span, trading volume against usual, hour of the day.

**Order of work with the register:** `map check`, `map count` for every question, `map freeze`, commit both files in `map/`. Then for each question `map ask`, look at the page, commit `map/answers.jsonl` and the page **before the next one**. Start it with `cargo run -p map --`, never an old
`map.exe`. Questions are asked in the main checkout only, one session at a time, never on a branch: the list of answers must stay one line of history.
After each answer also run `cargo run --release -p map-core --example screen` and commit `map/results.json`: the panel's Research screen reads it, and a test fails while it is older than the answers.

## Data folders

| Folder | What | Written by |
|---|---|---|
| `data/map/open-interest/<CONTRACT>.bin` | Every 5 minutes: open interest, long/short ratios | `map-data` |
| `data/map/depth/<CONTRACT>.bin` | Book depth, one row a minute, 2023 | `map-data` |
| `data/map/premium-1m/`, `futures-1m/`, `futures-1s/`, `spot-1s/`, `coinbase-1m/` | Gap and futures by the minute; seconds of Bitcoin and Ether; Coinbase by the minute | `map-data` |
| `data/map/first-days/{liquidations,book,trades-1s}/` | Tardis, first day of each month: liquidations, best five prices, trades by the second. What is there and what its traps are: [DATA](research/map/DATA.md) | `map-data` |
| `data/map/macro/` | Inflation forecasts, first published figures, positions of large traders | `map-data` |
| `data/map/iex/`, `data/map/sip-1m/` | IEX bars; QQQ and UUP by the minute | `stock-feeds`, `map-data` |
| `data/recorded/<day>/` | What the recorder saw | `recorder` |

Formats belong to the owner and are described at the top of the reader in `store`. Downloads for the map stop at the end of its years.

## Pages

A study ends in `docs/research/map/<id>.md`: what was asked, independent events, what it adds before costs, year by year, what it could be used for, and what went wrong. Written by the program, with a few words by hand under it.
