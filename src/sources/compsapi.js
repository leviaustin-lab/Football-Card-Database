// Past sales from CompsAPI (compsapi.com), an independent company that is not part of eBay.
// One key covers eBay sales for the last 3 years, plus Fanatics Collect, Goldin, MySlabs and Pristine Auction.
// Their terms allow storing the sales and showing them on our own site. They do not allow handing out
// the raw sales in bulk, so never commit them to the repository or offer them as a download.
import { PRODUCTS } from '../catalog.js';
import { tx } from '../db.js';

const API = 'https://api.compsapi.com/v1';
const DAY = 864e5, EBAY_DAYS = 1095, HOUSE_DAYS = 7000, SIZE = 240, STALE = 30 * DAY;
const HOUSES = new Set(['fanatics', 'goldin', 'myslabs', 'pristine']);
const env = process.env;
const date = (t) => new Date(t).toISOString().slice(0, 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The words a seller would type. Every word must be in the listing title, so fewer is better. */
export function searchWords(c) {
  const spellings = PRODUCTS.find((p) => p[0] === c.product)?.[2] ?? [c.product.toLowerCase()];
  const product = [...spellings].filter((s) => !/prism/.test(s)).sort((a, b) => a.length - b.length)[0].replace(/^panini /, '');
  return `${c.name.replace(/\s+(Jr\.?|Sr\.?|II|III|IV|V)$/, '')} ${c.year} ${product} ${c.number}`.trim();
}

/** Turns one of their rows into a sale, or says why it cannot be used. */
export function toSale(i) {
  const source = i.source || 'ebay', house = source !== 'ebay';
  if (house && !HOUSES.has(source)) return { skip: 'other market' };
  if (i.completed === false || i.payment_confirmed === false) return { skip: 'not paid' };
  // Several copies sold on one listing come back as one averaged price, which nobody actually paid.
  if (i.units_sold > 1) return { skip: 'averaged price' };
  if (i.price_is_estimate || i.price_paid_basis === 'estimate') return { skip: 'estimated price' };
  // Auction houses add a buyer's fee. price_paid includes it; without it the real cost is unknown.
  const price = house ? i.price_paid : i.price;
  if (!(price > 0)) return { skip: 'no price' };
  const c = i.card || {};
  let stated = null;
  if (c.graded) {
    const label = /black/i.test(c.grade_label || '') ? ' Black Label' : c.grader === 'CGC' && c.grade === '10' && /pristine/i.test(c.grade_label || '') ? ' Pristine' : '';
    const grader = { BVG: 'BGS', BECKETT: 'BGS', CSG: 'CGC' }[c.grader] ?? c.grader;
    stated = grader && c.grade ? `${grader} ${c.grade}${label}` : 'unknown';
  }
  return { sale: {
    source, externalId: String(i.item_id ?? ''), title: i.title, price, currency: 'USD', shipping: i.shipping_cost ?? 0,
    soldAt: Date.parse(i.last_sold), url: i.url, kind: i.best_offer ? 'offer' : i.format === 'AUCTION' ? 'auction' : 'fixed',
    finalPrice: true, statedGrade: stated,
  } };
}

async function call(fetchFn, path, params = {}) {
  const r = await fetchFn(`${API}${path}?${new URLSearchParams(params)}`, { headers: { 'x-api-key': env.COMPSAPI_KEY, 'user-agent': 'Waxline/0.1' } });
  if (r.status === 401) throw new Error('CompsAPI did not accept the key. Check COMPSAPI_KEY');
  if (r.status === 429) throw Object.assign(new Error('CompsAPI limit reached'), { limit: true });
  if (!r.ok) throw new Error(`CompsAPI answered ${r.status}`);
  return r.json();
}

/** What to ask for next: every card once on eBay, then keep those fresh, then auction houses, then older eBay sales. */
export function nextJobs(db, now, limit) {
  return db.prepare(`
    WITH t AS (SELECT DISTINCT c.player_id, c.set_id, c.number, p.name, s.year, s.product, c.player_id||'|'||c.set_id||'|'||c.number AS key
      FROM cards c JOIN players p ON p.id=c.player_id JOIN sets s ON s.id=c.set_id WHERE c.verified=1),
    m(market) AS (VALUES('ebay'),('all'))
    SELECT t.*, m.market, d.newest, d.oldest, d.last_at,
      CASE WHEN d.last_at IS NULL THEN 'first' WHEN d.last_at < ? THEN 'newer' ELSE 'older' END job
    FROM t CROSS JOIN m LEFT JOIN comps_pulls d ON d.key=t.key AND d.market=m.market
    WHERE d.last_at IS NULL OR d.last_at < ? OR (d.more=1 AND m.market='ebay')
    ORDER BY CASE WHEN d.last_at IS NULL AND m.market='ebay' THEN 0 WHEN d.last_at < ? THEN 1 WHEN d.last_at IS NULL THEN 2 ELSE 3 END,
      d.last_at, t.year DESC, t.key LIMIT ?`).all(now - STALE, now - STALE, now - STALE, limit);
}

export const compsapi = {
  key: 'compsapi', name: 'Past sales (CompsAPI)', ready: () => !!env.COMPSAPI_KEY,
  async sync({ db, ingest, touched, fetchFn = fetch, now = Date.now(), wait = sleep }) {
    const out = { calls: 0, added: 0, duplicate: 0, review: 0, skipped: 0 };
    const use = await call(fetchFn, '/usage'); // free to ask
    const left = Math.max(0, use.monthly_quota != null ? use.monthly_quota - (use.monthly_used ?? 0) : (use.daily_cap ?? 0) - (use.used ?? 0));
    const cap = Math.min(left, Number(env.COMPSAPI_CALLS_PER_SYNC || 100)), pause = Math.ceil(6e4 / (use.rpm_limit || 10)) + 200;
    const save = db.prepare(`INSERT INTO comps_pulls(key,market,newest,oldest,more,last_at) VALUES(?,?,?,?,?,?)
      ON CONFLICT(key,market) DO UPDATE SET newest=excluded.newest,oldest=excluded.oldest,more=excluded.more,last_at=excluded.last_at`);

    async function page(j, params) {
      if (out.calls >= cap) return null;
      if (out.calls) await wait(pause);
      out.calls++;
      const market = j.market === 'ebay' ? { site: 'US', category: 261328, completed: 'only', best_offer: 1, cards: 1 } : { source: 'all' };
      return call(fetchFn, '/sold', { q: searchWords(j), size: SIZE, exclude: 'junk', ...market, ...params });
    }
    function store(items) {
      let newest = null, oldest = null;
      for (const i of items || []) {
        const t = Date.parse(i.last_sold);
        if (Number.isFinite(t)) { newest = Math.max(newest ?? t, t); oldest = Math.min(oldest ?? t, t); }
        const { sale } = toSale(i);
        if (!sale) { out.skipped++; continue; }
        const r = ingest.sale(sale);
        if (r.status in out) out[r.status]++;
        if (r.status === 'added') touched.add(r.cardId);
      }
      return { newest, oldest };
    }

    try {
      for (const j of nextJobs(db, now, cap)) {
        const days = j.market === 'ebay' ? EBAY_DAYS : HOUSE_DAYS;
        if (j.job === 'newer') {
          // Read every new page before moving the marker, so a run that stops halfway leaves no gap.
          let newest = j.newest, done = false;
          for (let n = 1; n <= 10; n++) {
            const r = await page(j, { page: n, ...(j.newest ? { start: date(j.newest), end: date(now) } : { days }) });
            if (!r) break;
            tx(db, () => { newest = Math.max(newest ?? 0, store(r.items).newest ?? 0) || null; });
            if (!r.next_page) { done = true; break; }
          }
          if (!done && out.calls >= cap) break;
          db.prepare('UPDATE comps_pulls SET newest=?,last_at=? WHERE key=? AND market=?').run(newest, now, j.key, j.market);
          continue;
        }
        const first = j.job === 'first', floor = now - (EBAY_DAYS - 1) * DAY;
        const r = await page(j, first ? { days } : { start: date(floor), end: date(j.oldest) });
        if (!r) break;
        tx(db, () => {
          const s = store(r.items);
          // A popular card fills a page in days. Step back at least a month each time, so the chart
          // reaches 3 years in a few dozen searches: a sample of each month, not every sale.
          const back = Math.min(s.oldest ?? now, (first ? now : j.oldest) - 30 * DAY);
          save.run(j.key, j.market, first ? s.newest : j.newest, back, +!!(r.next_page && back > floor), first ? now : j.last_at);
        });
      }
    } catch (e) {
      if (!e.limit) throw e;
      out.stopped = 'limit reached, will carry on next time';
    }
    out.leftThisMonth = left - out.calls;
    return out;
  },
};
