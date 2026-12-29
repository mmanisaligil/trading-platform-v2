<!-- Codex gpt-6.3-astra, effort high, headless, 2026-12-29. Unedited output of an independent research job. Its claims are reviewed in AI-REPORT.md. Not a decision. -->

**Use artificial intelligence (AI) as a research assistant. Test it as a predictor, but assume it has no trading edge.**  
The best first predictor is a small local model using the stock engine’s existing information.  
Large language models (LLMs) can extract useful information from text, but historical memory makes ordinary backtests unsafe.  
OpenAI Codex can run headlessly. Keep it outside the trading engine and use an application programming interface (API) key for unattended production work.  
Keep the six approved theories, the sealed periods and the existing paper book unchanged. Spend nothing on trading AI yet.

# AI prediction layer — independent research report

29 December 2026

## 1. What the evidence actually shows

**Source findings.** The following are published results, including preliminary research. Positive prediction results and profitable trading results are separate achievements.

| Approach and source | Sample and result measured | Costs included? | After training cutoff? |
|---|---|---|---|
| **LLMs reading headlines.** [López-Lira and Tang, Journal of Financial Economics](https://www.sciencedirect.com/science/article/pii/S0304405X26001066) | October 2021–May 2024, 4,123 US stocks. GPT-4 headline classifications produced 34 basis points daily gross in an overnight-news long-short strategy. Strongest in smaller stocks and negative news. | Gross headline result. Authors warn that exploitation requires very low costs. | Yes, according to their September 2021 cutoff. Publisher preview. |
| **LLMs reading company filings.** [FinAgentBench, B4](https://qihongruan.github.io/finagentbench/) | February–July 2026. GPT-5.4 classified five-day returns after 100 earnings filings with 51% accuracy. Rank correlation was −0.022, worse than withholding the text. | No demonstrated net result. | Yes for GPT-5.4, whose [published cutoff](https://developers.openai.com/api/docs/models/gpt-5.4) is August 2025. Independent online benchmark. |
| **LLMs reading Federal Reserve statements.** [FinAgentBench, B7](https://qihongruan.github.io/finagentbench/) | January 2024–July 2026, 42 releases. One model scored 95% directional accuracy, yet its rank correlation barely changed when the statement was removed, from 0.826 to 0.817. | No. | Mixed. Only eight releases designated post-cutoff. |
| **Direct price forecasts.** [PriceSeer](https://arxiv.org/html/2601.06088v1) | November 2025 data boundary, 110 stocks and six models. Average directional accuracy of 60%, 53% and 51% at three, five and ten days. Very short evaluation. | No convincing cost-adjusted advantage over simple forecasts. | Authors describe live evaluation. Exact forecast dates and every model cutoff could not be independently established. |
| **Time-series foundation models.** [Upadhyay, preregistered futures evaluation](https://arxiv.org/abs/2611.12141), [full results](https://hub.valency.io/works/W_f5syek8z) | January 2025–April/May 2026. Chronos-Bolt, Chronos-2, TimesFM 2.5, Moirai 2.0 and TiRex beat no-change in **0 of 160** intraday comparisons. September–October 2026 repeat, 0 of 120. | Forecast errors, before trading costs. | First period mixed. Repeat after every model release, retrospectively selected. |
| **Kronos**, same [study](https://hub.valency.io/works/W_f5syek8z) | January 2025–May 2026, 349 Nasdaq futures sessions. Daily rank correlation 0.116. Trading earned $4,682 against $13,587 always long. Correlation disappeared in the subsequent sample. | Yes, 0.85 index points per round trip. | Yes, reported June 2024 cutoff. |
| **Classic machine learning.** [Gu, Kelly and Xiu](https://academic.oup.com/rfs/article/33/5/2223/5758276), [results summary](https://tradingstrategy.ai/docs/learn/machine-learning.html) | US stocks, 1987–2016 test. Monthly return variation explained was 0.11% for elastic-net regression and 0.34% for boosted trees. | Prediction figures exclude costs. | Chronological testing with annual refitting. Summary consulted. |
| **Classic machine learning after costs.** [Olson and colleagues](https://pure.kfupm.edu.sa/en/publications/profitability-of-machine-learning-models-in-forecasting-the-sampp/), [study summary](https://harbourfronts.com/evaluating-machine-learning-models-sp-500-return-prediction/) | Daily US index, 1970–2024. Best gross abnormal returns declined from 24% annually before 1988 to 9% afterwards. Most modern-period profits disappeared after costs. | Yes, per secondary summary. Exact cost schedule unverified. | Rolling historical training. Abstract and summary consulted. |
| **Live trading agents.** [Alpha Arena season one, reconstructed accounts](https://binam.io/en/blog/can-an-ai-agent-pass-a-prop-firm-challenge-we-replayed-six-ai-models-against) | October 17–November 3, 2025. Six agents traded real crypto perpetuals. Two finished positive. Winner Qwen gained 22% but suffered a 44.7% peak-to-trough loss. GPT-5 lost 62.7%. | Real fees. Reconstruction differs from some reported closing balances. | Live decisions, therefore future outcomes unavailable at decision time. |
| **Trading agents against benchmarks.** [LLM Trading Agents Earn Beta, Not Alpha](https://arxiv.org/html/2611.19530v1) | January 2–November 11, 2026. Gemini 3.5 Flash gained 6.3%, Claude Haiku 4.5 gained 7.2%, index gained 12.1%. Neither showed significant stock-selection skill. | Five basis points per fill plus a gap allowance. | Yes for these two models, according to reported cutoffs. |
| **Volatility forecasting.** [HARd to Beat](https://arxiv.org/html/2406.08041v1) | January 2022–November 2023 reported test, 1,445 stocks. Frequently refitted heterogeneous autoregressive (HAR) models beat more complex alternatives using comparable volatility inputs. | Forecast errors plus separate utility tests including costs. | Chronological local training. |

**My judgment.** There is credible evidence that text contains information and that large stock panels support weak prediction. There is no compelling evidence here that an LLM, foundation model or trading agent can earn dependable net returns on this account.

Volatility deserves greater confidence as a *forecasting target*. It may improve risk estimates. It cannot turn an unprofitable directional strategy into a profitable one by itself.

**My calculation.** One basis point is 0.01%. The supplied round trip is therefore 0.10–0.16%, or $0.05–$0.08 on $50 of exposure. A model predicting the right direction 52% of the time, with symmetric 1% winning and losing moves, earns only four basis points before costs. It loses money here.

## 2. Historical memory is a fundamental problem

**Source findings.** [The Memorization Problem](https://arxiv.org/html/2504.14765v1), published in 2025, tested GPT-4o on historical market data.

- For daily S&P 500 index levels, directional accuracy was 80.68% during December 1989–September 2023 and 45.97% during October 2023–March 2025, after the stated cutoff. These were recall tests without trading costs.
- On anonymised earnings calls from July 2006–December 2021, it identified Apple, Microsoft and Meta in every tested case. It identified the correct quarter and year for Apple 92% of the time.
- Instructions to respect historical boundaries did not reliably prevent recall.

[Scaling Point-in-Time Language Models](https://arxiv.org/html/2607.11889v1) offers a stronger remedy. Its researchers trained dated model versions and used the previous December’s version on each following year’s news during 2014–May 2020. They still found useful portfolio signals. This supports genuine information in text, although it does not establish profitability at our costs.

| Proposed cure | My assessment |
|---|---|
| Hide company names and dates | Useful diagnostic. Insufficient protection. |
| Ask the model to forget the future | Reject. |
| Disable web access | Necessary. Training memory remains. |
| Train a local model only on information available at each date | Valid if every training input, label and preprocessing step respects the clock. |
| Use independently documented historical model versions | Valid in principle. Obtaining suitable versions is the difficulty. |
| Record forecasts live before outcomes exist | Strongest practical protection. |

**Adopt this rule.** Every predictive model is a dated input to the clock. Reject historical predictive evidence unless the model’s complete training boundary precedes the forecast. Unknown cutoff means forward-only evaluation.

OpenAI lists **18 May 2026** as [GPT-6.3 Astra’s knowledge cutoff](https://developers.openai.com/api/docs/models/gpt-6.3-astra). This excludes earlier predictions from confirmatory evidence. Later sealed dates remain sealed regardless. Begin a new prospective series after registration.

A cutoff also cannot protect against researchers choosing prompts because they already know the results.

## 3. Where each stage belongs

**My proposed division of responsibility.** Headless means running without an interactive conversation.

| Stage | Use | Main risk and required check |
|---|---|---|
| Proposing theories | Headless LLM | Invented explanations and unlimited searching. Demand a losing counterparty, mechanism and falsifiable prediction. Respect the six-theory limit. |
| Writing test specifications | Headless LLM | Quietly changing the hypothesis. Human approves an immutable specification before results. |
| Writing code | Headless LLM | Incorrect implementation. Require small reviewed changes and deterministic tests. |
| Reviewing look-ahead | Headless LLM plus plain code | Reviewer misses subtle leakage. Automatically change future inputs and verify earlier decisions never change. |
| Turning text into numbers | Small local model, or isolated LLM experiment | Memory, timing errors and hostile content. Check against manually labelled statements, Form 8-K company reports and headlines. Require exact supporting text. |
| Forecasting direction | Small local model | Overfitting. Compare with simple regression on identical dated inputs. |
| Forecasting volatility | Plain code first | Weak benchmarks. Compare daily, weekly and monthly volatility regression with exponential smoothing. |
| Choosing market regime | Plain code | Retrospective storytelling. Fix measurable thresholds and test their incremental value. |
| Sizing | Plain code | Excess leverage or correlated positions. Enforce account limits and stress-test gaps. |
| Approving a trade | Plain code and human | Unauthorized risk. Default to rejection on missing data. Human retains final authority. |
| Writing daily reports | Headless LLM | Invented performance figures. Supply calculated values and automatically reconcile every number. |
| Attacking a result | Headless LLM | Confirmation bias. Give an independent critique prompt and demand alternative explanations, leakage tests and failed comparisons. |

The [approved rebuild plan](C:/MM/trading-platform/strategy-selector/docs/REBUILD-PLAN.md) takes precedence over the older [master report](C:/MM/trading-platform/strategy-selector/docs/research/2026-12-29/MASTER-REPORT.md). AI should use the same clock, experiment register and account simulator. Neither engine should acquire an independent AI decision-maker.

## 4. Can Codex run inside the platform?

**Yes, technically.** The [official model guide](https://learn.chatgpt.com/docs/models) documents `gpt-6.3-astra` in the Codex command-line interface (CLI), subject to availability.

### Documented capabilities and proposed controls

| Issue | Official capability and proposed implementation |
|---|---|
| Structured output | [`codex exec`](https://developers.openai.com/codex/noninteractive) accepts `--output-schema` for a JavaScript Object Notation (JSON) schema. `--json` streams execution events. Validate the final object separately. |
| Sandbox | Use `--sandbox read-only`, `--ephemeral` and a restricted working directory. Read-only still permits reading. Expose only the approved input packet. |
| Tools | Disable `shell_tool`, set `web_search = "disabled"` and remove connected applications, hooks and Model Context Protocol servers. [Configuration reference](https://developers.openai.com/codex/config-reference) and [web search controls](https://learn.chatgpt.com/docs/web-search). |
| Strictly tool-free inference | For text classification, prefer the direct Responses API with no tools and `tool_choice: "none"`. [Official reference](https://developers.openai.com/api/reference/resources/responses/methods/retrieve). |
| Reproducibility | [Outputs are nondeterministic](https://developers.openai.com/api/docs/guides/text). Pin a dated model snapshot where available. Astra’s current listing shows only the general identifier. Preserve actual responses permanently. |
| Retirement | [API retirement dates](https://developers.openai.com/api/docs/deprecations) and [Codex model changes](https://learn.chatgpt.com/docs/changelog) can differ. Reject silent substitutions. A replacement starts a new experiment. |
| Limits | [Codex allowances](https://developers.openai.com/codex/pricing) depend on plan and task. API capacity depends on usage tier. Set spending ceilings, timeouts and explicit missing-result handling. |

### ChatGPT login versus an API key

The [Codex automation guide](https://developers.openai.com/codex/noninteractive) explicitly documents an advanced ChatGPT-managed authentication route for trusted automated jobs. The [authentication guide](https://developers.openai.com/codex/auth) recommends API keys for programmatic workflows.

However, the consumer [Terms of Use](https://openai.com/policies/row-terms-of-use/) restrict automated extraction of output. The [Services Agreement, section 2.2](https://openai.com/policies/services-agreement/) expressly permits API integration into applications.

**My conclusion.** Official Codex automation support exists. I would not interpret that as unlimited permission to convert a personal ChatGPT subscription into a recurring prediction service. Use a scoped API key for that purpose. Keep consequential financial actions under human review, consistent with [OpenAI usage policies](https://openai.com/policies/usage-policies/).

### Required audit record

Save the experiment identifier, code revision, CLI version, requested and returned model identifiers, cutoff, configuration, reasoning effort, complete prompts, schema, exact input bytes and hashes, publication and receipt times, invocation time, raw response, parsed output, tool events, retries, token usage, cost and validation result. Exclude credentials.

Reproduce historical decisions by replaying stored outputs. A fresh model call is a separate measurement.

**Prompt injection.** Treat every article and filing as hostile data. Follow [OpenAI’s guidance](https://developers.openai.com/api/docs/guides/agents/guardrails-approvals) on untrusted content. Never insert news into privileged instructions. Require bounded numeric fields and evidence spans. Reject unexpected fields. Give the classifier no orders, files, internet access or trading credentials.

I verified documentation, not a running installation.

## 5. One registration-ready experiment

**My proposed experiment — Stocks 1, incremental prediction.** This is a comparison inside the approved theory about isolated stock moves. It does not introduce a seventh theory.

| Registration field | Locked proposal |
|---|---|
| Reason | Temporary selling or buying pressure may create nonlinear reversals in unusually large company-specific moves. |
| Population | Each day, 50 eligible stocks ranked by trailing 60-session dollar volume, using membership known then. Require 120 prior sessions. |
| Forecast time | 09:20 New York time, before the next regular session. Use only information available then. |
| Target | Probability that the stock’s return from 09:45 to 15:45 that day is positive. This preserves the flat-before-close requirement. |
| Inputs | Previous session’s return after removing index and two-year yield changes using a trailing 120-session regression. Include its magnitude, trailing 20-session volatility and relative volume. Use only published yield values. |
| Baseline | Logistic regression with fixed shrinkage, fitted to the same inputs. Also report the historical positive-return frequency. |
| Challenger | Gradient-boosted trees, depth two, 100 trees, learning rate 0.03, fixed seed. No parameter search. |
| Training | Develop during 2016–2021. Refit annually using earlier observations only. Confirm during 2022–2024. Preserve 2025 onward for the approved sealed step. |
| Primary score | Brier score, the average squared difference between forecast probability and the actual zero-or-one outcome. Lower is better. Compare paired forecasts. |
| Decision | Require a positive score improvement with a one-sided 99.8% lower confidence bound above zero. Resample complete dates in blocks of 20 sessions, 100,000 repetitions. Record every attempted variant. |
| Cost gate | Only after prediction passes, test the strongest absolute probability deviations, fixed in advance as the top five per day. Require the lower confidence bound on signed gross returns to exceed 16 basis points before proceeding to account simulation. |

### How much evidence is needed?

**My calculation, using planning assumptions rather than measured effects.**

Assume the paired Brier-score improvement is 0.0012 and its standard deviation is 0.020. The standardised effect is 0.06. Allow 25 comparisons, following the rebuild’s strict planning assumption.

For 80% power and one-sided significance of 0.05/25:

\[
N_{\text{independent}}
=\left(\frac{2.878+0.842}{0.06}\right)^2
=3,844.
\]

Fifty stocks observed on the same date do not provide fifty independent forecasts. Assuming equal correlation \(\rho\) between their **score differences**, the effective daily count is

\[
N_{\text{daily}}=\frac{50}{1+49\rho}.
\]

Allow a further 50% increase for dependence across dates.

| Assumed correlation | Required dates | Years at 252 sessions per year |
|---:|---:|---:|
| 0.00 | 116 | 0.46 |
| 0.10 | 681 | 2.70 |
| 0.25 | 1,528 | 6.06 |
| One market-wide prediction per day | 5,766 | 22.88 |

Register **700 complete dates, or 35,000 stock forecasts**, under the middle assumption. Estimate actual dependence using development data before registration. If the three-year confirmation period is insufficient, report insufficient evidence.

A locally trained model can use historical chronological tests. A prospective Astra challenger beginning January 2027 would need roughly until late 2029 under the same assumptions, potentially much longer. A model replacement could interrupt that evidence.

Federal Reserve meetings are especially unsuitable for proving small effects. The rebuild already counts only 72 stock meeting days in 2016–2024.

### Cheapest early rejection

First run the rebuild’s synthetic noise, planted-signal and future-change checks. Then use 2021 alone as a development-stage rejection screen, training through 2020.

Stop if boosted trees fail to improve the baseline score. A pass earns the full registered comparison. It establishes no edge.

For any future text challenger, add a withheld-text control. If removing the article preserves the apparent advantage, reject the text explanation.

## 6. What to build, in order

**My recommendations and estimated operating costs.**

| Priority | Component | Cost | Risk and stop rule |
|---|---|---|---|
| 1 | Local prediction comparison inside Stocks 1 | $0 additional data or inference fees. Existing processor is sufficient. | Stop at the first failed prediction or cost gate. |
| 2 | Local volatility forecast for risk research | $0 additional fees. | Stop adding complexity unless it beats exponential smoothing and HAR on untouched dates using a variance forecast loss. |
| 3 | Restricted Codex research assistant | Optional, metered. Cap at $1 monthly initially. | Stop unattended use on any unauthorized tool attempt, unreconciled number or budget breach. |

**My cost calculation.** [Astra’s standard prices](https://developers.openai.com/api/docs/models/gpt-6.3-astra) are $8 per million input tokens and $40 per million output tokens. A hypothetical call consuming 2,000 input and 300 billed output tokens costs $0.028. Sixty such calls per session cost approximately **$423 annually**, before retries or additional reasoning. That is more than eight times the trading capital.

Do not build a daily cloud-model forecasting service, autonomous trading agents, a foundation-model tournament, an LLM regime selector or a model that authorizes orders. Do not buy hardware or train a large language model.

The present computer is adequate for the proposed local experiments. The binding constraints are evidence, trading costs and independent observations.

**Final decision:** build the approved research core first. Give AI one controlled opportunity to improve prediction. If it fails, retain its research-assistant role and stop.

No repository files were changed, no sealed prices were inspected and no return backtests were run.
