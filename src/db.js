import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv } from './csv.js';
import { nameKey, slugify } from './text.js';
import { EARLY } from './early-players.js';
import { KEY_CARDS, PARALLELS, PRODUCTS } from './catalog.js';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));

const SCHEMA = `
CREATE TABLE IF NOT EXISTS players(
  id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, name TEXT NOT NULL, key TEXT NOT NULL,
  sport TEXT NOT NULL DEFAULT 'football', pos TEXT, college TEXT, first INTEGER, last INTEGER, team TEXT,
  draft_year INTEGER, draft_round INTEGER, draft_pick INTEGER, last_synced INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS players_key ON players(key);
CREATE TABLE IF NOT EXISTS sets(
  id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL, sport TEXT NOT NULL DEFAULT 'football',
  year INTEGER NOT NULL, product TEXT NOT NULL, maker TEXT, UNIQUE(sport, year, product));
CREATE TABLE IF NOT EXISTS cards(
  id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL,
  player_id TEXT NOT NULL REFERENCES players(id), set_id INTEGER NOT NULL REFERENCES sets(id),
  number TEXT NOT NULL DEFAULT '', parallel TEXT NOT NULL DEFAULT 'Base', insert_name TEXT NOT NULL DEFAULT '',
  print_run INTEGER, auto INTEGER NOT NULL DEFAULT 0, relic INTEGER NOT NULL DEFAULT 0, rookie INTEGER NOT NULL DEFAULT 0,
  team TEXT, verified INTEGER NOT NULL DEFAULT 0,
  UNIQUE(player_id, set_id, number, parallel, insert_name, auto, relic));
CREATE INDEX IF NOT EXISTS cards_player ON cards(player_id);
CREATE INDEX IF NOT EXISTS cards_set ON cards(set_id);
-- Money is whole cents, US dollars. sold_at/first_seen etc. are milliseconds.
CREATE TABLE IF NOT EXISTS sales(
  id INTEGER PRIMARY KEY, card_id INTEGER NOT NULL REFERENCES cards(id), grade TEXT NOT NULL DEFAULT 'Raw',
  price INTEGER NOT NULL, shipping INTEGER NOT NULL DEFAULT 0, sold_at INTEGER NOT NULL,
  source TEXT NOT NULL, kind TEXT, url TEXT, title TEXT, dedupe TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed');
CREATE INDEX IF NOT EXISTS sales_card ON sales(card_id, grade, sold_at);
CREATE INDEX IF NOT EXISTS sales_time ON sales(sold_at);
CREATE TABLE IF NOT EXISTS listings(
  id INTEGER PRIMARY KEY, card_id INTEGER NOT NULL REFERENCES cards(id), grade TEXT NOT NULL DEFAULT 'Raw',
  price INTEGER NOT NULL, shipping INTEGER, source TEXT NOT NULL, external_id TEXT NOT NULL,
  kind TEXT, url TEXT, title TEXT, seller TEXT, ends_at INTEGER,
  first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'active',
  UNIQUE(source, external_id));
CREATE INDEX IF NOT EXISTS listings_card ON listings(card_id, status);
-- Titles we could not place with certainty. Kept out of prices until a person decides.
CREATE TABLE IF NOT EXISTS review(
  id INTEGER PRIMARY KEY, what TEXT NOT NULL, source TEXT NOT NULL, external_id TEXT NOT NULL,
  title TEXT, reason TEXT, payload TEXT, created INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0, UNIQUE(what, source, external_id));
-- Current price snapshot per card and grade, rebuilt by refreshPrices().
CREATE TABLE IF NOT EXISTS prices(
  card_id INTEGER NOT NULL REFERENCES cards(id), grade TEXT NOT NULL, price INTEGER, low INTEGER, high INTEGER,
  confidence TEXT, n30 INTEGER, n INTEGER, last_price INTEGER, last_at INTEGER,
  chg7 REAL, chg30 REAL, chg90 REAL, PRIMARY KEY(card_id, grade)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT);
`;

export function openDb(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  db.exec(SCHEMA);
  return db;
}

