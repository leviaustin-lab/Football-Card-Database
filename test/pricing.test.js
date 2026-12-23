import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY, flagSales, priceAt, summarize } from '../public/pricing.js';
const now = Date.UTC(2026, 0, 1);
const at = (d, v, x = {}) => ({ t: now - d * DAY, v, ...x });

test('one absurd sale does not move the price', () => {
  const s = [at(1, 100), at(2, 104), at(3, 98), at(4, 101), at(5, 900), at(6, 99), at(7, 102), at(8, 5)];
  const f = flagSales(s);
  assert.deepEqual(f.filter((x) => !x.used).map((x) => x.v).sort((a, b) => a - b), [5, 900]);
  assert.ok(Math.abs(priceAt(f, now).price - 101) <= 2);
});
test('a real jump backed by several sales is followed', () => {
  const s = [...Array.from({ length: 12 }, (_, i) => at(20 + i, 100 + (i % 3))), at(5, 205), at(4, 198), at(3, 210), at(2, 202), at(1, 200), at(0, 207)];
  assert.ok(priceAt(flagSales(s), now).price > 190);
});
test('unconfirmed sales are shown but not used', () => {
  assert.equal(priceAt(flagSales([at(1, 100, { likely: true })]), now), null);
});
test('future sales never leak into a past price', () => {
  assert.equal(priceAt(flagSales([at(40, 100), at(1, 300)]), now - 30 * DAY).price, 100);
});
test('confidence and changes stay honest with thin data', () => {
  const s = summarize([at(200, 100)], now);
  assert.equal(s.confidence, 'low');
  assert.equal(s.chg30, null);
  assert.equal(summarize([], now).price, null);
});
test('bad sales scattered among good ones do not gang up on the price', () => {
  const v = [167, 155, 160, 163, 164, 156, 176, 154, 49, 54, 177, 63, 155, 51], d = [42, 40, 35, 32, 27, 23, 15, 12, 10, 9, 8, 7, 6, 3];
  const p = priceAt(flagSales(v.map((x, i) => at(d[i], x * 100))), now).price;
  assert.ok(p > 14500 && p < 18000, String(p));
});
