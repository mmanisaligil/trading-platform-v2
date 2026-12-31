// What a trade costs, and how the simulator fills and exits it (tools/harness/simulator.js). The panel reads the
// minimum risk from here (src/ui/recon/min-risk.js).

export const COST_DEFAULTS = Object.freeze({
  takerFeePct:  0.0004,   // Binance USDT-M taker, 0.04%
  makerFeePct:  0.0002,   // Binance USDT-M maker, 0.02%
  slippagePct:  0.0002,   // 0.02%, charged only on market fills
  partialAtTp1: 0.5,      // fraction closed at TP1
  timeoutBars:  120,      // abandon a trade that has gone nowhere
  breakEvenAfterTp1: true,
  // 'market' — cross the spread on the bar after the signal. Simple,
  //            always fills, pays taker + slippage.
  // 'limit'  — rest a passive order at the geometry's entry anchor.
  //            Pays maker and no slippage, but only fills if price comes
  //            to it, and the ones that fill are selected for the
  //            pullback having deepened. Both effects are reported.
  entryMode: 'market',
  entryWaitBars: 5,       // limit mode: bars to rest before cancelling
  // Refuse a fill that leaves less than this much room to the stop. See
  // MIN_RISK_ATR in s1-geometry.js -- below it, the round trip can cost
  // more than the entire risk and a normal stop-out prints past -2R.
  minRiskAtr: 0.30,
  // 'fixed' — spec §7 option (a): structural TP2 with a break-even stop
  //           after the TP1 partial.
  // 'trail' — spec §7 option (b): ride the trend and exit when it breaks,
  //           trailing the stop to e21 once the trade is in profit. TSMOM's
  //           edge is in the tail, and a fixed TP2 caps the tail by
  //           construction. Requires an e21 series (see simulateTrade).
  exitMode: 'fixed',
  trailAfterR: 1.0,       // only start trailing once 1R is banked
});
