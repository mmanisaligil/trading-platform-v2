import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bondReturn } from '../lab/stocks/bonds.js';

test('a ten-year bond earns its yield when nothing changes and loses its length when yields rise', () => {
  assert.ok(Math.abs(bondReturn(5, 5, 0)) < 1e-12);
  assert.ok(Math.abs(bondReturn(5, 5, 365.25 / 2) - 0.025) < 1e-9);                                  // half a year at 5%
  const d = -(bondReturn(5, 5.01, 0) - bondReturn(5, 4.99, 0)) / 0.0002;
  assert.ok(Math.abs(d - 7.79) < 0.02, `length ${d}`);                                               // modified duration of a 10-year 5% par bond
  assert.ok(bondReturn(5, 4, 0) > -bondReturn(5, 6, 0));                                             // gains more than it loses
});
