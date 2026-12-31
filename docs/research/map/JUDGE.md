# The judge of the map, and how far it can be trusted

Written on 2026-12-31 by the session `map-judge`. The code is `rust/crates/map-core` (register, statistics, models, pages) and `rust/crates/map` (the
command). Everything on this page was measured on made-up numbers. No market data was opened.

## In short

- **Without an effect it stays quiet.** At the mark that the best of 52 questions has to reach (p below 0.0212%), at most 2 of 20,000 made-up daily
  histories without an effect got through in any ordinary world, where 4 are allowed. In 400 made-up registers of 52 questions without any effect,
  nothing was ever called real.
- **One world still fools it, and no statistics can help:** a small steady gain with a loss so rare that it never happened in the scored years. Then the
  judge says "real" in 11% of the histories. In short plans it takes less: with 48 releases and a loss once in 50, 3.5% pass the hardest mark. Every page about a gain therefore needs the question "what is the loss we haven't seen?"
- **Regimes as long as a quarter fool it too.** When whole quarters are good or bad by the toss of a coin, 0.035% of three-year histories pass the hardest
  mark (promised: 0.021%), 1.3% of those with 549 days and 20% of those with half a year. Every page shows how many quarters were positive, and what is
  to become money must hold on new data.
- **It finds what it says it can find.** At the size stated on a page as the smallest visible effect, 74% to 86% of the planted effects were found (promised: 80%). At one and a half times that size it is 88% to 100%.
- **It needs large effects.** An effect must be about 6 times its own error to be found 80 times in 100 at the hardest mark. A single ideal test would need
  about 4.4 times. That is the price of taking the worst of three block lengths.

## How it works

1. **The register** (`map/register.json`) lists every question before any result is seen. `map freeze` writes its hash as the first line of
   `map/answers.jsonl`. From then on a changed register is refused. A question can only be made void, with a reason, and it still counts. Each line of the
   list carries the hash of the line before it. A second run is noted, and the first one counts.
2. **Two models** learn the same years with the same rows, one without the new facts and one with them. Both are scored on the same later moments. Their
   settings are chosen together, inside the learning years, by splits in the order of time. Learning rows whose outcome ends after the border are dropped.
3. **The improvement** for each moment is one of three: the gain in bp at the same money, the loss of a volatility forecast (QLIKE), or the loss of a stated
   chance (Brier). Same money means: whoever takes larger positions gets them made smaller, using only what came before. The page shows the average
   position of both, so that anyone can see how near they are. It also shows how much of the gain is **not through size**: what is left when both hold the
   smaller of their two positions of each coin at every moment, so that only the direction can differ. That number has no p and decides nothing, because a fact
   that says when to bet rightly works through size.
4. **The answer.** Coins at one moment are averaged first, so 50 coins that move together count as one date. Then blocks of 14, 30 and 90 days are drawn
   again and again. The p of each length is never smaller than what Student's t gives for the number of blocks, and the worst of the three counts. A block
   length is used only with at least 8 blocks. Fewer than 8 blocks of 14 days give no answer at all. Beside the p stands how many calendar quarters were
   positive. That is told, not judged.
5. **The bar.** Each family (money 5%, timing 2.5%, risk 2.5%) is held against Benjamini-Yekutieli over all its questions. Open, void and unanswerable ones
   count as p = 1.
6. **Gate 2.** Real means: clears the bar, adds something, stays positive whichever year is left out, and the last year keeps at least half of what the
   years before gave. If the register names a direction, it must be that one. Trees must also beat the straight line. These checks come before the bar: a
   question that fails one of them counts as p = 1 for the others.
7. **Promising** is for plans too short for blocks of 90 days or for a second year. A promising finding clears its own bar, among promising ones only,
   and is shown apart. The promise about false findings holds for the list of real ones and for the list of promising ones, each by itself.

