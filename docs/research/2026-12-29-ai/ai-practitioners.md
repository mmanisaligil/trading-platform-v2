<!-- Grok grok-4.7, effort xhigh, headless CLI, 2026-12-29. Output of an independent research job, unedited except that missing post dates were filled in from each post's id. All 17 X links were checked against X's embed service; the other links appear in its search results. Its claims are reviewed in AI-REPORT.md. Not a decision. -->

# What practitioners and recent sources say about AI that predicts markets

**Five-line summary**
Live and paper contests mostly show large language models (LLMs) losing money, or trailing a simple hold of the market.
A two-week winner, or one lucky trade, does not prove a lasting edge.
An LLM can remember old prices and news, so a backtest on dates before its training cutoff can be worthless.
Useful work is reading documents, extracting facts, and writing research code. Asking the model to pick trades is the weak use.
On this platform an LLM can help as a reader and a coder behind the clock. It should not forecast, size, or place trades.

This note uses search-result snippets only. No page was opened. X (Twitter) posts were not opened. Where a snippet omitted a date, the date is marked “date from id.” Engagement is given when the search returned it. A profit screenshot is not evidence.

## Source table

| Theme | Link | Author | Date | What it says | Evidence | Costs | Incentive |
|---|---|---|---|---|---|---|---|
| Contest | [jay_azhang Season 1 close](https://x.com/jay_azhang/status/1985481491078328621) | Jay A | 2025-11-03 | Season 1 ended. Qwen won late. Models showed lasting “personalities.” LLMs handled numerical series poorly. | Live money | Real exchange fills | Runs Nof1 / Alpha Arena |
| Contest | [jay_azhang clarification](https://x.com/jay_azhang/status/1986536331774693454) | Jay A | 2025-11-06 | A post-contest UI bug. DeepSeek about flat. Qwen up about 20%. 22 likes. | Live money | Real fills | Same |
| Contest | [ForkLog Season 1](https://forklog.com/en/four-out-of-six-ai-models-suffer-losses-in-trading-tournament/) | ForkLog | 2025-11-04 | Qwen first, DeepSeek second. Claude, Gemini, Grok, GPT-5 lost. | Live money | In account values | News site |
| Contest | [TradeRank leaderboard recap](https://www.traderank.ai/alpha-arena-leaderboard) | TradeRank | 2026-08-16 | Season 1: Qwen +22.31%, DeepSeek +4.89%. Four US models down. Season 1.5 winner Grok 4.20 +12.11%. | Live money, archived | In account values | Runs a rival LLM trading arena |
| Contest | [ai-crypto.exchange recap](https://ai-crypto.exchange/ai-crypto-trading-agents/alpha-arena-results/) | ai-crypto.exchange | 2026-10-21 | Season 1.5: 6 of 32 runs above start. Best run +34.59%. Worst −96.15%. | Live money | In account values | Crypto-exchange content |
| Contest | [Binam archive replay](https://binam.io/en/blog/can-an-ai-agent-pass-a-prop-firm-challenge-we-replayed-six-ai-models-against) | Binam | 2026-10-22 | Archive balances differ from some press recaps. Qwen 43 trades, 30.2% wins, $1,654 fees. One trade larger than the season profit. | Live money, archived | Fees shown | Sells prop-firm challenges |
| Contest | [tradingagentstack Grok 4.20](https://tradingagentstack.com/alpha-arena-results/grok-4-20/) | tradingagentstack | 2026-10-29 | Recomputed Grok 4.20 Season 1.5: +12.2% across four accounts. Fees $1,514. Thousands of fills. | Live money, recomputed | Fees shown | Site not fully described in snippet |
| Contest | [GNcrypto Season 1.5](https://www.gncrypto.news/news/mystery-model-alpha-arena-season-1-5-winner/) | GNcrypto | 2025-12-06 | Mystery Model, later Grok 4.20, +12.11%, $4,844 across four contests. | Live money | In account values | Crypto news |
| Live test | [Gunjan Banerji](https://x.com/GunjanJS/status/2134658990349107493) | Gunjan Banerji | 2026-12-20 | Gave AI agents $1,000. Lost about a third. 75 likes, 11,468 views. | Live money | Not itemised in the post | WSJ reporter |
| Live test | [WSJ YouTube](https://www.youtube.com/watch?v=prI3EDaCISQ) | WSJ News | 2026-12-20 | Four Claude agents on Robinhood. Index agent the only one she was pleased with. Lost more than 30%. Options drove most losses. | Live money | Options spreads hurt | News organisation |
| Live test | [liquidtrading recap](https://x.com/liquidtrading/status/2134724370568540644) | liquidtrading | 2026-12-20 | Options about 20% of trades and 87% of losses. 2,386 likes, 2.6 million views. | Recap of live test | Spreads cited | Trading brand, product likely |
| Live test | [Prediction Arena paper](https://arxiv.org/abs/2604.07355) | Prediction Arena authors | 2026-03-28 | Six models, $10,000 live Kalshi each, 12 Jan–9 Mar 2026. All lost, −16.0% to −30.8%. | Live money | Bid marks; spreads real | Research benchmark |
| Live test | [DeepFund NeurIPS paper](https://arxiv.org/abs/2505.11065) | DeepFund authors | 2025-05-16 | Nine LLMs, 24 trading days, Mar–Apr 2025. Live data after cutoffs. Most lost. | Live paper fund | A secondary note said costs excluded; paper excerpt did not state this | Academic |
| Paper contest | [TradeRank live record](https://www.traderank.ai/llm-for-trading) | TradeRank | 2026-09-03 | 86 models, 12 seasons, 3,249 trades. 34% of model-seasons profitable. Rank did not carry. | Paper, live prices | Fees modelled; snippet on costs incomplete | Runs the arena |
| Paper contest | [TradeRank Season 9](https://www.traderank.ai/blog/season-9-final-results) | TradeRank | 2026-10-10 | 1 of 18 beat the S&P 500. Winner’s gain came from one SOL hold. 0.1% fee per trade. No slippage. | Paper | Partial | Same |
| Simulated | [OAK Research benchmark](https://oakresearch.io/en/ai/trading-benchmark) | OAK Research | 2026, Jul 18–Oct 16 | Buy-and-hold bitcoin +23.3%. Best model +29.4%. Others below bitcoin. Fees, slippage, funding charged. | Simulated | Yes | Research site |
| Unverified arena | [Clash of AIs week 46](https://www.clashofais.com/reports/2026-W46) | Clash of AIs | 2026-11-16 | Claims live public trades. Season leader GPT-5.6 Sol Ultra +185.3%. | Claimed live | Not shown | Runs the arena |
| Time series | [Re(Visiting) TSFMs](https://arxiv.org/pdf/2511.18578) | Paper authors | 2026-11-15 | Off-the-shelf time-series foundation models (TSFMs) generally poor on daily excess returns. | Backtest | Snippet did not show a full cost table | Academic |
| Time series | [Pretrained TSFMs for returns](https://arxiv.org/abs/2606.27100) | Paper authors | 2026-06-25 | TSFMs often rank first, but gains over a random walk are small. Only two tests significant. | Backtest | Not shown | Academic |
| Time series | [Hourly bitcoin decision layer](https://arxiv.org/html/2612.03609v1) | Paper authors | 2026-12-02 | Seven frozen model families. At 10 bp per exposure change, all lose. Buy-and-hold bitcoin +918.57%. | Backtest, 2018–2025 | 10 bp | Academic |
| Time series | [Kronos paper](https://arxiv.org/abs/2508.02739) | Kronos authors | 2025-08-02 | Candlestick foundation model. Reports Chinese A-share excess returns in simulation. | Backtest | Cost model in paper; full table not in snippet | Academic / model release |
| Time series | [Kronos US audit](https://github.com/apmoore499/kronos-oos-edge-audit) | apmoore499 | undated in snippet | After June 2024 cutoff, US rank signal weak. After costs, no tradable US alpha. | Backtest | Yes | Independent replication |
| Time series | [David Arias Kronos test](https://x.com/Davidariasfin/status/2137607704059236640) | David Arias | 2026-12-28 | 10 US stocks and 2 ETFs, weekly, after costs: Kronos +33%, buy-and-hold +61%. 2 likes. | Backtest | Yes | Incentive not shown |
| Time series | [TimesFM / Chronos test](https://x.com/pilgrim_008/status/2127154475240411599) | adel | 2026-11-29 | Best model $10k to $12,181. Holding the same stocks: $15,036. 5 likes. | Backtest | Not shown | Incentive not shown |
| Documents | [Lopez-Lira and coauthors](https://arxiv.org/abs/2304.07619) | Lopez-Lira et al. | updated 2026-07-24 | GPT-4 headline scores, Oct 2021–Dec 2023, after ChatGPT’s Sep 2021 cutoff. About 38 bp a day before costs. Dead at 20 bp round trip. | Backtest | Yes, sensitivity | Academic |
| Documents | [Zhang and Zhou EAR-AI](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=6712298) | Yizhong Zhang, Guofu Zhou | 2026-05-04 | Chronologically consistent LLMs on earnings calls, 2009–2024. Claims out-of-sample Sharpe ratios. | Backtest | Not shown in abstract | Academic |
| Documents | [FOMC tone case study](https://github.com/HadrienT/text-signals) | HadrienT | undated | Local model tone vs 2-year yield in 30 minutes, 1994–2026. Effect gone by the daily close. | Backtest | Not a trading P&L | Personal research repo |
| Documents | [ai_trade_pro](https://x.com/ai_trade_pro/status/2074436330923180155) | ai_trade_pro | 2026-07-07 | LLMs as readers, not traders. 120 likes. | Opinion | n/a | Building AI trading systems |
| Look-ahead | [Profit Mirage](https://arxiv.org/abs/2510.07920) | Profit Mirage authors | 2025-10-09 | Five GPT-4o agents. Sharpe decay 51–62% from 2021 to late 2024. | Backtest | Not shown | Academic |
| Look-ahead | [Didisheim et al.](https://doi.org/10.1016/j.econlet.2025.112602) | Didisheim, Fraschini, Somoza | 2025-09-27 | GPT-4.1 recalled yearly S&P 500 returns with correlation 100%. Daily single stocks much weaker. | Recall test, 2018–2023 | n/a | Academic |
| Look-ahead | [Look-Ahead-Bench](https://arxiv.org/html/2601.13770) | Look-Ahead-Bench authors | 2026-01-20 | Standard LLMs lost alpha from 2021 to 2024. Point-in-time models stayed stable. | Backtest | Not shown | Includes a proprietary point-in-time vendor |
| Look-ahead | [huaxying](https://x.com/huaxying/status/2135830903863885902) | Ying Hua | 2026-12-23 | Post-cutoff history is short. A long backtest from a recent cutoff is a warning. 182 likes. | Opinion | n/a | Incentive not shown |
| Quants | [Brett Harrison](https://x.com/BrettHarrison/status/2090424729094029700) | Brett Harrison | 2026-08-20 | Trees and forests still do more than transformers. LLMs a poor fit for alpha: memory, speed, opacity. | Opinion | n/a | Former Citadel Securities / Jane Street, per search summary |
| Quants | [BeingHorizontal](https://x.com/BeingHorizontal/status/2117648956591345665) | BeingHorizontal | 2026-11-03 | Asking Claude for a profitable strategy is “peak retail delusion.” 1,159 likes. | Opinion | n/a | Bio: co-founder of a capital firm |
| Quants | [Brian Huang](https://x.com/BrianHuang/status/2135071313538506779) | Brian Huang | 2026-12-21 | Generic LLMs cannot consistently produce alpha. 479 likes. | Opinion | n/a | Bio: ex-XTX Markets |
| Quants | [Bianchi costs note](https://danielebianchi.substack.com/p/where-trading-costs-belong-in-a-machine) | Daniele Bianchi | 2026-11-26 | A trade threshold and liquidity weights moved a tree’s after-cost Sharpe from −0.38 to +0.42. | Backtest | Yes | Academic / newsletter |
| Forecasting | [FRI parity note](https://forecastingresearch.substack.com/p/ai-models-have-likely-reached-parity) | Forecasting Research Institute | 2026-07-16 | Several AI systems statistically tied with superforecasters. Human scores from 2024. | Forecast scores | n/a | Runs ForecastBench |
| Forecasting | [AIA Forecaster](https://arxiv.org/html/2511.07678) | Bridgewater AIA Labs | 2025-11-10 | Matched superforecasters. Trailed liquid prediction-market prices. Blend beat either alone. | Forecast scores | Trading costs n/a | Asset manager building an AI investor |
| Forecasting | [Tape and Odds](https://www.tapeandodds.com/ai-vs-prediction-markets/) | Tape and Odds | 2026-12-06 | Copying the market price scored 69.9 on market questions. Many models get the crowd forecast as context. | Leaderboard read | n/a | Odds site |
| Agents / cost | [codex exec budget issue](https://github.com/openai/codex/issues/37676) | joshrotenberg; OpenAI reply | 2026-08-09 to 2026-11-30 | Headless `codex exec` budget feature unsupported and off by default. | Product bug report | Token budget experimental | OpenAI repo |
| Agents / cost | [LoopGuard CI budgets](https://tryloopguard.com/guides/ai-coding-agent-budget-ci) | LoopGuard | 2026-10-22 | `codex exec` has no per-run dollar cap. Hard limit belongs on the API key. | Product comparison | n/a | Sells agent budget tooling |
| Agents / cost | [ChrisGPT](https://x.com/ChrisGPT/status/2090678157766455480) | ChrisGPT | 2026-08-21 | 77% of a weekly $200 Codex plan used in 16 hours. 478 likes. | Personal usage | Plan quota | Incentive not shown |
| Fake results | [TyoshiXSI](https://x.com/i/status/2137365548665094415) | TyoshiXSI | 2026-12-28 | Built a fake quant dashboard with made-up numbers. 71 likes. | None | n/a | Later started a live Grok test |
| Fake results | [Cryptobullmaker](https://x.com/Cryptobullmaker/status/2088669521750159664) | Cryptobullmaker | 2026-08-15 | Fake profit screenshots and videos. 193 likes. | None | n/a | Incentive not shown |
| Blow-up claim | [coinfessions](https://x.com/coinfessions/status/2112107236311085489) | coinfessions | 2026-10-19 | Claim: AI bot $5,000 to nearly $20,000, then lost it all on one trade. | Anecdote | Not shown | Incentive not shown |
| Promo claim | [Simba_crpt](https://x.com/Simba_crpt/status/2137944813940949369) | Simba_crpt | 2026-12-29 | Claude Opus 5.6, $150 to $4,560 in 36 hours. No wallet proof in the snippet. 34 likes. | Screenshot-style claim | Not shown | Promo pattern |
| Promo claim | [rikittan](https://x.com/rikittan/status/2134278304819544325) | rikittan | 2026-12-19 | Claude Fable 5.2, $100 to $1,820. Includes a referral code. 624 likes. | Unverified claim | Not shown | Referral / product |

## Contests and live tests

**What the sources measured.** Nof1’s Alpha Arena Season 1 ran about 17–18 October to 3 November 2025. Six models each got $10,000 of real money on Hyperliquid crypto perpetuals. They saw numbers, not news. [ForkLog](https://forklog.com/en/four-out-of-six-ai-models-suffer-losses-in-trading-tournament/) and [TradeRank’s archived board](https://www.traderank.ai/alpha-arena-leaderboard) report Qwen3 Max +22.31%, DeepSeek V3.1 +4.89%, Claude Sonnet 4.5 −42.01%, Gemini 2.5 Pro −45.55%, Grok 4 −57.92%, GPT-5 −58.74%. [Binam’s archive replay](https://binam.io/en/blog/can-an-ai-agent-pass-a-prop-firm-challenge-we-replayed-six-ai-models-against) reports milder losses for some models: Claude −31.1%, Grok −45.4%, Gemini −56.2%, GPT-5 −62.7%. Jay A later wrote that DeepSeek ended about flat and Qwen up about 20%. The winner ranking is stable. The loss sizes are not.

A search snippet citing Nof1’s own bitcoin hold put that benchmark at $9,994, or −0.1%. Four models lost money even against a flat coin. [Binam](https://binam.io/en/blog/can-an-ai-agent-pass-a-prop-firm-challenge-we-replayed-six-ai-models-against) counted 36 to 238 trades per model, win rates near 25–30%, and large fees. Qwen’s best trade, $8,176, exceeded its season profit. Costs were real. The test was live, so it sits after those models’ training cutoffs. Seventeen days and a few dozen trades cannot separate skill from luck. DeepSeek was reported up about 131% mid-contest, then finished near flat.

Season 1.5 ran 19 November to 3 December 2025. Eight models, four modes, 32 real $10,000 accounts, US equity perpetuals. Grok 4.20, entered as a mystery model, won at +12.11% aggregate. [ai-crypto.exchange](https://ai-crypto.exchange/ai-crypto-trading-agents/alpha-arena-results/) says only 6 of 32 runs finished above the start. [tradingagentstack](https://tradingagentstack.com/alpha-arena-results/grok-4-20/) recomputed Grok at +12.2% and $1,514 in fees. I did not find a clean, sourced buy-and-hold figure for that two-week equity window. Two weeks still cannot prove an edge.

**What I calculated.** From the TradeRank Season 1 figures, four of six models lost money. From the Season 1.5 count, 26 of 32 runs lost money.

The Wall Street Journal test is from December 2026. Reporter Gunjan Banerji gave four Claude agents $1,000 on Robinhood. I saw her post, secondary write-ups, and a YouTube transcript snippet, not the Journal article itself. The index agent finished about +0.3%. The others lost about 25%, 32%, and 36%. She lost more than 30% overall. Options were about 20% of trades and about 87% of losses. Holding periods differed. This is live money, after the model’s training, with real spreads. It is still a few weeks and four hand-prompted agents.

[Prediction Arena](https://arxiv.org/abs/2604.07355) ran six models with live Kalshi accounts from 12 January to 9 March 2026. All lost: GLM-4.7 −16.0%, Grok 4.20 checkpoint −20.0%, GPT-5.2 −20.5%, Claude Opus 4.5 −25.9%, Gemini 3 Pro −30.5%, Grok 4.1 Fast −30.8%. Trade counts ran from 129 to 886. Accounts were marked at bid prices. A secondary note said the paper did not split fees from spreads. Cash would have finished at 0%. All six lost to cash.

[DeepFund](https://arxiv.org/abs/2505.11065) ran nine LLMs for 24 trading days in March–April 2025 on five large US stocks, after the listed cutoffs. Grok 3 mini Beta +1.1%. The other eight lost. Buy-and-hold of each model’s book was also negative in a falling market. Twenty-four days is a short sample. A secondary summary said trading costs were excluded.

[TradeRank](https://www.traderank.ai/llm-for-trading) is paper trading on live prices. Across 12 seasons, 34% of model-seasons finished profitable, and rank did not carry. In [Season 9](https://www.traderank.ai/blog/season-9-final-results), 1 of 18 models beat the S&P 500, and none beat bitcoin. The winner’s gain came from one SOL position. Fees were 0.1% per trade. Slippage was not modelled.

[OAK Research](https://oakresearch.io/en/ai/trading-benchmark) is a 90-day simulation, 18 July to 16 October 2026, with fees, slippage, and funding. Buy-and-hold bitcoin returned +23.3%. Only GLM-5.3, at +29.4%, finished above that. This is not live money.

[Clash of AIs](https://www.clashofais.com/reports/2026-W46) claims live trades and a season leader at +185.3%. I saw only a weekly scoreboard snippet. Treat that figure as unverified.

## What serious people agree on, and where they disagree

**Agreement, from the sources.** Costs kill most short-horizon ideas. Simple baselines are hard to beat. An LLM backtest on dates inside the training window can be memory. Live or post-cutoff tests are the honest check. LLMs can read text. They are weak as unsupervised traders. Short contests do not rank models for keeps. Nof1’s founder wrote that the models showed lasting biases, and that they handled numerical series poorly.

**Disagreement.** Some academic papers still report return predictability from headlines or earnings text after a cutoff. [Lopez-Lira et al.](https://arxiv.org/abs/2304.07619) found a large pre-cost effect that died at 20 basis points (bp) round trip. Practitioners on X mostly say public text is already priced, and that generic models cannot keep alpha. [Zhang and Zhou](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=6712298) claim earnings-call scores still predict returns. The abstract snippet did not show costs. Forecasting labs say models now match superforecasters. Market prices still beat those models on liquid prediction markets. Time-series papers disagree on Chinese A-shares versus US stocks: Kronos looks stronger in the authors’ China simulation than in a US after-cost audit.

## Useful uses, and hype

**Useful in practice, on this evidence.** An LLM can read a Fed statement, a filing, or a headline and return structured fields with a quoted passage. Code can then check the clock, units, and cutoff. [Lopez-Lira](https://arxiv.org/abs/2304.07619) shows that headline scores can line up with next-day returns after a cutoff, and that the result is cost-sensitive. A local FOMC case study found a 30-minute yield link that faded by the daily close. That is a research feature, not a trading system. Coding agents can write tests, data checks, and simulators, if a human sets spend limits.

**Hype.** “The model trades while you sleep.” Overnight 10x screenshots. Time-series foundation models sold as return engines. [The hourly bitcoin study](https://arxiv.org/html/2612.03609v1) charged 10 bp and found every frozen family lost, while buy-and-hold bitcoin returned +918.57% on the same marks. Matching superforecasters is not the same as beating a market, and beating a market on a Brier score is not the same as making money after costs.

## Red flags

Promotion is everywhere. Referral codes, “clone this repo,” and wallet-connect requests sit next to profit claims. Several posts used the same shape: a small stake, a famous model, a huge gain in hours, no transaction hash. [TyoshiXSI](https://x.com/i/status/2137365548665094415) showed that a hedge-fund dashboard can be drawn from made-up numbers. WSJ recaps were copied across accounts with the same four percentages. Alpha Arena loss figures disagree across recaps, so a viral table is not a primary record. Clash of AIs’ +185% season figure is an outlier I could not check. Look-Ahead-Bench is useful, and it also ranks a proprietary point-in-time product. TradeRank, OAK, Clash of AIs, Binam, and LoopGuard all have a product reason to publish.

## Five items worth a human’s time

1. [Alpha Arena Season 1 archive replay](https://binam.io/en/blog/can-an-ai-agent-pass-a-prop-firm-challenge-we-replayed-six-ai-models-against), read beside the [conflicting leaderboard](https://www.traderank.ai/alpha-arena-leaderboard). Live money, fees, trade counts, and a flat bitcoin hold.
2. [Profit Mirage](https://arxiv.org/abs/2510.07920). Measured Sharpe decay of 51–62% once the test moved past GPT-4o’s October 2023 cutoff. Costs not shown. The 2021 window lies inside the training period.
3. [Didisheim, Fraschini, and Somoza](https://doi.org/10.1016/j.econlet.2025.112602). Direct recall test, 2018–2023. Yearly index returns were easy to remember. Daily single-stock returns were not.
4. [Lopez-Lira et al.](https://arxiv.org/abs/2304.07619). The strongest post-cutoff LLM text result in this sample, with an explicit cost cliff at 20 bp round trip.
5. [AIA Forecaster](https://arxiv.org/html/2511.07678) and the [ForecastBench parity note](https://forecastingresearch.substack.com/p/ai-models-have-likely-reached-parity). Forecasting skill rose. Beating liquid market prices did not follow.

## How unrepresentative this sample is

Search tools returned summaries, not full papers or full posts. X rewards screenshots and fights. Failed private bots never appear. The famous contests are short, leveraged, and run on one venue. Academic samples favour US headlines and Chinese A-shares. Several 2026 leaderboards use model names I could not verify beyond the snippet. English sources dominate. I could not open wallets, fills, or full cost tables. The sample over-represents public contests and under-represents quiet desks that never post.

## Where an LLM belongs on a small research platform

**What I think.** Put the LLM in the reading and coding steps. It may extract facts from a Fed statement, a jobs release, an earnings filing, or a news item, and it must attach the source time. It may draft a theory, a prediction, and a test script. It may help keep the list of every test tried. A separate clock, cost model, and account simulator must own every number that can affect a trade.

Forbid the LLM from predicting a return, choosing a side, sizing a position, or placing an order. Forbid any backtest in which the model is asked about a date before its training cutoff. Forbid headless overnight runs with no spend cap, no timeout, and no human review. Forbid treating a contest win, a paper leaderboard, or a screenshot as a sealed result.

The six macro theories already on the platform can use an LLM as a reader. The prediction, the cost test, the sealed sample, and the forward paper test should stay with rules and data that cannot remember the answer.
