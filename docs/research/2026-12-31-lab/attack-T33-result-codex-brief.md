You check a result that is already in. Read-only, only inside this repository; open no .env file; no web. Plain English, at most 700 words. At most three processor threads.

THE RESULT. Rule T33 (written rule: the comment at the top of lab/crypto/payday.js; locked and run) failed its first period: 2023 and 2024, 1,119 trades at 861 moments, +38.77 bp a moment before and +17.55 +/- 10.7 after costs, p 6.9% against a mark of 5%. The verdict stands whatever you find. It is a near miss, so we look for faults.

HARD LIMIT: only 2020-01-01 to 2024-12-31. No return, average or direction of anything from 2025-01-01 on.

DO
1. OWN CODE. Rebuild 2023 and 2024 from the written rule and the raw files (data/vision/1h, premium-1h, funding, 1m; format: Float64 rows, see lab/crypto/panel.js and fetch-minutes.js), importing nothing from lab/. lab/crypto/not-coins.js may be read as a plain list. Compare trade by trade: how many trades agree, which don't and why, and your own average before and after costs.
2. DATA FAULTS in 2023 and 2024 that could have moved the result up or down: the largest twenty moves (real or a bad price?), missing or zero minutes, contracts relisted in new units, wrong payment times, the change of payment cycles, volume in the wrong unit.
3. IS THE REASON RIGHT? We wrote: "the contract closed its gap to the coin by 55 +/- 8 bp in the hour before the payment, so the reason was right". Attack that sentence. Coins are chosen because their premium is extreme, so the gap may close by itself with no payment at all. Compare, on 2020 to 2022 and 2023 to 2024 separately, the closing of the gap (contract minus coin, data/vision/spot-1h, whole hours) in
   a) the last hour before a payment, estimate of 0.5% or more (the trades),
   b) hours WITHOUT a payment at their end, same coins and same size of the premium in the hour before, matched as closely as you can (same coin and day where possible; say how many matches),
   c) the same comparison for the contract's own price and for the coin's.
   Give errors with one day as one observation. What part of the 55 bp belongs to the payment, and what part to an extreme premium shrinking anyway?
4. End with two sentences: does the failed result stand as recorded, and what may honestly be said about the reason.
