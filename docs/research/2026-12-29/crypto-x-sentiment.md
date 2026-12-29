<!-- Grok grok-4.7, effort xhigh, headless CLI (it has no "Expert" setting), 2026-12-29. Output of an independent research job, unedited except that the date column was filled in from each post's id. All 45 links were checked against X's embed service. Its claims are reviewed in MASTER-REPORT.md. Not a decision. -->

# What people on X say about crypto trading, late 2026

X search worked. I saw posts only through search results, not on their own pages, and I did not open post pages or any X mirror. Dates below are “date from id.” Every row is a post a search returned, with wording from that result. Engagement is likes / reposts / replies as the search showed it.

I could not open the repository docs in this session. Platform facts below come from the brief you gave me. I computed no market statistics. Numbers in the tables are what posters claimed.

**Summary**
1. The late-2026 crowd on X mostly calls this a choppy bear or range, with Bitcoin failing near $50,000 and leverage still causing liquidations.
2. Serious quant and sceptic posts say most retail edges die after fees, funding, slippage, and multiple tests. Profit screenshots and “$50 to thousands” bot posts say the opposite and show no audit.
3. Funding carry is split: older posts sell it as steady yield; late-December posts say Bitcoin funding is compressed and basis is below a Treasury bill.
4. People who post losses blame leverage, cross margin, revenge trading, and costs, not a missing indicator.
5. This sample is not a poll. It is what a search tool chose to return. Sentiment here is weak evidence.

## How this sample was built

I ran more than 25 short X searches, mostly from 30 Sep 2026 to 29 Dec 2026, plus a few older 2026 posts on funding and trend following. Queries asked for individual posts, author, wording, and engagement. Camps covered: systematic traders, discretionary traders, a market-making desk, researchers, sceptics, and people posting losses. Replies and disagreements were included when the tool returned them.

I did not verify any post on x.com. If a later reader opens a link and the wording differs, the page wins over this note.

## Posts by theme

### Quant, backtests, and “no edge”

| Link | Author | Date | Paraphrase | Engagement | Meaning | Incentive | Saw |
|---|---|---|---|---|---|---|---|
| https://x.com/Hethemaniaco/status/2136723416803856601 | @Hethemaniaco | 2026-12-26 | Best crypto backtest made +424% net on 131 assets and 2,160 trades, still +371% at 2x costs, then failed pre-registered gates. | 0 / 0 / 1 | A pretty equity curve is not an edge. | None visible | wording |
| https://x.com/Hethemaniaco/status/2136723789719249276 | @Hethemaniaco | 2026-12-26 | Daily EMA-band reclaim, Jul 2020–Dec 2024: Sharpe 1.17, but timing did not beat a circular-shift null after correction. | 0 / 0 / 1 | Trend timing can look skilled and still be luck. | None visible | wording |
| https://x.com/Hethemaniaco/status/2136724180582232112 | @Hethemaniaco | 2026-12-26 | 15-minute breakouts and sweeps with delta and open-interest filters were about flat gross; confirmation added no edge. | 0 / 0 / 1 | Extra filters did not rescue short-horizon breakouts. | None visible | wording |
| https://x.com/0xQuantropic/status/2137571642788450789 | @0xQuantropic | 2026-12-28 | A 3.5 Sharpe on one backtest means little; testing 100 variants can throw up a 3.0 Sharpe from noise. | 113 / 9 / 30 | Multiple testing is the main trap. | None visible | wording |
| https://x.com/chaotic_climb/status/2137957132922409292 | @chaotic_climb | 2026-12-29 | Simulated 1,000 zero-edge strategies; the best had Sharpe 3.1 because it was picked after the fact. | 0 / 0 / 0 | Selection after seeing results creates fake brilliance. | None visible | wording |
| https://x.com/szemyd/status/2132792159350702278 | @szemyd | 2026-12-15 | 195 microstructure signals on 6 years of Binance perps: 5-minute book imbalance was statistically strong but smaller than the spread. | 7 / 2 / 1 | A real short-horizon signal can still be untradeable after costs. | Research write-up | wording |
| https://x.com/salamonab/status/2135054171334164930 | @salamonab | 2026-12-21 | Found no profitable mechanical strategy; daily trend following cut drawdown, and random in/out entries did the same. | 0 / 0 / 1 | Lower drawdown can be lower exposure, not skill. | None visible | wording |
| https://x.com/CubedLives/status/2137549148291318099 | @CubedLives | 2026-12-28 | Strategy passed the author’s tests with Sharpe 1.17, yet 35% of 90-day windows still lost money. | 0 / 0 / 1 | A passing backtest still has long losing stretches. | None visible | wording |

