import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, seedCatalog, setMeta } from '../src/db.js';
import { makeIngest } from '../src/ingest.js';
import { refreshPrices } from '../src/refresh.js';
import { makeServer } from '../src/server.js';
import { readShop } from '../src/sources/shopify.js';

process.env.EBAY_CLIENT_ID = 'x'; process.env.EBAY_CLIENT_SECRET = 'y'; process.env.EBAY_CALLS_PER_SYNC = '4';
const { ebay } = await import('../src/sources/ebay.js');
const db = openDb(':memory:'); seedCatalog(db); setMeta(db, 'mode', 'live');
const ingest = makeIngest(db), count = (s) => db.prepare(`SELECT count(*) n FROM ${s}`).get().n;
const reply = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const server = makeServer(db).listen(0); after(() => server.close());
const get = async (p) => { const r = await fetch(`http://localhost:${server.address().port}${p}`); return [r.status, await r.text()]; };

test('empty live site works on every page and shows no invented prices', async () => {
  for (const p of ['/', '/movers', '/deals', '/sets', '/players/m', '/watchlist', '/collection', '/alerts', '/check', '/about', '/player/tom-brady', '/card/2017-panini-prizm-patrick-mahomes-269', '/search?q=mahomes']) {
    const [code, body] = await get(p); assert.equal(code, 200, p); assert.ok(!body.includes('Sample data'), p); assert.ok(!/\$\d/.test(body.split('<main')[1].split('</main>')[0].replace('about $5 postage', '').replace('a $20 card with $5 shipping cost the buyer $25', '').replace(/<select id="min">.*?<\/select>/, '')), p);
  }
});
test('hostile text is shown as text', async () => {
  const [, body] = await get('/search?q=' + encodeURIComponent('"><script>alert(1)</script>'));
  assert.ok(!body.includes('<script>alert(1)'));
  assert.equal((await get('/player/%27%20OR%201=1'))[0], 404);
});
test('shop feed: in stock is a listing, out of stock is a likely sale that never sets a price', async () => {
  const shop = { name: 'Test Cards', url: 'https://shop.example' };
  const feed = (available) => async (u) => reply({ products: u.includes('page=1') && u.endsWith('page=1') ? [{ id: 1, handle: 'mahomes', title: '2017 Panini Prizm Patrick Mahomes #269 PSA 10', variants: [{ id: 2, title: 'Default Title', price: '700.00', available }] }] : [] });
  const touched = new Set(), ctx = { db, ingest, touched, pause: 0 };
  assert.equal((await readShop(shop, { ...ctx, fetchFn: feed(true) })).added, 1);
  assert.equal((await readShop(shop, { ...ctx, fetchFn: feed(false) })).likelySales, 1);
  refreshPrices(db, Date.now(), [...touched]);
  assert.equal(db.prepare('SELECT price FROM prices').get().price, null);
  assert.equal(count("sales WHERE status='likely'"), 1);
});
test('eBay: listings come in, sales are only recorded once that is switched on', async () => {
  const now = Date.now();
  const item = { itemId: 'v1|123456789012|0', title: '2018 Panini Prizm Josh Allen #205 PSA 10', price: { value: '400.00', currency: 'USD' }, shippingOptions: [{ shippingCost: { value: '5.00', currency: 'USD' } }], buyingOptions: ['FIXED_PRICE'], itemWebUrl: 'https://www.ebay.com/itm/123456789012', seller: { username: 'joe' } };
  let gone = false;
  const fetchFn = async (u) => (u.includes('/oauth2/') ? reply({ access_token: 't', expires_in: 7200 }) : u.includes('/item_summary/') ? reply({ itemSummaries: gone ? [] : [item] })
    : reply({ ...item, itemEndDate: new Date(now + 1e6).toISOString(), estimatedAvailabilities: [{ estimatedAvailabilityStatus: 'OUT_OF_STOCK', estimatedSoldQuantity: 1 }] }));
  const run = (at) => ebay.sync({ db, ingest, touched: new Set(), fetchFn, now: at });
  assert.equal((await run(now)).added, 1);
  const l = db.prepare("SELECT * FROM listings WHERE source='ebay'").get();
  assert.deepEqual([l.price, l.shipping, l.grade], [40000, 500, 'PSA 10']);
  gone = true;
  const later = now + 13 * 36e5;
  assert.equal((await run(later)).sold, 1);
  assert.equal(count("sales WHERE source='ebay'"), 0);
  db.exec("UPDATE listings SET status='active',last_seen=0 WHERE source='ebay'"); process.env.EBAY_RECORD_SALES = '1';
  await run(later);
  assert.equal(count("sales WHERE source='ebay' AND status='confirmed'"), 1);
});
test('eBay searches also reach players who have no cards yet, current players first', async () => {
  const d = openDb(':memory:'), asked = []; seedCatalog(d);
  process.env.EBAY_CALLS_PER_SYNC = '10';
  try {
    await ebay.sync({ db: d, ingest: makeIngest(d), touched: new Set(), fetchFn: async (u) => { if (u.includes('/item_summary/')) asked.push(u); return reply(u.includes('/oauth2/') ? { access_token: 't', expires_in: 7200 } : { itemSummaries: [] }); } });
  } finally { process.env.EBAY_CALLS_PER_SYNC = '4'; }
  const fresh = d.prepare('SELECT last FROM players WHERE last_synced>0 AND id NOT IN (SELECT player_id FROM cards)').all();
  assert.equal(asked.length, 7); assert.equal(fresh.length, 3); assert.ok(fresh.every((p) => p.last >= 2026));
});
test('a confirmed sale shows up as the market price', async () => {
  for (let i = 0; i < 5; i++) ingest.sale({ source: 'file', externalId: 's' + i, title: '1986 Topps Jerry Rice #161 PSA 8', price: 300 + i, shipping: 5, soldAt: Date.now() - i * 864e5 });
  refreshPrices(db);
  const [, body] = await get('/card/1986-topps-jerry-rice-161');
  assert.match(body, /Market price, PSA 8<\/p><strong class="big">\$30\d\.\d\d/);
});
test('the collection page can ask for price history and look up cards', async () => {
  const [, h] = await get('/api/history?days=30&slugs=1986-topps-jerry-rice-161,nope'), d = JSON.parse(h);
  assert.deepEqual(Object.keys(d), ['1986-topps-jerry-rice-161']); assert.equal(d['1986-topps-jerry-rice-161']['PSA 8'].length, 31); assert.ok(d['1986-topps-jerry-rice-161']['PSA 8'].at(-1) > 30000);
  const [code, m] = await get('/api/match?t=' + encodeURIComponent('1986 Topps Jerry Rice #161 PSA 8') + '&t=junk'), r = JSON.parse(m);
  assert.deepEqual([code, r[0].card.slug, r[0].grade, r[1].card], [200, '1986-topps-jerry-rice-161', 'PSA 8', undefined]);
  assert.equal((await get('/api/history'))[0], 200); assert.equal((await get('/api/match'))[1], '[]');
});
