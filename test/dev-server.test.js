// ══════════════════════════════════════════════════════════════════
// TEST · The dev server never hands out .env or .git
//
// Vite 5.4.21 refused /.env but served /.env::$DATA on Windows: the NTFS
// alternate-stream suffix changes the name the deny list sees and opens the
// same file (docs/archive/HYGIENE-AUDIT-2026-12-28.md, finding 1). This starts the
// real vite.config.js on a throwaway root, so it also catches a later
// server.fs.deny edit that drops one of Vite's defaults.
//
// The secret here is a dummy marker. The real .env is never opened.
// ══════════════════════════════════════════════════════════════════

import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, version } from 'vite';

const REPO = path.resolve(fileURLToPath(import.meta.url), '../..');
const MARKER = 'dummy-marker-not-a-key';

let root, server, port;

/** Sends `rawPath` exactly as written. fetch() would normalise it first. */
function get(rawPath) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: rawPath, agent: false }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    }).on('error', reject);
  });
}

before(async () => {
  root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'tp-dev-server-')));
  fs.mkdirSync(path.join(root, '.git'));
  fs.writeFileSync(path.join(root, '.env'), `ALPACA_KEY_ID=${MARKER}\n`);
  fs.writeFileSync(path.join(root, '.git', 'config'), `[core]\n\tmarker = ${MARKER}\n`);
  fs.writeFileSync(path.join(root, '.git', 'HEAD'), `ref: refs/heads/${MARKER}\n`);
  fs.writeFileSync(path.join(root, 'public-file.txt'), `${MARKER}\n`);

  server = await createServer({
    configFile: path.join(REPO, 'vite.config.js'),
    root,
    cacheDir: path.join(root, '.vite'),
    logLevel: 'silent',
    server: { port: 0, strictPort: false, watch: null, hmr: false },
  });
  await server.listen();
  port = server.httpServer.address().port;
});

after(async () => {
  await server?.close();
  if (root) fs.rmSync(root, { recursive: true, force: true });
});

test('control: an ordinary file in the root is served', async () => {
  const r = await get('/public-file.txt');
  assert.equal(r.status, 200);
  assert.ok(r.body.includes(MARKER));
});

const FS = '{fs}'; // stands for /@fs/<absolute temp root>, known only once before() has run
const REFUSED = [
  '/.env', '/.env?raw', '/.env::$DATA', '/.env::$DATA?raw',
  `${FS}/.env`, `${FS}/.env?raw`, `${FS}/.env::$DATA`, `${FS}/.env::$DATA?raw`,
  '/.git/config', '/.git/HEAD',
];

for (const url of REFUSED) {
  test(`refused: ${url}`, async (t) => {
    const r = await get(url.replace(FS, () => `/@fs/${root.replaceAll('\\', '/').replace(/^\//, '')}`));
    const leaked = r.body.includes(MARKER);
    t.diagnostic(`vite ${version}: ${r.status}, ${Buffer.byteLength(r.body)} bytes, marker ${leaked ? 'LEAKED' : 'absent'}`);
    assert.ok(!leaked, `${url} returned the file content (status ${r.status})`);
    assert.ok([403, 404].includes(r.status), `${url} returned ${r.status}, expected 403 or 404`);
  });
}
