import { summarize } from '../public/pricing.js';
import { setMeta, tx } from './db.js';

/** Recomputes the price snapshot. Pass card ids to refresh only those. */
export function refreshPrices(db, now = Date.now(), cardIds = null) {
  const ids = cardIds ? [...new Set(cardIds)] : db.prepare('SELECT DISTINCT card_id id FROM sales').all().map((r) => r.id);
  const get = db.prepare("SELECT grade,price+shipping v,sold_at t,status FROM sales WHERE card_id=? AND status<>'excluded'");
  const del = db.prepare('DELETE FROM prices WHERE card_id=?');
  const ins = db.prepare('INSERT INTO prices VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)');
  tx(db, () => {
    for (const id of ids) {
      del.run(id);
      const by = {};
      for (const r of get.all(id)) (by[r.grade] ??= []).push({ t: r.t, v: r.v, likely: r.status === 'likely' });
      for (const [grade, sales] of Object.entries(by)) {
        const s = summarize(sales, now);
        ins.run(id, grade, s.price, s.low, s.high, s.confidence, s.n30, s.n, s.last?.v ?? null, s.last?.t ?? null, s.chg7, s.chg30, s.chg90);
      }
    }
    setMeta(db, 'refreshed', now);
  });
  return ids.length;
}
