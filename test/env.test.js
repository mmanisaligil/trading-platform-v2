import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readEnvFiles } from '../tools/lib/env.js';

test('keys come from both .env files, and the first file and the shell win', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'env-'));
  const repo = path.join(dir, 'repo.env'), parent = path.join(dir, 'parent.env');
  fs.writeFileSync(repo, 'A=repo\nSHELL_KEY=repo\n');
  fs.writeFileSync(parent, 'A=parent\nB=parent\n');
  const env = { SHELL_KEY: 'shell' };
  readEnvFiles([repo, path.join(dir, 'missing.env'), parent], env);
  assert.deepEqual(env, { SHELL_KEY: 'shell', A: 'repo', B: 'parent' });
  fs.rmSync(dir, { recursive: true });
});