8. **The list of answers belongs to Git.** `map ask` refuses when the committed `map/answers.jsonl` isn't the beginning of the one on disk, and when
   something under `rust/` or `map/` that the answer depends on isn't committed (parts like the recorder or the desktop app don't count). Each answer
   carries the commit. So after `map freeze`, commit both files in `map/`, and commit the list after each answer: an answer that was never committed can still
   be taken off the end unseen. A rehearsal doesn't ask Git.

## The command

Run inside `rust/`: `cargo run -p map -- <command>`. Nothing works before the coordinator has written `map/register.json`, except the rehearsal.

| Command | What it does |
|---|---|
| `map check` | Reads the register and says what is wrong with it, or which study is missing |
| `map count <id>` | Events, dates and coverage, without any result |
| `map freeze` | Freezes the register. Once |
| `map ask <id>` | Looks for leaks, writes the answer down, then shows it |
| `map list`, `map page [<id>]` | Where every question stands; writes the pages again |
| `map void <id> <reason>` | Takes a question out. It still counts |
| `map describe <id>` | A described entry, which never gets a p |
| `map --rehearse <folder> …` | The same commands with made-up studies in a folder outside the repository |

**A new study** implements `map_core::Study` (`id`, `facts`, `work`, `cost`, `data`) and is listed in `crates/map/src/studies.rs`. It sends each value through
`sees(future, known_at, which, value)`. Before every answer the program changes or removes the future at 10 moments and compares: facts, decisions and
finished outcomes must stay the same. `crates/map/src/rehearsal.rs` shows how short a study can be.

## Where the lab's own parts don't fit

`lab-core` wasn't changed, because its files belong to the fingerprints of locked tests. Its ridge and its boosted trees are used as they are. Settled around them:

- **Missing values.** The trees send them left while learning and right while forecasting, and the line can't take them. So a row with a missing fact is
  left out for both models, and counted on the page.
- **No model for chances.** Both learners fit 0 and 1 by least squares, which is what Brier measures. The answer is cut to 1% to 99%.
- **Copies.** In a ridge, a second copy of a fact halves its shrinking and can win without any news. The line therefore sees of a new fact only what the
  base facts don't explain, and nothing when less than 5% of it is left. **A real remainder below 5% is lost on purpose:** it can't be told from what cutting outliers
  leaves. Cutting can also leave more than 5% of an exact sum. So the uncut fact is tested too, and dropped when the base leaves less than a thousandth of
  the fact's ordinary scatter, outliers not counted. A real fact whose outliers it shares with the base still moves by itself on ordinary days, so
  it stays.
- **Outliers.** Facts are cut to the range of the learning years, without its outermost thousandths.
- **The lab's judge** uses blocks of one length and one bar for a growing list. The map needs three lengths and a bar for a fixed register, so it has its own.

## Without an effect: how often it cries wolf

Share of made-up histories with a p at or below each mark. The last mark is the hardest one: 5%, Benjamini-Yekutieli, rank 1 of 52.

| No effect: world | Moments | Repetitions | p ≤ 5% | p ≤ 1% | p ≤ 0.1% | p ≤ 0.0212% | no answer |
|---|---|---:|---:|---:|---:|---:|---:|
| independent days | every day, 3 years | 20000 | 2.960% | 0.310% | 0.005% | 0.000% | 0.000% |
| autocorrelated (0.8 a day) | every day, 3 years | 20000 | 4.150% | 0.580% | 0.035% | 0.000% | 0.000% |
| long memory (0.95 a day) | every day, 3 years | 20000 | 5.990% | 1.315% | 0.070% | 0.010% | 0.000% |
| overlapping weeks, every hour | every day, 3 years | 2000 | 3.050% | 0.300% | 0.000% | 0.000% | 0.000% |
| 20 coins moving together | every day, 3 years | 20000 | 3.165% | 0.375% | 0.020% | 0.010% | 0.000% |
| heavy tails (t, 3 df) | every day, 3 years | 20000 | 3.195% | 0.335% | 0.010% | 0.005% | 0.000% |
| changing volatility | every day, 3 years | 20000 | 2.225% | 0.135% | 0.000% | 0.000% | 0.000% |
| small gains, rare large losses | every day, 3 years | 20000 | 3.195% | 0.400% | 0.005% | 0.000% | 0.000% |
| small gains, losses almost never | every day, 3 years | 20000 | 11% | 11% | 11% | 11% | 0.000% |
| all of it, 10 coins | every day, 3 years | 20000 | 2.620% | 0.140% | 0.000% | 0.000% | 0.000% |
| regimes of 90 days | every day, 3 years | 20000 | 3.585% | 0.220% | 0.070% | 0.035% | 0.000% |