### Funding, basis, and Binance perpetuals

| Link | Author | Date | Paraphrase | Engagement | Meaning | Incentive | Saw |
|---|---|---|---|---|---|---|---|
| https://x.com/fundingviewapp/status/2137943083719487812 | @fundingviewapp | 2026-12-29 | A 1 BTC Binance long paid $180.07 over 30 days; the default 0.01% rate would have implied $539.05. Sample: 90 settlements, 28 Nov–28 Dec 2026. | 0 / 0 / 0 | Do not budget funding from the default rate. | Sells a funding tool | wording |
| https://x.com/LeeDG_GF/status/2136664927045886064 | @LeeDG_GF | 2026-12-26 | BTC Binance funding compressed to +0.0014%; BNB flat at 0. Carry looks dead until leverage returns. | 0 / 0 / 0 | Late-2026 major funding is thin. | None visible | wording |
| https://x.com/0xNoxxx/status/2134035393523716364 | @0xNoxxx | 2026-12-18 | Tested “negative funding means a pump”: 684 cases, 655 Binance perps. After 7 days, only 19% of coins at −1.5% or lower were higher, versus 41% on an ordinary day. | 48 / 2 / 1 | Extreme negative funding did not predict a bounce in this test. | None visible | wording |
| https://x.com/0xQuantropic/status/2135077034493886919 | @0xQuantropic | 2026-12-21 | “Delta-neutral funding arb = 50%+ APY risk-free” fails live: venues settle on different clocks, clamp rates, and fees eat the carry. | 99 / 8 / 19 | Headline funding yield is not net yield. | None visible | wording |
| https://x.com/tdmarketmaker/status/2137896435870048553 | @tdmarketmaker | 2026-12-29 | BTC futures basis 2.3% to 3.5% annualised versus a 3-month bill at 4.46%. 2024 carry paid 12.5%; 2026 paid 3.7%. | 0 / 0 / 1 | Classic cash-and-carry is not clearing cash rates, on this desk’s snapshot. | Prop firm and market maker | wording |
| https://x.com/testtheclaim/status/2132650333645984086 | @testtheclaim | 2026-12-15 | Fading extreme funding, holdout Jan 2024–1 Dec 2026: 5,196 trades, profit factor 0.84, −$112k at $10k per trade. | 0 / 0 / 0 | Price-only funding fade failed this holdout. | None visible | wording |
| https://x.com/meller_ai/status/2137158797818740963 | @meller_ai | 2026-12-27 | Five strategies, none passed a pre-set bar. Funding fade: +0.143R train, −0.117R test, 201 trades. Funding carry looked strong in test, then −0.30% after 4 paper weeks. | 4 / 0 / 5 | Train/test split killed the fade; paper already dented the carry. | None visible; says paper only | wording |
| https://x.com/TradersSpread/status/2136893463782101064 | @TradersSpread | 2026-12-26 | One week, $10,000 BTC perp on Hyperliquid: short collected $16.58 funding, $13.58 after maker fees, $7.58 after taker fees. | 4 / 0 / 2 | Taker fees can take more than half of a quiet funding week. | Site link | wording |
| https://x.com/coinglass_com/status/2013857925262098701 | @coinglass_com | 2026-01-21 | Funding does not predict direction. It shows imbalance, and that imbalance can be created on purpose. | 605 / 96 / 27 | Older, widely seen warning against reading funding as a signal. | Data vendor | wording |
| https://x.com/Bakioption/status/2020790123202547800 | @Bakioption | 2026-02-09 | Funding stayed positive 84–87% of the time; buy spot, short perp, collect. Calls this structural alpha. | 160 / 2 / 94 | Older bull case for carry, before the late-2026 compression posts. | Tags a product | wording |

