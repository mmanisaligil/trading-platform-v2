// ══════════════════════════════════════════════════════════════════
// ORACLE · NUMBERS            node rust/oracle/jsnum.mjs [--check] [--dump "log any"]
//
// What Node answers for every function of the Rust crate `jsnum`: a million values per case, saved as one
// hash per 50,000 answers, and a table of awkward values, saved in full. The Rust test makes the same values
// from the same seed (rust/crates/jsnum/tests/node.rs), so no large file is needed. When a hash differs,
// --dump writes that case's values and answers to rust/oracle/out/, and the Rust test then shows the first
// difference.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import process from 'node:process';
import { URL } from 'node:url';
import { ranks } from '../../lab/stocks/model.js';
import { seeded } from '../../tools/lib/significance.js';
import { NODE, bits, fromBits, hashAnswers, save, say, sources } from './compare.mjs';

const COUNT = 1_000_000, CHUNK = 50_000, FILE = new URL('../crates/jsnum/tests/node.json', import.meta.url);

// ── values, made with + - * / only, so Rust can make the same ones ──
const TENS = [1, 10, 100, 1e3, 1e4, 1e5, 1e6], TWOS = [2, 4, 8, 16, 32, 64], SPECIAL = [0, -0, NaN, Infinity, -Infinity, 1, -1];
const whole = (g) => g() * 4294967296;
const any = (g) => fromBits(whole(g), whole(g));                                       // every kind of number there is
const scaled = (g) => fromBits((963 + whole(g) % 121) * 1048576 + Math.floor(whole(g) / 4096), whole(g));  // 2^-60 to 2^60
const near = (g) => 0.5 + g() * 1.5;                                                   // price ratios
const power = (g, i) => (i % 2 ? g() * 1500 - 750 : g() * 80 - 40);                    // past both ends of exp
const decimal = (g, i) => (i % 2 ? 1 : -1) * Math.floor(g() * 1e9) / TENS[i % 7];      // prices as they are printed
const half = (g, i) => Math.floor(g() * 4e6 - 2e6) / TWOS[i % 6];                      // many exact halves
const mixed = (g, i) => [decimal, half, scaled, any][i % 4](g, i);
const grid = (first) => (g, i) => (i + first) / 1000;                                  // round numbers, where special cases hide
const special = (g) => { const k = Math.floor(g() * 14), x = any(g); return k < 7 ? SPECIAL[k] : x; };

// ── cases: name → (g) → (i) → [inputs, answer] ──
const one = (value, answer) => (g) => (i) => { const x = value(g, i); return [[x], answer(x, i)]; };
const two = (answer) => (g) => () => { const a = special(g), b = special(g); return [[a, b], answer(a, b)]; };
/** Lists of `size`, one answer per item. */
const lists = (size, value, answers) => (g) => {
  let list, out;
  return (i) => {
    if (i % size === 0) { list = Array.from({ length: size }, (_, k) => value(g, k)); out = answers(list); }
    return [[list[i % size]], out[i % size]];
  };
};
const ties = (g) => (g() < 0.1 ? NaN : Math.floor(g() * 600) / 8);
const wholeTies = (g) => Math.floor(g() * 600) / 8;

