import http from 'node:http';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { ROOT, openDb, getMeta } from './db.js';
import { loadEnv, openLive } from './open.js';
import { makeQueries } from './queries.js';
import { syncAll } from './sync.js';
import { accountRoutes, makeAccounts, openAccounts } from './accounts.js';
import { views, frame, pageTitle, esc } from '../public/views.js';
import { RANGES } from '../public/value.js';

const TYPES = { js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
export const FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700&family=Barlow:wght@400;500;600&display=swap">';
const ICON = "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='7' fill='%231b43d8'/><path d='M6 22l7-8 5 4 8-11' fill='none' stroke='%23ffd429' stroke-width='4'/></svg>";

const ABOUT = {
  check: 'Enter a price or a trade and see if it is a good deal for a football card, with the sales behind it.',
  home: 'Search any football player and see what each version of a card sells for, raw or graded.',
  card: (d) => `Market price, sales history and current listings for the ${d.card.year} ${d.card.product} ${d.card.name} ${d.card.number ? '#' + d.card.number : ''}.`,
  player: (d) => `Every tracked ${d.player.name} football card with market prices by grade.`,
};
function html(page, d) {
  const about = typeof ABOUT[page] === 'function' ? ABOUT[page](d) : ABOUT[page] ?? ABOUT.home;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(pageTitle(page, d))}</title><meta name="description" content="${esc(about)}">${d.mode === 'demo' ? '<meta name="robots" content="noindex">' : ''}<link rel="icon" href="${ICON}">${FONTS}<link rel="stylesheet" href="/style.css"></head><body>${frame(page, views[page](d), d)}<script type="application/json" id="data">${JSON.stringify({ page, data: d }).replace(/</g, '\\u003c')}</script><script type="module" src="/app.js"></script></body></html>`;
}

/** accounts comes from makeAccounts(). Without it the site works, but nobody can sign in. */
export function makeServer(db, accounts = null) {
  const q = makeQueries(db), files = new Map(), routes = accounts && accountRoutes(accounts);
  for (const f of readdirSync(ROOT + 'public')) { const body = readFileSync(ROOT + 'public/' + f); files.set('/' + f, { body, type: TYPES[f.split('.').pop()], tag: `"${createHash('sha1').update(body).digest('hex').slice(0, 16)}"` }); }
  let cache = new Map(), cacheKey = '';
  const cached = (k, f) => { const now = getMeta(db, 'refreshed') + ':' + Math.floor(Date.now() / 6e4); if (now !== cacheKey) { cache = new Map(); cacheKey = now; } if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };

  return http.createServer((req, res) => {
    const send = (code, type, body, extra = {}) => {
      const h = { 'content-type': `${type}; charset=utf-8`, 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-frame-options': 'SAMEORIGIN',
        'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'", vary: 'accept-encoding', ...extra };
      if (/\bgzip\b/.test(req.headers['accept-encoding'] || '') && body.length > 1000) { body = gzipSync(body); h['content-encoding'] = 'gzip'; }
      res.writeHead(code, h); res.end(req.method === 'HEAD' ? undefined : body);
    };
    const more = accounts ? { accounts: true } : {};
    const page = (name, d, code = 200) => (d ? send(code, 'text/html', html(name, { ...d, ...more })) : send(404, 'text/html', html('missing', { mode: getMeta(db, 'mode'), ...more })));
    try {
      const own = routes && /^\/api\/(account(?:\/[a-z]+)?|sync)$/.exec(req.url.split('?')[0]);
      if (own) return void routes(req, own[1], send).catch((e) => { console.error(e); if (!res.headersSent) send(500, 'application/json', '{"error":"Something went wrong. Please try again."}'); });
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'text/plain', 'Not allowed');
      const url = new URL(req.url, 'http://x');
      const file = files.get(url.pathname);
      if (file) return req.headers['if-none-match'] === file.tag ? (res.writeHead(304), res.end()) : send(200, file.type, file.body, { etag: file.tag, 'cache-control': 'no-cache' });
      const [, kind = '', slug, extra] = url.pathname.split('/').map(decodeURIComponent);
      const text = (url.searchParams.get('q') || '').slice(0, 100);
      if (extra) return page('missing');
      if (kind === 'api') {
        if (slug === 'search') return send(200, 'application/json', JSON.stringify(q.search(text)));
        if (slug === 'cards') return send(200, 'application/json', JSON.stringify(q.cards((url.searchParams.get('slugs') || '').split(','))));
        if (slug === 'history') { const days = +url.searchParams.get('days'); return send(200, 'application/json', JSON.stringify(q.history((url.searchParams.get('slugs') || '').split(','), RANGES.includes(days) ? days : 365))); }
        if (slug === 'recent') return send(200, 'application/json', JSON.stringify(q.recent(url.searchParams.get('slug') || '')));
        if (slug === 'match') return send(200, 'application/json', JSON.stringify(q.match(url.searchParams.getAll('t'))));
        return send(404, 'application/json', '{"error":"not found"}');
      }
      if (kind === '') return page('home', cached('home', () => q.home()));
      if (['movers', 'deals', 'sets', 'about', 'watchlist', 'collection', 'alerts'].includes(kind) && !slug) return page(kind, cached(kind, () => q[kind]()));
      if (kind === 'check' && !slug) return page('check', cached('check', () => q.check()));
      if (kind === 'account' && !slug && accounts) return page('account', q.account());
      if (kind === 'players') return page('players', q.players(slug));
      if (['player', 'set', 'card'].includes(kind) && slug) return page(kind, q[kind](slug));
      if (kind === 'search') return page('search', { mode: getMeta(db, 'mode'), q: text, ...q.search(text, 40) });
      return page('missing');
    } catch (e) {
      if (e instanceof URIError) return page('missing');
      console.error(e);
      if (!res.headersSent) send(500, 'text/plain', 'Something went wrong. Please try again.');
    }
  });
}

if (process.argv[1]?.endsWith('server.js')) {
  loadEnv();
  const live = process.argv.includes('--live');
  let db;
  if (live) db = openLive();
  else if (existsSync(ROOT + 'data/demo.db')) db = openDb(ROOT + 'data/demo.db');
  else { console.log('First run: building the sample data...'); db = (await import('../scripts/demo.js')).buildDemo(); }
  const port = Number(process.env.PORT || 3000);
  makeServer(db, makeAccounts(openAccounts())).listen(port, () => console.log(`\n  ${live ? 'LIVE site' : 'Demo site (sample prices)'} is running.\n  Open http://localhost:${port} in your browser. Press Ctrl+C to stop.\n`));
  if (live) {
    // Never overlaps itself: the next run is only booked when this one is done.
    const loop = async () => { try { await syncAll(db); } catch (e) { console.error('Sync failed:', e.message); } setTimeout(loop, Math.max(15, Number(process.env.SYNC_MINUTES || 60)) * 6e4); };
    loop();
  }
}