### Trend following in 2026

| Link | Author | Date | Paraphrase | Engagement | Meaning | Incentive | Saw |
|---|---|---|---|---|---|---|---|
| https://x.com/samuel_plesnik/status/2137482024990445848 | @samuel_plesnik | 2026-12-28 | Claims 150 days live: +28.5%, Sharpe 2.66, five green months, including shorts in the November sell-off. | 0 / 0 / 0 | A live trend book can look good in a two-way year. Unverified. | None visible | wording |
| https://x.com/AFx_Crypto/status/2131088950362099979 | @AFx_Crypto | 2026-12-10 | BTC EMA 20/50, 10 Nov–9 Dec 2026, fees and slippage in: −6.17%, 12 orders. | 3 / 0 / 0 | A simple crossover lost in a short chop window. | Exchange AI tool named | wording |
| https://x.com/TheQuantTape/status/2114751532369686819 | @TheQuantTape | 2026-10-26 | Cross-coin momentum on Binance perps: no edge after costs. Cites another test, 20 perps, 2021–2026, Sharpe −0.01 after costs and funding. | 0 / 0 / 0 | Cross-sectional momentum looks dead after costs. | None visible | wording |
| https://x.com/DumbBullCapital/status/2136056194921889834 | @DumbBullCapital | 2026-12-24 | Backtest Jan 2019–Dec 2026: system +33,509% versus BTC buy-and-hold +1,129%; 2026 year to date +29.83% versus −48%. | 11 / 1 / 3 | Huge claimed edge. Treat as marketing until the rules and costs are public. | Product implied | wording |
| https://x.com/Fungible_Chris/status/2129335222588080606 | @Fungible_Chris | 2026-12-05 | 64 tests on Binance futures since 2020: funding, open interest, squeezes, and long/short extremes told him nothing about direction. | 2 / 0 / 2 | Positioning data failed his bar. Same thread later defends a slower BTC trend filter. | None visible | wording |
| https://x.com/FrambleAI/status/2137823545707147387 | @FrambleAI | 2026-12-29 | Trend following gets chopped in sideways markets; mean reversion gets run over in a breakout. | 46 / 19 / 3 | Regime, not the indicator name, decides the pain. | None visible | wording |

### Breakouts and fakeouts

| Link | Author | Date | Paraphrase | Engagement | Meaning | Incentive | Saw |
|---|---|---|---|---|---|---|---|
| https://x.com/HeidiOnChain/status/2135722089634042121 | @HeidiOnChain | 2026-12-23 | Bitcoin breaks the high, buyers pile in, and 20 minutes later price is back below. The buying was the liquidity someone else needed. | 6 / 0 / 1 | Failed breakouts are being read as liquidity events. | None visible | wording |
| https://x.com/QmoCrypto/status/2137627794448236767 | @QmoCrypto | 2026-12-28 | Lists three December rejections: $51.1k on the 9th, $50.7k on the 25th, $50.2k on the 27th. Calls $50k a ceiling. | 43 / 4 / 9 | The $50k fade is a shared chart story. | None visible | wording |
| https://x.com/CryptoJelleNL/status/2133136300329120168 | @CryptoJelleNL | 2026-12-16 | A small fakeout preceded a 50% drop and fooled most of crypto Twitter, including the author. | 1,094 / 37 / 86 | High-engagement admission that the crowd chased a false break. | None visible | wording |

### Bitcoin and altcoin correlation

