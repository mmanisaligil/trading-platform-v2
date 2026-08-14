// ══════════════════════════════════════════════════════════════════
// LEGACY · SCORING  —  FROZEN REFERENCE IMPLEMENTATION
//
// This is the v8.1 universal blended scorer, extracted verbatim.
// It is NOT the v0.9 architecture. It exists for exactly two reasons:
//
//   1. It completes the golden-master proof. The baseline captures
//      scoreSignal() output, so the extraction cannot be verified
//      without it.
//   2. It is the reference to diff scenario output against while the
//      scenario contract is built.
//
// SCHEDULED FOR DELETION once S1 is calibrated. Do not extend it.
// Known defects deliberately preserved (see the v0.8 audit):
//   H-02  confCap is a second, undocumented gate — dropped in v0.9
//   H-04  lsRatio credited 12 for an 8-pt bucket; pocMigration 10 for 15
//   H-05  t1Denom fixed at 78 while two of its components are optional
//   C-06  htfData must be keyed by interval — panel.js never did this
// ══════════════════════════════════════════════════════════════════

import { clamp } from '../core/math.js';
import { computeLiquidityPressure } from '../core/detectors.js';

// ── SETUP LIBRARY — superseded by the 7 scenarios ─────────────────
// Fold map: trend_follow/ema_cross/swing → S1 · breakout/news_reaction → S2
// mean_reversion/sr_bounce/vwap_reversion → S3 · absorption_bos → S4/S6
// choch_volume → S6 · divergence → S7 · spring_squeeze → S2/S4 · scalp → deleted
export const SETUP_LIBRARY = [
  {
    id: 'spring_squeeze',
    label: 'Wyckoff spring + squeeze fire',
    tfRange: ['15m', '1h', '4h'],
    detect: (d) =>
      d.wyckoff?.spring &&
      d.squeeze?.fired &&
      d.volRatio > 1.5,
    overrides: { minConf: -8, tp2: +1.5, atrMult: +0.3 },
    boost: 15,
  },
  {
    id: 'absorption_bos',
    label: 'Absorption at S/R + structure break',
    tfRange: ['15m', '1h', '4h'],
    detect: (d) =>
      (d.absorption?.absorptionBull || d.absorption?.absorptionBear) &&
      (d.bos.bosBull || d.bos.bosBear),
    overrides: { minConf: -5, tp2: +1.0 },
    boost: 14,
  },
  {
    id: 'choch_volume',
    label: 'CHoCH + volume spike',
    tfRange: ['15m', '1h', '4h'],
    detect: (d) =>
      (d.choch?.chochBull || d.choch?.chochBear) &&
      d.volRatio > 2.0,
    overrides: { minConf: -5, entryBandMult: +0.3, tp2: +1.0 },
    boost: 12,
  },
  {
    id: 'breakout',
    label: 'Breakout',
    tfRange: ['15m', '1h', '4h'],
    detect: (d) =>
      d.squeeze?.fired &&
      (d.bos.bosBull || d.bos.bosBear) &&
      d.volRatio > 1.5 &&
      d.adx > 25,
    overrides: { entryBandMult: +0.5, tp2: +1.0, minConf: -5 },
    boost: 12,
  },
  {
    id: 'trend_follow',
    label: 'Trend following',
    tfRange: ['1h', '4h', '1d'],
    detect: (d) =>
      (d.bullEMA || d.bearEMA) &&
      d.adx > 25 &&
      d.emaVelocity.accelerating &&
      d.macdSlope.dir === (d.bullEMA ? 'up' : 'down'),
    overrides: { tp2: +1.5, beMult: +0.3 },
    boost: 8,
  },
  {
    id: 'mean_reversion',
    label: 'Mean reversion',
    tfRange: ['5m', '15m', '1h'],
    detect: (d) =>
      (d.bollingerPctB < 0.05 || d.bollingerPctB > 0.95) &&
      (d.rsi < 30 || d.rsi > 70) &&
      d.pat.dir !== 'neutral' &&
      d.adx < 30,
    overrides: { tp1: -0.5, atrMult: -0.2 },
    boost: 10,
  },
  {
    id: 'sr_bounce',
    label: 'S/R bounce',
    tfRange: ['5m', '15m', '1h', '4h'],
    detect: (d) => {
      const nearSup = d.sr.sup.some(s =>
        Math.abs(d.price - s.price) / d.price < 0.003 && s.strength >= 2);
      const nearRes = d.sr.res.some(r =>
        Math.abs(d.price - r.price) / d.price < 0.003 && r.strength >= 2);
      return (nearSup || nearRes) && d.pat.dir !== 'neutral';
    },
    overrides: { atrMult: -0.3, entryBandMult: -0.3 },
    boost: 10,
  },
  {
    id: 'ema_cross',
    label: 'EMA cross',
    tfRange: ['15m', '1h', '4h'],
    detect: (d) =>
      d.crossEvents?.events.some(e =>
        e.status === 'confirmed' &&
        ['Golden Cross', 'Death Cross', 'EMA9×21 Bull', 'EMA9×21 Bear'].includes(e.name)) &&
      d.volRatio > 1.2,
    overrides: { minConf: -8, tp1: +0.5 },
    boost: 10,
  },
  {
    id: 'divergence',
    label: 'Multi-divergence',
    tfRange: ['1h', '4h'],
    detect: (d) => {
      let count = 0;
      if (d.rsiDiv?.regBull || d.rsiDiv?.regBear) count++;
      if (d.cvd?.cvdDivBull || d.cvd?.cvdDivBear) count++;
      if (d.macdDiv?.regBull || d.macdDiv?.regBear) count++;
      return count >= 2;
    },
    overrides: { atrMult: +0.3, tp2: +1.0 },
    boost: 12,
  },
  {
    id: 'vwap_reversion',
    label: 'VWAP reversion',
    tfRange: ['1m', '5m', '15m'],
    detect: (d) => {
      if (!d.vwap) return false;
      const dist = (d.price - d.vwap.value) / d.vwap.value;
      return (dist < -0.002 || dist > 0.002) &&
        d.pat.dir !== 'neutral' &&
        d.volRatio > 1.3;
    },
    overrides: { atrMult: -0.2 },
    boost: 8,
  },
  {
    id: 'news_reaction',
    label: 'News / event reaction',
    tfRange: ['5m', '15m', '1h'],
    detect: (d) =>
      d.volRatio > 3.0 &&
      Math.abs(d.pctChg) > 1.5 &&
      d.adx > 30,
    overrides: { atrMult: +0.8, tp1: +1.5, entryBandMult: +1.0 },
    boost: 10,
  },
  {
    id: 'scalp',
    label: 'Scalp',
    tfRange: ['1m', '5m'],
    detect: (d, cfg) =>
      (cfg.interval === '1m' || cfg.interval === '5m') &&
      (d.stoch.bullCross || d.stoch.bearCross) &&
      d.volRatio > 1.3 &&
      d.pat.dir !== 'neutral',
    overrides: { tp1: -0.4, tp2: -0.7, atrMult: -0.2, beMult: -0.3 },
    boost: 6,
  },
  {
    id: 'swing',
    label: 'Swing',
    tfRange: ['4h', '1d'],
    detect: (d, cfg, htfData) => {
      if (!d.swingStruct || !d.premDisc) return false;
      const htfAligned = !!(htfData?.['1d']?.bullEMA || htfData?.['1d']?.bearEMA);
      return d.swingStruct.trend !== 'neutral' &&
        (d.premDisc.inDiscount || d.premDisc.inPremium) &&
        htfAligned &&
        d.wyckoff?.phase !== 'markdown' && d.wyckoff?.phase !== 'markup';
    },
    overrides: { tp2: +3.0, beMult: +0.5, atrMult: +0.5 },
    boost: 10,
  },
];