The rows to read twice:

- **Long memory** passes the 5% mark in 6.0% and the 1% mark in 1.3% of the histories: a little more than promised. A quarter of a year isn't long enough for a day that
  keeps 95% of the day before. At the hard marks it holds.
- **Regimes of 90 days** (each quarter is +1 or -1 a day by a fair coin, with a noise of 2) pass the hardest mark in 0.035%, 7 of 20,000 where 4 are allowed.
  Twelve quarters are all good once in 4,096 histories, which is 0.024% already. No method can do much better: a plain sign test over 12 quarters ends there.
- **Losses almost never** (1 day in 500, and the average is zero): in 11% of the histories the loss didn't happen, and nothing in the numbers shows it.

Shorter and rarer moments:

| No effect: world | Moments | Repetitions | p ≤ 5% | p ≤ 1% | p ≤ 0.1% | p ≤ 0.0212% | no answer |
|---|---|---:|---:|---:|---:|---:|---:|
| independent days | every day, 549 days | 5000 | 3.840% | 0.680% | 0.060% | 0.000% | 0.000% |
| all of it, 10 coins | every day, 549 days | 5000 | 3.600% | 0.520% | 0.020% | 0.000% | 0.000% |
| small gains, rare large losses | every day, 549 days | 5000 | 3.980% | 0.340% | 0.100% | 0.040% | 0.000% |
| independent days | every day, 184 days | 5000 | 4.220% | 0.500% | 0.020% | 0.000% | 0.000% |
| all of it, 10 coins | every day, 184 days | 5000 | 4.520% | 0.540% | 0.000% | 0.000% | 0.000% |
| small gains, rare large losses | every day, 184 days | 5000 | 3.980% | 2.640% | 2.520% | 2.160% | 0.000% |
| independent days | 48 releases, 4 years | 5000 | 3.320% | 0.500% | 0.040% | 0.000% | 0.000% |
| all of it, 10 coins | 48 releases, 4 years | 5000 | 2.580% | 0.140% | 0.000% | 0.000% | 0.000% |
| small gains, rare large losses | 48 releases, 4 years | 5000 | 34% | 25% | 9.360% | 3.520% | 0.000% |
| independent days | 36 first days, 3 years | 5000 | 2.600% | 0.240% | 0.000% | 0.000% | 0.000% |
| all of it, 10 coins | 36 first days, 3 years | 5000 | 2.440% | 0.140% | 0.000% | 0.000% | 0.000% |
| small gains, rare large losses | 36 first days, 3 years | 5000 | 38% | 21% | 4.500% | 1.100% | 0.000% |
| independent days | events in 40 waves, 3 years | 5000 | 2.940% | 0.380% | 0.000% | 0.000% | 0.000% |
| all of it, 10 coins | events in 40 waves, 3 years | 5000 | 2.460% | 0.060% | 0.000% | 0.000% | 0.000% |
| small gains, rare large losses | events in 40 waves, 3 years | 5000 | 2.220% | 0.920% | 0.300% | 0.220% | 0.000% |
| regimes of 90 days | every day, 549 days | 5000 | 14% | 3.140% | 1.380% | 1.340% | 0.000% |
| regimes of 90 days | every day, 184 days | 5000 | 25% | 25% | 23% | 20% | 0.000% |
| regimes of 90 days | 48 releases, 4 years | 5000 | 4.800% | 0.740% | 0.080% | 0.000% | 0.000% |
| regimes of 90 days | 36 first days, 3 years | 5000 | 4.320% | 0.620% | 0.040% | 0.000% | 0.000% |
| regimes of 90 days | events in 40 waves, 3 years | 5000 | 4.020% | 0.820% | 0.100% | 0.020% | 0.000% |

