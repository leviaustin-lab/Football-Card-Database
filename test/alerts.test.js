import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanAlerts, latest, withAlert, checked } from '../public/alerts.js';
import { alertRows, alertForm } from '../public/views.js';
import { openDb, seedCatalog } from '../src/db.js';
import { makeIngest } from '../src/ingest.js';
import { refreshPrices } from '../src/refresh.js';
import { makeQueries } from '../src/queries.js';

const alert = (x) => ({ id: 'a', slug: 'x-1', label: 'Card', grade: 'PSA 10', target: 10000, created: 1, ...x });
const card = (price, ask) => ({ slug: 'x-1', name: 'Joe Test', year: 2020, product: 'Panini Prizm', number: '1', parallel: 'Base', insert: '', grades: [{ grade: 'PSA 10', price, confidence: 'high' }], offers: ask ? { 'PSA 10': { ask, source: 'ebay', url: null } } : {} });
const reached = (price, ask, x) => checked([alert(x)], [card(price, ask)])[0].reached;

test('an alert is reached at or under the target, by market price or by a listing', () => {
  assert.deepEqual([reached(10001), reached(10000), reached(9000), reached(12000, 9900), reached(12000, 10100), reached(null, 9900)], [false, true, true, true, false, true]);
});
test('an unknown price, another grade or a missing card never reaches it', () => {
  assert.equal(reached(null), false); assert.equal(reached(100, 100, { grade: 'PSA 9' }), false); assert.equal(checked([alert()], [])[0].reached, false);
});
test('broken entries are dropped, and a card and grade shows only its newest alert', () => {
  assert.equal(cleanAlerts([alert(), alert({ id: 'a' }), alert({ id: 'c', target: 0 }), alert({ id: 'd', target: 1.5 }), alert({ id: 'e', slug: '"><b>' }), null]).length, 1);
  assert.deepEqual(cleanAlerts({}), []);
  const two = [alert({ id: 'new', created: 2 }), alert({ id: 'old' })];
  assert.equal(cleanAlerts(two).length, 2); assert.deepEqual(latest(two).map((a) => a.id), ['new']); assert.equal(latest([alert(), alert({ id: 'b' })]).length, 1);
  assert.deepEqual(withAlert([alert(), alert({ id: 'b', grade: 'Raw' })], alert({ id: 'b', target: 5 })).map((a) => [a.id, a.target]), [['b', 5]]);
});
test('sample prices are labelled, live ones are not, and text is shown as text', () => {
  const rows = checked([alert()], [card(9000, 8000)]), bad = '"><script>alert(1)</script>';
  assert.match(alertRows(rows, 'demo'), /not a real deal/); assert.ok(!/sample/i.test(alertRows(rows, 'live')));
  const e = alert({ slug: 'gone', label: bad, grade: bad });
  assert.ok(!alertRows(checked([e], []), 'live').includes('<script>')); assert.ok(!alertForm(e, false).includes('<script>'));
});
test('the cheapest listing counts shipping, and skips auctions, unknown shipping and doubtful prices', () => {
  const db = openDb(':memory:'); seedCatalog(db); const ingest = makeIngest(db), title = '1986 Topps Jerry Rice #161 PSA 8', slug = '1986-topps-jerry-rice-161';
  for (let i = 0; i < 5; i++) ingest.sale({ source: 'file', externalId: 's' + i, title, price: 300, shipping: 0, soldAt: Date.now() - i * 864e5 });
  const list = (id, price, shipping, kind = 'fixed') => ingest.listing({ source: 'file', externalId: id, title, price, shipping, kind });
  list('a', 280, 5); list('b', 279, 20); list('c', 200, null); list('d', 150, 0, 'auction'); list('e', 20, 0);
  refreshPrices(db);
  assert.equal(db.prepare("SELECT count(*) n FROM listings WHERE status='active'").get().n, 5);
  assert.equal(makeQueries(db).cards([slug])[0].offers['PSA 8'].ask, 28500);
});
