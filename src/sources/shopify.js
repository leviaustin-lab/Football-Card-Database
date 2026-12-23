// Many card shops run on Shopify, which publishes a product feed at /products.json.
// Only shops in shops.json with "agreed": true are read. Get a yes from the shop first; it costs them nothing.
import { existsSync, readFileSync } from 'node:fs';
import { ROOT } from '../db.js';

const shops = () => {
  const f = ROOT + 'shops.json';
  if (!existsSync(f)) return [];
  return JSON.parse(readFileSync(f, 'utf8')).filter((s) => s.agreed === true && /^https:\/\//.test(s.url));
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function readShop(shop, { db, ingest, touched, fetchFn = fetch, now = Date.now(), pause = 1000 }) {
  const out = { shop: shop.name, seen: 0, added: 0, updated: 0, review: 0, likelySales: 0 };
  const source = `shop:${new URL(shop.url).hostname}`;
  const known = new Map(db.prepare("SELECT * FROM listings WHERE source=? AND status='active'").all(source).map((l) => [l.external_id, l]));
  const gone = db.prepare('UPDATE listings SET status=?,last_seen=? WHERE id=?');
  for (let page = 1; page <= 200; page++) {
    const r = await fetchFn(`${shop.url.replace(/\/$/, '')}/products.json?limit=250&page=${page}`, { headers: { 'user-agent': 'WaxlineBot/0.1' } });
    if (!r.ok) throw new Error(`${shop.name} answered ${r.status}`);
    const { products = [] } = await r.json();
    if (!products.length) {
      // The whole feed was read, so anything we did not see was taken down. Sold or not, we cannot tell.
      for (const l of known.values()) gone.run('ended', now, l.id);
      return out;
    }
    for (const p of products) for (const v of p.variants || []) {
      out.seen++;
      const id = `${p.id}-${v.id}`, old = known.get(id);
      known.delete(id);
      if (v.available === false) {
        if (old) {
          gone.run('sold', now, old.id);
          // In stock last time, out of stock now: probably sold at the asking price. Shown as "likely", never priced in.
          ingest.sale({ source, externalId: id, title: old.title, price: old.price / 100, soldAt: now, url: old.url, status: 'likely', cardId: old.card_id, grade: old.grade });
          touched.add(old.card_id); out.likelySales++;
        }
        continue;
      }
      const extra = v.title && v.title !== 'Default Title' ? ` ${v.title}` : '';
      const x = ingest.listing({ source, externalId: id, title: p.title + extra, price: v.price, currency: shop.currency || 'USD', url: `${shop.url.replace(/\/$/, '')}/products/${p.handle}`, seller: shop.name, seenAt: now });
      if (x.status in out) out[x.status]++;
      if (x.cardId) touched.add(x.cardId);
    }
    await wait(pause);
  }
  return out;
}

export const shopify = {
  key: 'shopify', name: 'Card shops', ready: () => shops().length > 0,
  async sync(ctx) {
    const all = [];
    for (const s of shops()) { try { all.push(await readShop(s, ctx)); } catch (e) { all.push({ shop: s.name, error: e.message }); } }
    return all;
  },
};
