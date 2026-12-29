# AI as a predictive layer: what we found, and where Codex fits

2026-12-29. Reviews two independent research jobs and adds tests run here. Research, not a decision.
**bp** is 0.01%. **LLM** is a large language model, such as Codex, Claude or Grok.

- [Prediction layer and Codex stages](ai-prediction-layer.md): Codex Astra 6.3, high
- [What practitioners report](ai-practitioners.md): Grok 4.7, extra high

## 1. The answer

1. **Yes, AI can be a predictive layer, but not an LLM that guesses prices.** The sensible forecaster is a small model on our own
   PC, trained only on what was known at each date.
2. **Yes, headless Codex can run stages inside the platform:** proposing, specifying, coding, checking, reading text and
   reporting. It should not forecast direction, pick the market regime, size a position or approve a trade.
3. **Codex can't be backtested on old dates.** It remembers them. We measured this.
4. **No source shows AI making dependable money at our costs.** The layer gets one fair chance against a simple baseline.

## 2. What we measured here

Codex Astra 6.3, headless, web search off. The logs show no command run.

| Test | Result |
|---|---|
| **Memory, S&P 500 fund:** 120 random days, 2016–2024 | 117 right (98%). Always saying "up" gives 68. Guessed sizes almost match the real ones |
| **Memory, single stocks:** 160 random days from our list, moves of at least 0.5% | 122 right (76%). Always "up" gives 84 |
| **Where memory ends:** 162 Bitcoin days with moves of at least 1%, January 2025 to September 2026 | Perfect to March 2026, 5 of 8 in June, 2 of 8 in August. OpenAI states a cutoff of 18 May 2026 |
| **Name and date hidden:** 40 windows of 20 daily moves | Right month in 5. Next day right in 21; always "up" gives 26 |
| **Reading Fed statements:** 3 statements, 4 to 8 repeats each | Same scores for tightness and inflation every time; growth concern varied by one point on one statement. About 4 seconds a call |
| **Planted instruction inside the statement** | Ignored 8 of 8 times. One crude attempt only, so not proof of safety |

- **The model can't tell when it is remembering.** On index days it marked as *not* remembered, it was still 97% right.
- **Our sealed stock data isn't sealed from an LLM.** It has probably seen 2025 and early 2026. The seal still works for plain
  code and for models we train ourselves.
- **This also touches our six theories.** AI helped to write them, and it knew the past. So the forward paper test is the only
  completely clean exam.

## 3. What the research shows

| Kind of AI | Evidence | Verdict for us |
|---|---|---|
| **LLM trading by itself** | [Alpha Arena](https://www.traderank.ai/alpha-arena-leaderboard), real money: four of six models lost, then 26 of 32 accounts. A Wall Street Journal reporter's Claude agents [lost about a third](https://x.com/GunjanJS/status/2134658990349107493) | Don't build |
| **Ready-made price forecasters** (Chronos, TimesFM, Kronos and others) | [Bitcoin, hourly](https://arxiv.org/html/2612.03609v1): all seven families lose after 10 bp costs. [Intraday futures](https://arxiv.org/abs/2611.12141): none beat "no change" in 160 comparisons | Don't build |
| **LLM reading news** | [Best-known study](https://arxiv.org/abs/2304.07619): 34 bp a day before costs, on dates after the model's cutoff. Strongest in small stocks, weaker every year, gone at a 20 bp round trip | Test later, forward only |
| **Small models on tables of data** | [Monthly US stock returns](https://academic.oup.com/rfs/article/33/5/2223/5758276): boosted trees explain about 0.34% of the variation. [Daily returns](https://arxiv.org/abs/2511.18578): the strongest benchmark, but costs remove most of the gain | Build first |
| **Forecasting volatility** | Works, and [simple models are hard to beat](https://arxiv.org/html/2406.08041v1) | Build second. Helps with risk, not direction |

**Memory is a known trap.** [One study](https://arxiv.org/abs/2510.07920) found that five LLM trading agents lost 51–62% of their
Sharpe ratio, a measure of return for risk, once tested after the cutoff.

I had six key papers read at the source, some only partly. Corrections to the research jobs: the news effect is 34 bp, not 38, and an
[audit of Kronos](https://github.com/apmoore499/kronos-oos-edge-audit) found a weak signal rather than none. The figures on
contests, futures, monthly stock returns and volatility come from the research jobs, and I didn't check them at the source.

## 4. Who does what

| Stage | Who | How we check it |
|---|---|---|
| Propose a theory, draft its test | Codex | Must name who loses money. The user approves before any run |
| Write code | Claude or Codex | Tests |
| Look for look-ahead mistakes | Codex, plus the "change the future" test | The automatic test decides |
| Attack a result that passed | Codex, told to find what is wrong | Each objection is tested in code |
| Turn text into numbers | Codex, forward only | Saved with its time, before the outcome exists |
| Forecast direction | **Small local model** | Must beat a simple formula on the same data |
| Forecast volatility | **Plain formula first** | A more complex model must beat it |
| Market regime, sizing, limits | Plain code | Fixed rules |
| Approve a trade | The user | |

**Rules for every Codex call:** fixed answer format, read-only, web off, only the prepared input, a time limit. The full
input, output, model name and time are saved. A past decision is repeated from the saved answer, never by asking again. OpenAI
offers no dated version of this model, so it can change without notice.

## 5. ChatGPT login or API key?

- **Codex documentation** supports a ChatGPT login for automation on trusted machines, but recommends an API key.
- **The consumer terms** forbid extracting output automatically.
- **My reading:** calls we start ourselves during research are normal Codex use. A scheduled job that runs without us should
  use an API key. This isn't legal advice.
- **Cost with a key:** the Codex command line adds about 14,000 tokens to each call, so a short call costs about $0.12.
  Calling the model directly costs about $0.02.

We need no key now. Everything proposed below runs on request.

## 6. What to add to the rebuild plan

1. **Forecaster, inside Stocks 1.** Boosted trees against a simple regression, on identical inputs. The target is the next
   day's move from 09:45 to 15:45, so it also keeps the "flat before the close" rule. Period and seal stay as planned. It
   counts as an extra test in the list, not as a seventh theory.
   **Stop** if the trees don't beat the regression.
2. **Codex as critic.** One small script in `lab/ai/` that sends a prepared packet and saves everything. First jobs: review
   each locked test, and attack each result that passes.
   **Stop** if its objections never hold up in code.
3. **Volatility forecast** for risk and for days to avoid, only if a theory survives.

**Optional: a reading diary.** Codex scores each new earnings filing before the market reacts, and we save the score. Clean
evidence for an LLM only builds up from now on. It is slow: with about 240 filings a year, only an average move above 0.8%
would show after one year. It would need an API key if scheduled.

**Not to build:** an AI trader, a daily LLM price forecast, a contest between ready-made forecasters, or an LLM that picks
the regime.

**How long would proof take?** For the forecaster, Codex estimates about 680 trading days if the stocks move together only
mildly, and about 1,500 if more strongly. We have about 750 in the confirmation period. An LLM forecaster would start from
zero today and need until about late 2029.

## 7. Limits

- The memory tests are small, with one model at one effort level. They show that memory exists, not its exact size.
- Grok worked from search summaries. All 17 X posts it cites exist; its other links appear in its search results.
- No return test of any trading idea was run. Raw files are in `results/research-2026-12-29-ai/`, which git ignores.