| Link | Author | Date | Paraphrase | Engagement | Meaning | Incentive | Saw |
|---|---|---|---|---|---|---|---|
| https://x.com/Alphractal/status/2123564628303135026 | @Alphractal | 2026-11-19 | Over the past year, sectors fell harder than BTC. Heatmap still shows most major alts strongly correlated with Bitcoin. | 33 / 0 / 8 | Correlation stayed high even as alts lost more. | Sells charts | wording |
| https://x.com/JA_Maartun/status/2108225414959366422 | @JA_Maartun | 2026-10-08 | 14-day average alt–BTC correlation turned negative, lowest since 30 Jul 2025. | 32 / 1 / 0 | A short window of decoupling was claimed in October. | None visible | wording |
| https://x.com/bitcoin_andre/status/2136414535842226185 | @bitcoin_andre | 2026-12-25 | Asks how many alts have decoupled from BTC. Answer: not many. | 0 / 0 / 0 | Late-December scepticism of the decoupling story. | None visible | wording |

### Losses, liquidations, and process

| Link | Author | Date | Paraphrase | Engagement | Meaning | Incentive | Saw |
|---|---|---|---|---|---|---|---|
| https://x.com/Pratoshigeek/status/2136130060113326248 | @Pratoshigeek | 2026-12-24 | SOL long, about $3,500 margin at 10x. Price fell about 20%. Cross margin ate the rest of the balance; loss about $7,000. | 1 / 0 / 0 | Cross margin turned a planned loss into an account loss. | None visible | wording |
| https://x.com/RubberGetsLiqd/status/2129019286224322588 | @RubberGetsLiqd | 2026-12-05 | Put the whole account on Hyperliquid, longed BTC at 5x with the entire portfolio, got liquidated. | 599 / 10 / 35 | All-in leverage, not a subtle signal error. | None visible | wording |
| https://x.com/CaioCVTS/status/2137894339418193981 | @CaioCVTS | 2026-12-29 | Hyperliquid SOL liquidation cost $1,080 more than the loss already was; later got $376 back. | 26 / 2 / 8 | Forced exit can cost more than the mark-to-market loss. | None visible | wording |
| https://x.com/CyberSpartanX/status/2136793731554578710 | @CyberSpartanX | 2026-12-26 | 111 trades: 5 made the money; the other 106 summed to a loss. Winners 2.3x losers. Cuts losers in under 3 hours. | 1 / 0 / 2 | A losing hit rate can still work if losers are cut. Self-report. | None visible | wording |
| https://x.com/TraderTeaH2T/status/2137499048235933992 | @TraderTeaH2T | 2026-12-28 | Turned about $100 into $3,000 on ETH, felt invincible, averaged down, sold spot and stocks, used credit, and lost it. | 6 / 1 / 2 | The failure was size, ego, and adding to losers. | None visible | wording |
| https://x.com/TradersConf/status/2130377342304293043 | @TradersConf | 2026-12-08 | Anonymous confession: made and lost money several times; leverage and no stop after a winning run. Says buying and holding BTC would have been better. | 337 / 15 / 18 | Repeated blow-ups blamed on risk, not entries. | Confession account | wording |

### Bots, fees, and small accounts

| Link | Author | Date | Paraphrase | Engagement | Meaning | Incentive | Saw |
|---|---|---|---|---|---|---|---|
| https://x.com/Dr_Picoin/status/2136461648588103734 | @Dr_Picoin | 2026-12-25 | Real $25 bot, BTC and SOL, 7 hours, 30 trades: +$0.057 before fees, −$0.244 fees, ended −0.7%. | 93 / 10 / 10 | On a tiny account, fees can be several times a small gross gain. | None visible | wording |
| https://x.com/SxQuantHQ/status/2136940961708040609 | @SxQuantHQ | 2026-12-26 | Contrasts a viral “$50 to $50,748 overnight” claim with a live $1,000 paper-style desk then at $811.30, −18.87%. | 16 / 0 / 17 | The honest small-account log is the losing one. | None visible | wording |
| https://x.com/Lynketh2/status/2123239069304205540 | @Lynketh2 | 2026-11-19 | A BTC range rule broke even before fees, then finished red after 259 trades once fees and funding were counted. | 339 / 10 / 314 | Trade frequency turned a flat rule into a loser. | Links Fensory | wording |
| https://x.com/VelvetSoul/status/2137475644502028403 | @VelvetSoul | 2026-12-28 | Old bot won 63% of about 540 real trades and still lost $38, because the average price paid needed 62% just to stand still, before fees. | 3 / 1 / 1 | Win rate without payoff and costs is not an edge. Venue is Polymarket, not Binance perps. | None visible | wording |