const CASES = {
  'log near': one(near, Math.log),
  'log scaled': one(scaled, Math.log),
  'log any': one(any, Math.log),
  'log grid': one(grid(1), Math.log),
  'exp power': one(power, Math.exp),
  'exp any': one(any, Math.exp),
  'exp grid': one(grid(-500_000), Math.exp),
  'round half': one(half, Math.round),
  'round any': one(any, Math.round),
  'floor any': one(any, Math.floor),
  'ceil any': one(any, Math.ceil),
  'trunc any': one(any, Math.trunc),
  'sqrt any': one(any, Math.sqrt),
  'square any': one(any, x => x ** 2),
  'fround any': one(any, Math.fround),
  'fround scaled': one(scaled, Math.fround),
  'max special': two(Math.max),
  'min special': two(Math.min),
  'or special': two((a, b) => a || b),
  'text mixed': one(mixed, String),
  'text any': one(any, String),
  'json special': one(special, x => JSON.stringify(x)),
  'toFixed mixed': one(mixed, (x, i) => x.toFixed(i % 9)),
  'fixed mixed': one(mixed, (x, i) => +x.toFixed(i % 9)),
  'toPrecision(3) mixed': one(mixed, x => x.toPrecision(3)),
  'toPrecision(3) any': one(any, x => x.toPrecision(3)),
  'toPrecision mixed': one(mixed, (x, i) => x.toPrecision(1 + i % 21)),
  'precise(3) mixed': one(mixed, x => +x.toPrecision(3)),
  'draw': (g) => () => [[], g()],
  'index': (g) => (i) => { const k = 1 + i % 5000; return [[k], (g() * k) | 0]; },
  'ranks ties': lists(1000, ties, ranks),
  'sort ties': lists(1000, wholeTies, v => v.map((_, k) => k).sort((a, b) => v[a] - v[b])),
  // Every prefix of a sum, so each addition is compared.
  'sum decimal': lists(1000, decimal, v => { let s = 0; return v.map(x => { s += x; return s; }); }),
  'slice': () => (i) => {
    const n = i % 13, from = Math.floor(i / 13) % 31 - 15, to = Math.floor(i / 403) % 31 - 15;
    return [[n, from, to], Array.from({ length: n }, (_, k) => k).slice(from, to).join(',')];
  },
};

// ── awkward values, with the answers written out ──
const AWKWARD = [
  0, -0, NaN, Infinity, -Infinity, 0.5, -0.5, 1.5, -1.5, 2.5, -2.5, 0.49999999999999994, -0.49999999999999994, -0.2, 4503599627370495.5,
  -4503599627370495.5, 9007199254740991, 1.005, -1.005, 1.45, 2.345, 8.345, 0.000001, 0.00000123456, 1e-7, 1.5e-7, 123456789, 1e20, 1e21, 1.5e21,
  1e22, 999, 1000, 999.5, 99.95, 9.995, 0.9995, 0.0009995, 1.125, 1.375, 11.25, 112.5, 1125, 11250, -0.0001, 0.1, 0.3, 0.1 + 0.2, 1 / 3, 2 / 3,
  5e-324, 2.2250738585072014e-308, 1.7976931348623157e308, 1, 2, Math.E, Math.SQRT2, 1 + 2 ** -20, 1 - 2 ** -20, 1 + 2 ** -52, 1 - 2 ** -53,
  709.782712893384, 709.7827128933841, -745.1332191019411, -745.1332191019412, 0.00163, 0.00161, 0.000242, 25.05,
];
const show = (x) => (typeof x === 'string' ? x : bits(x));
const table = AWKWARD.map(x => ({
  bits: bits(x), text: String(x), json: JSON.stringify(x), log: bits(Math.log(x)), exp: bits(Math.exp(x)), round: bits(Math.round(x)),
  fixed: [0, 1, 2, 4, 6, 20].map(d => x.toFixed(d)), precision: [1, 2, 3, 6, 17, 21, 100].map(d => x.toPrecision(d)),
}));

// ── run ──
const dump = process.argv.indexOf('--dump');
if (dump > 0) {
  const name = process.argv[dump + 1], next = CASES[name](seeded(seedOf(name)));
  const lines = Array.from({ length: COUNT }, (_, i) => { const [inputs, answer] = next(i); return `${inputs.map(show).join(' ')}\t${show(answer)}`; });
  fs.mkdirSync(new URL('./out/', import.meta.url), { recursive: true });
  fs.writeFileSync(new URL(`./out/${name}.txt`, import.meta.url), lines.join('\n'));
  say(`rust/oracle/out/${name}.txt written`);
} else {
  const cases = {};
  for (const [name, make] of Object.entries(CASES)) {
    const next = make(seeded(seedOf(name))), hashes = [];
    for (let i = 0; i < COUNT;) { const answers = []; for (const end = i + CHUNK; i < end; i++) answers.push(next(i)[1]); hashes.push(hashAnswers(answers)); }
    cases[name] = { seed: seedOf(name), hashes };
  }
  save(FILE, { node: NODE, sources: sources(['tools/lib/significance.js', 'lab/stocks/model.js']), count: COUNT, chunk: CHUNK, cases, table });
}

function seedOf(name) { return 1000 + Object.keys(CASES).indexOf(name); }
