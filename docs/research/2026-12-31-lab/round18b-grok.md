I'll search the literature and current broker rules using only web and X search, then report the day-part evidence, costs, and practical limits.The paper’s sample and open-price method are in hand. Next I’ll pull the day-part return numbers, later replications, cost studies, and 2024–2026 broker rules.The day part is real in the 1993–2013 paper, smaller once the open is a midpoint rather than a half-hour average, and smaller again in the one 2022–2026 replication I could check. On your capital convention it sits near 3 bp a day, not well above it.

## 1. Size of the day part

Lou, Polk and Skouras, *Journal of Financial Economics* 134(1), 192–213, online 25 April 2019, journal October 2019. US CRSP, 1993–2013. Open = TAQ VWAP, 9:30–10:00, not the auction print. Drop price under $5 and the bottom NYSE size quintile. Value-weight deciles on last month’s overnight return, long winners, short losers. [Paper](https://personal.lse.ac.uk/polk/research/TugOfWar.pdf), [RePEc](https://ideas.repec.org/a/eee/jfinec/v134y2019i1p192-213.html).

Next-month intraday return of that hedge: **−3.24% a month, t = −9.34**. Three-factor alpha **−3.02%, t = −9.74**. Your trade is the reverse, so the published day part is about **+3.24% a month** on $1 long and $1 short. With half the money on each side, that is about **1.62% a month, roughly 7–8 bp a day**.

Same open replaced by the bid-ask midpoint: intraday three-factor alpha **−1.43%, t = −7.05**. Half-and-half, about **3.4 bp a day**.

Equal weights, and large versus small, for this sort: **not in the tables I could read**. The $5 and size screens are the only filters confirmed. Momentum size splits in the appendix are a different strategy.

Nine other markets, 1996–2013, large caps, value weights: next-month intraday winner-minus-loser from **−1.56%** (Canada) to **−4.85%** (France). Country equal-weight average **−2.27%, t = −13.56**; market-value average **−2.20%, t = −8.72**. [Appendix](https://personal.lse.ac.uk/loud/ATugofWar_appendix.pdf).

After 2013: a pre-registered note dated 10 December 2026, corrected 24 December 2026, Polygon daily bars, price ≥ $5, dollar-volume weights, 58 months from February 2022 to November 2026. Day leg **−1.38% a month, interval −2.72 to −0.04**, against the published −3.24. Overnight leg **+1.52%, interval −0.11 to +3.14**. [Rome](https://rome.markets/research/r-overnight/). That is a shrinkage of a bit more than half. I found **no peer-reviewed US day-leg number for 2014–2021 or for 2019–2024 alone**.

China, Korea, and a 2024 G7 paper discuss related overnight/day splits. They are not the same past-month sort, and I could not verify their day-leg tables. [Gao, Han, Li and Xiong, 2020](https://doi.org/10.1016/j.irfa.2020.101654); [QREF, 28 March 2024](https://doi.org/10.1016/j.qref.2024.03.011).

## 2. Costs, auctions, open-price bias

The paper’s returns are gross. The authors say costs make the trade “much less attractive” and do not measure net profit. The open is a half-hour VWAP. They say results hold with CRSP opens, the TAQ first trade, and the open midpoint; the midpoint cut the day alpha from −3.02% to −1.43%.

Warnings that matter here: bid-ask bounce makes a high open and a same-day fall even if the quote did not move. CRSP’s open is often the first trade, and one 2012–2021 TAQ check found CRSP opens matched the auction print only **88%** of the time. [Lachance, *Review of Financial Economics*, 6 July 2023](https://doi.org/10.1002/rfe.1180). Bogousslavsky notes that a bad first quote creates a fake overnight gain and a first-half-hour reversal. [JFE 2021](https://doi.org/10.1016/j.jfineco.2020.07.020). Berkman, Koch, Tuttle and Zhang: retail buying lifts the open, and the price gives it back during the day. [JFQA 2012](https://doi.org/10.1017/s0022109012000270).

Auction studies I found are about holding overnight, not this day-only sort. Lachance prices auctions as avoiding the spread, with costs about 2.6 bp a day in her example. Elm Wealth, 20 June 2022: 1 bp round trip on each side cuts about 5% a year, and the overnight cross-section weakened after 2014. [Elm](https://elmwealth.com/night-moves-overnight-drift/). A May 2026 Turku thesis, Russell 3000, 2011–2024, finds same-day gap reversal whose net alpha turns negative after spreads. That is a one-day gap, not last month’s overnight return. [Thesis](https://utupub.fi/handle/11111/61580).

## 3. Who is on the other side

The paper’s story: persistent clienteles. Small orders, treated as individuals, cluster near the open; large orders, treated as institutions, cluster near the close. That trade-size link is shown only for 1993–2000, because institutions later split orders. Day traders are the other side of the overnight clientele: they lean against the open and are done by the close. Akbas, Boehmer, Jiang and Koch, JFE 2022, call the same pattern noise overnight and arbitrage by day. [JFE](https://doi.org/10.1016/j.jfineco.2021.09.019).

Why it can last: the published open is hard to trade; the book turns over every day; shorts need a locate; Rule 201 can keep a short out of the open if the cross prints on the bid; auction fills are not guaranteed; overnight margin and borrow fees push some arbitrage to flatten before the close (Bogousslavsky). A day-only book avoids the overnight borrow, not the locate or the auction.

## 4. Small-account facts, 2024–2026

**Alpaca.** MOO/LOO: `opg`. Rejected after 9:28 a.m. ET until 7:00 p.m.; after 7:00 p.m. they queue for the next open. MOC/LOC: `cls`. Rejected after 3:50 p.m. until 7:00 p.m. Whole shares only; fractionals cannot use `opg` or `cls`. Retail stock commission $0; regulatory fees still apply. Shorts need a margin account and $2,000 equity. Easy-to-borrow: 5,000+ names, $0 locate and borrow from 1 October 2025. Hard-to-borrow locates are round lots of 100. [Orders](https://docs.alpaca.markets/us/docs/orders-at-alpaca), [shorts](https://docs.alpaca.markets/us/docs/margin-and-short-selling), [fee schedule revised 11 December 2026](https://files.alpaca.markets/disclosures/library/BrokFeeSched.pdf). One Alpaca page marks `opg` and `cls` with a sales asterisk, and a 2022 note limited them to Elite Smart Router. **I could not verify that a plain retail account can send these orders in 2026.**

**Interactive Brokers.** Nasdaq MOO before 9:28 a.m. ET. NYSE MOC by 3:50 p.m.; Nasdaq MOC before 3:55 p.m. Odd lots allowed. Fills are not guaranteed. Pro fixed: $0.005/share, $1 minimum. Tiered: from $0.0035, $0.35 minimum. Lite: auction orders stay free only if open, close, outside-hours and sub-$1 volume stay within 10% of monthly share volume; otherwise the lesser of $0.005/share or 1% of trade value. A book that trades only the auctions fails that test. Same-day short, closed the same session, no borrow fee unless pre-borrowed. Shorts need margin and $2,000. [Commissions](https://www.interactivebrokers.com/en/pricing/commissions-stocks.php), [same-day borrow](https://www.interactivebrokers.com/support/faq/content/short-stock-position-opened-closed-28217205).

**Pattern day trader rule.** The $25,000 minimum and the four-trades-in-five-days test applied through 3 June 2026. A daily open-to-close book is a day trade every day, so in 2024–2025 a margin account under $25,000 could not run it. FINRA replaced the rule with intraday margin effective 4 June 2026; firms may phase in until 20 October 2027. Alpaca and IBKR say they switched on 4 June 2026. IBKR also says some accounts may still be under the old rule during the transition. New floor: $2,000 for margin or shorts. Maintenance margin is monitored during the day; repeated intraday deficits can mean a 90-day restriction. [FINRA Notice 26-10, 20 April 2026](https://www.finra.org/rules-guidance/notices/26-10), [SEC approval 14 April 2026](https://www.sec.gov/rule-release/34-105226). Old day-trade buying power was 4×; IBKR still describes 25% intraday initial margin in its buying-power FAQ. House short margin at IBKR is higher, about 30% maintenance above roughly $16.67.

**Sale fees.** SEC Section 31: $0 through 3 April 2026, then **$20.60 per $1 million** of sales from 4 April 2026. [SEC, 27 February 2026](https://www.sec.gov/rules-regulations/fee-rate-advisories/2026-2). FINRA trading activity fee: $0.000195 per share sold, cap $9.79; **$0 from 1 October through 31 December 2026**; back to $0.000195 on 1 January 2027. Both legs of this book create sales: shorts at the open, longs at the close.

## 5. Why 2019–2024 could print under 3 bp a day

Strongest reason: the published day part is a half-hour VWAP result, and your return is on capital with half the money on each side. The authors’ own midpoint check already cuts the 1993–2013 day alpha to 1.43% a month, about **3.4 bp a day** after that halving. The 2022–2026 day leg, −1.38% a month on a $1/$1 hedge, is about **3.3 bp a day** half-and-half, with an interval from near zero to about 6.5 bp. A 2,000-name busy universe is closer to that liquid book than to an equal-weight small-stock book. Auction entry also skips the paper’s 9:30–10:00 average, and I found no study that recomputes this sort on official auction prints.

**Estimate for 2019–2024, gross, half the money on each side: about 2.5 bp a day, range 0.5 to 5 bp.** The point is near 3 bp. It is not a measured 2019–2024 result.

**Could not verify:** US equal-weight or large-versus-small day legs in the original paper; any peer-reviewed US day leg for 2014–2021 or 2019–2024; auction-print returns for this exact sort; whether standard Alpaca accounts can send MOO/MOC in 2026; China and Korea table magnitudes; Rome’s figures beyond the search excerpts of that page.
