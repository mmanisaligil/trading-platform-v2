# Forced-buyer trades: research note

No forced-buyer idea here is worth a counted test.  
Mid-month 10-year auctions sit outside the last three trading days, but later yield pressure is about 1 basis point and is not significant.  
A month-end stock-bond rule can be built from the S&P 500 and the 10-year yield, yet the published trade uses futures, mixes two signals, and falls on the same days as the Treasury trade already tested.  
Month-end buying in corporate bonds and in other countries is the same calendar bet, and the free foreign yields checked here are monthly.  
Expected gains after our costs sit far below the gain needed for an even chance to pass 5% in the first period and 0.16% on both periods together.

## How the bar is read

A counted test must beat zero at 5% in the first period and at 0.16% on both periods together. It must also beat a simpler rule, such as the average return on ordinary days. The tests below are treated as one-sided. An even chance means 50% power. The needed true mean is then about 1.645 times the standard error in the first period, and about 2.95 times the standard error on both periods together. These power figures are calculated here. They are not taken from a paper.

Costs used here are the platform costs: 2 basis points for a round trip in IEF, TLT, or SPY. A gain must also clear the average-day hurdle. The month-end Treasury trade already showed that this second hurdle can bind even when the gain is positive.

Nothing from 2025 or 2026 is used as a price, a yield, or a hint. Papers dated in those years are used only where the measured sample ends by 2024.

## Eight ideas

| Idea | Who must trade | Published size and years | Costs in the source | After publication | Free data | Expected gain, 2016–2024, after our costs | Bets a year | Link to the month-end Treasury trade |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Mid-month 10-year auction | Dealers must absorb the new note | Lou, Yan, and Zhang: 10-year 5-day yield rise 1.57 bp, fall 2.00 bp; 4-day return gap 31.61 bp. January 1980–June 2008 | Return gaps are before trading costs | NY Fed, through July 2024: 10-year 10-day yield pressure 1.174 bp in 2015–2024, not significant | FRED 10-year yield; Treasury auction dates | About 0 to 3 bp per auction. This is my estimate | 12 since 2009; fewer before | Low for a mid-month window |
| Month-end 60/40 rebalance | Funds with fixed weights sell what rose | Harvey, Mazzoleni, and Melone: one-sd calendar signal, equity about −17 bp and bonds about +2 bp the next day. 10 September 1997–17 March 2023 | Combined futures strategy: net Sharpe close to 1 under their cost assumptions | Sample already includes 2016–March 2023 | S&P 500 on disk; 10-year yield | No calendar-only after-cost size found | 12 | High: same last days, same bond leg when stocks have risen |
| Corporate index month-end | Index funds sell bonds that leave the index | Dick-Nielsen and Rossi: volume 4 to 5 times normal. July 2002–November 2013 | Dealer returns include the bid-ask spread | No later fund-level measure found | LQD starts July 2002; disk funds from 2016 | No retail size found | 12 | High: same month-end date |
| Foreign government month-end | Index funds buy duration when indices reset | No pre-2016 daily return size found | — | Later notes exist; their post-2024 figures are unused | OECD yields on FRED are monthly | No size found | 12 | High if global yields move together. Not measured here |
| Month-end FX hedge | Hedged equity funds reset hedges at the London 4 pm fix | Melvin and Prins: conference draft, 28 April 2004–31 December 2012. Secondary summaries: about 14 bp of currency move per 10% equity gap; about 72% reverses by noon next day | Not a retail cost study | No later free hourly measure found | FRED daily FX is a New York noon rate, from 1999 | The published hour cannot be seen in that daily file | 12 | Same day. Correlation not measured |
| Russell reconstitution | Index funds trade the June rank change | Greenwood and Sammon: Russell 2000 additions about 2.2% in the 1990s and almost 6% in the 2000s, then a decline. Membership 1990–2020 | Addition returns are before our 10 bp stock cost | The same paper reports the later decline | Disk stocks from 2016 | No 2016–2024 size taken here | 1 | Low: one June event |
| Commodity index roll | Index funds sell the nearby future and buy the next | Dubois and Maréchal: nearby abnormal move 115 bp before 2004; about −60 bp in 2004–2010 | Front-running did not beat their transaction costs | The after-cost failure is already in that sample, which ends in 2010 | Needs futures prices | No gain after costs in the published test | 12 | Low to modest. Not measured here |
| Quarter-end bill buying | Money funds buy bills when banks pull funding | Sun and Tian, abstract only: bill yields fall 3 to 9 bp. Sample 2012–2024 | Abstract does not give a retail cost | Too new, and only the abstract was seen | FRED 3-month bill yield | A 6 bp yield move on a 3-month bill is about 1.5 bp of price. My conversion | 4 | Four dates a year overlap month-end |

