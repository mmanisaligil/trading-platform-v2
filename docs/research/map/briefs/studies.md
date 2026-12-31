# How a study of the map is built

Brief of 2026-12-31 for every session that builds a study of stage 2. The task of each session is in its own words below or in its starting message.

The standing rules are those of [stock-feeds](stock-feeds.md) ("Background and standing rules"): no window on the screen, no confirmation prompts, GET requests for market data only, no secrets or personal details, sealed data closed, own branch only, no push, `-j 3`. Read `docs/MAP-DESIGN.md`, `docs/research/map/QUESTIONS.md` and `docs/research/map/JUDGE.md` first; `rust/crates/map/src/rehearsal.rs` shows how short a study can be.

## The one rule above all others

**Nobody sees how a fact goes together with what came after it before the register is frozen, and you are not the one who asks afterwards.** You build the study and prove that it is right on made-up markets. On real data you may only run counts: events, dates, coverage, missing values, running time, the spread of a single fact, and the leak check. Never print, plot or read an outcome beside a fact, a mean gain, an error or a p from real data, not even "to see whether it works". If you see one by accident, say so in your report.

## What you deliver

1. **The study in code**, one `map_core::Study` for each question, in a module of its own, and one line in `crates/map/src/studies.rs`. Every value goes through `sees` with the moment it became known. Costs come from `costs`. Definitions are the words of QUESTIONS.md; where they leave something open, choose the plain reading, write it down and list it in your report.
2. **The register's part**, `docs/research/map/register/<study>.json`: the questions in the format of `rust/crates/map-core/tests/made-up/register.json`, word for word as in QUESTIONS.md where words are asked, with the exact names of facts that your code returns, and the least number of dates.
3. **Tests on made-up markets with a known answer:** a planted effect of the right kind is found with the right sign and about the right size; without one nothing is found; a planted leak is noticed; a fact shifted by one step to the future fails the check; entry never comes before the decision; an old price never counts as a new one.
4. **Counts from real data** (`map count`), in `docs/research/map/<study>-data.md`: dates and events by year, what is missing and why, which question can't reach its least number and what it could reach. No outcome.
5. The described entries (without a bar) as `Description`, tested on made-up markets, not run on real data.

A study should answer in about a minute on three threads. Say when it can't.

Finish with: `cargo test -p <your crates>`, clippy, fmt; the whole workspace once at the end. Commit on your branch. Report in at most 400 words: what is built, how it was checked, what is open, what the coordinator has to change.