// First match wins. A throwing detect() silently skips that entry.
export function classifySetup(d, cfg, htfData) {
  for (const setup of SETUP_LIBRARY) {
    if (setup.tfRange && !setup.tfRange.includes(cfg.interval)) continue;

    try {
      if (!setup.detect(d, cfg, htfData)) continue;

      const resolvedCfg = { ...cfg };
      if (setup.overrides) {
        for (const [key, delta] of Object.entries(setup.overrides)) {
          if (typeof resolvedCfg[key] === 'number') {
            resolvedCfg[key] = +(resolvedCfg[key] + delta).toFixed(4);
          }
        }
        resolvedCfg.minConf        = clamp(resolvedCfg.minConf,        30, 95);
        resolvedCfg.minConfShort   = clamp(resolvedCfg.minConfShort,   35, 98);
        resolvedCfg.atrMult        = Math.max(0.3,  resolvedCfg.atrMult);
        resolvedCfg.tp1            = Math.max(0.5,  resolvedCfg.tp1);
        resolvedCfg.tp2            = Math.max(1.0,  resolvedCfg.tp2);
        resolvedCfg.beMult         = Math.max(0.3,  resolvedCfg.beMult);
        resolvedCfg.entryBandMult  = Math.max(0.5,  resolvedCfg.entryBandMult);
      }

      return { id: setup.id, label: setup.label, boost: setup.boost, resolvedCfg };
    } catch (e) {
      continue;
    }
  }
  return null;
}

