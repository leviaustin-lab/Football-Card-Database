import test from 'node:test';
import assert from 'node:assert/strict';
import { GRADES, readMoney, readDate, dateField, clean, sell, unsell, valued, totals, soldRows, soldTotals, toBackup, fromBackup } from '../public/collection.js';
import { collectionRows, ownForm, saleForm } from '../public/views.js';
import { parseTitle } from '../src/parse-title.js';

const entry = (x) => ({ id: 'a', slug: 'x-1', label: 'Card', grade: 'PSA 10', qty: 1, paid: null, bought: null, ...x });
const card = { slug: 'x-1', name: 'Joe Test', year: 2020, product: 'Panini Prizm', number: '1', parallel: 'Base', insert: '', grades: [{ grade: 'PSA 10', price: 15000, confidence: 'high' }, { grade: 'PSA 9', price: null, confidence: 'none' }] };

test('prices paid are read as whole cents, and nonsense is refused', () => {
  for (const [t, want] of [['45', 4500], ['$1,250.50', 125050], ['.5', 50], ['0', 0], ['19.99', 1999], ['', null], [' ', null]]) assert.equal(readMoney(t), want, t);
  for (const t of ['abc', '-5', '1.234', '12,50', '1e9', '.', '45 dollars']) assert.equal(readMoney(t), undefined, t);
});
test('a date survives saving and editing', () => { assert.equal(dateField(readDate('2024-03-10')), '2024-03-10'); assert.equal(readDate(''), null); assert.equal(dateField(null), ''); });
test('value and gain count every copy', () => {
  const [r] = valued([entry({ qty: 2, paid: 10000 })], [card]);
  assert.deepEqual([r.value, r.cost, r.gain], [30000, 20000, 10000]);
  assert.equal(totals([r]).pct, 0.5);
});
test('a grade with no price shows none, and never lowers the gain', () => {
  const t = totals(valued([entry({ paid: 10000 }), entry({ id: 'b', grade: 'PSA 9', paid: 90000 }), entry({ id: 'c', grade: 'SGC 7', paid: 100 }), entry({ id: 'd' }), entry({ id: 'e', slug: 'gone', paid: 500 })], [card]));
  assert.deepEqual([t.qty, t.value, t.cost, t.gain, t.noValue, t.noCost], [5, 30000, 100600, 5000, 3, 1]);
});
test('a free card has a gain but no percentage', () => { const t = totals(valued([entry({ paid: 0 })], [card])); assert.deepEqual([t.gain, t.pct], [15000, null]); });
test('nothing known gives no numbers, not zero', () => { const t = totals(valued([entry({ slug: 'gone' })], [])); assert.deepEqual([t.value, t.cost, t.gain], [null, null, null]); });
test('broken saved entries are dropped', () => {
  assert.equal(clean([entry(), entry(), entry({ id: 'b', qty: 0 }), entry({ id: 'c', paid: 1.5 }), entry({ id: 'd', slug: '"><b>' }), null, 7]).length, 1);
  assert.deepEqual(clean({}), []);
});
test('a backup loads once, keeps what is there, and other files are refused', () => {
  const file = toBackup([entry({ paid: 1 }), entry({ id: 'b' })]), r = fromBackup(file, [entry({ paid: 999 })]);
  assert.equal(r.added, 1); assert.equal(r.all[0].paid, 999);
  assert.equal(fromBackup(file, r.all).added, 0);
  assert.equal(fromBackup('hello', []), null); assert.equal(fromBackup('[]', []), null); assert.equal(fromBackup('null', []), null);
});
test('demo values are labelled as sample, live values are not', () => {
  const rows = valued([entry({ paid: 1 })], [card]);
  assert.match(collectionRows(rows, 'demo'), /Sample value/); assert.ok(!collectionRows(rows, 'live').includes('Sample'));
});
test('text from a backup is shown as text', () => {
  const bad = '"><script>alert(1)</script>', e = entry({ slug: 'gone', label: bad, grade: bad });
  assert.ok(!collectionRows(valued([e], []), 'live').includes('<script>')); assert.ok(!ownForm(e, false).includes('<script>'));
});
test('grades are spelled the way the title reader spells them', () => {
  for (const g of GRADES.flatMap(([, gs]) => gs)) {
    const words = g === 'CGC 10 Pristine' ? 'CGC Pristine 10' : g === 'BGS 10 Black Label' ? 'BGS Black Label' : g;
    assert.equal(parseTitle(`2017 Panini Prizm Patrick Mahomes #269 ${words}`).grade, g);
  }
});

const sale = { price: 20000, date: readDate('2024-06-01'), via: 'person', note: 'Card show' };
test('selling some copies keeps the rest, and undoing it joins them again', () => {
  const before = clean([entry({ qty: 3, paid: 10000 })]), after = sell(before, 'a', 2, sale, 'b');
  assert.deepEqual(after.map((e) => [e.id, e.qty, !!e.sale]), [['a', 1, false], ['b', 2, true]]);
  assert.deepEqual(clean(JSON.parse(JSON.stringify(after))), after); assert.deepEqual(unsell(after, 'b'), before);
  const all = sell(before, 'a', 3, sale, 'c'); assert.deepEqual(all.map((e) => [e.id, e.qty, e.sale]), [['a', 3, sale]]); assert.deepEqual(unsell(all, 'a'), before);
  for (const q of [0, 4, 1.5, NaN]) assert.equal(sell(before, 'a', q, sale, 'b'), null);
  assert.equal(sell(all, 'a', 1, sale, 'b'), null);
});
test('profit on sold cards leaves out those with no price paid', () => {
  const t = soldTotals(soldRows(valued(clean([entry({ qty: 2, paid: 15000, sale }), entry({ id: 'b', sale }), entry({ id: 'c', paid: 1 })]), [card])));
  assert.deepEqual([t.qty, t.got, t.profit, t.pct, t.noCost], [3, 60000, 10000, 1 / 3, 1]);
});
test('a sold card leaves the totals but stays on the page', () => {
  const html = collectionRows(valued(clean([entry({ paid: 1 }), entry({ id: 'b', qty: 5, paid: 100, sale })]), [card]), 'live');
  assert.match(html, /<dt>Cards<\/dt><dd>1<\/dd>/); assert.match(html, /5 cards sold for \$1,000/); assert.match(html, /In person, Card show/);
});
test('an unreadable sale drops the entry instead of making it owned again', () => { assert.deepEqual(clean([entry({ sale: { price: 'x', date: 1 } }), entry({ id: 'b', sale: { price: 1 } })]), []); });
test('entries saved before deals existed still load', () => { const [e] = clean([entry()]); assert.deepEqual([e.via, e.note, e.sale], [null, null, null]); });
test('a hostile note is shown as text', () => {
  const bad = '"><script>1</script>', e = clean([entry({ note: bad, sale: { ...sale, note: bad } })])[0], [r] = valued([e], [card]);
  for (const html of [collectionRows([r], 'live'), saleForm(r, 'live', '2026-01-01'), ownForm(e, false)]) assert.ok(!html.includes('<script>'));
});
