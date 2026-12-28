// Lint: unused names, undefined names and likely bugs. No style or formatting
// rules, and no autofix in the npm script: several files here are frozen or
// byte-compared, so a fix is always a deliberate edit.
import { defineConfig, globalIgnores } from 'eslint/config';
import js from '@eslint/js';
import globals from 'globals';

export default defineConfig([
  // .claude/worktrees holds whole copies of this repo.
  globalIgnores(['dist/', 'data/', 'results/', 'historical-data/', '.claude/']),

  js.configs.recommended,
  {
    rules: {
      // Both only reported deliberate code here: `let x = 0` initialisers and
      // rethrows that already carry the original message.
      'no-useless-assignment': 'off',
      'preserve-caught-error': 'off',
    },
  },

  // src/core, src/scenarios and src/config get no environment on purpose: the
  // engine is pure compute, so a browser or Node global there is a finding.
  { files: ['src/ui/**', 'src/adapters/**', 'src/live/**'], languageOptions: { globals: globals.browser } },
  { files: ['tools/**', 'test/**', '*.config.js'], languageOptions: { globals: globals.node } },

  // sNGeometry(ctx, cfg) is one signature for every scenario; not all read cfg.
  { files: ['src/scenarios/*-geometry.js'], rules: { 'no-unused-vars': ['error', { argsIgnorePattern: '^cfg$' }] } },

  // Frozen by the running paper book (tools/paper/book.js), so its two unused
  // names (`len`, `lastSwingH`) can't be removed. Delete this when paper-v1 ends.
  { files: ['src/core/detectors.js'], rules: { 'no-unused-vars': 'off' } },
]);
