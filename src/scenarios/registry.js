// ══════════════════════════════════════════════════════════════════
// SCENARIOS · REGISTRY — what the panel may evaluate, and what it may claim
//
// Every contract-native scenario with its geometry and its RESEARCH STATUS.
// The status is the panel's display rule, derived from the findings docs:
//
//   paper    on a running forward paper book — the only scenarios whose
//            eligibility is shown as a signal
//   ended    was on paper-v1, which ended without a verdict (src/paper/book-end.js):
//            neither passed nor failed, shown as research
//   parked   a real but unconfirmed lead — shown dimmed, labelled research
//   retired  a proven anti-edge — shown only as a veto trace; the contract
//            already reports RETIRED, never TRIGGERED (tradeable:false)
//
// S8 (cross-sectional momentum) and S9 (funding carry) are portfolio layers
// (tools/harness/xsection.js, carry.js), not per-bar contract scenarios, so
// they are not evaluated here.
// ══════════════════════════════════════════════════════════════════

import { S1 } from './s1-trend-continuation.js';
import { s1Geometry } from './s1-geometry.js';
import { S2 } from './s2-compression-breakout.js';
import { s2Geometry } from './s2-geometry.js';
import { S3 } from './s3-range-mean-reversion.js';
import { s3Geometry } from './s3-geometry.js';
import { S4 } from './s4-liquidity-sweep.js';
import { s4Geometry } from './s4-geometry.js';
import { S5 } from './s5-positioning-unwind.js';
import { s5Geometry } from './s5-geometry.js';
import { S6 } from './s6-break-retest.js';
import { s6Geometry } from './s6-geometry.js';
import { S7 } from './s7-exhaustion-reversal.js';
import { s7Geometry } from './s7-geometry.js';
import { S10 } from './s10-trend-breakout.js';
import { s10Geometry } from './s10-geometry.js';
import { BOOK_RUNS } from '../paper/book-end.js';

export const STATUS = Object.freeze({ PAPER: 'paper', ENDED: 'ended', PARKED: 'parked', RETIRED: 'retired' });

const ON_THE_BOOK = BOOK_RUNS ? STATUS.PAPER : STATUS.ENDED;

export const SCENARIOS = Object.freeze([
  { code: 'S1',  scenario: S1,  geometry: s1Geometry,  status: ON_THE_BOOK,    role: 'overlay', note: 'Trend continuation · LONG · limit entry · regime bet (docs/WALK-FORWARD-FINDINGS.md)' },
  { code: 'S2',  scenario: S2,  geometry: s2Geometry,  status: ON_THE_BOOK,    role: 'core',    note: 'Compression breakout · market entry · least-bad survivor (docs/STAT-HARDENING-FINDINGS.md)' },
  { code: 'S3',  scenario: S3,  geometry: s3Geometry,  status: STATUS.RETIRED, note: 'Range mean reversion · proven anti-edge (docs/S3-FINDINGS.md)' },
  { code: 'S4',  scenario: S4,  geometry: s4Geometry,  status: STATUS.PARKED,  note: 'Liquidity sweep · strongest ranker, gate never tradeable (docs/S4-FINDINGS.md)' },
  { code: 'S5',  scenario: S5,  geometry: s5Geometry,  status: STATUS.PARKED,  note: 'Positioning unwind · untestable in full without OI/LS/liquidation feeds (docs/S5-FINDINGS.md)' },
  { code: 'S6',  scenario: S6,  geometry: s6Geometry,  status: STATUS.PARKED,  note: 'Break & retest · 4h marginal, 1h negative (docs/S6-FINDINGS.md)' },
  { code: 'S7',  scenario: S7,  geometry: s7Geometry,  status: STATUS.RETIRED, note: 'Exhaustion reversal · proven anti-edge (docs/S7-FINDINGS.md)' },
  { code: 'S10', scenario: S10, geometry: s10Geometry, status: STATUS.PARKED,  note: 'Trend breakout (Donchian) · marginal on 4h (docs/S10-FINDINGS.md)' },
].map(Object.freeze));
