// Opens the demo or the live database. They are separate files and never mix.
import { existsSync, readFileSync } from 'node:fs';
import { ROOT, openDb, seedCatalog, getMeta, setMeta, loadPlayers, playersVersion } from './db.js';

export function loadEnv() {
  if (!existsSync(ROOT + '.env')) return;
  for (const line of readFileSync(ROOT + '.env', 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2');
  }
}
export function openLive() {
  loadEnv();
  const db = openDb(process.env.LIVE_DB || ROOT + 'data/live.db');
  if (getMeta(db, 'mode') === 'demo') throw new Error('This is a demo database. Refusing to use it as live.');
  if (!getMeta(db, 'mode')) { seedCatalog(db); setMeta(db, 'mode', 'live'); }
  else if (getMeta(db, 'players') !== playersVersion()) loadPlayers(db); // the list has been updated since
  return db;
}
