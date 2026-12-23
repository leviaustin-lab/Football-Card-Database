// Loads sales or listings from a spreadsheet saved as CSV into the live site.
//   npm run import -- imports/my-sales.csv
// Columns: title, price, date (sold date; leave it out for current listings), shipping, currency, source, id, url, kind
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseCsv } from '../src/csv.js';
import { openLive } from '../src/open.js';
import { makeIngest } from '../src/ingest.js';
import { refreshPrices } from '../src/refresh.js';
import { tx } from '../src/db.js';

const file = process.argv[2];
if (!file) { console.error('Usage: npm run import -- imports/my-sales.csv'); process.exit(1); }
const rows = parseCsv(readFileSync(file, 'utf8')).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.toLowerCase().trim(), v])));
if (!rows.length || !('title' in rows[0]) || !('price' in rows[0])) { console.error('The file needs at least "title" and "price" columns.'); process.exit(1); }
const db = openLive(), ingest = makeIngest(db), touched = new Set(), tally = {}, seen = new Map();
tx(db, () => {
  for (const r of rows) {
    // Without an id we make one from the row itself, so loading the same file twice changes nothing.
    const key = [r.title, r.price, r.date, r.source].join('|');
    const nth = (seen.get(key) || 0) + 1; seen.set(key, nth);
    const x = { source: (r.source || 'file').toLowerCase(), externalId: r.id || createHash('sha1').update(`${key}|${nth}`).digest('hex').slice(0, 16),
      title: r.title, price: r.price, shipping: r.shipping, currency: r.currency || 'USD', url: r.url, kind: r.kind || 'fixed' };
    const res = r.date ? ingest.sale({ ...x, soldAt: Date.parse(r.date) }) : ingest.listing(x);
    tally[res.status] = (tally[res.status] || 0) + 1;
    if (res.cardId) touched.add(res.cardId);
  }
});
if (touched.size) refreshPrices(db, Date.now(), [...touched]);
console.log(tally);
if (tally.review) console.log('Some rows need a person to look at them: npm run review');