### Regime, liquidations, and market making

| Link | Author | Date | Paraphrase | Engagement | Meaning | Incentive | Saw |
|---|---|---|---|---|---|---|---|
| https://x.com/CT_Richt3r/status/2137965669530337429 | @CT_Richt3r | 2026-12-29 | ETF inflows are back, but Glassnode’s Hyperliquid whales stayed net short BTC for a month. Expects range chop into January. | 0 / 0 / 0 | Spot buying and perp positioning disagree. | None visible | wording |
| https://x.com/glassnode/status/2137945786579108274 | @glassnode | 2026-12-29 | Bitcoin is holding near the top of its post-crash range; US spot buyers are absorbing the pullback. | 75 / 2 / 22 | A research account describes a range, not a new trend. | Research firm | wording |
| https://x.com/Xaviancrypto/status/2134798781455450602 | @Xaviancrypto | 2026-12-20 | BTC down 63% from a $126k high, near $45k, which the author thinks may be the cycle bottom zone. | 823 / 98 / 45 | Bottom-calling is popular and early. | None visible | wording |
| https://x.com/zeno_arb/status/2137930850360836165 | @zeno_arb | 2026-12-29 | A hired listing market maker quotes off the lead venue, skews for inventory, and widens in the first minutes. It narrows small-order spreads. It does not cap swings. | 0 / 0 / 0 | “Market makers hunt stops” is a weaker story than inventory and toxic flow. | None visible | wording |
| https://x.com/SpicySob/status/2137562114713591920 | @SpicySob | 2026-12-28 | Live scan, 27 Dec 2026, 11 perp venues: a 74.6% funding spread on MINA lost most of its appeal after book-walking slippage and entry basis. | 4 / 0 / 2 | Depth, not the fee schedule, is the hidden cost. | None visible | wording |

## What the crowd believes, and how hard the posts disagree

**What I think, from this sample.** Three beliefs are loud.

First, 2026 is a bad, choppy year. Range and bear posts outnumber clean bull posts. Glassnode calls the tape a post-crash range. Chart accounts keep listing failed $50,000 breaks. Bottom calls and “bear until 2027” posts both have large engagement, so the crowd agrees the year hurt and disagrees on whether the low is in.

Second, leverage is the retail killer. Liquidation roundups and first-person wipeouts are common. The practical advice that repeats is lower size, isolated risk, and no revenge trade.

Third, among people who talk about systems, the default line is that costs kill edges. Fees, funding, and slippage come up more often than a new indicator.

The disagreement is sharp, and it is not a polite split.

- Trend following: @samuel_plesnik and @DumbBullCapital claim strong 2026 results. @AFx_Crypto, @salamonab, and @TheQuantTape show simple trend or momentum rules failing after costs. @FrambleAI says the rule works only outside chop.
- Funding: @Bakioption, in February, called carry structural. Late-December posts from @LeeDG_GF and @tdmarketmaker say major carry is compressed or below cash. @0xNoxxx and @testtheclaim say fading extreme funding did not work in their tests. Scanner accounts still post extreme alt funding as a squeeze setup.
- Correlation: October posts claimed a rare alt–BTC break. November and December posts say majors still follow Bitcoin, while alts fall harder.
- Small accounts: viral posts claim $50 or $100 became thousands overnight. Live logs from @Dr_Picoin and @SxQuantHQ show fees and live trading going the other way.

Chart-call engagement is larger than research-thread engagement. That measures attention, not truth.

## Testable claims

Each claim is the poster’s. Evidence means what the post itself offered. I did not recompute any of these.

