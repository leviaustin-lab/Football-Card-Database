import { FEEDS } from './sources/registry.js';
import { makeIngest } from './ingest.js';
import { refreshPrices } from './refresh.js';
import { setMeta } from './db.js';

/** Runs every connected feed once. One broken feed never stops the others. */
export async function syncAll(db, log = console.log) {
  const ingest = makeIngest(db), touched = new Set();
  let ran = 0;
  for (const f of FEEDS) {
    if (!f.ready()) { log(`${f.name}: not connected, skipped`); continue; }
    ran++;
    try { log(`${f.name}:`, await f.sync({ db, ingest, touched })); } catch (e) { log(`${f.name}: ${e.message}`); }
  }
  if (touched.size) refreshPrices(db, Date.now(), [...touched]);
  if (ran) setMeta(db, 'synced', Date.now());
  return touched.size;
}
