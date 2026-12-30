You are reviewing a trading rule before it is locked for a counted test. You are paid to find what is wrong. Read only, and only inside this repository; no .env file, and nothing dated 2025 or later. Read-only checks with node are welcome. DO NOT compute or print any average return of the rule, or anything that reveals its sign, for 2015 to 2024: those are the test periods. For 2003 to 2014 (training years) you may look at anything.

THE RULE: lab/fx/fixing.js (T30), test/lab-fixing.test.js, loader lab/fx/fetch-ticks.js, data in data/fx/USDJPY-YYYYMM.bin (download still running for the last years). You proposed this trade yourself in an earlier round; since then: the feed's clock was found to be New York local time until 2018 and European summer time from 2019; training years 2003-2014 were used to choose exit 10:20 and payment days only; periods are now 2015-2019 and 2020-2024.

THE JUDGE: lab/core/judge.js and lab/core/run.js. First period p <= 5%. Second p <= 5% / 9. Pooled p <= 5% / 33. About 350 trades each period.

ANSWER:
1. Faults in code or data that could make a wrong result (clock, holidays, stale or synthetic quotes, bid/ask, month edges, the 60-second rule, days dropped). Verify the clock claim on the size of moves.
2. Is anything of the test periods used in choosing the rule? The outside studies cover 2016-2026: how should a pass be read?
3. Are quoted spreads in this feed what a small retail account pays at 09:55:10 Tokyo? Is 0.7 bp commission for both ways right? What would a $2,000 to $10,000 account really pay, with which kinds of broker?
4. Your estimate of true net gain per trade in bp for 2015-19 and 2020-24, scatter from training years, and the chance of passing all three marks. Show the arithmetic.
5. Lock as written, change one thing (which), or don't lock.
At most 700 words. Plain English.