Two further forced flows were set aside. Treasury Inflation-Protected Securities show an auction cycle in Amin and Tédongap, but the pages used here did not give a clean sample span or a cheap retail series with decades before 2016. Leveraged funds must rebalance near the close, but that trade needs minute data, the disk minute file starts in 2016, and later papers say the price effect faded. The S&P 500 turn of the month is already a failed test: Etula, Rinne, Suominen, and Vaittinen measured higher average daily returns from the third-last day through the third day of the next month, July 1995–December 2013, and the platform found nothing beyond average days since 2016.

## The three judgments

### Treasury auctions

Lou, Yan, and Zhang measured an inverted-V pattern. From January 1980 to June 2008, the on-the-run 2-year yield rose 2.53 bp in the five days before 2-year auctions and fell 2.32 bp in the five days after. The 10-year yield rose 1.57 bp and fell 2.00 bp. In their Table III, the 10-year return in the four days after the auction beat the four days before by 31.61 bp, with 132 auctions. That gap is a difference of two windows. It is not the profit from simply holding the note after the auction.

Their tradable hedge shorts the on-the-run 2-year note and holds a duration-matched mix of bills and 10-year notes, then reverses after the auction. Before costs, the 10-day version earned 8.62 bp a month in 1980–2008. After repo costs and bid-ask spreads, in 1998–2008, windows of six days or less lost money. The 10-day version earned 4.66 bp a month. A retail account with no futures, and no short Treasury book, cannot run that hedge. A long-only hold in IEF is a different trade.

A rule that avoids the last three trading days does exist on the calendar. TreasuryDirect’s current pattern puts 10-year and 30-year auctions in the second week, with settlement on the 15th. The 2-year, 5-year, and 7-year notes are auctioned late in the month and settle on the last calendar day. The 20-year bond is auctioned on the next-to-last Wednesday and settles at month-end. Those late auctions overlap the month-end Treasury trade. The mid-month 10-year auction does not.

History matches that split in the dates checked. Secondary compilations of the Treasury auction file list four 10-year auctions in 1990: 7 February, 9 May, 8 August, and 7 November. Lou, Yan, and Zhang say 10-year notes were issued quarterly in their sample, and they count 132 such auctions through June 2008. Treasury’s November 2008 refunding statement added a second reopening, which made 10-year issuance monthly from the December 2008 reopening. The raw auction file was not downloaded in this job, so the full list of dates was not rebuilt here.

The later measurement is the one that matters. Fleming, Liu, and Nguyen, New York Fed Staff Report 1188, use 25 June 1991 to 31 July 2024. Their 10-day 10-year yield pressure is 2.380 bp over the full sample, 1.826 bp in 1991–2006, 4.446 bp in 2007–2014, and 1.174 bp in 2015–2024. The last figure is not significant. A duration near 8, which is my assumption, turns 1.174 bp of yield into about 9 bp of price over the whole ten-day cycle. A long-only hold after the auction captures only part of that cycle. After 2 bp of cost, the expected retail gain is about 0 to 3 bp per auction. That is my estimate, not a published trading result.

So a non-overlapping auction rule can be written. The remaining size is too small, and the later sample has already been measured.

### Month-end stock-bond rebalancing

