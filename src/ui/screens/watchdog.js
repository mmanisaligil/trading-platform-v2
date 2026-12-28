// ══════════════════════════════════════════════════════════════════
// SCREEN · WATCHDOG — one pair, in depth
//
// v0.8's two-column deep view, rebuilt on the v0.9 contract:
//   A live ticker · B candle strip · C market state (context, not a signal)
//   D scenario board (every veto, passed or fired) · E structural map
//   F levels from the scenario's OWN geometry (the function the paper book
//   trades — not v0.8's ATR-multiple ladder) · a verdict that only states what
//   the research supports.
// Binance only (v0.8 mixed Bybit prices with Binance levels — audit H-06).
// ══════════════════════════════════════════════════════════════════

import { html, render } from '../lib/html.js';
import { px, utc, ago, countdown, msToNextClose, r as fmtR } from '../lib/format.js';
import { appState } from '../app-state.js';
import { fetchSymbolSnapshot, fetchFormingKline, openSymbolStream } from '../../adapters/binance.js';
import { getUniverse } from '../universe.js';
import { deepScan } from '../watchdog/deep-scan.js';
import { buildBoard, focusOf, verdictOf, paperReasons, REGIME_LENS, STAGE } from '../watchdog/board.js';
import { lastClosedOpen } from '../recon/scanner.js';
import { PIP, PIP_GLYPH, STATUS_TEXT } from '../recon/pips.js';
import { minRiskText } from '../recon/min-risk.js';
import { SCENARIOS, STATUS } from '../../scenarios/registry.js';
import { intervalMs } from '../../config/intervals.js';

const TFS = ['15m', '1h', '4h', '1d'];
const BOOK_TF = '4h';
const FALLBACK_BOOK = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'ADAUSDT', 'LINKUSDT', 'AVAXUSDT', 'DOGEUSDT'];
const PREFS_KEY = 'ss.watchdog.prefs.v1';
const sanitize = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

function loadPrefs() { try { return JSON.parse(localStorage.getItem(PREFS_KEY)) ?? {}; } catch { return {}; } }
function savePrefs(p) { try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch { /* storage blocked */ } }

