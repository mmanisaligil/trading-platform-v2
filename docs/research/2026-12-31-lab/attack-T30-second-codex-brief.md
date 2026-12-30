Second reading of a rule before it is locked for a counted test. Read only, only inside this repository, no .env file, nothing dated 2025 or later. DO NOT compute or print any average return of the rule, or anything that reveals its sign, for 2015 to 2024 (test periods). Costs, spreads, coverage and scatter of those years are fine. 2003 to 2014 is training: look at anything there.

lab/fx/fixing.js (T30) changed after your first reading (docs/research/2026-12-31-lab/attack-T30-codex.md):
- Two legs: buy a dollar 09:30:00, sell two 09:55:01, buy one back 10:20:00 Tokyo. Training 2003-2014 before costs 4.70 +- 0.57 bp a day (805 days), 4.78 and 4.62 in its halves; short leg alone 2.8. Ordinary bank days 2.5; weekday holidays 1.1 +- 0.85. Turning 10 s late 3.5, 60 s late 3.6.
- A missing price at the turn or exit now takes the first later quote; only a missing 09:30 price means no trade.
- Costs in the test years: quoted spreads plus 0.7 bp for each of two round trips, together about 2.0 to 2.6 bp a day.
- From the scatter of the test years (means removed), chance to pass all three marks: true net 1.5 bp 8%, 2.0 bp 29%, 2.4 bp 51%, 3.0 bp 80%.
- Outside: KruegerAlgorithms, long into the fixing then short, +3.35 bp after 1.6 pips on 573 payment days 2015-2022, +4.5 bp after spread (before commission) on 225 days Apr 2023-Jun 2026.

ANSWER, at most 500 words:
1. Any fault left in the code (rounding, first later quote, clock, month borders, leg sizes, cost arithmetic, commission)?
2. Is the 1 to 1.2 bp that is lost by turning a few seconds late a real price move that a program could catch, or a feature of stale or indicative quotes? Check on the training ticks: quote age at 09:55:01, spread at that second, how the middle price moves second by second from 09:54:50 to 09:55:30.
3. Your estimate of the true net gain in each test period and the chance to pass all three marks.
4. Lock, change one thing, or don't lock.