Harvey, Mazzoleni, and Melone simulate a 60/40 portfolio of the S&P 500 and the 10-year Treasury. The calendar signal is the equity weight minus 60%, after the weight has drifted with past returns. That signal uses only those two series. A one-standard-deviation rise in the calendar signal is followed by an equity return about 17 bp lower and a bond return about 2 bp higher the next day. The link is concentrated in the last days of the month. The sample is 10 September 1997 to 17 March 2023, and the returns are futures returns.

The rule that can be computed from the S&P 500 and the 10-year yield alone is this calendar signal, used only in the last days of the month. The paper’s trading result is not that rule. It averages the calendar signal with a threshold signal that can trade on any day. The revised draft reports 10.20% a year, volatility 9.17%, and a Sharpe ratio of 1.11, before the cost step. The authors say the Sharpe ratio stays close to 1 after the costs in Harvey and co-authors’ 2018 paper. Those costs are 1 bp for equities and 0.5 bp for bonds per unit traded. No calendar-only return, before or after costs, was found in the pages used here.

The clock also blocks a same-day close. The H.15 yield is posted at 4:15 pm on the next business day. The Treasury par curve is usually posted by 6:00 pm on the same day, after the cash close. A close trade can use the prior day’s yield. It cannot use that day’s official yield without look-ahead.

The size after our costs is therefore unknown. The published sample already runs through March 2023, so locking their windows or their signal weights would use results after 2015. The trade sits in the last days of the month. When stocks have risen, the bond leg buys the same bonds as the month-end Treasury trade. It is a close cousin of a trade that already failed the average-day test.

### The same month-end bond buying elsewhere

Hartley and Schwarz measured the US case. From 1990 through 2018, a 10-year zero held for the last three trading days earned 0.25% a month in excess of repo, with a standard error of 0.05. Other days earned 0.07%, and that figure was not significant in the same way. Their cost is repo financing, not the platform’s 2 bp. This is the trade the platform already tested.

Corporate bonds have the same month-end reset. Dick-Nielsen and Rossi study bonds leaving the investment-grade index from July 2002 to November 2013. Volume on the exit date is 4 to 5 times the surrounding days. The gain they measure is a dealer’s return for providing immediacy, on the bonds that leave. It is not a return on a corporate bond fund. LQD began on 22 July 2002, so the years before 2016 are fewer than 15. The disk fund file starts in 2016. There is no free fund history long enough to establish a small effect before the second period.

Other countries use the same kind of month-end index reset. Bloomberg’s index methodology resets membership on the last business day of the month, and duration usually lengthens. No published daily return size from before 2016 was found for those markets. The free German 10-year yield on FRED, series IRLTLT01DEM156N, is monthly. A monthly yield cannot measure a three-day window. Daily foreign government yields that are free, long, and stamped with a publication time were not verified.

A foreign or corporate month-end hold would add a second reading of the same calendar. It would not add an independent forced buyer on a different clock. If the US trade is real, these markets should move with it. If the US trade only ties average days, a second copy of the same days is a poor use of a counted test.

## Why no rule is locked

The brief asks for one or two exact rules only if an idea is worth a counted test. None is.

The auction rule is the closest, because its clock can avoid the last three days and its buyer is forced by the auction calendar. It fails on size. The 2015–2024 yield pressure is small and insignificant, the retail instrument cannot copy the published hedge, and the power bar below is several times the expected gain.

The stock-bond rule fails for a different set of reasons. The only after-cost result found is for a mixed futures strategy. The sample used to present that strategy includes years after 2015. The bond leg overlaps the month-end trade already tested. A calendar-only gain after our costs was not found.

The other ideas fail on data, on the number of bets, on costs, or because they repeat the month-end date. Locking any of them would spend one of the remaining tests on a gain that the published record already places below the bar.

## Power

Volatility is inferred from published standard errors. That step assumes the standard error equals the standard deviation divided by the square root of the number of bets. Lou, Yan, and Zhang use Newey-West standard errors, so the auction volatility below is only a rough reading.

For the month-end 10-year hold, Hartley and Schwarz report a standard error of 5 bp on 0.25% a month, from 1990 through 2018. That is 348 months. The implied standard deviation of one three-day hold is about 93 bp. This is a reference for a short Treasury hold. It is not the platform’s own IEF series.

