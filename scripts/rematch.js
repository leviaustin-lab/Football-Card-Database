// Reads every stored sale title again with today's title reader. Run it after improving the reader:
// it fixes past mistakes and rescues sales that were waiting for a person, without using any searches.
// Sales a person placed by hand stay where they were put.
import { openLive } from '../src/open.js';
import { makeIngest } from '../src/ingest.js';
import { refreshPrices } from '../src/refresh.js';
import { tx } from '../src/db.js';

export function rematch(db) {
  const old = makeIngest(db), n = (t) => db.prepare(`SELECT count(*) n FROM ${t}`).get().n;
  const before = { sales: n('sales'), waiting: n('review WHERE done=0') };
  tx(db, () => {
    const byHand = new Set(db.prepare("SELECT payload FROM review WHERE what='sale' AND done=1").all().map((r) => old.dedupeKey(JSON.parse(r.payload))));
    const sales = db.prepare('SELECT * FROM sales WHERE title IS NOT NULL').all().filter((s) => !byHand.has(s.dedupe) && s.status !== 'excluded');
    const waiting = db.prepare("SELECT id,payload FROM review WHERE what='sale' AND done=0").all();
    const dropSale = db.prepare('DELETE FROM sales WHERE id=?'), dropRow = db.prepare('DELETE FROM review WHERE id=?');
    for (const s of sales) dropSale.run(s.id);
    for (const r of waiting) dropRow.run(r.id);
    db.exec('DELETE FROM prices');
    db.exec('DELETE FROM cards WHERE verified=0 AND id NOT IN (SELECT card_id FROM sales) AND id NOT IN (SELECT card_id FROM listings)');
    const ingest = makeIngest(db);
    for (const s of sales) ingest.sale({ source: s.source, externalId: s.dedupe.startsWith(s.source + ':') ? s.dedupe.slice(s.source.length + 1) : s.dedupe, title: s.title, price: s.price / 100, shipping: s.shipping / 100,
      soldAt: s.sold_at, url: s.url, kind: s.kind, finalPrice: true, status: s.status, statedGrade: s.grade === 'Raw' ? null : s.grade });
    for (const r of waiting) ingest.sale(JSON.parse(r.payload));
  });
  refreshPrices(db);
  return { before, after: { sales: n('sales'), waiting: n('review WHERE done=0') } };
}
if (process.argv[1]?.endsWith('rematch.js')) console.log(rematch(openLive()));
