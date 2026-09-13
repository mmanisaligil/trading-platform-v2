// ══════════════════════════════════════════════════════════════════
// ADAPTER · REQUEST QUEUE — pacing for scans (browser-safe, no DOM)
//
// v0.8's rlimSchedule, rebuilt: at most `concurrency` jobs in flight, at
// least `minGapMs` between job starts, and a pause until the next minute
// when the exchange reports used weight above `weightCeiling`. clear()
// cancels everything queued (a STOP button), leaving in-flight jobs to land.
// ══════════════════════════════════════════════════════════════════

export function createQueue({ concurrency = 3, minGapMs = 150, weightCeiling = 1800, usedWeight = () => 0, now = Date.now } = {}) {
  const q = [];
  let active = 0, lastStart = -Infinity, timer = null;

  function pump() {
    if (timer) return;
    while (active < concurrency && q.length) {
      const t = now();
      const gapWait = lastStart + minGapMs - t;
      const weightWait = usedWeight() > weightCeiling ? 60_000 - (t % 60_000) : 0;
      const wait = Math.max(gapWait, weightWait);
      if (wait > 0) { timer = setTimeout(() => { timer = null; pump(); }, wait); return; }
      const job = q.shift();
      active++;
      lastStart = t;
      Promise.resolve().then(job.fn).then(job.resolve, job.reject).finally(() => { active--; pump(); });
    }
  }

  return {
    push(fn) { return new Promise((resolve, reject) => { q.push({ fn, resolve, reject }); pump(); }); },
    clear() {
      const dropped = q.splice(0);
      for (const j of dropped) j.reject(new CancelledError());
      return dropped.length;
    },
    get pending() { return q.length; },
    get active() { return active; },
  };
}

export class CancelledError extends Error {
  constructor() { super('cancelled'); this.name = 'CancelledError'; }
}
