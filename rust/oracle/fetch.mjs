// ══════════════════════════════════════════════════════════════════
// ORACLE · THE DOWNLOADERS          node rust/oracle/fetch.mjs [--check]
//
// Runs every JavaScript downloader that Rust has too, against made-up servers (servers.mjs) and in an empty folder of
// its own. Saved are the answers of the servers, a hash of everything that was asked for, and a hash of every file that
// was there after each step. Rust gets the same answers (rust/crates/fetch/tests/downloads.rs).
//
// The downloaders run as separate programs with made-up keys. They never see this project's data, .env or a server.
// ══════════════════════════════════════════════════════════════════

import { Buffer } from 'node:buffer';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { URL, fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { NODE, hash, save, sources } from './compare.mjs';
import { NOW } from './servers.mjs';
import { UNIVERSE } from '../../src/stocks/universe.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), SERVERS = new URL('./servers.mjs', import.meta.url).href, OUT = new URL('./out/', import.meta.url);
const file = (name) => new URL(name, new URL('../../', import.meta.url)).href;
const SECOND_BAR = Buffer.from(Float64Array.from([1785542400000, 1, 2, 3, 4, 5, 6, 7]).buffer).toString('base64');

/** Folder by folder, step by step: the program with its options, and files that were there before. */
const RUNS = {
  crypto: {
    klines: { run: ['lab/crypto/fetch-archive.js', 'klines', '1h'], before: { 'vision/1h/HAVEUSDT.bin': SECOND_BAR } },
    'klines again': { run: ['lab/crypto/fetch-archive.js', 'klines', '1h', 'BTCUSDT,DODOXUSDT'] },
    spot: { run: ['lab/crypto/fetch-archive.js', 'spot', '1h'] },
    premium: { run: ['lab/crypto/fetch-archive.js', 'premium', '1h', 'BTCUSDT'] },
    funding: { run: ['lab/crypto/fetch-archive.js', 'funding'] },
    holes: { run: ['lab/crypto/fill-holes.js'] },
  },
  stocks: {
    calendar: { run: ['--eval', `import(${JSON.stringify(file('tools/lib/alpaca.js'))}).then(m => m.loadCalendar())`] },
    daily: { run: ['lab/stocks/fetch-daily.js'] },
    tickers: { run: ['lab/stocks/find-tickers.js'] },
    'daily with the found tickers': { run: ['lab/stocks/fetch-daily.js'] },
    // The half that reads the SEC's filings finds nothing to do.
    splits: { run: ['lab/stocks/fetch-splits.js'], before: { 'sec/names.json': Buffer.from('{}').toString('base64') } },
    funds: { run: ['lab/stocks/fetch-funds.js', 'SPY,TLT'] },
    history: { run: ['tools/equity-history.js', '--tickers', 'NVDA,SPY', '--from', '2016-01-05', '--to', '2026-12-30'] },
  },
  macro: {
    macro: { run: ['lab/macro/fetch.js'] },
    long: { run: ['lab/macro/fetch-long.js'] },
    cboe: { run: ['lab/stocks/fetch-cboe.js'] },
  },
  // The search goes on where it stopped.
  'tickers after a stop': {
    tickers: {
      run: ['lab/stocks/find-tickers.js'],
      before: { 'equity/daily/AAA.bin': '', 'equity/tickers.part.json': Buffer.from('{"asked":{"one to three letters":48,"four letters":1136},"found":{"OLD":{"months":2,"dollars":7}}}').toString('base64') },
    },
  },
};

const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const servers = {}, runs = {};
for (const [name, steps] of Object.entries(RUNS)) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'downloads-')), data = path.join(dir, 'data'), log = path.join(dir, 'asked.json');
  fs.mkdirSync(data);
  runs[name] = Object.entries(steps).map(([step, { run, before = {} }]) => {
    for (const [f, content] of Object.entries(before)) { fs.mkdirSync(path.dirname(path.join(data, f)), { recursive: true }); fs.writeFileSync(path.join(data, f), content, 'base64'); }
    const program = run[0].endsWith('.js') ? [path.join(ROOT, run[0]), ...run.slice(1)] : run;
    // No setting of this PC gets in, and no key.
    const env = { SystemRoot: process.env.SystemRoot, TEMP: dir, TMP: dir, VIVIENNE_DATA_DIR: data, ASKED: log, FRED_KEY: 'made-up', ALPACA_KEY_ID: 'made-up', ALPACA_SECRET_KEY: 'made-up', SEC_CONTACT: 'nobody@example.invalid' };
    const done = spawnSync(process.execPath, ['--import', SERVERS, ...program], { cwd: dir, env, encoding: 'utf8', windowsHide: true, maxBuffer: 1 << 28 });
    if (done.status !== 0) throw new Error(`${name}, ${step}: ${done.stderr}`);
    const asked = JSON.parse(fs.readFileSync(log, 'utf8')), requests = Object.keys(asked).sort();
    for (const [request, answers] of Object.entries(asked)) {
      const old = servers[request];
      if (old && JSON.stringify(old) !== JSON.stringify(answers)) throw new Error(`two different answers to ${request}`);
      servers[request] = answers;
    }
    fs.mkdirSync(new URL('fetch/', OUT), { recursive: true });
    fs.writeFileSync(new URL(`fetch/${name} ${step}.txt`, OUT), requests.join('\n'));      // to look at when Rust asks for something else
    // The programs name what didn't work and still end well. Rust ends with an error.
    const failed = [...done.stdout.matchAll(/^failed (\w+)|^(\w+)\.bin \d+$/gm)].map(m => m[1] ?? m[2]).sort();
    const there = files(data).map(f => [path.relative(data, f).replaceAll('\\', '/'), fs.readFileSync(f)]).filter(([f]) => !f.startsWith('sec/')).sort((a, b) => (a[0] < b[0] ? -1 : 1));
    return { step, before, requests: requests.length, asked: hash(requests.join('\n')), failed, files: Object.fromEntries(there.map(([f, content]) => [f, `${content.length} ${hash(content)}`])) };
  });
  fs.rmSync(dir, { recursive: true });
}

/** Most questions about tickers find nothing. Rust knows this answer, so it isn't saved a thousand times. */
const NOTHING = JSON.stringify([{ status: 200, body: '{"bars":{},"next_page_token":null}' }]);
const answers = Object.fromEntries(Object.entries(servers).filter(([request, a]) => !(request.includes('timeframe=1Month') && JSON.stringify(a) === NOTHING)).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
save(new URL('../crates/fetch/tests/downloads.json', import.meta.url), {
  node: NODE,
  sources: sources(['lab/crypto/archive.js', 'lab/crypto/fetch-archive.js', 'lab/crypto/fill-holes.js', 'lab/crypto/not-coins.js', 'lab/stocks/fetch-daily.js', 'lab/stocks/find-tickers.js', 'lab/stocks/fetch-splits.js',
    'lab/stocks/fetch-funds.js', 'lab/stocks/fetch-cboe.js', 'lab/macro/fetch.js', 'lab/macro/fetch-long.js', 'tools/equity-history.js', 'tools/lib/alpaca.js', 'tools/lib/equity-rth.js', 'src/stocks/universe.js']),
  now: NOW, universe: UNIVERSE.map(u => u.ticker), runs, answers: zlib.deflateRawSync(JSON.stringify(answers), { level: 9 }).toString('base64'),
});
