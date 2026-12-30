# T28 review

## Must change before the lock

1. Identify each stock by a permanent security id, use unadjusted prices, and measure the gap from that same security’s prior regular-session official close on the same share basis; drop the day if the id, ticker, or share basis changes between those two prices.
2. Define “open” as the primary listing market’s official opening print, require that print and a live unhalted market at 09:35, and take the 09:35 last, the entry, the stop, and the exit only from last-sale-eligible regular-way prints while the stock is open.
3. State that the 0.33% commission is charged on entry and again on exit, apply the same clock and the same cost method to the IWM short, and keep the pass conditional on borrow with the day-level result recomputed after removing the most profitable third of trades.

## Five ways a pass can be false

1. **Manufactured gaps.** A reverse split, a reused ticker, a split-adjusted history, or a prior close taken from after-hours trading can print a 30% to 2,000% “gap” that never traded. The reverse-split-that-day line misses a split dated one session off, and a 1-for-10 split is only +900%, inside the cap. **Check:** rebuild every gap from the official prior close of the same permanent id on the same share basis, and list every selected day whose raw prior close and official close differ by more than a few percent.

2. **Fills nobody could sell.** “First price from 09:36” can be an odd lot, a late print, an average-price print, or a cash sale. Odd lots do not update the consolidated last, yet they appear on the tape, and they are a large share of trades. A halt reopen inside the five-minute window can also print far from the 09:35 last. **Check:** for every fill, record sale condition, size, halt state, and the national best bid and offer at that timestamp; drop any fill that was not a last-sale-eligible print in an open market, and recompute the marks.

3. **Choice with information that was not live at 09:35.** A last price while the stock is halted or still waiting on a delayed open is stale. Volume that includes trades reported after 09:35, or a security type taken from today’s master file, selects names the rule could not have named. A first-day listing has no prior close; a vendor that substitutes the offer price creates a fake gap, and those shares are rarely borrowable that morning. **Check:** freeze the 09:35 file with exchange timestamps only, require an official open already printed, and confirm each name was common stock on that date.

4. **Costs taken from the wrong names.** Half the median quoted spread from a sample of 90 can sit below the names this rule actually trades. Locked or crossed quotes pull a median spread toward zero. A flat $0.05 locate is 2.5% of a $2 stock and 0.25% of a $20 stock, while hot gap names often cost several percent of price to locate. **Check:** compute the locked spread cost on every traded name, discard locked and crossed quotes, and rerun the marks with the locate at 1% and at 5% of the entry price.

5. **Survivorship and a soft short-sale filter.** A history built from names that still trade drops later delistings. If those missing names were the squeezes, the paper short looks better than the tape. The rule also drops only yesterday’s short-sale restriction. That restriction lasts the rest of the trigger day and the next day, and once it is on, a short cannot print at or below the national best bid. The “not already 10% below yesterday’s close” line covers a restriction that has already tripped by 09:35; it does not cover a trip between 09:35 and the fill. **Check:** count selected names that later delist or halt for the rest of the day, and flag every fill where the restriction was in force and the fill price was at or below the bid.

Offerings priced the evening before usually pull the next open down toward the deal price, so the +30% gate already excludes most of them. Still match overnight pricing releases to the selected list: any name that gapped up after a priced deal is a different trade, and often an unborrowable one.

## Three ways a real effect would be missed

1. The outside fade is measured from the open to the close. This rule waits until 09:36 and leaves at the first print from 15:55. If much of the fade lands in the first six minutes or in the closing auction, the traded slice can fall through the cost stack even when the open-to-close fade is real.

2. The stop sits at twice the entry price, and a halt reopen above that price fills at the reopen. Gap names halt often. A spike through the stop that later fades becomes a full loss, and one such day weighs as much as a quiet day. Day scatter of about 21% already shows how hard those days hit the average.

3. The later marks are tight: 5% ÷ 8 on 2022 to 2024, and 5% ÷ 32 on the combined sample. With about 21% scatter on a day, a true after-cost edge near the low end of the 1.5% to 2.5% guess can fail those marks even if the first period clears 5%. Dropping every name that does not print within five minutes also removes halted names that later fade.

## Cost and access

The spread-plus-slip stack is plausible if fills are last sales near the midpoint: half a 0.6% spread twice, plus 0.2% slip each way, is about 1%. The 0.33% commission is high for a low-cost broker and ordinary for a small direct-access account, so the lock must say whether it is once or twice. The $0.05 locate is the weak number. On ordinary hard-to-borrow days, locate fees of a few cents a share are common; on the crowded gap names this rule selects, the fee is often a percent of price, and sometimes the shares are simply not offered. IWM is easy to borrow, so an uncosted IWM short is a soft hurdle.

A small account outside the US can open a margin account and short US stocks, but the broker must locate shares before the order. My judgement is that such an account could place on the order of one quarter to two fifths of these trades, and fewer of the largest gaps. The names that cannot be borrowed are likely the best ones: thin float, heavy demand to short, and the same crowding that produces the fade. Bound the damage by recomputing the locked day-level marks on the remaining trades after deleting the most profitable third, and again after charging a 5% locate on every trade. If either rerun fails zero after costs, a paper pass is not a tradable pass.

## Chance it passes all marks

About 30%. The guessed after-cost edge sits close to the noise in a 21% daily scatter, and the combined mark is strict. Loose prices, a thin spread sample, or a flat locate fee could still push the paper result over the line, which is why those points have to be locked first.
