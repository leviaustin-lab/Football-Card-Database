// Runs the site without a server, from the data files beside this page.
import { views, frame, pageTitle, setLinks } from './views.js';
import { start, setApi } from './app.js';
import { recentSales } from './deal.js';
import { priceHistory } from './value.js';
import { findCard } from './src/find-card.js';

setLinks((kind, slug) => '#' + (slug ? `${kind}-${slug}` : kind));
const load = (f) => fetch('data/' + f).then((r) => { if (!r.ok) throw new Error(f); return r.json(); });
const files = new Map(), once = (f) => files.get(f) ?? files.set(f, load(f)).get(f);
let players, cards, where, mode;
const last = (k) => k.split(' ').at(-1);
const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’`.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

function search(text, limit = 8) {
  const words = norm(text).split(' ').filter(Boolean), full = words.join(' '); if (!words.length) return { players: [], cards: [] };
  const hit = (hay) => words.every((w) => hay.includes(' ' + w));
  const rank = (p) => (p.key === full ? 1e6 : 0) + (p.cards ? 1e4 : 0) + (last(p.key).startsWith(words.at(-1)) ? 1e3 : 0) + p.cards * 10 + (p.last - p.first || 0);
  return { players: players.filter((p) => hit(' ' + p.key)).sort((a, b) => rank(b) - rank(a) || b.last - a.last).slice(0, limit), cards: cards.filter((c) => hit(c.hay)).slice(0, limit) };
}

async function show() {
  const h = decodeURIComponent(location.hash.slice(1)) || 'home';
  if (h === 'main') return;
  const [, kind, slug] = /^(card|player|players|set)-(.+)$/.exec(h) || [, h, null];
  let page = kind, d = null;
  try {
    if (['home', 'movers', 'deals', 'sets', 'about'].includes(kind)) d = await once(kind + '.json');
    else if (['watchlist', 'collection', 'alerts', 'check'].includes(kind)) d = {};
    else if (kind === 'card' && where[slug] != null) d = (await once(`cards-${where[slug]}.json`)).find((x) => x.card.slug === slug);
    else if (kind === 'player') { const p = players.find((x) => x.slug === slug); if (p) d = { player: p, cards: cards.filter((c) => c.player === slug) }; }
    else if (kind === 'set') { const cs = cards.filter((c) => c.set === slug); if (cs.length) d = { set: cs[0], cards: cs }; }
    else if (kind === 'players') { const letter = slug || 'a'; d = { letter, rows: players.filter((p) => last(p.key)[0] === letter).sort((a, b) => (last(a.key) + a.name < last(b.key) + b.name ? -1 : 1)) }; }
  } catch { document.getElementById('app').innerHTML = '<p class="wrap page">This page could not load. Check your connection and reload.</p>'; return; }
  draw(d ? page : 'missing', d || {});
}
function draw(page, d) {
  d = { mode, ...d };
  document.getElementById('app').innerHTML = frame(page, views[page](d), d);
  document.title = pageTitle(page, d); scrollTo(0, 0); start(page, d);
}
async function history(slugs, days) {
  const now = Date.now(), out = {};
  await Promise.all(slugs.filter((s) => where[s] != null).map(async (slug) => {
    const d = (await once(`cards-${where[slug]}.json`)).find((x) => x.card.slug === slug);
    out[slug] = Object.fromEntries(Object.entries(d.sales).map(([g, rows]) => [g, priceHistory(rows.map(([t, p, s, , , , likely]) => ({ t, v: p + s, likely: !!likely })), days, now)]));
  }));
  return out;
}
async function recent(slug) {
  const d = where[slug] == null ? null : (await once(`cards-${where[slug]}.json`)).find((x) => x.card.slug === slug);
  return d ? Object.fromEntries(Object.entries(d.sales).map(([g, rows]) => [g, recentSales(rows, Date.now())])) : {};
}
let names;
function match(texts) {
  if (!names) { names = new Map(); for (const p of players) if (p.last > 1973 || p.cards) names.set(p.key, (names.get(p.key) || 0) + 1); }
  return texts.map((t) => findCard(t, names, () => cards));
}
setApi({ recent, history, match: async (texts) => match(texts), search: async (q) => search(q), cards: async (slugs) => cards.filter((c) => slugs.includes(c.slug)), url: (k, s) => (s ? `#${k}-${s}` : `#${k}`), submit: (q) => draw('search', { q, ...search(q, 40) }) });

const base = await load('index.json');
({ cards, where, mode } = base);
const counts = {}; for (const c of cards) counts[c.player] = (counts[c.player] || 0) + 1;
players = (await (await fetch('data/players.csv')).text()).trim().split('\n').slice(1).map((l) => { const [slug, name, key, pos, college, first, lastY, team, draft_year, draft_round, draft_pick] = l.split('|'); return { slug, name, key, pos, college, first: +first || null, last: +lastY || null, team, draft_year, draft_round, draft_pick, cards: counts[slug] || 0 }; });
for (const c of cards) c.hay = ` ${c.year} ${norm(c.product)} ${norm(c.name)} ${c.number.toLowerCase()} ${norm(c.parallel)} ${c.auto ? 'auto autograph' : ''} ${c.rc ? 'rc rookie' : ''} `;
addEventListener('hashchange', show); show();
