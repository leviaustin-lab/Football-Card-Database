// Builds data/demo.db: real players and real cards with MADE-UP prices, sales and listings.
import { rmSync } from 'node:fs';
import { ROOT, openDb, seedCatalog, setMeta, tx } from '../src/db.js';
import { KEY_CARDS, PARALLELS } from '../src/catalog.js';
import { refreshPrices } from '../src/refresh.js';
import { rng } from './random.js';

const DAY = 864e5;
export function buildDemo(path = ROOT + 'data/demo.db') {
  for (const s of ['', '-wal', '-shm']) rmSync(path + s, { force: true });
  const db = openDb(path), r = rng(20), g = r.gauss, now = Date.now();
  seedCatalog(db);
  setMeta(db, 'mode', 'demo');
  const sale = db.prepare('INSERT INTO sales(card_id,grade,price,shipping,sold_at,source,kind,dedupe,status) VALUES(?,?,?,?,?,?,?,?,?)');
  const list = db.prepare('INSERT INTO listings(card_id,grade,price,shipping,source,external_id,kind,ends_at,first_seen,last_seen) VALUES(?,?,?,?,?,?,?,?,?,?)');
  const markets = [['ebay', 62], ['fanatics', 14], ['comc', 9], ['shop', 8], ['myslabs', 7]];
  const old = [['Raw', 1, 1], ['PSA 9', 9, 0.18], ['PSA 8', 3.2, 0.4], ['PSA 7', 1.9, 0.4], ['SGC 8', 2.6, 0.2]];
  const modern = [['Raw', 1, 1], ['PSA 10', 5.2, 0.9], ['PSA 9', 1.6, 0.7], ['BGS 9.5', 2.6, 0.35], ['SGC 10', 3.3, 0.35]];
  let id = 0;
  tx(db, () => {
    for (const k of KEY_CARDS) {
      const base = db.prepare('SELECT c.* FROM cards c JOIN sets s ON s.id=c.set_id WHERE s.year=? AND s.product=? AND c.number=? ORDER BY c.id').all(k.year, k.product, k.number);
      const drift = g() * 0.0012, jump = r() < 0.3 ? [Math.floor(r() * 365), g() * 0.35] : null;
      const path = []; let m = 1;
      for (let d = 0; d < 365; d++) { m *= Math.exp(drift + g() * 0.011 + (jump?.[0] === d ? jump[1] : 0)); path.push(m); }
      for (const c of base) {
        const par = PARALLELS.find((x) => x.product === k.product)?.list.find((x) => x[0] === c.parallel);
        const level = k.sample * (par?.[2] ?? 1), scarce = c.print_run ? 0.06 : par ? 0.45 : k.auto ? 0.3 : 1;
        for (const [grade, times, share] of k.year < 1986 ? old : modern) {
          if (c.print_run && !['Raw', 'PSA 10', 'PSA 9', 'BGS 9.5'].includes(grade)) continue;
          const rate = 0.32 * scarce * share * (level * times > 3000 ? 0.35 : 1);
          const value = (d) => (level * times * path[d] * 100) / path[364];
          for (let d = 0; d < 365; d++) for (let n = r.poisson(rate); n--;) {
            const odd = r(), v = value(d) * Math.exp(g() * 0.09) * (odd < 0.015 ? 0.35 : odd < 0.03 ? 2.1 : 1);
            const src = r.pick(markets), ship = src === 'ebay' && v < 50000 ? r.pick([[0, 5], [499, 5], [125, 2]]) : 0;
            const at = Math.round(now - (364 - d) * DAY - r() * DAY * 0.95);
            sale.run(c.id, grade, Math.max(99, Math.round(v - ship)), ship, at, src, src === 'ebay' ? r.pick([['auction', 1], ['fixed', 1]]) : 'fixed', `demo:${++id}`, src === 'shop' && r() < 0.25 ? 'likely' : 'confirmed');
          }
          for (let n = Math.min(7, r.poisson(rate * 9)); n--;) {
            const src = r.pick(markets), auction = src === 'ebay' && r() < 0.35;
            const ask = value(364) * (auction ? 0.45 + r() * 0.5 : Math.exp(0.1 + g() * 0.12));
            const seen = Math.round(now - r() * 20 * DAY);
            list.run(c.id, grade, Math.max(99, Math.round(ask)), r.pick([[0, 6], [499, 4]]), src, `demo:${++id}`, auction ? 'auction' : 'fixed', auction ? Math.round(now + r() * 6 * DAY) : null, seen, now);
          }
        }
      }
    }
  });
  refreshPrices(db, now);
  return db;
}
if (process.argv[1]?.endsWith('demo.js')) {
  const db = buildDemo();
  console.log('Demo ready:', { ...db.prepare('SELECT (SELECT count(*) FROM sales) sales,(SELECT count(*) FROM listings) listings,(SELECT count(*) FROM cards) cards').get() });
}
