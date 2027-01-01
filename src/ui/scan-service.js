// One scan queue and one bar-keyed scan cache for the whole panel, so a pair
// TradeRecon analysed on this bar is free for the Predictive Engine and vice
// versa (and the request budget is paced in one place).

import { createQueue } from '../adapters/queue.js';
import { usedWeight } from '../adapters/binance.js';
import { createScanner } from './recon/scanner.js';
import { createRangeLoader } from './predictive/range-loader.js';

export const scanQueue = createQueue({ concurrency: 3, minGapMs: 150, weightCeiling: 1800, usedWeight });
export const scanner = createScanner({ queue: scanQueue });
export const ranges = createRangeLoader({ queue: scanQueue });
