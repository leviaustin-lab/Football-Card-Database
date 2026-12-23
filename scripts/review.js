// Lists titles the site refused to guess about, and lets you place them.
//   npm run review                              show what is waiting
//   npm run review -- 12 2017-panini-prizm-patrick-mahomes-269 "PSA 10"     put row 12 on that card
//   npm run review -- 12 drop                   throw row 12 away
import { openLive } from '../src/open.js';
import { makeIngest } from '../src/ingest.js';
import { refreshPrices } from '../src/refresh.js';
const db = openLive(), [id, slug, grade] = process.argv.slice(2);
if (!id) {
  const rows = db.prepare('SELECT id,what,title,reason FROM review WHERE done=0 ORDER BY id DESC LIMIT 100').all();
  for (const r of rows) console.log(`${r.id}  [${r.what}] ${r.title}\n     why: ${r.reason}`);
  console.log(`${db.prepare('SELECT count(*) n FROM review WHERE done=0').get().n} waiting`);
} else {
  const row = db.prepare('SELECT * FROM review WHERE id=?').get(+id);
  if (!row) { console.error('No such row'); process.exit(1); }
  if (slug !== 'drop') {
    const card = db.prepare('SELECT id FROM cards WHERE slug=?').get(slug);
    if (!card) { console.error('No card with that address'); process.exit(1); }
    const res = makeIngest(db)[row.what]({ ...JSON.parse(row.payload), cardId: card.id, grade: grade || 'Raw' });
    if (res.status === 'review') { console.error(`Still not usable: ${res.reason}`); process.exit(1); }
    refreshPrices(db, Date.now(), [card.id]);
    console.log(res.status);
  }
  db.prepare('UPDATE review SET done=1 WHERE id=?').run(+id);
}