**Rare large losses in short plans break the promise too.** With 48 releases or 36 first days and a loss once in 50, the loss is often missing or happens once, and
3.5% and 1.1% pass even the hardest mark. Answers about releases, first days and half a year are safe only when the gain can't hide a rare large loss.

**Regimes of 90 days break the promise for short plans.** 549 days hold six of them, and 1.3% pass the hardest mark. Half a year holds two: both are good in
a quarter of the histories, and 20% pass. Such plans can only become "promising", and this is the reason to take that word seriously: look at the quarters
beside the p.

## Whole registers through gate 2

| 52 questions, bar at 5%, all of gate 2 | Registers | with a false finding | false among the findings, on average | true effects found |
|---|---:|---:|---:|---:|
| 0 true ones of 0 times the stated size, common part 0 | 200 | 0.000% | 0.00% | – |
| 0 true ones of 0 times the stated size, common part 0.7 | 200 | 0.000% | 0.00% | – |
| 10 true ones of 1 times the stated size, common part 0 | 200 | 1.000% | 0.09% | 94% |
| 10 true ones of 1 times the stated size, common part 0.7 | 200 | 2.500% | 0.37% | 95% |
| 10 true ones of 0.7 times the stated size, common part 0.7 | 200 | 1.000% | 0.09% | 65% |

Allowed is a false share of 5% on average.

## With a planted effect: how often it is found

| Planted effect: world | Moments | Stated smallest effect, in scatters of a day | Found at half of it | at the stated size | at 1.5 times | At the stated size: real | promising |
|---|---|---:|---:|---:|---:|---:|---:|
| overlapping weeks, every hour | every day, 3 years | 0.53 | 8.500% | 86% | 99% | 86% | 0.000% |
| independent days | every day, 3 years | 0.20 | 7.500% | 79% | 99% | 78% | 0.000% |
| all of it, 10 coins | every day, 3 years | 1.05 | 31% | 76% | 89% | 76% | 0.000% |
| independent days | every day, 549 days | 0.25 | 9.500% | 82% | 100% | 0.000% | 81% |
| all of it, 10 coins | every day, 549 days | 1.49 | 25% | 74% | 90% | 0.000% | 73% |
| independent days | every day, 184 days | 0.46 | 4.500% | 77% | 100% | 0.000% | 77% |
| all of it, 10 coins | every day, 184 days | 3.28 | 42% | 82% | 92% | 0.000% | 82% |
| independent days | 48 releases, 4 years | 0.89 | 6.750% | 80% | 100% | 74% | 0.000% |
| all of it, 10 coins | 48 releases, 4 years | 1.99 | 32% | 78% | 88% | 77% | 0.000% |
| independent days | 36 first days, 3 years | 1.25 | 6.250% | 83% | 99% | 81% | 0.000% |
| all of it, 10 coins | 36 first days, 3 years | 3.29 | 34% | 78% | 89% | 78% | 0.000% |
| independent days | events in 40 waves, 3 years | 0.50 | 8.750% | 77% | 96% | 76% | 0.000% |
| all of it, 10 coins | events in 40 waves, 3 years | 2.54 | 48% | 81% | 90% | 81% | 0.000% |

"Stated" is the number on every page as the smallest effect it could have seen: found in 80 of 100 cases at the hardest mark.

The stated size holds within a few points: 74% to 86%. It leans a little low where tails are heavy, and there the 1.5 times are needed to be sure. Plans of 549 and 184 days
find effects as promising only, as agreed. A daily question over three years sees an effect of 0.2 of a day's scatter, half a year sees 0.46, 48 releases 0.89, and 36 first days 1.25.
So short plans answer only questions about large effects.

