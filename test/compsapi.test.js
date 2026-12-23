import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb, seedCatalog } from '../src/db.js';
import { makeIngest } from '../src/ingest.js';
import { compsapi, nextJobs, searchWords, toSale } from '../src/sources/compsapi.js';

process.env.COMPSAPI_KEY = 'test';
const DAY = 864e5, now = Date.now(), iso = (d) => new Date(now - d * DAY).toISOString();
const row = (id, title, price, daysAgo, more = {}) => ({ item_id: String(id), title, price, last_sold: iso(daysAgo), format: 'AUCTION', units_sold: 1, url: `https://www.ebay.com/itm/${id}?nordt=true`, source: 'ebay', completed: true, shipping_cost: 5, ...more });
const fresh = () => { const db = openDb(':memory:'); seedCatalog(db); return { db, ingest: makeIngest(db) }; };
const reply = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
/** A pretend CompsAPI. answer(params) returns {items, next_page}. */
const feed = (answer, usage = { monthly_quota: 100, monthly_used: 0, rpm_limit: 10 }) => { const asked = []; return { asked, fetchFn: async (u) => { const url = new URL(u); if (url.pathname.endsWith('/usage')) return reply(usage); const p = Object.fromEntries(url.searchParams); asked.push(p); return answer(p) ?? reply({ items: [], next_page: false }); } }; };
const run = (x, f, at = now) => compsapi.sync({ ...x, touched: new Set(), fetchFn: f.fetchFn, now: at, wait: async () => {} });

