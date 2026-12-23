// Packs the demo into plain files in dist/, so the site can be clicked through without running a server.
// With --live it packs the live database into dist-live/ instead. That holds real sales from a data
// provider, so it is for our own eyes: never commit it or put it on a public page.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { ROOT, openDb } from '../src/db.js';
import { makeQueries } from '../src/queries.js';
import { FONTS } from '../src/server.js';
import { buildDemo } from './demo.js';
import { openLive } from '../src/open.js';

const live = process.argv.includes('--live'), out = ROOT + (live ? 'dist-live/' : 'dist/');
const db = live ? openLive() : existsSync(ROOT + 'data/demo.db') ? openDb(ROOT + 'data/demo.db') : buildDemo(), q = makeQueries(db);
rmSync(out, { recursive: true, force: true }); mkdirSync(out + 'data', { recursive: true });
for (const f of readdirSync(ROOT + 'public')) cpSync(ROOT + 'public/' + f, out + f);
cpSync(ROOT + 'preview/boot.js', out + 'boot.js');
const lines = (a) => '[\n' + a.map((x) => JSON.stringify(x)).join(',\n') + '\n]\n';
const put = (f, s) => writeFileSync(out + 'data/' + f, s);
for (const k of ['home', 'movers', 'deals', 'sets', 'about']) put(k + '.json', JSON.stringify(q[k]()));
const slugs = q.slugs().cards, where = {}, per = 12;
for (let i = 0; i < slugs.length; i += per) { const part = slugs.slice(i, i + per); part.forEach((s) => { where[s] = i / per; }); put(`cards-${i / per}.json`, lines(part.map((s) => q.card(s)))); }
const cards = []; for (let i = 0; i < slugs.length; i += 200) cards.push(...q.cards(slugs.slice(i, i + 200)));
cards.sort((a, b) => b.grades.reduce((n, g) => n + g.n30, 0) - a.grades.reduce((n, g) => n + g.n30, 0));
put('index.json', JSON.stringify({ mode: q.home().mode, where, cards }));
const cols = ['slug', 'name', 'key', 'pos', 'college', 'first', 'last', 'team', 'draft_year', 'draft_round', 'draft_pick'];
put('players.csv', [cols.join('|'), ...db.prepare(`SELECT ${cols} FROM players ORDER BY name`).all().map((r) => cols.map((c) => String(r[c] ?? '').replaceAll('|', '/')).join('|'))].join('\n'));
writeFileSync(out + 'index.html', `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Waxline card prices</title><meta name="claude:search" content="Preview of a football card price tracker with ${live ? 'real' : 'sample'} prices. Search players and cards, compare raw and graded prices, see a price chart with sales history, current listings with the lowest price marked, movers, and a watchlist. Bright blue and yellow, with drawn cards. Similar to MTG Stocks or a sports card price guide.">${FONTS}<link rel="stylesheet" href="style.css"></head><body><div id="app"><p class="wrap page">Loading the card catalog…</p></div><script type="module" src="boot.js"></script></body></html>`);
console.log(`${live ? 'dist-live' : 'dist'}/ ready: ${slugs.length} cards`);
