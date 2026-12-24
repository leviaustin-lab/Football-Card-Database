import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY } from '../public/pricing.js';
import { priceHistory, valueSeries, steps } from '../public/value.js';
import { valued, totals } from '../public/collection.js';

const now = Date.UTC(2026, 11, 23, 17), n = steps(365);
const card = (slug, price) => ({ slug, grades: [{ grade: 'Raw', price, confidence: 'high' }] });
const rows = (list) => valued(list.map((e, i) => ({ id: String(i), grade: 'Raw', qty: 1, paid: null, bought: null, ...e })), [card('a', 2000), card('b', 5000), card('none', null)]);
const history = { a: { Raw: Array(n + 1).fill(1000) }, b: { Raw: Array.from({ length: n + 1 }, (_, i) => (i < 40 ? null : 5000)) } };

test('history starts at the first sale and never fills in earlier prices', () => {
  const h = priceHistory(Array.from({ length: 6 }, (_, i) => ({ t: now - (100 - i) * DAY, v: 1000 })), 365, now);
  assert.equal(h.length, n + 1); assert.equal(h[0], null); assert.equal(h.at(-1), 1000); assert.ok(h.filter((p) => p === null).length > n / 2);
});
test('the chart ends on the total shown above it', () => {
  const r = rows([{ slug: 'a', qty: 3, paid: 500 }, { slug: 'b', paid: 100, bought: now + DAY / 4 }]), p = valueSeries(r, history, 365, now).at(-1), t = totals(r);
  assert.deepEqual([p.value, p.cost, p.qty], [t.value, t.cost, t.qty]);
});
test('a card counts from the day it was bought, in value and cost alike', () => {
  const s = valueSeries(rows([{ slug: 'a', paid: 700, bought: now - 100 * DAY }]), history, 365, now);
  assert.ok(s[0].t >= now - 100 * DAY && s[0].t < now - 94 * DAY); assert.deepEqual([s[0].value, s[0].cost], [1000, 700]);
});
test('a card with no price yet adds nothing to either line', () => {
  const s = valueSeries(rows([{ slug: 'a', paid: 700 }, { slug: 'b', paid: 900 }, { slug: 'none', paid: 9999 }]), history, 365, now);
  assert.deepEqual([s[0].value, s[0].cost, s[0].qty], [1000, 700, 1]); assert.deepEqual([s[50].value, s[50].cost], [6000, 1600]);
});
test('an unknown price paid gives no cost, not a low one', () => { assert.equal(valueSeries(rows([{ slug: 'a', paid: 700 }, { slug: 'b' }]), history, 365, now).at(-1).cost, null); });
test('nothing priced gives no points', () => assert.deepEqual(valueSeries(rows([{ slug: 'none' }]), {}, 365, now), []));
test('a sold card counts until the day it was sold, and nothing left is zero', () => {
  const sold = { slug: 'a', paid: 700, sale: { price: 900, date: now - 100 * DAY } }, one = valueSeries(rows([sold]), history, 365, now);
  assert.deepEqual([one[0].value, one[0].cost], [1000, 700]); assert.deepEqual([one.at(-1).value, one.at(-1).cost, one.at(-1).qty], [0, 0, 0]);
  const two = valueSeries(rows([sold, { slug: 'a', paid: 700, sale: { price: 1, date: now + DAY / 4 } }, { slug: 'b', paid: 5 }]), history, 365, now);
  assert.deepEqual([two.at(-1).value, two.at(-1).cost], [5000, 5]);
});
