// ══════════════════════════════════════════════════════════════════
// TOOLS · COMMAND-LINE FLAGS   (node-only)
//
// `--name value` parsing for the tools in this folder. There are two readers
// because the tools disagree on a flag given WITHOUT a value (or with an
// empty one), and each keeps the behaviour it had:
//
//   arg     falls back to the default            (almost every tool)
//   argRaw  returns whatever follows the flag:   (equity-diagnostics,
//           undefined at the end of the line      equity-universe)
//
// Neither checks whether the next word is itself a flag: in `--dir --label X`
// the value of --dir is "--label".
//
// Two tools still have their own copy of `arg`: tools/paper-run.js (the daily
// paper job, left alone while paper-v1 runs) and
// tools/harness/run-veto-scenario.js.
// ══════════════════════════════════════════════════════════════════

/** arg('tf', '4h') → the word after --tf, or the fallback when it is absent or empty. */
export function arg(name, fallback = null, argv = process.argv) {
  const i = argv.indexOf(`--${name}`);
  return i !== -1 && argv[i + 1] ? argv[i + 1] : fallback;
}

/** argRaw('limit', 60) → the word after --limit as given, or `def` only when the flag is absent. */
export function argRaw(name, def, argv = process.argv) {
  const i = argv.indexOf(`--${name}`);
  return i > 0 ? argv[i + 1] : def;
}