// ── DIRECTION RESOLVER ────────────────────────────────────────────
// Weighted vote across EMA / MACD / CHoCH / swing / RSI. Threshold |net| >= 3.
export function resolveDirection(d) {
  let bullVotes = 0, bearVotes = 0;
  const voteLog = {};

  if (d.bullEMA) {
    bullVotes += 3; voteLog.ema = { dir: 'bull', w: 3 };
  } else if (d.bearEMA) {
    bearVotes += 3; voteLog.ema = { dir: 'bear', w: 3 };
  } else {
    if (d.e9 > d.e21 && d.e21 < d.e50)      { bullVotes += 1; voteLog.ema = { dir: 'bull-partial', w: 1 }; }
    else if (d.e9 < d.e21 && d.e21 > d.e50) { bearVotes += 1; voteLog.ema = { dir: 'bear-partial', w: 1 }; }
    else { voteLog.ema = { dir: 'neutral', w: 0 }; }
  }

  if (d.macd.hist > 0)      { bullVotes += 2; voteLog.macdHist = { dir: 'bull', w: 2 }; }
  else if (d.macd.hist < 0) { bearVotes += 2; voteLog.macdHist = { dir: 'bear', w: 2 }; }
  else { voteLog.macdHist = { dir: 'neutral', w: 0 }; }

  if (d.macdSlope.dir === 'up')        { bullVotes += 1; voteLog.macdSlope = { dir: 'bull', w: 1 }; }
  else if (d.macdSlope.dir === 'down') { bearVotes += 1; voteLog.macdSlope = { dir: 'bear', w: 1 }; }
  else { voteLog.macdSlope = { dir: 'neutral', w: 0 }; }

  if (d.choch) {
    if (d.choch.chochBull)      { bullVotes += 2; voteLog.choch = { dir: 'bull', w: 2 }; }
    else if (d.choch.chochBear) { bearVotes += 2; voteLog.choch = { dir: 'bear', w: 2 }; }
    else { voteLog.choch = { dir: 'neutral', w: 0 }; }
  }

  if (d.swingStruct) {
    if (d.swingStruct.trend === 'bull')      { bullVotes += 1; voteLog.swing = { dir: 'bull', w: 1 }; }
    else if (d.swingStruct.trend === 'bear') { bearVotes += 1; voteLog.swing = { dir: 'bear', w: 1 }; }
    else { voteLog.swing = { dir: 'neutral', w: 0 }; }
  }

  if (d.rsi > 55)      { bullVotes += 1; voteLog.rsi = { dir: 'bull', w: 1 }; }
  else if (d.rsi < 45) { bearVotes += 1; voteLog.rsi = { dir: 'bear', w: 1 }; }
  else { voteLog.rsi = { dir: 'neutral', w: 0 }; }

  const net = bullVotes - bearVotes;
  const maxVote = 10;
  const threshold = 3;

  let dir = null;
  if (net >= threshold)       dir = 'LONG';
  else if (net <= -threshold) dir = 'SHORT';

  const confidence = clamp(Math.round(Math.abs(net) / maxVote * 100), 0, 100);

  return { dir, confidence, votes: voteLog, bullVotes, bearVotes, net };
}

// ── SIGNAL STATE MACHINE ──────────────────────────────────────────
// ⚠️ Returns 'CONFIRMED' — panel.js has no branch for it anywhere,
// which is why fired signals render as WAIT and never alert (audit C-01).
export function determineSignalState(score, cfg, extended, adxChop, preSignal) {
  if (adxChop && score < cfg.minConf) return 'CHOP';
  if (extended && score >= cfg.minConf) return 'EXTENDED';

  if (score >= cfg.minConf) {
    return 'CONFIRMED';
  }

  if (preSignal.maturity >= 60 && score >= cfg.watchThresh) return 'WATCH';
  if (preSignal.maturity >= 35) return 'FORMING';
  if (preSignal.active && preSignal.maturity >= 15) return 'HUNT';

  return 'WAIT';
}

