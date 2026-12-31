// ══════════════════════════════════════════════════════════════════
// ORACLE · THE LAB OF T1 TO T27
//
// These tests were judged by the lab/core of commit 0b1165a and don't run under today's. After importing this file,
// import('…/lab/….js?then') loads a module of the lab with that core. Everything else is today's file, so a change to
// a reader is still noticed.
// ══════════════════════════════════════════════════════════════════

import { execFileSync } from 'node:child_process';
import { register } from 'node:module';
import { URL, fileURLToPath } from 'node:url';
import { isMainThread } from 'node:worker_threads';

const COMMIT = '0b1165a', ROOT = new URL('../../', import.meta.url), LAB = new URL('lab/', ROOT).href;

/** A file as it was then; null when there was none. */
export function asItWas(file) {
  const git = (...args) => execFileSync('git', args, { cwd: fileURLToPath(ROOT), encoding: 'utf8', windowsHide: true });
  return git('ls-tree', '--name-only', COMMIT, file) ? git('show', `${COMMIT}:${file}`) : null;
}
export const isCore = (file) => file.startsWith('lab/core/');

if (isMainThread) register(import.meta.url);

export async function resolve(name, context, next) {
  const found = await next(name, context), old = context.parentURL?.endsWith('?then') && found.url.startsWith(LAB) && !found.url.endsWith('?then');
  return old ? { ...found, url: `${found.url}?then` } : found;
}

export async function load(url, context, next) {
  const file = url.startsWith(LAB) && url.endsWith('?then') ? url.slice(ROOT.href.length, -'?then'.length) : '';
  return isCore(file) ? { format: 'module', source: asItWas(file), shortCircuit: true } : next(url, context);
}