test('search words are what a seller types', () => {
  assert.equal(searchWords({ name: 'Patrick Mahomes II', year: 2017, product: 'Panini Prizm', number: '269' }), 'Patrick Mahomes 2017 prizm 269');
  assert.equal(searchWords({ name: 'Tom Brady', year: 2000, product: 'Playoff Contenders', number: '144' }), 'Tom Brady 2000 contenders 144');
});
test('rows that are not one real, paid price are left out', () => {
  const r = (more) => toSale(row(1, 'x', 100, 1, more));
  assert.equal(r({ units_sold: 3 }).skip, 'averaged price');
  assert.equal(r({ completed: false }).skip, 'not paid');
  assert.equal(r({ source: 'fanatics', payment_confirmed: false, price_paid: 100 }).skip, 'not paid');
  assert.equal(r({ source: 'fanatics', price_paid: 120, price_paid_basis: 'estimate' }).skip, 'estimated price');
  assert.equal(r({ source: 'goldin', price_paid: null }).skip, 'no price');
  assert.equal(r({ source: 'mercari' }).skip, 'other market');
  assert.equal(r({ source: 'goldin', price_paid: 122 }).sale.price, 122);
  assert.equal(r({ best_offer: true }).sale.kind, 'offer');
});
test('past sales land on the right card and grade, once', async () => {
  const x = fresh();
  const f = feed((p) => p.q === 'Patrick Mahomes 2017 prizm 269' && !p.source ? reply({ next_page: false, items: [
    row(100000000001, '2017 Panini Prizm Patrick Mahomes II RC #269 PSA 10', 900, 2, { card: { graded: true, grader: 'PSA', grade: '10' } }),
    row(100000000002, '2017 Panini Prizm Patrick Mahomes #269 Rookie', 150, 3, { best_offer: true, card: { graded: false } }),
    row(100000000003, '2017 Panini Prizm Patrick Mahomes #269 PSA 9', 300, 4, { card: { graded: true, grader: 'PSA', grade: '8' } }),
    row(100000000004, '2017 Panini Prizm Patrick Mahomes #269 zorbified', 80, 5) ] }) : null);
  const out = await run(x, f);
  assert.deepEqual([out.added, out.review], [2, 2]);
  const got = x.db.prepare('SELECT c.slug,s.grade,s.price,s.shipping,s.kind,s.source FROM sales s JOIN cards c ON c.id=s.card_id ORDER BY s.id').all().map((r) => ({ ...r }));
  assert.deepEqual(got, [{ slug: '2017-panini-prizm-patrick-mahomes-269', grade: 'PSA 10', price: 90000, shipping: 500, kind: 'auction', source: 'ebay' },
    { slug: '2017-panini-prizm-patrick-mahomes-269', grade: 'Raw', price: 15000, shipping: 500, kind: 'offer', source: 'ebay' }]);
  const p = f.asked.find((q) => q.q.includes('Mahomes 2017 prizm'));
  assert.deepEqual([p.completed, p.site, p.days], ['only', 'US', '1095']);
  // The same eBay sale from another feed is not counted twice.
  assert.equal(x.ingest.sale({ source: 'file', externalId: 'z', title: '2017 Panini Prizm Patrick Mahomes II RC #269 PSA 10', price: 900, soldAt: now - 2 * DAY, url: 'https://www.ebay.com/itm/100000000001' }).status, 'duplicate');
});
test('auction houses: the grade they give is used when the title leaves it out', async () => {
  const x = fresh(), title = '1986 Topps Jerry Rice #161 Rookie';
  const s = (id, card) => x.ingest.sale(toSale(row(id, title, 1, 1, { url: 'https://goldin.co/' + id, source: 'goldin', price_paid: 500, card })).sale);
  assert.equal(s(1, { graded: true, grader: 'PSA', grade: '8' }).status, 'added');
  assert.equal(s(2, { graded: true, grader: null, grade: null }).status, 'review');
  assert.equal(x.db.prepare('SELECT grade FROM sales').get().grade, 'PSA 8');
});
test('never spends more than the month allows, and every card on eBay comes before anything else', async () => {
  const x = fresh(), f = feed(() => null, { monthly_quota: 100, monthly_used: 90, rpm_limit: 10 });
  const out = await run(x, f);
  assert.equal(out.calls, 10); assert.equal(f.asked.length, 10); assert.equal(out.leftThisMonth, 0);
  assert.ok(f.asked.every((p) => !p.source)); assert.equal(new Set(f.asked.map((p) => p.q)).size, 10);
  await run(x, feed(() => null)); // finishes eBay, then starts on the auction houses
  assert.equal(x.db.prepare("SELECT count(*) n FROM comps_pulls WHERE market='ebay'").get().n, 96);
  assert.equal(x.db.prepare("SELECT count(*) n FROM comps_pulls WHERE market='all'").get().n, 14);
});
test('older sales are read back in time, and a card is refreshed after 30 days without a gap', async () => {
  const x = fresh(); x.db.exec("DELETE FROM cards WHERE slug<>'2017-panini-prizm-patrick-mahomes-269'");
  const t = '2017 Panini Prizm Patrick Mahomes #269';
  await run(x, feed((p) => (p.source ? null : reply({ next_page: true, items: [row(200000000001, t, 100, 1), row(200000000002, t, 100, 40)] }))));
  const back = feed(() => reply({ next_page: false, items: [row(200000000003, t, 90, 400)] }));
  await run(x, back);
  assert.equal(back.asked.length, 1); assert.equal(back.asked[0].end, iso(40).slice(0, 10));
  assert.equal(nextJobs(x.db, now, 10).length, 0);
  const later = now + 31 * DAY, again = feed((p) => (p.source ? null : reply({ next_page: p.page === '1', items: [] })));
  await run(x, again, later);
  assert.deepEqual(again.asked.filter((p) => !p.source).map((p) => [p.start, p.page]), [[iso(1).slice(0, 10), '1'], [iso(1).slice(0, 10), '2']]);
});
test('hitting the limit keeps what was already read; a bad key says so', async () => {
  const x = fresh(); let n = 0;
  const out = await run(x, feed(() => (++n > 3 ? reply({}, 429) : null)));
  assert.match(out.stopped, /carry on/); assert.equal(x.db.prepare('SELECT count(*) n FROM comps_pulls').get().n, 3);
  await assert.rejects(compsapi.sync({ ...x, touched: new Set(), fetchFn: async () => reply({}, 401) }), /key/);
});
test('rematch keeps every sale, the same prices and anything placed by hand', async () => {
  const { rematch } = await import('../scripts/rematch.js');
  const x = fresh(), at = now - DAY, sale = (id, title, more) => x.ingest.sale({ source: 'ebay', externalId: String(id), title, price: 12.34, shipping: 1.5, soldAt: at, ...more });
  sale(300000000001, '2020 Panini Prizm Blue Wave Prizm Jalen Hurts #343'); sale(300000000002, '2020 Panini Prizm Jalen Hurts #343 Blue Wave Prizm /199');
  sale(300000000003, '1986 Topps Jerry Rice #161', { statedGrade: 'PSA 8' }); sale(300000000004, '2020 Panini Prizm Jalen Hurts #343 zorb');
  assert.equal(x.db.prepare("SELECT print_run FROM cards WHERE parallel='Blue Wave'").get().print_run, 199);
  const hand = x.db.prepare('SELECT * FROM review').get();
  x.ingest.sale({ ...JSON.parse(hand.payload), cardId: 1, grade: 'Raw' }); x.db.prepare('UPDATE review SET done=1').run();
  const all = () => x.db.prepare('SELECT s.dedupe,c.slug,s.grade,s.price,s.shipping,s.sold_at,s.kind FROM sales s JOIN cards c ON c.id=s.card_id ORDER BY 1').all();
  const before = all(); assert.equal(before.length, 4);
  rematch(x.db); assert.deepEqual(all(), before);
});