// ── SCORE SIGNAL ──────────────────────────────────────────────────
export function scoreSignal(d, cfg, htfData, funding, oiData=null, lsData=null) {
  const { e21, e200, aboveE200, rsi:r, macd:m, bb:b, stoch,
          volRatio, volConfL, volConfS, bullEMA, bearEMA,
          pctChg, distFromE21, pat, adx, poc, bos,
          macdSlope, emaVelocity, momentum,
          swingStruct, choch, fvg, premDisc,
          rsiDiv, squeeze, crossEvents, wyckoff, cvd,
          absorption } = d;
  const price = d.price;

  const activeCfg = { ...cfg };

  const setupResult = classifySetup(d, activeCfg, htfData);
  let setupType = null;
  if (setupResult) {
    setupType = { id: setupResult.id, label: setupResult.label };
    Object.assign(activeCfg, setupResult.resolvedCfg);
  }

  const sc = {
    ema:0, macd:0, rsi:0, stoch:0, vol:0, pattern:0,
    htf:0, e200:0, bos:0,
    structure:0, divergence:0, squeeze:0, crossProx:0,
    oiDiv:0, lsRatio:0, cvdDiv:0, wyckoff:0,
    absorption:0,
    pocMigration:0,
    setup:0,
  };

  let mods = [];

  const dirResult = resolveDirection(d);
  let dir = dirResult.dir;

  if (bullEMA)      { sc.ema = 25; }
  else if (bearEMA) { sc.ema = 25; }
  else if (dirResult.votes.ema?.w === 1) {
    sc.ema = 12;
    mods.push(`EMA partial (${dirResult.votes.ema.dir}) — 12pts`);
  }

  if (dir !== null && dirResult.confidence < 50) {
    mods.push(`DIR: ${dir} at ${dirResult.confidence}% confidence (transitional)`);
  }

  if (setupResult) {
    sc.setup = setupResult.boost;
    mods.push(`SETUP: ${setupResult.label} (+${setupResult.boost}pts)`);
  }

  const preSignalReasons = [];
  let preSignalScore = 0;

  if (crossEvents) {
    let crossContrib = 0;
    const forming   = crossEvents.events.filter(e=>e.status==='forming');
    const confirmed = crossEvents.events.filter(e=>e.status==='confirmed');
    forming.forEach(e => {
      preSignalReasons.push(`${e.name} forming (${e.dir})`);
      crossContrib += 18;
    });
    confirmed.forEach(e => {
      preSignalReasons.push(`${e.name} confirmed`);
      crossContrib += 10;
    });
    preSignalScore += Math.min(crossContrib, 40);
  }

  if (macdSlope.turningUp)   { preSignalReasons.push('MACD hist slope turning up'); preSignalScore += 15; }
  if (macdSlope.turningDown) { preSignalReasons.push('MACD hist slope turning down'); preSignalScore += 15; }

  if (squeeze) {
    if (squeeze.squeeze) {
      preSignalReasons.push(`BB squeeze active — ${squeeze.bars} bars (breakout pending)`);
      preSignalScore += 12 + Math.min(squeeze.bars, 10);
    }
    if (squeeze.fired) {
      preSignalReasons.push(`Squeeze FIRED — momentum ${squeeze.momentumDir}`);
      preSignalScore += 20;
    }
  }

  if (rsiDiv) {
    let rsiDivContrib = 0;
    if (rsiDiv.regBull) { preSignalReasons.push('Regular bull divergence (RSI)'); rsiDivContrib += 16; }
    if (rsiDiv.regBear) { preSignalReasons.push('Regular bear divergence (RSI)'); rsiDivContrib += 16; }
    if (rsiDiv.hidBull) { preSignalReasons.push('Hidden bull divergence (continuation)'); rsiDivContrib += 12; }
    if (rsiDiv.hidBear) { preSignalReasons.push('Hidden bear divergence (continuation)'); rsiDivContrib += 12; }
    preSignalScore += Math.min(rsiDivContrib, 16);
  }

  if (choch) {
    if (choch.chochBull) { preSignalReasons.push('CHoCH: Bull structural shift'); preSignalScore += 20; }
    if (choch.chochBear) { preSignalReasons.push('CHoCH: Bear structural shift'); preSignalScore += 20; }
  }

  if (wyckoff) {
    let wyckoffContrib = 0;
    if (wyckoff.spring) { preSignalReasons.push('Wyckoff Spring detected'); wyckoffContrib += 22; }
    if (wyckoff.phase==='accumulation' && wyckoff.confidence>=55)
      { preSignalReasons.push('Wyckoff: Accumulation phase'); wyckoffContrib += 10; }
    if (wyckoff.phase==='distribution' && wyckoff.confidence>=55)
      { preSignalReasons.push('Wyckoff: Distribution phase'); wyckoffContrib += 10; }
    preSignalScore += Math.min(wyckoffContrib, 22);
  }

  if (cvd) {
    if (cvd.cvdDivBull) { preSignalReasons.push('CVD bull div: buying into dip'); preSignalScore += 14; }
    if (cvd.cvdDivBear) { preSignalReasons.push('CVD bear div: selling into rally'); preSignalScore += 14; }
  }

  if (fvg && fvg.nearest) {
    let fvgContrib = 0;
    const dist = Math.abs(fvg.nearest.midpoint - price) / price * 100;
    if (dist < 0.5) { preSignalReasons.push(`FVG ${fvg.nearest.dir} zone — price within 0.5%`); fvgContrib += 12; }
    if (fvg.priceInFVG) { preSignalReasons.push('Price inside FVG entry zone'); fvgContrib += 16; }
    preSignalScore += Math.min(fvgContrib, 16);
  }

  if (premDisc) {
    if (premDisc.inDiscount) { preSignalReasons.push('Price in discount zone (buy zone)'); preSignalScore += 8; }
    if (premDisc.inPremium)  { preSignalReasons.push('Price in premium zone (sell zone)'); preSignalScore += 8; }
  }

  if (emaVelocity.accelerating) { preSignalReasons.push('EMA velocity accelerating'); preSignalScore += 8; }

  if (stoch.preBullCross) { preSignalReasons.push('StochRSI pre-bull-cross (K≈D<25)'); preSignalScore += 10; }
  if (stoch.preBearCross) { preSignalReasons.push('StochRSI pre-bear-cross (K≈D>75)'); preSignalScore += 10; }

  if (momentum.rocDir === 'up'   && momentum.roc > 0) { preSignalReasons.push('ROC momentum building bullish'); preSignalScore += 7; }
  if (momentum.rocDir === 'down' && momentum.roc < 0) { preSignalReasons.push('ROC momentum building bearish'); preSignalScore += 7; }

  if (absorption) {
    let absorptionContrib = 0;
    if (absorption.absorptionBull) {
      preSignalReasons.push(`Absorption: buying absorption (ratio ${absorption.ratio.toFixed(2)})`);
      absorptionContrib += 24;
    }
    if (absorption.absorptionBear) {
      preSignalReasons.push(`Absorption: selling absorption (ratio ${absorption.ratio.toFixed(2)})`);
      absorptionContrib += 24;
    }
    preSignalScore += Math.min(absorptionContrib, 24);
  }

  if (poc && poc.migrating !== 'flat' && poc.velocity > 0.05) {
    if (poc.pocBull) {
      preSignalReasons.push(`POC rising — institutional valuation climbing (vel ${poc.velocity.toFixed(3)}%)`);
      preSignalScore += 12;
    }
    if (poc.pocBear) {
      preSignalReasons.push(`POC falling — institutional valuation declining (vel ${poc.velocity.toFixed(3)}%)`);
      preSignalScore += 12;
    }
  }

  if (oiData) {
    const oiRising = oiData.current > oiData.prev * 1.02;
    const oiFalling= oiData.current < oiData.prev * 0.98;
    if (oiRising && pctChg > 0)  { sc.oiDiv=8;  mods.push('OI rising with price — conviction'); }
    if (oiFalling && pctChg > 0) { sc.oiDiv=-6; mods.push('OI falling with price — weak move'); preSignalReasons.push('OI divergence: weak rally'); }
    if (oiRising && pctChg < 0)  { sc.oiDiv=-6; mods.push('OI rising on down — building shorts'); }
  }

  if (lsData) {
    const lsPct = lsData.longRatio * 100;
    if (lsPct > 75) preSignalReasons.push('Crowded long — squeeze risk');
    if (lsPct < 25) preSignalReasons.push('Crowded short — squeeze risk');
  }

  const preSignalMaturity = clamp(Math.round(preSignalScore / 2.0), 0, 100);
  const preSignal = {
    active:   preSignalReasons.length > 0,
    reasons:  preSignalReasons,
    maturity: preSignalMaturity,
    score:    preSignalScore
  };

  if (!dir) {
    const signalState = determineSignalState(0, activeCfg, false, adx<18, preSignal);
    return {
      score:0, dir:null, sc, mods:['No directional consensus — votes cancelled'],
      fundMod:0, adxChop:adx<18, extended:false,
      preSignal, signalState,
      liquidityPressure: { longSqueeze:false, shortSqueeze:false, pressure:0, squeezable:false },
      dirResult,
      setupType: null,
      scoreTiers: null,
    };
  }

  const iL = dir==='LONG';
  const adxChop = adx < 18;
  const extended = distFromE21 > activeCfg.maxMove;
  if (extended) mods.push(`EXTENDED: ${distFromE21.toFixed(2)}% from EMA21 (max ${activeCfg.maxMove}%)`);

  // ── MACD (0–20) ──
  if (iL&&m.hist>0)        sc.macd=20;
  else if (!iL&&m.hist<0)  sc.macd=20;
  else if (Math.abs(m.hist)<0.001*price) sc.macd=8;
  else sc.macd=0;

  if (iL&&macdSlope.turningUp)   { sc.macd=Math.min(sc.macd+5,20); mods.push('MACD hist slope turning up +5pts'); }
  if (!iL&&macdSlope.turningDown){ sc.macd=Math.min(sc.macd+5,20); mods.push('MACD hist slope turning down +5pts'); }

  // ── RSI (0–15) ──
  // ⚠️ Penalises r>70 on LONG. Correct for mean reversion, BACKWARDS for
  // trend continuation — the concrete case that motivates scenarios (S1 §5.1).
  if (iL)  { if(r<activeCfg.rL) sc.rsi=15; else if(r<50) sc.rsi=8; else if(r>70) sc.rsi=-5; else sc.rsi=3; }
  else     { if(r>activeCfg.rS) sc.rsi=15; else if(r>50) sc.rsi=8; else if(r<30) sc.rsi=-5; else sc.rsi=3; }

  if (rsiDiv) {
    if (iL&&(rsiDiv.regBull||rsiDiv.hidBull))  { sc.divergence=12; mods.push('RSI bull divergence +12pts'); }
    if (!iL&&(rsiDiv.regBear||rsiDiv.hidBear)) { sc.divergence=12; mods.push('RSI bear divergence +12pts'); }
  }

  // ── StochRSI (0–12) ──
  if (iL)  { if(stoch.bullCross) sc.stoch=12; else if(stoch.k<20&&stoch.k>stoch.d) sc.stoch=8; else if(stoch.k<stoch.d&&stoch.k>80) sc.stoch=-4; else sc.stoch=2; }
  else     { if(stoch.bearCross) sc.stoch=12; else if(stoch.k>80&&stoch.k<stoch.d) sc.stoch=8; else if(stoch.k>stoch.d&&stoch.k<20) sc.stoch=-4; else sc.stoch=2; }

  // ── Volume (0–10) ──
  if (iL&&volConfL)        sc.vol=10;
  else if (!iL&&volConfS)  sc.vol=10;
  else if (volRatio>1.3)   sc.vol=5;

  if (cvd) {
    if (iL&&cvd.cvdDivBear)  { sc.cvdDiv=-8; mods.push('CVD bear div: selling into rally -8pts'); }
    if (!iL&&cvd.cvdDivBull) { sc.cvdDiv=-8; mods.push('CVD bull div: buying into dip -8pts'); }
    if (iL&&cvd.cvdDivBull&&bullEMA)  { sc.cvdDiv=8; mods.push('CVD bull div confirms LONG +8pts (EMA aligned)'); }
    if (!iL&&cvd.cvdDivBear&&bearEMA) { sc.cvdDiv=8; mods.push('CVD bear div confirms SHORT +8pts (EMA aligned)'); }
  }

  // ── Candle Pattern (0–15 or –5) + BB position bonus ──
  const bbPos = (price-b.lower)/(b.upper-b.lower)*100;
  if (pat.dir==='bull'&&iL)        sc.pattern=pat.w;
  else if (pat.dir==='bear'&&!iL)  sc.pattern=pat.w;
  else if (pat.dir==='neutral')    sc.pattern=pat.w;
  if (iL&&bbPos<25)   sc.pattern=Math.min(sc.pattern+3,15);
  if (!iL&&bbPos>75)  sc.pattern=Math.min(sc.pattern+3,15);

  if (squeeze) {
    if (squeeze.fired && ((iL&&squeeze.momentumDir==='up')||(!iL&&squeeze.momentumDir==='down'))) {
      sc.squeeze=15; mods.push(`Squeeze fired — momentum ${squeeze.momentumDir} +15pts`);
    } else if (squeeze.squeeze) {
      sc.squeeze=5; mods.push(`Squeeze active (${squeeze.bars} bars) — breakout imminent`);
    }
  }

  // ── Structure ──
  if (choch) {
    if (iL&&choch.chochBull)  { sc.structure+=15; mods.push('CHoCH: Bull shift +15pts'); }
    if (!iL&&choch.chochBear) { sc.structure+=15; mods.push('CHoCH: Bear shift +15pts'); }
  }

  if (!iL && choch !== null && !choch.chochBear) {
    sc.structure -= 15;
    mods.push('SHORT: No CHoCH bear confirmation -15pts');
  }

  if (premDisc) {
    if (iL&&premDisc.inDiscount)  { sc.structure+=8; mods.push('Discount zone entry +8pts'); }
    if (!iL&&premDisc.inPremium)  { sc.structure+=8; mods.push('Premium zone short +8pts'); }
    if (iL&&premDisc.inPremium)   { sc.structure-=5; mods.push('Long in premium zone -5pts'); }
    if (!iL&&premDisc.inDiscount) { sc.structure-=5; mods.push('Short in discount zone -5pts'); }
  }

  if (fvg && fvg.priceInFVG) {
    const fvgDir = fvg.nearest?.dir;
    if (iL&&fvgDir==='bull')  { sc.structure+=10; mods.push('Price in bull FVG zone +10pts'); }
    if (!iL&&fvgDir==='bear') { sc.structure+=10; mods.push('Price in bear FVG zone +10pts'); }
  }
  sc.structure = clamp(sc.structure, -25, 20);

  if (wyckoff) {
    if (wyckoff.spring&&iL)  { sc.wyckoff=8; mods.push('Wyckoff Spring +8pts'); }
    if (wyckoff.phase==='accumulation'&&iL)  { sc.wyckoff=Math.max(sc.wyckoff,8); }
    if (wyckoff.phase==='distribution'&&!iL) { sc.wyckoff=Math.max(sc.wyckoff,8); }
    if (wyckoff.phase==='markdown'&&iL)      { sc.wyckoff=-8; mods.push('Wyckoff markdown — counter-trend long'); }
    if (wyckoff.phase==='markup'&&!iL)       { sc.wyckoff=-8; mods.push('Wyckoff markup — counter-trend short'); }
  }

  if (crossEvents) {
    crossEvents.events.forEach(e => {
      const aligns = (iL && e.dir==='bull') || (!iL && e.dir==='bear');
      if (aligns && e.status==='confirmed') { sc.crossProx+=8; mods.push(`${e.name} confirmed +8pts`); }
      if (aligns && e.status==='forming')   { sc.crossProx+=5; mods.push(`${e.name} forming +5pts`); }
    });
    sc.crossProx = clamp(sc.crossProx, -10, 7);   // -10 floor is dead: only positives accumulate
  }

  // ── HTF Filter (0–15 or –20) ──
  // ⚠️ C-06: reads htfData[htfReq]. panel.js passes the raw analyze() result,
  // so this branch never executes live. backtest.js keys it correctly.
  if (activeCfg.htfReq && htfData && htfData[activeCfg.htfReq]) {
    const htf = htfData[activeCfg.htfReq];
    const aligns = iL ? htf.bullEMA : htf.bearEMA;
    const e200ok = htf.aboveE200!==null && ((iL&&htf.aboveE200)||(!iL&&!htf.aboveE200));
    if (aligns) {
      sc.htf=15;
    } else if (e200ok) {
      sc.htf=5; mods.push('HTF: EMA200 aligns, stack mixed');
      if (!iL) { sc.htf=2; mods.push('SHORT: HTF bearEMA absent — reduced HTF score'); }
    } else {
      sc.htf=-20; mods.push(`HTF CONFLICT: ${activeCfg.htfReq.toUpperCase()} opposes ${dir}`);
    }
  }

  if (aboveE200!==null) {
    if ((iL&&aboveE200)||(!iL&&!aboveE200)) sc.e200=8;
    else { sc.e200=-8; mods.push('Counter-trend vs EMA200'); }
  }

  if (iL&&bos.bosBull)  { sc.bos=10; mods.push('BoS: Bullish structure break +10pts'); }
  if (!iL&&bos.bosBear) { sc.bos=10; mods.push('BoS: Bearish structure break +10pts'); }

  // ── L/S Ratio — direction-aware. Max positive is +8; the T3 denominator
  // credits 12 for it (audit H-04).
  if (lsData) {
    const lsPct = lsData.longRatio * 100;
    if (lsPct > 75) {
      if (iL)  { sc.lsRatio = -12; mods.push(`L/S: ${lsPct.toFixed(0)}% long — with crowd (capitulation risk) -12pts`); }
      else     { sc.lsRatio =  8;  mods.push(`L/S: ${lsPct.toFixed(0)}% long — SHORT against crowd (cascade edge) +8pts`); }
    } else if (lsPct > 65) {
      if (iL)  { sc.lsRatio = -6; mods.push(`L/S: ${lsPct.toFixed(0)}% long — elevated crowding -6pts`); }
      else     { sc.lsRatio =  4; mods.push(`L/S: ${lsPct.toFixed(0)}% long — SHORT has L/S edge +4pts`); }
    } else if (lsPct < 25) {
      if (!iL) { sc.lsRatio = -12; mods.push(`L/S: ${lsPct.toFixed(0)}% long — with crowd (squeeze risk) -12pts`); }
      else     { sc.lsRatio =  8;  mods.push(`L/S: ${lsPct.toFixed(0)}% long — LONG against crowd (cascade edge) +8pts`); }
    } else if (lsPct < 35) {
      if (!iL) { sc.lsRatio = -6; mods.push(`L/S: ${lsPct.toFixed(0)}% long — elevated short crowding -6pts`); }
      else     { sc.lsRatio =  4; mods.push(`L/S: ${lsPct.toFixed(0)}% long — LONG has L/S edge +4pts`); }
    }
  }

  // ── Funding — a FLAT post-blend modifier, bypassing tier normalisation ──
  let fundMod=0;
  if (funding!==null) {
    const f=funding*100;
    if (iL&&f>0.10)         { fundMod=-20; mods.push(`Funding +${f.toFixed(3)}% — EXTREME`); }
    else if (iL&&f>0.05)    { fundMod=-10; mods.push(`Funding +${f.toFixed(3)}% — crowded longs`); }
    if (!iL&&f<-0.10)       { fundMod=-20; mods.push(`Funding ${f.toFixed(3)}% — EXTREME`); }
    else if (!iL&&f<-0.05)  { fundMod=-10; mods.push(`Funding ${f.toFixed(3)}% — crowded shorts`); }
  }

  // ── Absorption — [v8.1 A4-FIX] explicit priority chain ──
  if (absorption) {
    if (iL) {
      if (absorption.absorptionBull) {
        sc.absorption = 18;
        mods.push(`Absorption BULL at S/R (ratio ${absorption.ratio.toFixed(2)}) +18pts`);
      } else if (absorption.absorptionWeak) {
        sc.absorption = 8;
        mods.push(`Absorption BULL (no S/R confirm) +8pts`);
      } else if (absorption.absorptionBear) {
        sc.absorption = -8;
        mods.push('Absorption BEAR on LONG entry -8pts');
      }
    } else {
      if (absorption.absorptionBear) {
        sc.absorption = 18;
        mods.push(`Absorption BEAR at S/R (ratio ${absorption.ratio.toFixed(2)}) +18pts`);
      } else if (absorption.absorptionWeak) {
        sc.absorption = 8;
        mods.push(`Absorption BEAR (no S/R confirm) +8pts`);
      } else if (absorption.absorptionBull) {
        sc.absorption = -8;
        mods.push('Absorption BULL on SHORT entry -8pts');
      }
    }
  }

  // ── POC migration — [v8.1 A5-FIX] explicit priority chain.
  // Max is 15 with the velocity bonus; the T3 denominator credits 10 (H-04).
  if (poc && poc.migrating !== 'flat') {
    if (iL) {
      if (poc.pocBull) {
        sc.pocMigration = 10;
        mods.push(`POC rising ${poc.migrating} (vel ${poc.velocity.toFixed(3)}%) — institutional bid +10pts`);
        if (poc.velocity > 0.15) {
          sc.pocMigration = Math.min(sc.pocMigration + 5, 15);
          mods.push('POC velocity high +5pts');
        }
      } else if (poc.pocBear) {
        sc.pocMigration = -5;
        mods.push('POC migrating DOWN — institutional valuation falling -5pts');
      }
    } else {
      if (poc.pocBear) {
        sc.pocMigration = 10;
        mods.push(`POC falling ${poc.migrating} (vel ${poc.velocity.toFixed(3)}%) — institutional offer +10pts`);
        if (poc.velocity > 0.15) {
          sc.pocMigration = Math.min(sc.pocMigration + 5, 15);
          mods.push('POC velocity high +5pts');
        }
      } else if (poc.pocBull) {
        sc.pocMigration = -5;
        mods.push('POC migrating UP — counter to SHORT thesis -5pts');
      }
    }
  }

  const liquidityPressure = computeLiquidityPressure(oiData, funding, lsData, dir);
  let liqBoost = 0;
  if (liquidityPressure.longSqueeze && !iL) {
    liqBoost = 15;
    mods.push(`SHORT with long squeeze — cascade risk boost +15pts (pressure ${liquidityPressure.pressure})`);
  }
  if (liquidityPressure.shortSqueeze && iL) {
    liqBoost = 15;
    mods.push(`LONG with short squeeze — cascade risk boost +15pts (pressure ${liquidityPressure.pressure})`);
  }
  if (liquidityPressure.squeezable) {
    mods.push(`⚠ SQUEEZABLE: trading into crowded ${dir} — crowd will capitulate`);
  }

  // ── TIER DENOMINATORS — [v8.1 DD-01/DD-02] dynamic ──
  // Solves "module absent" but has no vocabulary for "module irrelevant" —
  // which is precisely what the scenario architecture replaces.
  const t1Denom = 78;

  let t2Denom = 72;
  if (squeeze !== null)  t2Denom += 15;
  if (rsiDiv !== null)   t2Denom += 12;
  t2Denom = Math.max(t2Denom, 72);

  let t3Denom = 7;
  if (wyckoff !== null)                   t3Denom += 8;
  if (cvd !== null)                       t3Denom += 8;
  if (oiData !== null)                    t3Denom += 8;
  if (lsData !== null)                    t3Denom += 12;
  if (absorption !== null)                t3Denom += 18;
  if (poc && poc.migrating !== 'flat')    t3Denom += 10;
  if (setupResult !== null)               t3Denom += 15;
  t3Denom = Math.max(t3Denom, 15);

  const TIER_CONFIG = {
    structureThreshold: 0.50,
    weights: {
      high: [0.55, 0.30, 0.15],
      low:  [0.70, 0.20, 0.10],
    },
    negPenalty: { t2: 1.3, t3: 1.8 },
  };

  const t1Raw = sc.ema + sc.htf + sc.e200 + sc.bos + sc.structure;
  const t2Raw = sc.macd + sc.rsi + sc.stoch + sc.vol + sc.pattern
              + sc.squeeze + sc.divergence;
  const t3Raw = sc.crossProx + sc.wyckoff + sc.cvdDiv + sc.oiDiv
              + sc.lsRatio + sc.absorption + sc.pocMigration + sc.setup;

  const t1Norm    = clamp(t1Raw / t1Denom, -0.5, 1.0);
  const t2NormRaw = clamp(t2Raw / t2Denom, -0.5, 1.0);
  const t3NormRaw = clamp(t3Raw / t3Denom, -0.5, 1.0);
  const t2Norm    = t2NormRaw >= 0 ? t2NormRaw : t2NormRaw * TIER_CONFIG.negPenalty.t2;
  const t3Norm    = t3NormRaw >= 0 ? t3NormRaw : t3NormRaw * TIER_CONFIG.negPenalty.t3;

  const structurePasses = t1Norm >= TIER_CONFIG.structureThreshold;
  const [w1, w2, w3]    = structurePasses
    ? TIER_CONFIG.weights.high
    : TIER_CONFIG.weights.low;

  const blended  = (t1Norm * w1) + (t2Norm * w2) + (t3Norm * w3);
  const modAdj   = (fundMod + liqBoost) / 100;

  // ⚠️ H-02: confCap is a SECOND, undocumented gate. A 1H SHORT needs
  // dirConfidence >= 56% before its score can even reach minConfShort=75.
  // Dropped in v0.9 — scenario vetoes do this job explicitly.
  const confCap = dirResult.confidence >= 80
    ? 95
    : clamp(Math.round(50 + dirResult.confidence * 0.45), 50, 95);
  const score = clamp(Math.round((blended + modAdj) * 100), 0, confCap);

  const scoreTiers = {
    t1Raw, t2Raw, t3Raw,
    t1Norm: +t1Norm.toFixed(3),
    t2Norm: +t2Norm.toFixed(3),
    t3Norm: +t3Norm.toFixed(3),
    t2NormRaw: +t2NormRaw.toFixed(3),
    t3NormRaw: +t3NormRaw.toFixed(3),
    structurePasses,
    weights: [w1, w2, w3],
    blended: +blended.toFixed(4),
    confCap,
    t1Denom,
    t2Denom,
    t3Denom,
  };

  const effectiveCfg = !iL
    ? { ...activeCfg, minConf: activeCfg.minConfShort ?? activeCfg.minConf }
    : activeCfg;
  const signalState = determineSignalState(score, effectiveCfg, extended, adxChop, preSignal);

  return {
    score, dir, sc, mods, fundMod, adxChop, extended,
    preSignal, signalState, liquidityPressure, scoreTiers,
    dirResult,
    setupType,
  };
}