export function tx(db, fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

export const getMeta = (db, k) => db.prepare('SELECT v FROM meta WHERE k=?').get(k)?.v;
export const setMeta = (db, k, v) => db.prepare('INSERT INTO meta VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, String(v));

const int = (v) => (v === '' || v == null || Number.isNaN(+v) ? null : Math.round(+v));

/** Changes whenever either player file does, so a running site knows to load them again. */
export const playersVersion = () => createHash('sha1').update(readFileSync(ROOT + 'data/players.csv')).update(readFileSync(ROOT + 'data/legends.csv')).digest('hex');

/** Reads both player files. legends.csv is checked by hand, so it corrects the free NFL data and adds who is missing. */
export function readPlayers() {
  const all = parseCsv(readFileSync(ROOT + 'data/players.csv', 'utf8'));
  const byName = new Map();
  for (const p of all) (byName.get(p.name) ?? byName.set(p.name, []).get(p.name)).push(p);
  for (const l of parseCsv(readFileSync(ROOT + 'data/legends.csv', 'utf8'))) {
    const same = (byName.get(l.name) || []).find((p) => +p.first <= +l.last && +p.last >= +l.first);
    // Legends had their own ids before the older players were added. Those stay, so saved data keeps pointing at them.
    if (same) Object.assign(same, { id: same.id.startsWith(EARLY) ? l.id : same.id, first: l.first, last: l.last, team: l.team, college: l.college });
    else all.push({ ...l, draft_year: '', draft_round: '', draft_pick: '' });
  }
  return all;
}

export function loadPlayers(db) {
  const players = readPlayers();
  // Early players go last and never change the address of anyone else.
  players.sort((a, b) => a.id.startsWith(EARLY) - b.id.startsWith(EARLY));
  const count = new Map();
  for (const p of players) if (!p.id.startsWith(EARLY)) count.set(slugify(p.name), (count.get(slugify(p.name)) || 0) + 1);
  const used = new Set();
  const ins = db.prepare(`INSERT INTO players(id,slug,name,key,pos,college,first,last,team,draft_year,draft_round,draft_pick)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,key=excluded.key,pos=excluded.pos,
    college=excluded.college,first=excluded.first,last=excluded.last,team=excluded.team,draft_year=excluded.draft_year,
    draft_round=excluded.draft_round,draft_pick=excluded.draft_pick`);
  const slugOf = new Map(db.prepare('SELECT id,slug FROM players').all().map((r) => [r.id, r.slug]));
  for (const s of slugOf.values()) used.add(s);
  tx(db, () => {
    for (const p of players) {
      let slug = slugOf.get(p.id); // never change a published address
      if (!slug) {
        const base = slugify(p.name) || slugify(p.id);
        slug = count.get(base) > (p.id.startsWith(EARLY) ? 0 : 1) || used.has(base) ? slugify(`${p.name} ${p.pos} ${p.first}`) : base;
        if (used.has(slug)) slug = slugify(`${slug} ${p.id}`);
        used.add(slug);
      }
      ins.run(p.id, slug, p.name, nameKey(p.name), p.pos, p.college, int(p.first), int(p.last), p.team, int(p.draft_year), int(p.draft_round), int(p.draft_pick));
    }
  });
  setMeta(db, 'players', playersVersion());
  return players.length;
}

export function getSet(db, year, product) {
  const found = db.prepare("SELECT * FROM sets WHERE sport='football' AND year=? AND product=?").get(year, product);
  if (found) return found;
  const maker = PRODUCTS.find((p) => p[0] === product)?.[1] ?? null;
  db.prepare('INSERT INTO sets(slug,year,product,maker) VALUES(?,?,?,?)').run(slugify(`${year} ${product}`), year, product, maker);
  return getSet(db, year, product);
}

export function addCard(db, c) {
  const p = db.prepare('SELECT name FROM players WHERE id=?').get(c.player_id);
  const s = db.prepare('SELECT year,product FROM sets WHERE id=?').get(c.set_id);
  const parts = [s.year, s.product, c.insert_name, p.name, c.number, c.parallel === 'Base' ? '' : c.parallel, c.auto ? 'auto' : '', c.relic ? 'relic' : ''];
  let slug = slugify(parts.filter(Boolean).join(' '));
  if (db.prepare('SELECT 1 FROM cards WHERE slug=?').get(slug)) slug += '-' + slugify(c.player_id);
  const r = db.prepare(`INSERT INTO cards(slug,player_id,set_id,number,parallel,insert_name,print_run,auto,relic,rookie,team,verified)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(slug, c.player_id, c.set_id, c.number || '', c.parallel || 'Base', c.insert_name || '',
    c.print_run ?? null, +!!c.auto, +!!c.relic, +!!c.rookie, c.team ?? null, +!!c.verified);
  return Number(r.lastInsertRowid);
}

export function loadKeyCards(db) {
  const find = db.prepare('SELECT id,first FROM players WHERE key=? ORDER BY abs(first-?) LIMIT 1');
  const has = db.prepare('SELECT id FROM cards WHERE player_id=? AND set_id=? AND number=? AND parallel=?');
  tx(db, () => {
    for (const k of KEY_CARDS) {
      const p = find.get(nameKey(k.player), k.year);
      if (!p) throw new Error(`Key card player not found: ${k.player}`);
      const set = getSet(db, k.year, k.product);
      const extra = k.auto ? [] : PARALLELS.filter((x) => x.product === k.product && k.year >= x.from).flatMap((x) => x.list);
      for (const [parallel, run] of [['Base', null], ...extra]) {
        if (!has.get(p.id, set.id, k.number, parallel))
          addCard(db, { ...k, player_id: p.id, set_id: set.id, parallel, print_run: run, verified: 1 });
      }
    }
  });
}

export function seedCatalog(db) {
  const n = loadPlayers(db);
  loadKeyCards(db);
  return n;
}