| Hypothesis | How to test | Poster evidence |
|---|---|---|
| On Binance BTCUSDT, realised 30-day funding is well below the 0.01% default. | Replay public funding history for a fixed window; compare with 0.01% × settlements × notional. | @fundingviewapp posted one 30-day replay, Nov–Dec 2026. Costs of trading were not the point. |
| Fading extreme negative funding does not raise the chance BTC or alts are higher 7 days later. | Define the funding threshold in advance. Compare forward returns with ordinary days. Include fees. | @0xNoxxx: 684 cases, 655 Binance perps. @testtheclaim: 5,196 holdout trades, profit factor 0.84. |
| A 5-minute top-of-book imbalance on Binance perps predicts less than the spread. | Rebuild the signal on public book data. Trade only if predicted move exceeds spread plus fees. | @szemyd: 0.77 bp predicted versus 0.92 bp spread; skip one bar and the t-stat collapses. Paper linked, not opened here. |
| Daily trend entries do not beat randomly shifted entries with the same holding times. | Freeze the rule. Circular-shift the entry dates. Correct for the number of rules tried. | @Hethemaniaco: p = 0.088, Holm-adjusted p = 0.44. |
| Cross-sectional momentum on liquid Binance perps has no edge after costs and funding, 2021–2026. | Rank a fixed universe, rebalance on a fixed day, charge taker or maker fees and funding, include delistings. | @TheQuantTape cited Sharpe −0.01. @Hethemaniaco showed weekday choice flipped +92% to −72%. |
| A high trade count turns a break-even BTC range rule negative after fees and funding. | Run the same rule with and without costs; report trade count and fee total next to PnL. | @Lynketh2 and @FensoryApp: 259 trades, 26 months, red after costs. |
| BTC futures basis in late 2026 is below the 3-month Treasury bill. | Compare dated futures basis with the bill yield on the same day, after fees and margin. | @tdmarketmaker snapshot only. |
| Majors remain highly correlated with BTC even when alts underperform. | Rolling correlation of a fixed major basket versus BTC, plus relative returns. | @Alphractal heatmap and sector returns. Window not fully specified in the post. |
| Cross margin at 10x can lose more than the posted margin. | This is exchange mechanics. Check the venue’s margin rules. A backtest is the wrong tool. | @Pratoshigeek’s own loss story. |

What would prove this reading wrong: a random sample of X posts, not search-ranked ones, showing that most active traders currently believe funding carry and simple breakouts are working after costs. Or the linked posts, once opened, saying something different from the search wording.

## What people who show losses say went wrong

The loss posts are first-person claims. None came with an exchange statement.

- **Too much leverage, and the whole account behind it.** @RubberGetsLiqd longed BTC at 5x with the entire portfolio. @Pratoshigeek used cross margin, so a SOL loss did not stop at the posted margin. @0xcut_ said a 1000x long liquidated a spot bottom call. @TradersConf repeats the same arc: a winning streak, then leverage, then no stop.
- **Adding to a loser.** @TraderTeaH2T sold spot and stocks and used credit to defend a trade.
- **Forced-exit cost.** @CaioCVTS says the liquidation itself cost more than the loss that was already coming.
- **Costs, on the small honest logs.** @Dr_Picoin was slightly green before fees and red after. @Lynketh2’s range rule died from trade count.
- **Process, not a missing setup.** @CyberSpartanX says most trades did nothing and a few winners paid for the rest. @TradersConf says risk management failed, and holding BTC would have been better.

Some viral loss stories look staged. @0xSoDank posted the same “lost everything” text as @RubberGetsLiqd about 21 minutes later. @Isakwagmi’s $700,000 family-money story drew a reply calling it clickbait. I would not treat those as independent evidence.

## Red flags

