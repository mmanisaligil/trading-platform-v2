// The research verdict on each stock candidate, set by hand on 2026-12-28 from
// docs/STOCKS-P2-FINDINGS.md. Every screen that shows a setup shows this with it.
//   untested  no result yet        failed  did not pass its registered test
//   paper     passed, in a forward paper book

export const VERDICTS = Object.freeze({
  E1: { status: 'failed', text: 'Failed its test: −0.07R a trade after costs' },
  E2: { status: 'failed', text: 'Failed its test: −0.12R a trade after costs' },
  E3: { status: 'failed', text: 'Failed its test: −0.02R a trade after costs' },
});
export const anyTradeable = () => Object.values(VERDICTS).some(v => v.status === 'paper');
