// ══════════════════════════════════════════════════════════════════
// SCREEN · RESEARCH: is new data being recorded, and what did the map find?
//
// Read-only. The recorder's status is its own file, asked for every five
// seconds. The map's verdicts are written by the map's program. This screen
// judges neither, and it can't start or stop the recorder.
// ══════════════════════════════════════════════════════════════════

import { html, render, repaint } from '../lib/html.js';
import { answerSlot, setAnswer } from '../lib/answer.js';
import { createPrefs } from '../lib/prefs.js';
import { utc, ago } from '../lib/format.js';
import { mapResults, recorderStatus } from '../../adapters/host.js';
import { recorderView, gigabytes, KEEP_FREE } from '../research/recorder-model.js';
import { FAMILIES, GROUPS, isMap, pick, summary, mapSentence, rowView, num } from '../research/map-model.js';

const ASK_EVERY_MS = 5_000;
const prefs = createPrefs('ss.research.prefs.v1');
const START = 'data\\recorder-program\\recorder.exe start --into data\\recorded --iex .';

export function mountResearch(root) {
  root.className = 'screen';
  const saved = prefs.load();
  const st = {
    recorder: { data: null, error: null }, map: { data: null, error: null },
    family: saved.family in FAMILIES ? saved.family : 'all',
    group: saved.group === 'all' || saved.group in GROUPS ? saved.group : 'real',
    feeds: false,
  };
  render(root, html`
    <div class="module-header answer-header">
      <div class="mh-left">
        <span class="mh-icon" style="color:var(--orange)">▤</span>
        <span class="mh-title">RESEARCH</span>
      </div>
      ${answerSlot()}
    </div>
    <div class="module-body">
      <section class="wdv2-panel" data-recorder aria-label="Recorder"></section>
      <section class="wdv2-panel" aria-label="Map">
        <div data-summary></div>
        <div data-rows></div>
      </section>
    </div>`);
  const $ = (s) => root.querySelector(s);
  let alive = true, asking = false;

  function paintRecorder() {
    const now = Date.now(), v = recorderView(st.recorder, now);
    const map = isMap(st.map.data) ? mapSentence(st.map.data.questions) : null;
    setAnswer(root, { ...v, body: html`<span class="answer-detail">${[v.detail, map].filter(Boolean).join(' · ')}</span>` });
    repaint($('[data-recorder]'), recorderPanel(v, st, now));
  }
  function paintMap() {
    repaint($('[data-summary]'), mapSummary(st));
    repaint($('[data-rows]'), mapRows(st));
  }

  async function askRecorder() {
    if (asking) return;
    asking = true;
    try { st.recorder = { data: await recorderStatus(), error: null }; } catch (e) { st.recorder = { ...st.recorder, error: e.message }; }
    asking = false;
    if (alive) paintRecorder();
  }
  async function askMap() {
    try {
      const data = await mapResults();
      if (!isMap(data)) throw new Error('map/results.json has another form than expected');
      st.map = { data, error: null };
    } catch (e) { st.map = { ...st.map, error: e.message }; }
    if (alive) { paintRecorder(); paintMap(); }
  }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'feeds') { st.feeds = !st.feeds; paintRecorder(); }
    if (b.dataset.act === 'recorder') askRecorder();
    if (b.dataset.act === 'map') askMap();
    if (b.dataset.act === 'pick') {
      st.family = b.dataset.family; st.group = b.dataset.group;
      prefs.save({ family: st.family, group: st.group });
      paintMap();
      const wrap = $('.map-wrap');
      if (wrap) wrap.scrollTop = 0;
    }
  });

  paintRecorder(); paintMap();
  askRecorder(); askMap();
  const timers = [setInterval(askRecorder, ASK_EVERY_MS), setInterval(paintRecorder, 1000)];
  return () => { alive = false; timers.forEach(clearInterval); };
}

// ── recorder ──────────────────────────────────────────────────────
const stat = (label, value, sub, cls = '') => html`<div class="stat"><div class="stat-lbl">${label}</div><div class="stat-val ${cls}">${value}</div><div class="stat-sub">${sub}</div></div>`;

