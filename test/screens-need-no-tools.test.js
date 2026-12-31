// The panel is built from src/ alone: nothing in it may import from tools/, lab/ or test/. It reads its version number
// from package.json.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(import.meta.dirname, '../src');

test('no file of the panel imports anything outside src', () => {
  const files = fs.readdirSync(SRC, { recursive: true }).filter(f => f.endsWith('.js'));
  assert.ok(files.length > 50);
  const outside = [];
  for (const file of files) {
    const text = fs.readFileSync(path.join(SRC, file), 'utf8');
    for (const [, from] of text.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"](\.[^'"]+)['"]/g)) {
      const to = path.resolve(SRC, path.dirname(file), from);
      if (!to.startsWith(SRC + path.sep)) outside.push(`${file.replaceAll('\\', '/')} → ${from}`);
    }
  }
  assert.deepEqual(outside, ['ui/version.js → ../../package.json']);
});
