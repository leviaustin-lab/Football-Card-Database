import test from 'node:test';
import assert from 'node:assert/strict';
import { buyCheck, sellCheck, tradeCheck, keepFromEbay, recentSales } from '../public/deal.js';
import { priceAnswer, side, tradeAnswer } from '../public/deal-page.js';

const DAY = 864e5, g = (grade, price, confidence = 'high') => ({ grade, price, low: price * 0.9, high: price * 1.1, confidence });
const card = { slug: 'a', name: 'Test <b>Player</b>', year: 2018, product: 'Panini Prizm', number: '1', parallel: 'Base', grades: [g('Raw', 10000), g('PSA 9', 20000, 'low'), g('PSA 8', null)] };

test('buying: 10% under is good, up to 5% over is fair, more is too high', () => {
  assert.deepEqual([9000, 9001, 10500, 10501].map((p) => buyCheck(p, 10000).verdict), ['good', 'fair', 'fair', 'bad']);
  assert.deepEqual([buyCheck(10000, 10000).say, buyCheck(10000, 10000).limit], [8500, 10500]);
  for (const market of [40, 150, 999, 7945, 41652, 1234567]) for (const x of [0.3, 0.9, 1, 2]) { const ask = Math.round(market * x), r = buyCheck(ask, market); assert.ok(r.say <= ask && r.say > 0, `${market} ${x}`); }
});
test('selling: 85% to 90% is fair, above is good, below is too low', () => {
  assert.deepEqual([8499, 8500, 9000, 9001].map((p) => sellCheck(p, 10000).verdict), ['bad', 'fair', 'fair', 'good']);
  assert.equal(sellCheck(9000, 10000).limit, 8500); assert.equal(sellCheck(9500, 10000).take, true);
});
test('what an eBay sale leaves', () => {
  assert.equal(keepFromEbay(10000), 10000 - 1325 - 40 - 500);
  assert.equal(keepFromEbay(1000), 1000 - 133 - 30 - 500 + 1);
  assert.equal(keepFromEbay(1000000), 1000000 - 99375 - 5875 - 540);
  assert.ok(keepFromEbay(300) < 0);
});
test('trading: within 5% is even, and cash is only suggested when you are behind', () => {
  assert.deepEqual([[10000, 9500], [10000, 9499], [9500, 10000], [9000, 10000]].map(([a, b]) => tradeCheck(a, b).verdict), ['fair', 'bad', 'fair', 'good']);
  assert.equal(tradeCheck(16341, 12670).cash, 3700); assert.equal(tradeCheck(9000, 10000).cash, 0);
});
test('recent sales leave out likely sales and old ones', () => {
  const now = 1000 * DAY, r = recentSales([[now - 400 * DAY, 100, 0], [now - 100 * DAY, 100, 5], [now - 2 * DAY, 100, 0], [now - DAY, 100, 0, , , , 1]], now);
  assert.deepEqual(r, { n90: 1, sales: [[now - 2 * DAY, 100], [now - 100 * DAY, 105]] });
});
test('no verdict is given without a real price to compare with', () => {
  const none = priceAnswer('buy', card, 'PSA 8', '50', null);
  assert.match(none, /No price yet/); assert.ok(!/Good|Fair|Too|\$\d/.test(none));
  assert.match(priceAnswer('buy', card, 'Raw', 'abc', null), /Check the price/);
  assert.match(priceAnswer('buy', card, 'PSA 9', '100', { n90: 1, sales: [] }), /verdict none"><strong>Maybe a good deal.*was 1 in the last 90 days/s);
  assert.match(priceAnswer('sell', card, 'Raw', '88', null, { paid: 5000 }), /Fair offer.*\$38\.00 profit/s);
  assert.match(priceAnswer('buy', card, 'Raw', '100', null, { demo: true }), /sample market price/);
});
test('a trade with an unpriced card is not judged, and names are shown as text', () => {
  const cards = new Map([['a', card]]), at = (grade, cash = '') => side([{ slug: 'a', grade }], cards, cash);
  const t = tradeAnswer(at('Raw'), at('PSA 8')); assert.match(t, /Can’t compare yet/); assert.ok(!t.includes('<b>Player'));
  assert.match(tradeAnswer(at('Raw'), at('Raw', '20')), /Good for you.*\$20\.00 ahead/s);
  assert.match(tradeAnswer(at('Raw'), side([], cards, '')), /Add both sides/);
  assert.match(tradeAnswer(at('Raw'), at('Raw', 'x')), /Check the cash/);
});
