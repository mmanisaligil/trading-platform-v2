// ══════════════════════════════════════════════════════════════════
// STOCKS · RESEARCH UNIVERSE v1 — frozen 2026-10-11
//
// Chosen by hand from `node tools/equity-universe.js` (2026-10-11 run):
//   - a Binance USDT-M TradFi perp on a US equity (the venue),
//   - with an Alpaca SIP ticker (the history),
//   - median daily Binance quote volume ≥ $2M over 14 completed UTC days,
//   - not a leveraged or inverse ETP (fund name), not a preferred share
//     (STRC — pinned near par, no intraday range to trade),
//   - the $10 × 3x position splits 50/50 at the 2026-10-11 price
//     (excludes SNDK and ASML: one 0.01 step costs more than $15).
// Ordered by that volume. 60 tickers.
//
// SELECTION BIAS, stated up front: this list is what is popular and listed
// on Binance TODAY, and it is applied to 2016–2026 history. It over-weights
// the decade's winners (NVDA, MU, PLTR …) and recent IPOs with short
// history. Long-only results on it are inflated by construction; every
// strategy is two-sided and judged against a random-entry null on this SAME
// universe, so the drift is in the baseline too. Changing the list is a new
// universe version, not an edit.
// ══════════════════════════════════════════════════════════════════

export const UNIVERSE_ID = 'us-eq-v1';
export const UNIVERSE_FROZEN = '2026-10-11';