## A fading effect

| Effect in 2021, 2022, 2023, times the stated size | Clears the hardest mark | Shown on average, by year | Last year keeps (middle) | Real |
|---|---:|---|---:|---:|
| 1.5, 1.5, 1.5 | 100% | 1.50, 1.51, 1.50 | 100% | 99% |
| 2.5, 1.5, 0.5 | 42% | 2.50, 1.50, 0.49 | 25% | 2.700% |
| 3, 1.5, 0 | 2.600% | 3.00, 1.50, -0.00 | 0% | 0.000% |
| 4, 0.2, 0.2 | 0.000% | 4.01, 0.21, 0.20 | 9% | 0.000% |
| 0.5, 1.5, 2.5 | 46% | 0.49, 1.49, 2.50 | 251% | 46% |

An effect that dies in its last year is not called real, even when its average is far above the mark.

## The two models

New facts that carry nothing, and new facts that work, through learning, scoring and the judge. The line:

| Models: facts and outcome | Measure | Repetitions | average improvement, in its errors | p ≤ 5% | p ≤ 1% | p ≤ 0.1% |
|---|---|---:|---:|---:|---:|---:|
| nothing works | Gain | 300 | -0.04 | 4.000% | 0.000% | 0.000% |
| the base works, the new facts are noise | Gain | 300 | -0.46 | 0.333% | 0.000% | 0.000% |
| the base turns round every year, the new facts are noise | Gain | 300 | 0.12 | 4.667% | 0.000% | 0.000% |
| the base works, one new fact is a blurred copy of it | Gain | 300 | -0.40 | 0.667% | 0.000% | 0.000% |
| a new fact works a little | Gain | 100 | 0.49 | 8.000% | 1.000% | 0.000% |
| a new fact works well | Gain | 100 | 2.35 | 76% | 42% | 3.000% |
| nothing works | Risk | 300 | -0.76 | 0.000% | 0.000% | 0.000% |
| the base works, the new facts are noise | Risk | 300 | -0.68 | 0.333% | 0.000% | 0.000% |
| the base turns round every year, the new facts are noise | Risk | 300 | -0.64 | 0.667% | 0.000% | 0.000% |
| the base works, one new fact is a blurred copy of it | Risk | 300 | -0.69 | 0.000% | 0.000% | 0.000% |
| a new fact works a little | Risk | 100 | 3.77 | 94% | 79% | 38% |
| a new fact works well | Risk | 100 | 9.52 | 100% | 100% | 100% |
| nothing works | Chance | 300 | -0.43 | 0.333% | 0.000% | 0.000% |
| the base works, the new facts are noise | Chance | 300 | -0.69 | 0.333% | 0.000% | 0.000% |
| the base turns round every year, the new facts are noise | Chance | 300 | -0.33 | 2.000% | 0.333% | 0.000% |
| the base works, one new fact is a blurred copy of it | Chance | 300 | -0.60 | 1.000% | 0.000% | 0.000% |
| a new fact works a little | Chance | 100 | 0.27 | 8.000% | 2.000% | 0.000% |
| a new fact works well | Chance | 100 | 1.82 | 55% | 20% | 2.000% |

| Models: facts and outcome | Measure | Repetitions | average improvement, in its errors | p ≤ 5% | p ≤ 1% | p ≤ 0.1% |
|---|---|---:|---:|---:|---:|---:|
| nothing works | Gain | 3000 | -0.08 | 2.400% | 0.067% | 0.000% |
| the base turns round every year, the new facts are noise | Gain | 3000 | 0.01 | 3.167% | 0.333% | 0.000% |
| the base works, one new fact is a blurred copy of it | Chance | 3000 | -0.50 | 0.633% | 0.000% | 0.000% |