function recorderPanel(v, st, now) {
  const title = (right) => html`<div class="wdv2-ptitle"><span>Recorder</span><span class="wdv2-ptitle-right">${right}</span></div>`;
  if (!v.feeds) {
    return html`${title('')}
      <p class="research-note">${v.kind === 'loading' ? 'Reading the status…' : html`${v.detail}. <button class="btn-ghost" data-act="recorder" data-k="recorder">READ AGAIN</button>`}</p>
      ${v.kind === 'error' && howToStart()}`;
  }
  const wrong = v.feeds.filter(f => f.state === 'gap' || f.state === 'late');
  return html`
    ${title(`status written ${ago(v.seen, now)}`)}
    ${!v.live && html`<p class="research-note research-bad">${v.detail}. Liquidations and order books that are missed can't be fetched later.</p>${howToStart()}`}
    ${v.live && wrong.map(f => html`<p class="research-note research-warn">${f.name}: ${f.word.toLowerCase()} ${f.note}</p>`)}
    <div class="stat-row research-stats">
      ${stat(v.live ? 'Running for' : 'Ran for', v.ran, `since ${utc(v.since)} UTC`)}
      ${stat(v.live ? 'Feeds' : 'Feeds at the end', `${v.good} of ${v.feeds.length}`, `order books of ${v.contracts ?? '—'} contracts`, v.good < v.feeds.length ? 'research-warn' : '')}
      ${stat(v.live ? 'Stored today' : 'Stored that day', gigabytes(v.bytes), v.thinned ? 'large day: prices are thinned out' : 'counted from midnight UTC')}
      ${stat('Free disk', gigabytes(v.free), `stops by itself below ${gigabytes(KEEP_FREE)}`, v.lowDisk ? 'research-warn' : '')}
    </div>
    <button class="row-toggle research-toggle" data-act="feeds" data-k="feeds" aria-expanded="${st.feeds}"><span class="chev">▸</span>${st.feeds ? 'Hide the feeds' : `Show the ${v.feeds.length} feeds`}</button>
    ${st.feeds && html`<div class="table-wrap" tabindex="0" role="region" aria-label="Feeds"><table class="data-table first-fixed">
      <thead><tr><th>Feed</th><th>${v.live ? 'State' : 'Last state'}</th><th>Last message</th><th class="num">Messages</th><th>Last gap</th></tr></thead>
      <tbody>${v.feeds.map(f => html`<tr>
        <td>${f.name}</td>
        <td class="${f.state === 'gap' ? 'research-bad' : f.state === 'late' ? 'research-warn' : ''}">${f.word}${f.note && `, ${f.note}`}</td>
        <td>${f.last ? (v.live ? ago(f.last, now) : `${utc(f.last)} UTC`) : 'none'}</td>
        <td class="num">${f.messages?.toLocaleString('en-US') ?? '—'}</td>
        <td>${f.lastGap ? `${utc(f.lastGap.from)} UTC, ${f.lastGap.length}: ${f.lastGap.why}` : 'none'}</td>
      </tr>`)}</tbody></table></div>`}`;
}

const howToStart = () => html`<p class="research-note">Start it from the project folder: <code>${START}</code></p>`;

// ── map ───────────────────────────────────────────────────────────
function mapSummary({ map, family, group }) {
  const failed = map.error && html`<p class="research-note ${map.data ? 'research-warn' : 'research-bad'}">${map.error}.${map.data && ' Shown is what was read before.'} <button class="btn-ghost" data-act="map" data-k="map">READ AGAIN</button></p>`;
  if (!map.data) return html`<div class="wdv2-ptitle"><span>Map</span></div>${failed || html`<p class="research-note">Reading the results…</p>`}`;
  const cols = ['all', ...Object.keys(GROUPS)];
  return html`
    <div class="wdv2-ptitle"><span>Map: what moves crypto prices</span><span class="wdv2-ptitle-right">last asked ${map.data.asked}</span></div>
    ${failed}
    <div class="table-wrap"><table class="data-table first-fixed map-summary">
      <thead><tr><th>Family</th>${cols.map(c => html`<th class="num">${GROUPS[c]?.name ?? 'Questions'}</th>`)}<th>About</th></tr></thead>
      <tbody>${summary(map.data.questions).map(row => html`<tr>
        <td>${FAMILIES[row.family]?.name ?? 'All'}</td>
        ${cols.map(c => {
          const n = row.counts[c], on = row.family === family && c === group;
          return html`<td class="num">${n || on
            ? html`<button class="map-count" data-act="pick" data-family="${row.family}" data-group="${c}" data-k="pick:${row.family}:${c}" aria-pressed="${on}" aria-label="${FAMILIES[row.family]?.name ?? 'All families'}, ${GROUPS[c]?.name ?? 'all questions'}: ${n}">${n}</button>`
            : html`<span class="map-zero">0</span>`}</td>`;
        })}
        <td>${FAMILIES[row.family]?.about ?? 'choose a number to see its questions'}</td>
      </tr>`)}</tbody></table></div>`;
}

function mapRows({ map, family, group }) {
  if (!map.data) return '';
  const rows = pick(map.data.questions, { family, group }).map(rowView);
  const title = [FAMILIES[family]?.name ?? 'All families', GROUPS[group]?.name ?? 'all questions'].join(', ').toLowerCase();
  const bars = Object.entries(map.data.bars ?? {}).map(([f, p]) => `${FAMILIES[f]?.name.toLowerCase() ?? f} ${num(p * 100)}%`).join(', ');
  return html`
    <div class="wdv2-ptitle map-title"><span>${title}: ${rows.length}</span><span class="wdv2-ptitle-right">gains are before costs, 1 bp is 0.01%</span></div>
    ${rows.length === 0 ? html`<div class="wdv2-empty">No question has this result.</div>` : html`
    <div class="table-wrap map-wrap" tabindex="0" role="region" aria-label="Questions"><table class="data-table first-fixed map-table">
      <thead><tr><th>No.</th><th>Question</th><th>Over</th><th class="num">Average gain</th><th class="num">Cost of a trade</th><th class="num">Chance of luck (p)</th><th class="num">Good quarters</th><th class="num">Last year keeps</th><th>Result</th></tr></thead>
      <tbody>${rows.map(q => html`<tr>
        <td>${q.id}</td>
        <td class="map-text">${q.asks}</td>
        <td>${q.span}</td>
        <td class="num"><span class="map-gain">${q.gain}</span> ${q.error}</td>
        <td class="num">${q.cost}</td>
        <td class="num">${q.p}</td>
        <td class="num">${q.quarters}</td>
        <td class="num">${q.lastYear}</td>
        <td class="map-text">${q.result}</td>
      </tr>`)}</tbody></table></div>`}
    <details class="map-help"><summary>How to read this</summary>
      <p>Each question was written down before its answer was looked at, and only its first answer counts. The gain is what knowing the fact adds on average, over all moments. A trade of its own needs at least four times its cost.</p>
      <p>Chance of luck: how often a gain this large appears when there is no effect. Many questions were asked, so the best one of a family needs less than: ${bars}. Risk questions are measured by the error of a forecast (QLIKE, Brier), not in bp.</p>
      <p>Last year keeps: the last year's gain as a share of the years before. A finding keeps at least half.</p>
    </details>`;
}