export const UNIVERSE = Object.freeze([
  { ticker: 'SPCX', perp: 'SPCXUSDT' },         // 1240.8M/day · Space Exploration Technologies Corp. Class A Commo
  { ticker: 'MU', perp: 'MUUSDT' },             // 384.2M/day · Micron Technology, Inc. Common Stock
  { ticker: 'SKHY', perp: 'SKHYUSDT' },         // 250.1M/day · SK hynix Inc. American Depositary Shares
  { ticker: 'MSTR', perp: 'MSTRUSDT' },         // 249.2M/day · Strategy Inc Common Stock Class A
  { ticker: 'CRCL', perp: 'CRCLUSDT' },         // 223.1M/day · Circle Internet Group, Inc.
  { ticker: 'NVDA', perp: 'NVDAUSDT' },         // 189.5M/day · NVIDIA Corporation Common Stock
  { ticker: 'INTC', perp: 'INTCUSDT' },         // 153.4M/day · Intel Corporation Common Stock
  { ticker: 'QQQ', perp: 'QQQUSDT' },           // 118.6M/day · Invesco QQQ Trust, Series 1
  { ticker: 'TSLA', perp: 'TSLAUSDT' },         // 110.7M/day · Tesla, Inc. Common Stock
  { ticker: 'GOOGL', perp: 'GOOGLUSDT' },       // 103.2M/day · Alphabet Inc. Class A Common Stock
  { ticker: 'DRAM', perp: 'DRAMUSDT' },         // 83.4M/day · Roundhill Memory ETF
  { ticker: 'AMD', perp: 'AMDUSDT' },           // 68.3M/day · Advanced Micro Devices, Inc. Common Stock
  { ticker: 'LITE', perp: 'LITEUSDT' },         // 67.4M/day · Lumentum Holdings Inc. Common Stock
  { ticker: 'SPY', perp: 'SPYUSDT' },           // 62.1M/day · State Street SPDR S&P 500 ETF Trust
  { ticker: 'MRVL', perp: 'MRVLUSDT' },         // 61.8M/day · Marvell Technology, Inc. Common Stock
  { ticker: 'EWY', perp: 'EWYUSDT' },           // 60.3M/day · iShares MSCI South Korea ETF
  { ticker: 'AAOI', perp: 'AAOIUSDT' },         // 58.0M/day · Applied Optoelectronics, Inc. Common Stock
  { ticker: 'NBIS', perp: 'NBISUSDT' },         // 55.4M/day · Nebius Group N.V. Class A Ordinary Shares
  { ticker: 'AAPL', perp: 'AAPLUSDT' },         // 49.0M/day · Apple Inc. Common Stock
  { ticker: 'META', perp: 'METAUSDT' },         // 42.6M/day · Meta Platforms, Inc. Class A Common Stock
  { ticker: 'CBRS', perp: 'CBRSUSDT' },         // 41.2M/day · Cerebras Systems Inc. Class A Common Stock
  { ticker: 'COIN', perp: 'COINUSDT' },         // 38.0M/day · Coinbase Global, Inc. Class A Common Stock
  { ticker: 'AVGO', perp: 'AVGOUSDT' },         // 35.8M/day · Broadcom Inc. Common Stock
  { ticker: 'HOOD', perp: 'HOODUSDT' },         // 28.4M/day · Robinhood Markets, Inc. Class A Common Stock
  { ticker: 'ORCL', perp: 'ORCLUSDT' },         // 27.7M/day · Oracle Corp
  { ticker: 'AMZN', perp: 'AMZNUSDT' },         // 27.4M/day · Amazon.com, Inc. Common Stock
  { ticker: 'BMNR', perp: 'BMNRUSDT' },         // 27.1M/day · BitMine Immersion Technologies, Inc.
  { ticker: 'WDC', perp: 'WDCUSDT' },           // 26.7M/day · Western Digital Corporation Common Stock
  { ticker: 'BE', perp: 'BEUSDT' },             // 26.5M/day · Bloom Energy Corporation
  { ticker: 'MSFT', perp: 'MSFTUSDT' },         // 26.0M/day · Microsoft Corporation Common Stock
  { ticker: 'RKLB', perp: 'RKLBUSDT' },         // 25.0M/day · Rocket Lab Corporation Common Stock
  { ticker: 'AXTI', perp: 'AXTIUSDT' },         // 23.3M/day · AXT Inc Common Stock
  { ticker: 'ARM', perp: 'ARMUSDT' },           // 20.8M/day · Arm Holdings plc American Depositary Shares
  { ticker: 'DELL', perp: 'DELLUSDT' },         // 20.3M/day · Dell Technologies Inc.
  { ticker: 'GLW', perp: 'GLWUSDT' },           // 19.5M/day · Corning Incorporated
  { ticker: 'PLTR', perp: 'PLTRUSDT' },         // 17.9M/day · Palantir Technologies Inc. Class A Common Stock
  { ticker: 'CRWV', perp: 'CRWVUSDT' },         // 14.2M/day · CoreWeave, Inc. Class A Common Stock
  { ticker: 'QCOM', perp: 'QCOMUSDT' },         // 14.1M/day · QUALCOMM Incorporated Common Stock
  { ticker: 'COHR', perp: 'COHRUSDT' },         // 13.5M/day · Coherent Corp.
  { ticker: 'BABA', perp: 'BABAUSDT' },         // 11.1M/day · Alibaba Group Holding Limited American Depositary 
  { ticker: 'MRNA', perp: 'MRNAUSDT' },         // 10.0M/day · Moderna, Inc. Common Stock
  { ticker: 'TSM', perp: 'TSMUSDT' },           // 9.5M/day · Taiwan Semiconductor Manufacturing Company Ltd.
  { ticker: 'NFLX', perp: 'NFLXUSDT' },         // 8.3M/day · Netflix, Inc. Common Stock
  { ticker: 'IREN', perp: 'IRENUSDT' },         // 7.9M/day · IREN Limited Ordinary Shares
  { ticker: 'BNC', perp: 'BNCUSDT' },           // 6.5M/day · BNB Standard Corporation Common Stock
  { ticker: 'ASTS', perp: 'ASTSUSDT' },         // 5.8M/day · AST SpaceMobile, Inc. Class A Common Stock
  { ticker: 'CRDO', perp: 'CRDOUSDT' },         // 5.4M/day · Credo Technology Group Holding Ltd Ordinary Shares
  { ticker: 'AMAT', perp: 'AMATUSDT' },         // 5.4M/day · Applied Materials, Inc. Common Stock
  { ticker: 'NOK', perp: 'NOKUSDT' },           // 4.8M/day · Nokia Corporation
  { ticker: 'ALAB', perp: 'ALABUSDT' },         // 3.8M/day · Astera Labs, Inc. Common Stock
  { ticker: 'SMCI', perp: 'SMCIUSDT' },         // 3.7M/day · Super Micro Computer, Inc. Common Stock
  { ticker: 'CRWD', perp: 'CRWDUSDT' },         // 3.7M/day · CrowdStrike Holdings, Inc. Class A Common Stock
  { ticker: 'USAR', perp: 'USARUSDT' },         // 3.0M/day · USA Rare Earth, Inc. Class A Common Stock
  { ticker: 'FLNC', perp: 'FLNCUSDT' },         // 2.9M/day · Fluence Energy, Inc. Class A Common Stock
  { ticker: 'HIMS', perp: 'HIMSUSDT' },         // 2.6M/day · Hims & Hers Health, Inc.
  { ticker: 'LLY', perp: 'LLYUSDT' },           // 2.6M/day · Eli Lilly & Co.
  { ticker: 'GME', perp: 'GMEUSDT' },           // 2.5M/day · GameStop Corp. Class A
  { ticker: 'IBM', perp: 'IBMUSDT' },           // 2.2M/day · International Business Machines Corporation
  { ticker: 'CYPH', perp: 'CYPHUSDT' },         // 2.2M/day · Cypherpunk Technologies Inc. Common Stock
  { ticker: 'PENG', perp: 'PENGUSDT' },         // 2.1M/day · Penguin Solutions, Inc. Common Stock
].map(Object.freeze));

export const tickers = () => UNIVERSE.map(u => u.ticker);
export const perpFor = (ticker) => UNIVERSE.find(u => u.ticker === ticker)?.perp ?? null;
