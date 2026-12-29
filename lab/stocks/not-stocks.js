// Funds and exchange-traded notes among the tickers that Alpaca's asset list leaves out, so that no name says what they are.
// Picked by hand from all unnamed tickers that were ever among the 2,000 busiest (2026-12-29).
export const NOT_STOCKS = new Set(('XIV TVIX VXXB DWTI UWTI UGAZ DGAZ ZIV SPLG RSX AMJ CSJ CIU SCPB TLO ITR ITE IPE SLY JKE PHB PIN BSCM BSCN BSCO BSCP BSCQ BSJP '
  + 'IBDO IBDP IBDQ IBDR IBTD IBTE IBTF HEWG FBGX FIHD CLTL BWV RYE RYT ARKB XXXX').split(' '));