Useless facts make a forecast slightly worse, so the shares sit below the marks. That is right: learning them costs something.

Trees, held against the base and against the line:

| Models: facts and outcome | Measure | Repetitions | average improvement, in its errors | p ≤ 5% | p ≤ 1% | p ≤ 0.1% |
|---|---|---:|---:|---:|---:|---:|
| nothing works | Gain | 60 | -0.07 | 1.667% | 0.000% | 0.000% |
| the base turns round every year, the new facts are noise | Gain | 60 | -0.03 | 6.667% | 3.333% | 0.000% |
| a new fact works well | Gain | 30 | 2.16 | 70% | 30% | 3.333% |

| Models: facts and outcome | Measure | Repetitions | average improvement, in its errors | p ≤ 5% | p ≤ 1% | p ≤ 0.1% |
|---|---|---:|---:|---:|---:|---:|
| nothing works | Gain | 100 | -0.10 | 2.000% | 1.000% | 0.000% |
| a straight relation: the line is right | Gain | 100 | -0.06 | 3.000% | 0.000% | 0.000% |
| two facts work only together | Gain | 50 | 0.65 | 12% | 4.000% | 0.000% |

The trees tables have only 30 to 100 repetitions, because each learns for seconds. So 6.7% and 3.3% are 4 and 2 of 60, too few to tell from 5% and 1%. Two facts that work only together
are found by trees in 12% of the cases at the 5% mark at this strength: trees need more of an effect than the line does.

## A leak planted on purpose

`crates/map-core/tests/study.rs` and study R3 of the rehearsal hand the judge a fact that contains a blurred piece of tomorrow. Both are noticed, and `map ask` refuses to
answer. A study that doesn't send its values through `sees` is noticed too, because then nothing changes at all.

## What the second model found

Codex read the statistics three times and tried to break them. It ran no market data. Each time it said "do not freeze yet". What it
found the third time was repaired as the coordinating session decided and checked with tests of our own; Codex hasn't seen those repairs.

### The first and the second review

| Found | What was done |
|---|---|
| Strong effects that fail another check lowered the bar for the rest | Repaired: the other checks come before the bar |
| Real ones that fail their bar still lowered the bar of promising ones | Repaired: each list counts only its own kind, and the promise is stated for each list |
| Equal money looked at the whole year, December included | Repaired: only earlier forecasts count |
| Equal money counted rows, not moments; then drifted apart when positions grow | Repaired: counted by moments, and a difference is carried over the folds and given back. In Codex's case (0.5 against 0.61, 21% apart) 1.6% is left in the first year and less later |
| A copy of a base fact improves a ridge | Repaired: only the unexplained part counts |
| The same for the tiny difference of two nearly equal base facts | Repaired, with Codex's example as a test |
| Trees could pass without beating the line | Repaired: one more check in gate 2 |
| A missing last year let the year before take its place | Repaired: then the check isn't possible, and "real" neither |
| Losing less than the base counted as a trade of its own; then its average was weighted by coins | Repaired: the model with the new facts must earn it itself, by moments. For events the study has to measure it, otherwise it is only an input |
| Inner splits used limits taken from the whole learning time | Repaired |
| A deleted list of answers could be started again | Repaired: a frozen register without its list is refused |
| `count` and `ask` could disagree about the folds | Repaired: one function for both |
| Outcomes that are missing vanish quietly | Shown: the page counts them and warns, also when there is no answer |

### The third review

It found the bar and the two separate lists sound: the other checks can only raise a p, so at most 5%, 2.5% and 2.5% of each list are false on average, as long as each p
is right.