| Trade | Volatility of one bet | Bets | Needed true gain, first period, 5% | Needed true gain, both periods, 0.16% | Expected gain after our costs |
| --- | --- | --- | --- | --- | --- |
| Month-end 10-year, reference only | About 93 bp | First period 1976–2015: 480 months. Both periods through 2024: 588 months | About 7 bp | About 11 bp | The platform already measured +13 bp, then +14.5 bp on both periods, and the trade only tied average days |
| Mid-month 10-year auction, long IEF after the auction | About 108 bp. This scales the 93 bp three-day figure by the square root of 4/3 | First period through 2015: about 220 auctions. Both periods through 2024: about 328 | About 12 bp | About 18 bp | About 0 to 3 bp per auction |
| Calendar 60/40 rule | Not available for a calendar-only rule | 12 a year | Cannot be computed without a calendar-only volatility | Same | No after-cost calendar-only gain found |

The auction count is mine. It starts from the 132 ten-year auctions in Lou, Yan, and Zhang through June 2008, then treats issuance as monthly from December 2008 through 2015, and monthly through 2024. A four-day hold is used only as a volatility scale. The exact window is not locked, because the rule is not proposed.

The month-end reference shows the harder hurdle. With a 93 bp standard deviation, a gain near 11 bp can have an even chance to beat zero at 0.16% on both periods. The platform’s month-end trade earned about 14.5 bp and still only tied average days. An auction gain of a few basis points fails both the zero bar and the average-day bar.

For Russell reconstitution, one bet a year leaves about 40 bets in forty years. A published volatility for a tradable basket was not in the pages used here, so no false precise bar is given. The needed gain would be a large share of one year’s volatility, and the later published record says the addition effect shrank.

## Years outside every published sample

For the mid-month auction, Lou, Yan, and Zhang stop in June 2008. Fleming, Liu, and Nguyen remeasure the same cycle through July 2024. Through 2024, almost no auction year sits outside every published sample. The months after July 2024 are too few, and 2025 is sealed.

For month-end Treasuries, Hartley and Schwarz stop at the end of 2018. The platform has already tested the trade through 2024. There is no unused stretch long enough for a new counted test.

For the 60/40 calendar rule, Harvey, Mazzoleni, and Melone stop on 17 March 2023. The unused span through 2024 is under two years. Their own sample also covers 2016 through March 2023, so the second period is not clean.

For the other ideas, the published samples end in 2010, 2012, 2013, 2020, or 2024. The unused years are either short, sealed, or missing the free daily data the test would need.

## Data checks

The platform’s disk files already cover the US series a counted test would need: daily yields, the S&P 500, and funds from 2016. Extra sources were checked only where an idea needed them.

The FRED file `fredgraph.csv?id=DGS10` returned a daily 10-year yield starting on 2 January 1962, with no key. The same form returned the euro rate `DEXUSEU` from 4 January 1999. That rate is the New York noon buying rate. It cannot see the hour before the London 4 pm fix. The German OECD yield file is monthly.

Treasury’s yield-curve page says the par curve is usually available by 6:00 pm Eastern Time. The H.15 release is posted at 4:15 pm and carries the prior business day. A same-day close rule cannot treat either official yield as known at the cash close.

Secondary pages say the Treasury auction file answers with no key and reaches back to 1979. The 1990 dates above come from those compilations. The raw file was not downloaded here. Secondary pages also say Cboe’s S&P 500 history file answers from 1975 with no login. That file was not retrieved here. The S&P 500 on disk, from 1927, is the series a test would use.

## Conclusion

There is no idea worth a counted test. The one auction rule that avoids the last three days has a later measured size near zero after costs, and that size sits far below the power bar. The stock-bond rule lacks a calendar-only after-cost measurement, uses post-2015 years in the published sample, and repeats the month-end bond trade. Corporate bonds, foreign bonds, the currency hedge, the Russell rank date, the commodity roll, and quarter-end bills each fail on data, costs, frequency, or independence. A full answer is to leave the next counted test unused.