const pctOf = (a, b) => (Number.isFinite(a) && Number.isFinite(b) && b ? ((a - b) / b) * 100 : null);
const signedPct = (v, d = 2) => (Number.isFinite(v) ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}%` : '—');
const compact = (v) => !Number.isFinite(v) ? '—' : v >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : `${(v / 1e3).toFixed(0)}K`;
const cls = (v) => (!Number.isFinite(v) || v === 0 ? '' : v > 0 ? 'pos' : 'neg');
const STAGE_TEXT = {
  [STAGE.NA]: 'timeframe or data not declared by this scenario · not evaluated',
  [STAGE.NODIR]: 'no direction resolved · vetoes not reached',
};

export function mountWatchdog(root, { params = [] }) {
  const prefs = loadPrefs();
  const symbol = sanitize(params[0]) || sanitize(prefs.symbol) || 'BTCUSDT';
  const tf = TFS.includes(params[1]) ? params[1] : TFS.includes(prefs.tf) ? prefs.tf : BOOK_TF;
  savePrefs({ symbol, tf });
  const go = (sym, t = tf) => { const s = sanitize(sym); if (s) location.hash = `#/watchdog/${s}/${t}`; };

  const live = { last: null, prev: null, open: null, high: null, low: null, quoteVol: null, bid: null, ask: null,
                 mark: null, index: null, funding: null, nextFundingAt: null, forming: null, dirty: false };
  let scan = null, board = null, scanning = false, attemptedBar = null, attemptedAt = 0, navList = [];
  let wsState = 'off', warnedWs = false, lastPoll = 0;

  root.className = 'screen';
  render(root, html`
    <div class="module-header">
      <div class="mh-left">
        <span class="mh-icon" style="color:var(--purple)">◉</span><span class="mh-title">WATCHDOG</span>
        <span class="mh-sub">Scenario deep view · Binance USDT-M only · ${symbol} · ${tf.toUpperCase()}</span>
      </div>
      <div class="mh-right"><div class="ctx-chips" data-chips></div></div>
    </div>
    <div class="module-toolbar">
      <input class="search-box wd-pair" data-pair list="wd-pairs" value="${symbol}" spellcheck="false" autocomplete="off" title="Type a pair and press Enter"/>
      <datalist id="wd-pairs" data-pairs></datalist>
      <div class="tf-selector"><span class="tf-label">TF</span>
        ${TFS.map(t => html`<button class="tf-btn ${t === tf ? 'active' : ''}" data-tf="${t}" title="${t === BOOK_TF ? 'The paper book’s timeframe' : 'Untested: no forward evidence on this timeframe'}">${t.toUpperCase()}</button>`)}
      </div>
      <button class="btn-ghost" data-act="prev" title="Previous pair  [">◀ PREV</button>
      <button class="btn-primary" data-act="scan">◉ DEEP SCAN</button>
      <button class="btn-ghost" data-act="next" title="Next pair  ]">NEXT ▶</button>
      <div class="wd-candle-countdown"><span class="cc-lbl">NEXT ${tf.toUpperCase()} CLOSE</span><span class="wdcc-val" data-cd>—</span></div>
      <span class="ws-status-chip"><span class="ws-dot" data-wsdot></span><span class="toolbar-note" data-wslabel>WS OFF</span></span>
    </div>
    <div class="recon-banner" data-banner hidden></div>
    <div class="wd-body">
      <div class="wd-col">
        <div class="wdv2-panel"><div class="wdv2-ptitle"><span>◈ A · LIVE TICKER · BINANCE</span><span class="wdv2-ptitle-right" data-bidask>BID — · ASK —</span></div><div data-p="ticker"></div></div>
        <div class="wdv2-panel"><div class="wdv2-ptitle"><span>◈ B · LAST 8 CANDLES · ${tf.toUpperCase()}</span><span class="wdv2-ptitle-right">closed · forming ▸ is display only</span></div><div data-p="candles"><div class="wdv2-empty">AWAITING SCAN…</div></div></div>
        <div class="wdv2-panel"><div class="wdv2-ptitle"><span>◈ C · MARKET STATE</span><span class="wdv2-ptitle-right">context · not a signal</span></div><div data-p="state"><div class="wdv2-empty">AWAITING SCAN…</div></div></div>
      </div>
      <div class="wd-col">
        <div class="wdv2-panel"><div class="wdv2-ptitle"><span>◈ D · SCENARIO BOARD</span><span class="wdv2-ptitle-right" data-boardsub>—</span></div><div data-p="board"><div class="wdv2-empty">AWAITING SCAN…</div></div></div>
        <div class="wd-row2">
          <div class="wdv2-panel"><div class="wdv2-ptitle"><span>◈ E · STRUCTURAL MAP</span><span class="wdv2-ptitle-right" data-bos>—</span></div><div data-p="ladder"><div class="wdv2-empty">AWAITING SCAN…</div></div></div>
          <div class="wdv2-panel"><div class="wdv2-ptitle"><span>◈ F · LEVELS · SCENARIO GEOMETRY</span><span class="wdv2-ptitle-right" data-levelsub>—</span></div><div data-p="levels"><div class="wdv2-empty">AWAITING SCAN…</div></div></div>
        </div>
      </div>
    </div>
    <div class="wd-verdict-wrap"><div class="wdv2-panel wd-verdict-panel" data-p="verdict"><div class="wd-verdict-header"><span class="wd-verdict-icon">◉</span><span class="wd-verdict-title">WATCHDOG · SCANNING ${symbol}…</span></div></div></div>
    <div class="module-log" data-log></div>`);

  const $ = (s) => root.querySelector(s);
  const panel = (name) => $(`[data-p="${name}"]`);
  const logEl = $('[data-log]');

  function log(msg, kind = 'log-info') {
    const line = document.createElement('div');
    line.className = 'log-line';
    const ts = document.createElement('span'); ts.className = 'log-ts'; ts.textContent = new Date().toISOString().slice(11, 19);
    const tx = document.createElement('span'); tx.className = kind; tx.textContent = msg;
    line.append(ts, tx);
    logEl.append(line);
    while (logEl.childElementCount > 200) logEl.firstElementChild.remove();
    logEl.scrollTop = logEl.scrollHeight;
  }

  const bookSet = () => new Set(appState.get().ledger.data?.book?.symbols ?? FALLBACK_BOOK);
  const inBook = () => bookSet().has(symbol);

  // ── A · ticker ───────────────────────────────────────────────────
  function renderTicker() {
    live.dirty = false;
    const last = live.last ?? scan?.state.d.price ?? null;
    const dir = Number.isFinite(live.prev) && Number.isFinite(last) && last !== live.prev ? (last > live.prev ? 'up' : 'down') : '';
    const spread = Number.isFinite(live.bid) && Number.isFinite(live.ask) && live.bid > 0 ? ((live.ask - live.bid) / live.bid) * 100 : null;
    const fundIn = Number.isFinite(live.nextFundingAt) ? countdown(live.nextFundingAt - Date.now()) : '—';
    $('[data-bidask]').textContent = `BID ${px(live.bid)} · ASK ${px(live.ask)}`;
    const item = (l, v, c = '') => html`<div class="wd-tm-item"><div class="wd-tm-lbl">${l}</div><div class="wd-tm-val ${c}">${v}</div></div>`;
    render(panel('ticker'), html`
      <div class="wd-price-big-wrap"><div class="wd-price-big ${dir}">${px(last)}</div>
        <div class="wd-price-chg ${cls(pctOf(last, live.open))}">${signedPct(pctOf(last, live.open))}<span class="dim"> 24H</span></div></div>
      <div class="wd-ticker-meta">
        ${item('HIGH 24H', px(live.high))}${item('LOW 24H', px(live.low))}${item('VOLUME 24H', compact(live.quoteVol))}
        ${item('MARK', px(live.mark))}${item('INDEX', px(live.index))}${item('SPREAD', Number.isFinite(spread) ? `${spread.toFixed(4)}%` : '—')}
        ${item('FUNDING', Number.isFinite(live.funding) ? `${(live.funding * 100).toFixed(4)}%` : '—', cls(live.funding))}${item('NEXT FUNDING', fundIn)}
        ${item('EVALUATED CLOSE', scan ? px(scan.state.d.price) : '—')}
      </div>`);
    live.prev = last;
  }

  // ── B · candles ──────────────────────────────────────────────────
  function renderCandles() {
    if (!scan) return;
    const closed = scan.klines.slice(-8);
    const lastOpen = closed[closed.length - 1]?.[0];
    const forming = live.forming && live.forming[0] > lastOpen ? live.forming : null;
    const all = forming ? [...closed, forming] : closed;
    const hi = Math.max(...all.map(c => +c[2])), lo = Math.min(...all.map(c => +c[3]));
    const range = hi - lo || 1, H = 60;
    const bars = all.map((c, i) => {
      const o = +c[1], h = +c[2], l = +c[3], cl = +c[4];
      const isForming = forming && i === all.length - 1;
      const bull = cl >= o;
      const label = isForming ? '▸' : (tf === '1d' ? utc(c[0]).slice(5, 10) : utc(c[0]).slice(11, 16));
      return html`
        <div class="wdc-wrap ${isForming ? 'latest' : ''}" title="${utc(c[0])} UTC · O ${px(o)} H ${px(h)} L ${px(l)} C ${px(cl)}${isForming ? ' · forming (not evaluated)' : ''}">
          <div class="wdc-bar-area">
            <div class="wdc-wick" style="top:${(((hi - h) / range) * H).toFixed(1)}px;height:${(((h - l) / range) * H).toFixed(1)}px"></div>
            <div class="wdc-body ${bull ? 'bull' : 'bear'} ${isForming ? 'forming' : ''}" style="top:${(((hi - Math.max(o, cl)) / range) * H).toFixed(1)}px;height:${Math.max(2, (Math.abs(cl - o) / range) * H).toFixed(1)}px"></div>
          </div>
          <div class="wdc-label">${label}</div>
          <div class="wdc-price ${bull ? 'pos' : 'neg'}">${signedPct(pctOf(cl, o))}</div>
        </div>`;
    });
    const vols = closed.map(c => +c[7]);
    const avgVol = vols.reduce((a, b) => a + b, 0) / (vols.length || 1);
    const net = pctOf(+closed[closed.length - 1][4], +closed[0][4]);
    const bulls = closed.filter(c => +c[4] >= +c[1]).length;
    render(panel('candles'), html`
      <div class="wd-candle-strip">${bars}</div>
      <div class="wd-candle-stats">
        <span class="wdcs-item">BULL<span class="wdcs-val pos">${bulls}</span></span>
        <span class="wdcs-item">BEAR<span class="wdcs-val neg">${closed.length - bulls}</span></span>
        <span class="wdcs-item">AVG VOL<span class="wdcs-val">${compact(avgVol)}</span></span>
        <span class="wdcs-item">LAST/AVG<span class="wdcs-val">${(vols[vols.length - 1] / avgVol).toFixed(2)}×</span></span>
        <span class="wdcs-item">NET (8)<span class="wdcs-val ${cls(net)}">${signedPct(net)}</span></span>
      </div>`);
  }

  // ── C · market state ─────────────────────────────────────────────
  function renderState() {
    const { d, regime, htfTf, htfData } = scan.state;
    const htf = htfTf ? htfData?.[htfTf] : null;
    const htfTxt = !htfTf ? 'none for 1d' : !htf ? 'unavailable' : `${htf.bullEMA ? 'BULL stack' : htf.bearEMA ? 'BEAR stack' : 'MIXED'} · ${htf.aboveE200 === null ? '—' : htf.aboveE200 ? 'above' : 'below'} EMA200`;
    const sq = d.squeeze;
    const item = (l, v, c = '') => html`<div class="wd-tm-item"><div class="wd-tm-lbl">${l}</div><div class="wd-tm-val ${c}">${v}</div></div>`;
    render(panel('state'), html`
      <div class="wd-state-pills">
        <span class="regime-pill rp-${regime.toLowerCase()}" title="Engine volatility regime (computeRegime) — resolves the timeframe config">VOL · ${regime}</span>
        <span class="regime-pill rp-trend-${scan.trend.toLowerCase()}" title="50/200 EMA stack — the paper book’s trend tag">TREND · ${scan.trend}</span>
        <span class="regime-pill" title="Higher-timeframe context the scenarios read (C-06 fixed: this check can fail)">${(htfTf ?? '—').toUpperCase()} · ${htfTxt}</span>
      </div>
      <div class="wd-ticker-meta">
        ${item('ADX', d.adx.toFixed(1), d.adx >= 25 ? 'pos' : '')}${item('RSI', d.rsi.toFixed(1))}${item('ATR', `${px(d.atr)} · ${((d.atr / d.price) * 100).toFixed(2)}%`)}
        ${item('BB %B', d.bollingerPctB.toFixed(2))}${item('SQUEEZE', !sq ? '—' : sq.fired ? `FIRED ${String(sq.momentumDir).toUpperCase()}` : sq.squeeze ? `ON · ${sq.bars} bars` : 'OFF')}
        ${item('VOL RATIO', `${d.volRatio.toFixed(2)}×`)}
        ${item('BoS', d.bos.bosBull ? 'BULL' : d.bos.bosBear ? 'BEAR' : 'none', d.bos.bosBull ? 'pos' : d.bos.bosBear ? 'neg' : '')}
        ${item('CHoCH', d.choch?.chochBull ? 'BULL' : d.choch?.chochBear ? 'BEAR' : 'none')}
        ${item('SWINGS', d.swingStruct?.trend ? String(d.swingStruct.trend).toUpperCase() : '—')}
        ${item('ZONE', d.premDisc ? (d.premDisc.inPremium ? 'PREMIUM' : d.premDisc.inDiscount ? 'DISCOUNT' : 'EQUILIBRIUM') : '—')}
        ${item('CVD', d.cvd ? String(d.cvd.cvdDir).toUpperCase() : '—')}
        ${item('PATTERN', d.pat?.p && d.pat.p !== 'NONE' ? d.pat.p : '—')}
      </div>`);
  }

  // ── D · scenario board ───────────────────────────────────────────
  function renderBoard() {
    $('[data-boardsub]').textContent = `bar ${utc(scan.barOpen)} UTC · scanned ${ago(scan.scannedAt)}`;
    render(panel('board'), html`<div class="vb-grid">${board.map(b => html`
      <div class="vb-card st-${b.status} vb-${b.pip.pip}">
        <div class="vb-head">
          <span class="pip pip-${b.pip.pip} st-${b.status}">${PIP_GLYPH[b.pip.pip]}</span><b>${b.code}</b>
          <span class="vb-name">${b.label}</span><span class="vb-status">${STATUS_TEXT[b.status]}</span>
        </div>
        <div class="vb-sum">${b.pip.summary}</div>
        ${b.stage === STAGE.EVALUATED
          ? html`<ul class="vb-vetoes">${b.vetoes.map(v => html`<li class="vv-${v.state}" title="${v.error ? `veto threw: ${v.error} — fails closed` : ''}"><span class="vv-ico">${v.state === 'fired' ? '✕' : '✓'}</span>${v.id} · ${v.label}</li>`)}</ul>`
          : html`<div class="vb-stage">${b.stage === STAGE.DIR_OFF ? `${b.dir} resolved · a direction this scenario does not trade` : STAGE_TEXT[b.stage]}</div>`}
        ${b.geo && html`<div class="vb-geo">entry ${px(b.geo.entry)} · stop ${px(b.geo.sl)} · target ${px(b.geo.tp2)} · ${b.geo.tp2R.toFixed(2)}R${b.geo.viable ? '' : ' · below floor'}${b.pip.pip === PIP.LOWRISK ? ' · below minimum risk' : ''}</div>`}
        ${b.tiers && html`<details class="vb-tele"><summary>score telemetry · not a gate</summary>
          <div>score ${b.score} · T1 ${b.tiers.t1.toFixed(2)} · T2 ${b.tiers.t2.toFixed(2)} · T3 ${b.tiers.t3.toFixed(2)}</div>
          <div class="dim">${Object.entries(b.buckets ?? {}).map(([k, v]) => `${k} ${v}`).join(' · ')}</div></details>`}
      </div>`)}</div>`);
  }

  // ── E · structural map ───────────────────────────────────────────
  function renderLadder() {
    const { d } = scan.state;
    const focus = focusOf(board);
    const price = d.price;
    const rows = [];
    const pctFrom = (p) => signedPct(pctOf(p, price));
    const dots = (n) => html`<span class="wdl-dots">${[1, 2, 3].map(i => html`<span class="wdl-dot ${i <= n ? 'on' : ''}"></span>`)}</span>`;
    for (const s of (d.sr?.res ?? []).slice(0, 3)) rows.push({ cls: 'wdl-res', label: 'RESISTANCE', price: s.price, meta: pctFrom(s.price), extra: dots(s.strength) });
    for (const s of (d.sr?.sup ?? []).slice(0, 3)) rows.push({ cls: 'wdl-sup', label: 'SUPPORT', price: s.price, meta: pctFrom(s.price), extra: dots(s.strength) });
    if (focus?.geo) {
      const g = focus.geo;
      rows.push({ cls: 'wdl-tp', label: 'TARGET', price: g.tp2, meta: pctFrom(g.tp2), extra: html`<span class="wdl-tag wdl-tag-tp">${focus.code} TP2</span>` });
      if (Number.isFinite(g.tp1)) rows.push({ cls: 'wdl-tp', label: 'TP1 · 50%', price: g.tp1, meta: pctFrom(g.tp1), extra: html`<span class="wdl-tag wdl-tag-tp">${focus.code} TP1</span>` });
      rows.push({ cls: 'wdl-sl', label: 'STOP', price: g.sl, meta: pctFrom(g.sl), extra: html`<span class="wdl-tag wdl-tag-sl">INVALIDATION</span>` });
      if (focus.code === 'S1' && Number.isFinite(g.anchor)) rows.push({ cls: 'wdl-entry-pat', label: 'LIMIT ENTRY', price: g.anchor, meta: pctFrom(g.anchor), extra: html`<span class="wdl-tag wdl-tag-pat">MAKER</span>` });
    }
    rows.sort((a, b) => b.price - a.price);
    const out = [];
    let placed = false;
    for (const r of rows) {
      if (!placed && r.price <= price) { out.push({ current: true }); placed = true; }
      out.push(r);
    }
    if (!placed) out.push({ current: true });

    const f = focus;
    const banner = f
      ? html`<div class="wdl-dir-banner ${f.dir === 'LONG' ? 'long' : 'short'} kind-${f.pip.pip}">
          <span class="wdl-dir-arrow">${f.dir === 'LONG' ? '▲' : '▼'}</span><span class="wdl-dir-txt">${f.dir}</span>
          <span class="wdl-dir-state">${f.code} · ${f.pip.pip === PIP.SIGNAL ? 'PAPER SCENARIO' : f.pip.pip === PIP.RESEARCH ? 'RESEARCH ONLY' : f.pip.pip === PIP.LOWRISK ? '⊘ BELOW MINIMUM RISK' : 'BELOW REWARD FLOOR'}</span></div>`
      : html`<div class="wdl-dir-banner none"><span class="wdl-dir-txt dim">NO SCENARIO ELIGIBLE ON THIS BAR · levels are structure only</span></div>`;
    render(panel('ladder'), html`
      ${banner}
      <div class="wd-price-ladder">${out.map(r => r.current
        ? html`<div class="wdl-item wdl-current"><span class="wdl-label">CLOSE</span><span class="wdl-price">${px(price)}</span><span class="wdl-meta">evaluated bar · live ${px(live.last)}</span></div>`
        : html`<div class="wdl-item ${r.cls}"><span class="wdl-label">${r.label}</span><span class="wdl-price">${px(r.price)}</span><span class="wdl-meta">${r.meta}</span>${r.extra}</div>`)}</div>
      <div class="wd-ema-levels">
        ${[['EMA9', d.e9], ['EMA21', d.e21], ['EMA50', d.e50], ['EMA200', d.e200]].filter(([, v]) => Number.isFinite(v)).map(([l, v]) =>
          html`<span class="wd-ema-pill"><span class="dim">${l}</span> <span class="${price > v ? 'pos' : 'neg'}">${px(v)}</span> <span class="dim">${signedPct(pctOf(price, v))}</span></span>`)}
        ${d.poc && html`<span class="wd-ema-pill"><span class="dim">POC</span> ${px(d.poc.value)} <span class="dim">${d.poc.migrating === 'up' ? '↑' : d.poc.migrating === 'down' ? '↓' : '→'} ${String(d.poc.migrating).toUpperCase()}</span></span>`}
        ${d.vwap && html`<span class="wd-ema-pill"><span class="dim">VWAP</span> ${px(d.vwap.value)}</span>`}
      </div>`);
    const bos = $('[data-bos]');
    bos.textContent = d.bos.bosBull ? 'BoS BULL' : d.bos.bosBear ? 'BoS BEAR' : 'no BoS';
    bos.className = `wdv2-ptitle-right ${d.bos.bosBull ? 'pos' : d.bos.bosBear ? 'neg' : ''}`;
  }

  // ── F · levels ───────────────────────────────────────────────────
  function renderLevels() {
    const focus = focusOf(board);
    const sub = $('[data-levelsub]');
    if (!focus?.geo) {
      sub.textContent = '—';
      render(panel('levels'), html`<div class="wdv2-empty">NO ELIGIBLE SCENARIO · NO PLAN ON THIS BAR</div>`);
      return;
    }
    const g = focus.geo, atr = scan.state.d.atr;
    const risk = Math.abs(g.entry - g.sl);
    const entryMode = focus.code === 'S1'
      ? `limit ${px(g.anchor)} · maker · waits 5 bars`
      : 'market · next bar open · taker';
    sub.textContent = `${focus.code} · ${focus.status === STATUS.PAPER ? 'paper scenario' : 'research only'}`;
    const lowRisk = minRiskText(focus.pip.minRisk, { onBook: focus.status === STATUS.PAPER });
    const lv = (l, v, s, c = '') => html`<div class="wdlv-item"><div class="wdlv-lbl">${l}</div><div class="wdlv-val ${c}">${v}</div>${s && html`<div class="wdlv-sub">${s}</div>`}</div>`;
    render(panel('levels'), html`
      ${lowRisk && html`<div class="min-risk-note">⊘ <b>Below the minimum risk.</b> ${focus.code}: ${lowRisk}.</div>`}
      <div class="wd-levels-grid">
        ${lv('PLANNED ENTRY', px(g.entry), entryMode, 'wdlv-entry')}
        ${lv('STOP', px(g.sl), `${signedPct(pctOf(g.sl, g.entry))} · ${(risk / atr).toFixed(2)}× ATR`, 'wdlv-sl')}
        ${lv('TARGET', px(g.tp2), signedPct(pctOf(g.tp2, g.entry)), 'wdlv-tp')}
        ${Number.isFinite(g.tp1) ? lv('TP1 · 50% OFF', px(g.tp1), 'then stop to break-even', 'wdlv-tp') : lv('TP1', '—', 'single target')}
        ${lv('REWARD : RISK', `${g.tp2R.toFixed(2)}R`, !g.viable ? 'below the floor → no trade' : lowRisk ? 'but below the minimum risk' : 'clears the floor', g.viable && !lowRisk ? 'wdlv-rr-good' : 'wdlv-rr-bad')}
        ${lv('RISK', `${((risk / g.entry) * 100).toFixed(2)}%`, 'of price, to the stop')}
      </div>
      <div class="wdlv-note">Planned from the signal bar’s close by ${focus.code}’s own geometry, the function the backtest and the paper book use. Costs and funding are charged in the simulator, not shown here.</div>`);
  }

  // ── verdict ──────────────────────────────────────────────────────
  function renderVerdict() {
    if (!board) return;
    const v = verdictOf(board, { tf, bookTf: BOOK_TF, inBook: inBook() });
    const ledger = appState.get().ledger.data;
    const icon = { signal: '●', untested: '⚠', lowrisk: '⊘', research: '◌', none: '·' }[v.kind];
    const lines = [];
    const add = (ico, text, c = '') => lines.push(html`<div class="wd-vi ${c}"><span class="wd-vi-ico">${ico}</span><span class="wd-vi-txt">${text}</span></div>`);

    for (const s of v.signals) {
      const g = s.geo;
      add('●', html`<strong>${s.code} ${s.dir}</strong> · ${g.tp2R.toFixed(2)}R to target · ${s.code === 'S1' ? 'limit entry' : 'market entry'}`);
      if (tf === BOOK_TF && inBook()) {
        const e = ledger?.entries?.[`${s.code}:${symbol}:${scan.barOpen}`];
        add(e ? '✓' : '·', e ? html`in the paper ledger: <strong>${e.status}</strong>` : 'not in the ledger yet · run npm run paper after the close', e ? 'ok' : '');
      }
      const lens = REGIME_LENS[s.code]?.[scan.trend];
      if (lens) add('◇', lens.n ? `backtest lens · ${s.code} in ${scan.trend}: mean ${fmtR(lens.e, 3)}R over ${lens.n} trades · context, never a gate` : `backtest lens · ${s.code} never fired in ${scan.trend}`);
    }
    for (const line of paperReasons(board)) add('✕', line, v.kind === 'lowrisk' ? '' : 'dim');
    for (const b of board.filter(x => x.status === STATUS.PAPER && x.pip.pip === PIP.LOWRISK)) {
      const e = tf === BOOK_TF && ledger?.entries?.[`${b.code}:${symbol}:${scan.barOpen}`];
      if (e) add('◎', html`${b.code} in the paper ledger: <strong>${e.status}</strong>${e.note ? ` · ${e.note}` : ''}`);
    }
    add(tf === BOOK_TF ? '✓' : '⚠', tf === BOOK_TF ? 'timeframe 4h: the paper book’s' : `timeframe ${tf}: untested, no forward evidence`, tf === BOOK_TF ? 'ok' : 'warn');
    add(inBook() ? '✓' : '⚠', inBook() ? `${symbol} is on the paper book` : `${symbol} is outside the book (nine majors only)`, inBook() ? 'ok' : 'warn');
    const mine = ledger ? Object.values(ledger.entries).filter(e => e.symbol === symbol && (e.status === 'OPEN' || e.status === 'PENDING')) : [];
    add('◎', mine.length
      ? `paper book on ${symbol}: ${mine.map(e => `${e.sleeve} ${e.dir} ${e.status}${e.trade ? ` ${fmtR(e.trade.netR ?? e.trade.R)}R` : ''}`).join(' · ')}`
      : `paper book on ${symbol}: no open or pending position`);
    if (ledger?.book) add('◷', `the book is collecting until ${utc(Date.parse(`${ledger.book.start}T00:00:00Z`) + ledger.book.windowDays * 86_400_000).slice(0, 10)} · nothing here is a verdict on the edge`, 'dim');

    render(panel('verdict'), html`
      <div class="wd-verdict-header"><span class="wd-verdict-icon">${icon}</span><span class="wd-verdict-title">${v.headline}</span>
        <span class="wd-verdict-note">paper only · no order path</span></div>
      <div class="wd-verdict-checklist">${lines}</div>`);
    panel('verdict').className = `wdv2-panel wd-verdict-panel vs-${v.kind}`;
  }

  function renderChips() {
    const chip = (l, v, c = '') => html`<div class="ctx-chip"><span class="cc-lbl">${l}</span><span class="cc-val ${c}">${v}</span></div>`;
    render($('[data-chips]'), [
      chip('PAIR', symbol), chip('TF', tf.toUpperCase()),
      chip('LAST', px(live.last)), chip('24H', signedPct(pctOf(live.last, live.open)), cls(pctOf(live.last, live.open))),
      chip('FUND', Number.isFinite(live.funding) ? `${(live.funding * 100).toFixed(4)}%` : '—'),
      chip('BAR', scan ? utc(scan.barOpen).slice(5) : '—'),
    ]);
    const banner = $('[data-banner]');
    const warn = [tf !== BOOK_TF && `UNTESTED TIMEFRAME · ${tf.toUpperCase()}`, !inBook() && `${symbol} IS OUTSIDE THE PAPER BOOK`].filter(Boolean);
    banner.hidden = !warn.length;
    if (warn.length) banner.textContent = `${warn.join(' · ')} — the forward evidence is 4h on the nine majors. Read everything here as research.`;
  }

  function renderScan() {
    renderCandles(); renderState(); renderBoard(); renderLadder(); renderLevels(); renderVerdict(); renderChips(); renderTicker();
  }

  // ── actions ─────────────────────────────────────────────────────
  async function runScan() {
    if (scanning) return;
    scanning = true;
    attemptedBar = lastClosedOpen(tf); attemptedAt = Date.now();
    $('[data-act="scan"]').textContent = '◉ SCANNING…';
    try {
      scan = await deepScan(symbol, tf);
      board = buildBoard(scan.results, SCENARIOS);
      renderScan();
      const v = verdictOf(board, { tf, bookTf: BOOK_TF, inBook: inBook() });
      log(`${symbol} ${tf} · bar ${utc(scan.barOpen)} · ${v.headline}`, v.kind === 'signal' ? 'log-ok' : v.kind === 'untested' ? 'log-warn' : 'log-info');
    } catch (e) {
      log(`Deep scan failed: ${e.message}`, 'log-err');
      if (!scan) render(panel('verdict'), html`<div class="wd-verdict-header"><span class="wd-verdict-icon">✕</span><span class="wd-verdict-title">SCAN FAILED · ${e.message}</span></div>`);
    } finally {
      scanning = false;
      $('[data-act="scan"]').textContent = '◉ DEEP SCAN';
    }
  }

  function step(delta) {
    if (!navList.length) return;
    const i = navList.indexOf(symbol);
    go(navList[(i + delta + navList.length) % navList.length]);
  }

  root.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.act === 'scan') runScan();
    else if (b.dataset.act === 'prev') step(-1);
    else if (b.dataset.act === 'next') step(1);
    else if (b.dataset.tf && b.dataset.tf !== tf) go(symbol, b.dataset.tf);
  });
  const pairInput = $('[data-pair]');
  pairInput.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') go(pairInput.value); });
  pairInput.addEventListener('change', () => { if (sanitize(pairInput.value) !== symbol) go(pairInput.value); });
  const onKey = (ev) => {
    if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement) return;
    if (ev.key === '[') step(-1);
    if (ev.key === ']') step(1);
  };
  document.addEventListener('keydown', onKey);

  // Live feed — display only; the engine never sees these ticks.
  const closeWs = openSymbolStream(symbol, tf, {
    onTicker: (t) => { Object.assign(live, { last: t.last, open: t.open, high: t.high, low: t.low, quoteVol: t.quoteVol }); live.dirty = true; },
    onBook: (b) => { live.bid = b.bid; live.ask = b.ask; live.dirty = true; },
    onMark: (m) => { Object.assign(live, m); live.dirty = true; },
    onKline: (k) => { live.forming = k.closed ? null : k.bar; live.formingDirty = true; },
    onStatus: (s) => {
      wsState = s;
      $('[data-wsdot]').className = `ws-dot ${s === 'live' ? 'live' : s === 'error' || s === 'stale' ? 'error' : 'connecting'}`;
      $('[data-wslabel]').textContent = `WS ${s.toUpperCase()}${s === 'live' ? '' : ' · REST 10s'}`;
      if ((s === 'stale' || s === 'error') && !warnedWs) { warnedWs = true; log('Live feed not delivering — ticker and forming candle fall back to REST polling every 10s', 'log-warn'); }
      if (s === 'live' && warnedWs) { warnedWs = false; log('Live feed restored', 'log-ok'); }
    },
  });

  // REST fallback while the stream is not delivering: ticker + forming candle every 10s.
  function pollRest() {
    lastPoll = Date.now();
    Promise.all([fetchSymbolSnapshot(symbol), fetchFormingKline(symbol, tf)])
      .then(([snap, k]) => {
        Object.assign(live, snap);
        live.dirty = true;
        if (k && k[6] >= Date.now()) { live.forming = k; live.formingDirty = true; }
      })
      .catch(e => log(`REST poll failed: ${e.message}`, 'log-warn'));
  }

  const tick = setInterval(() => {
    $('[data-cd]').textContent = countdown(msToNextClose(intervalMs(tf)));
    if (wsState !== 'live' && Date.now() - lastPoll > 10_000) pollRest();
    if (live.dirty) { renderTicker(); renderChips(); }
    if (live.formingDirty && scan) { live.formingDirty = false; renderCandles(); }
    // A new bar closed: rescan once, 3s after the close, and retry every 20s
    // until the exchange publishes it (the scan returns the old bar until then).
    const expected = lastClosedOpen(tf, Date.now() - 3000);
    if (scan && !scanning && scan.barOpen !== expected && (attemptedBar !== expected || Date.now() - attemptedAt > 20_000)) {
      log(`New ${tf} bar closed · rescanning`);
      runScan();
    }
  }, 1000);
  const unsub = appState.subscribe(() => { if (board) { renderVerdict(); renderChips(); } });

  fetchSymbolSnapshot(symbol)
    .then(s => { Object.assign(live, s); renderTicker(); renderChips(); })
    .catch(e => log(`Ticker snapshot failed: ${e.message}`, 'log-err'));
  getUniverse().then(u => {
    render($('[data-pairs]'), u.map(x => html`<option value="${x.symbol}"></option>`));
    navList = inBook() ? [...bookSet()] : u.map(x => x.symbol);
    if (!u.some(x => x.symbol === symbol)) log(`${symbol} is not a trading USDT-M perpetual`, 'log-warn');
  }).catch(e => log(`Universe load failed: ${e.message}`, 'log-warn'));
  log(`Deep scan ${symbol} @ ${tf}`);
  runScan();

  return () => {
    clearInterval(tick);
    document.removeEventListener('keydown', onKey);
    unsub();
    closeWs();
  };
}