| Found | What was done |
|---|---|
| Equal money began anew at every fold's border. Two models with the same positions, but other sizes in their learning years, got 0.79 bp a day apart when the market moved only in every second fold | Repaired: the usual size is carried over the folds, and both factors are worked out before either is applied. 0.015 bp is left of it. With yearly folds and a market that gives 20 bp a day in the first year, at most 0.032 bp a day is handed out; the test allows 0.05 |
| Its own repair, both models at the smaller position at every moment | **Not done.** It would erase what study B asks: a signal that is only worth betting on under a condition. The number is shown instead, as "not through size" |
| An exact sum of two base facts survives when outliers are cut from each fact by itself (6.3% left) | Repaired: the uncut facts are tested too, with Codex's example as a test, and a second test for a real fact whose outliers dominate |
| A real remainder of 4% disappears | Kept on purpose, see above |
| Regimes as long as a quarter pass the hardest mark too often | A limit, measured above. No new statistics: with 9 to 12 quarters no method can do it at that mark. The quarters stand beside every p |
| The last answer could be cut off and asked again | Repaired against the committed list: `map ask` compares both, wants committed sources and writes the commit down |
| Freeze the studies' programs before the first answer, too | Not done. Each answer names its commit and its sources, and a second run shows whether they changed |

### What wasn't repaired, and why

- **A loss that never happened** can't be seen. It is a limit, shown above with its size.
- **What was learned is taken as given.** A coefficient learned in 2020 touches all three scored years. The answer is about these fitted models in these years, not about
  every model that could have been learned. A fitted, shrunk model can also improve by luck of its shape and without any news. The tables above show how rarely.
- **Shared controls.** When many events are compared with the same few controls, distant events depend on each other, and no block length sees that. A study has to
  limit how often one control is used, and say so.
- **What a study doesn't tell.** Of events and trades the check sees what the study says it decided, and the result once it is over. A choice that is left out of `decided` is
  checked only through that result.
- **When a figure was published.** The check trusts the moment a reader gives with each number. A figure dated by its period instead of its publication looks clean. Only the
  readers can prevent that: they keep first-published figures with their moment.
- **A bent copy.** With the line, a new fact that is a curved function of a base fact can add something without being news. An exact copy can't.
- **Settings are chosen by squared error,** by rows and not by the score of the measure. That can cost power, not honesty: both models get the same.
- **An answer that was never committed** can be taken off the end unseen. Commit the list after every answer.

## Run it again

From `rust/`: `cargo run -p map-core --example simulate -- <table>`, with one of `no-effect`, `moments`, `power`, `registers`, `fading`, `lines`, `lines-often`, `trees`,
`trees-against-line`. A second word runs only the worlds with it in their name, for `no-effect` and `moments`. The seeds are fixed and the result doesn't depend on the number of threads. On three threads of a busy PC, in seconds: `no-effect` 199, `moments` 61, `registers` 123, `power` 159, `fading` 107, `lines` 40, `lines-often` 41, `trees` 35, `trees-against-line` 36.

## Found while the studies were built

- **Events and their equals.** Many events are compared with the same few earlier moves, so distant events depend on each other. The studies limit how often one move is used. What was left on made-up markets like the real one: an error up to a quarter too small
  ([events](events-data.md)). So the judge makes the error of every question of the way "events" a quarter larger, also in the smallest visible effect. Decided on 2026-12-31, before anything was frozen.
- **The direction of a new fact** was read from the difference of both models. When the new fact is much like a base fact (the leader and the follower did almost the same), that difference follows the noise of the model without it, and a true
  lead came out as "against" in 10 of 20 made-up markets: gate 2 would have refused it. Now it is the learned forecast with the fact alone raised from the bottom to the top of its range. Gains and p never depended on it. Test: `map-crypto/tests/leads.rs`.
- **Decisions of finished trades.** Events and study I hand over results, not facts, and the leak check compared a result only once it was over. A side chosen with a number up to one span too late passed
  (E06, study I). Now each trade carries what was decided: side, hedge, chosen coins, and each equal move with its result. Any change of it up to the cut is a leak. Test: `map-core/tests/study.rs`.
- **Signs.** The changed future only made numbers larger or smaller, so a side chosen by the sign of a later number never changed. Now negative numbers turn positive. Positive ones can't turn, because prices are among them.