- **Profit screenshots and overnight multiples.** @0xAIlabs claimed $67 became $3,184 by morning. @0xNevsky claimed $50 became $2,958. @KriptonunUzmani claimed $1,000 became $1,000,000, with thousands of reposts. @FavourSabs claimed $100 to $1,700, with more reposts than likes. A screenshot is not a ledger.
- **Product posts dressed as research.** @fundingviewapp, @FensoryApp, @Alphractal, @DarkLordYields, @EclipticaOS, and @tdmarketmaker all have a product, venue, or firm behind the post. The market-maker thread says so itself.
- **Copied or coordinated retells.** The Fensory BTC range-rule result was repeated by @Lynketh2, @Trathoa, @Milonsa87650356, and @0xred_9. @SleazyMinks posted nearly the same “bear compass” twice. @0xSoDank copied a liquidation post.
- **Huge backtests with no costs shown in the post.** @DumbBullCapital’s +33,509% versus buy-and-hold is the clearest case.
- **Giveaway loss stories.** @rhett_yousha’s “liquidated 6–7 times” reply sat under a giveaway asking for loss stories.
- **Signal and course funnels.** @misterscalps pushed a YouTube plan. @Seedtoharvest26 asked readers to reply RULES for a checklist and linked a Discord. @Jamie1Coutts sells a member trend portfolio.

## Contrarian reading: which ideas look crowded

**What I think.** The crowded ideas are the ones repeated as common knowledge.

- **Fade the $50,000 breakout.** Many accounts are watching the same ceiling. If everyone waits for the same rejection, the next hold above $50,000 can squeeze that crowd. The opposite trade is also crowded: buying every dip because “extreme fear.”
- **Funding as a directional tell.** Scanner posts still treat extreme funding as a squeeze setup. The tests that bothered to count cases say funding is positioning, not a forecast.
- **Cash-and-carry as free yield.** Older posts still sell it. Late posts say the spread no longer pays. A crowded carry trade is exactly when the yield compresses.
- **“Market makers hunt my stop.”** Discretionary posts use this after every wick. The market-maker posts talk about inventory, toxic flow, and depth.
- **Alt decoupling and the next alt season.** It is a hope trade after a year when alts fell more than BTC. Correlation posts mostly say the basket still moves with Bitcoin.
- **AI bots that turn $50 into a fortune.** That story is everywhere and almost never shows fees, fills, or a losing week.

For the account in the brief, the crowded retail habits are the expensive ones: frequent trades, taker entries, and leverage that can empty a $50 book. The less crowded posts are the boring ones: count costs, freeze the rule, and distrust a Sharpe picked after the search.

## Five posts worth a human’s time

1. https://x.com/Hethemaniaco/status/2136723416803856601 — A +424% backtest is walked through null tests, cost stress, and paper trading, and the author reports that none of the studies cleared. Closest public analogue to “correct for the configurations you tried.”
2. https://x.com/szemyd/status/2132792159350702278 — Six years of Binance perps, 195 signals, and a result a small account can use: a statistically loud 5-minute signal can still be smaller than the spread.
3. https://x.com/testtheclaim/status/2132650333645984086 — A direct holdout of the popular funding-fade rule, with trade count, profit factor, and a losing dollar result.
4. https://x.com/Dr_Picoin/status/2136461648588103734 — A real $25 bot log. Gross profit, fee bill, and final balance are all in the post. That is the right scale for this account.
5. https://x.com/tdmarketmaker/status/2137896435870048553 — A desk that says it quotes these books, comparing 2026 basis with a Treasury bill. Incentive is visible, and the claim is easy to check on public futures and bill yields.

## How unrepresentative this sample is

This is not a survey of traders. X search returns posts the tool can find and chooses to summarise. I asked for wording, and later searches often gave it, but I never saw the live page, the full reply tree, or deleted posts.

The sample over-weights English posts, late-December 2026, Bitcoin chart accounts, and whatever the ranking favours. It under-weights people who trade and never post, non-English desks, and quiet losing accounts. Engagement is not a vote. A copied loss story can outrun a careful test.

Most posts are opinion. A few report a test, and those tests were not reproduced here. Costs were included in some posts and missing in others. I marked incentives only where the post or the account made them visible.

Sentiment on X is weak evidence. It can tell you which stories are crowded. It cannot tell you which rule has an edge after Binance fees, funding, and the spread.
