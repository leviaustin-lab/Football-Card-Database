// Read-only page data. Every function returns plain JSON that public/views.js can draw.
import { nameKey, norm } from './text.js';
import { flagSales, priceLine, DAY } from '../public/pricing.js';
import { coverage } from './sources/registry.js';
import { getMeta } from './db.js';
import { recentSales } from '../public/deal.js';
import { priceHistory } from '../public/value.js';
import { EARLY } from './early-players.js';
import { findCard } from './find-card.js';

const CARD = `c.id,c.slug,c.number,c.parallel,c.insert_name "insert",c.print_run run,c.auto,c.relic,c.rookie rc,c.team,c.verified,
  p.slug player,p.name,p.pos,s.year,s.product,s.slug "set"`;
const FROM = 'FROM cards c JOIN players p ON p.id=c.player_id JOIN sets s ON s.id=c.set_id';
const PLAYER = 'slug,name,pos,college,first,last,team,draft_year,draft_round,draft_pick';

export function makeQueries(db) {
  const prep = (sql) => { let s; return () => (s ??= db.prepare(sql)); };
  const gradesQ = prep('SELECT grade,price,low,high,confidence,n30,n,last_price last,last_at lastAt,chg7,chg30,chg90 FROM prices WHERE card_id=?');
  const salesQ = prep("SELECT sold_at t,price,shipping ship,source,kind,url,status FROM sales WHERE card_id=? AND grade=? AND status<>'excluded' ORDER BY sold_at");
  // Cheapest buy-now listing in each grade, shipping included. Left out: unknown shipping, and prices so far under market that the match is doubtful.
  const offersQ = prep(`SELECT l.grade,l.price+l.shipping ask,l.source,l.url FROM listings l LEFT JOIN prices x ON x.card_id=l.card_id AND x.grade=l.grade
    WHERE l.card_id=? AND l.status='active' AND l.kind<>'auction' AND l.shipping IS NOT NULL AND (l.ends_at IS NULL OR l.ends_at>?) AND (x.price IS NULL OR ask>x.price*0.4) ORDER BY ask DESC`);
  const offers = (id) => Object.fromEntries(offersQ().all(id, Date.now()).map(({ grade, ...o }) => [grade, o]));
  const withGrades = (cards) => cards.map(({ id, ...c }) => ({ ...c, grades: gradesQ().all(id) }));
  const spark = (slug, grade, days = 90) => {
    const id = db.prepare('SELECT id FROM cards WHERE slug=?').get(slug).id, now = Date.now();
    const f = flagSales(salesQ().all(id, grade).map((s) => ({ t: s.t, v: s.price + s.ship, likely: s.status === 'likely' })));
    return priceLine(f, now - days * DAY, now, 40).map((x) => x[1]);
  };
  const rows = (where, order, limit, ...args) => db.prepare(`SELECT ${CARD},x.grade,x.price,x.confidence,x.n30,x.chg7,x.chg30,x.chg90
    ${FROM} JOIN prices x ON x.card_id=c.id WHERE ${where} ORDER BY ${order} LIMIT ${limit}`).all(...args).map(({ id, ...r }) => r);
  // Early players only count once they have a card, so their names never get in the way of newer ones. Read again after each refresh.
  let shared, at; const names = () => {
    const now = getMeta(db, 'refreshed') ?? '';
    if (now !== at) { at = now; shared = new Map(db.prepare(`SELECT key,count(*) n FROM players WHERE sport='football' AND (id NOT LIKE '${EARLY}%' OR id IN (SELECT player_id FROM cards)) GROUP BY key`).all().map((r) => [r.key, r.n])); }
    return shared;
  };
  const base = () => ({ mode: getMeta(db, 'mode'), refreshed: +(getMeta(db, 'refreshed') || 0) });

  const deals = (limit) => db.prepare(`SELECT ${CARD},l.grade,l.price+coalesce(l.shipping,0) ask,l.source,l.url,x.price,x.confidence
    ${FROM} JOIN listings l ON l.card_id=c.id JOIN prices x ON x.card_id=c.id AND x.grade=l.grade
    WHERE l.status='active' AND l.kind<>'auction' AND l.shipping IS NOT NULL AND x.confidence IN ('high','medium') AND ask<x.price*0.95 AND ask>x.price*0.4
    ORDER BY 1.0*ask/x.price LIMIT ?`).all(limit).map(({ id, ...r }) => r);

  const q = {
    home() {
      const mv = (dir) => rows('x.chg30 IS NOT NULL AND x.price>=1000 AND x.n30>=4', `x.chg30 ${dir}`, 6).map((r) => ({ ...r, spark: spark(r.slug, r.grade) }));
      const top = rows('x.price IS NOT NULL', "(s.product='Panini Prizm' AND c.parallel='Silver') DESC, x.chg30>0 DESC, x.price DESC", 1)[0];
      return {
        ...base(),
        stats: { ...db.prepare("SELECT (SELECT count(*) FROM players) players,(SELECT count(*) FROM cards) cards,(SELECT count(*) FROM sales) sales,(SELECT count(*) FROM listings WHERE status='active') listings").get() },
        featured: top ? { ...top, spark: spark(top.slug, top.grade, 365) } : null,
        up: mv('DESC'), down: mv('ASC'), deals: deals(6),
        sales: db.prepare(`SELECT ${CARD},x.grade,x.price+x.shipping price,x.sold_at t,x.source ${FROM} JOIN (SELECT * FROM sales WHERE status='confirmed' ORDER BY sold_at DESC LIMIT 8) x ON x.card_id=c.id ORDER BY x.sold_at DESC`).all().map(({ id, ...r }) => r),
        popular: db.prepare(`SELECT p.slug,p.name,p.pos,p.team,count(DISTINCT c.id) cards FROM players p JOIN cards c ON c.player_id=p.id LEFT JOIN prices x ON x.card_id=c.id GROUP BY p.id ORDER BY sum(coalesce(x.n30,0)) DESC LIMIT 12`).all(),
      };
    },
    check: () => base(),
    /** {grade: latest sales}, for the deal checker. */
    recent(slug, now = Date.now()) {
      const id = db.prepare('SELECT id FROM cards WHERE slug=?').get(slug)?.id;
      return id ? Object.fromEntries(gradesQ().all(id).map((g) => [g.grade, recentSales(salesQ().all(id, g.grade).map((s) => [s.t, s.price, s.ship, , , , s.status === 'likely']), now)])) : {};
    },
    movers: () => ({ ...base(), rows: rows('(x.chg7 IS NOT NULL OR x.chg30 IS NOT NULL OR x.chg90 IS NOT NULL) AND x.n30>=3', 'abs(coalesce(x.chg30,0)) DESC', 500) }),
    deals: () => ({ ...base(), rows: deals(200) }),
    about: () => ({ ...base(), coverage: coverage() }),
    watchlist: () => base(),
    collection: () => base(),
    account: () => base(),
    alerts: () => base(),
    players(letter = 'a') {
      letter = /^[a-z]$/.test(letter) ? letter : 'a';
      // Listed by last name; Jr, III and so on are already gone from the key.
      const all = db.prepare("SELECT slug,name,key,pos,first,last,team FROM players WHERE key LIKE '% ' || ? || '%'").all(letter)
        .map((p) => ({ ...p, s: p.key.split(' ').at(-1) })).filter((p) => p.s[0] === letter).sort((a, b) => (a.s + a.name < b.s + b.name ? -1 : 1));
      return { ...base(), letter, rows: all.map(({ slug, name, pos, first, last, team }) => ({ slug, name, pos, first, last, team })) };
    },
    player(slug) {
      const p = db.prepare(`SELECT id,${PLAYER} FROM players WHERE slug=?`).get(slug);
      if (!p) return null;
      const { id, ...player } = p;
      return { ...base(), player, cards: withGrades(db.prepare(`SELECT ${CARD} ${FROM} WHERE c.player_id=? ORDER BY s.year,s.product,c.id`).all(id)) };
    },
    sets: () => ({ ...base(), rows: db.prepare('SELECT s.slug,s.year,s.product,s.maker,count(c.id) cards FROM sets s JOIN cards c ON c.set_id=s.id GROUP BY s.id ORDER BY s.year DESC,s.product').all() }),
    set(slug) {
      const s = db.prepare('SELECT id,slug,year,product,maker FROM sets WHERE slug=?').get(slug);
      return s && { ...base(), set: { slug: s.slug, year: s.year, product: s.product, maker: s.maker }, cards: withGrades(db.prepare(`SELECT ${CARD} ${FROM} WHERE c.set_id=? ORDER BY c.number+0,c.id`).all(s.id)) };
    },
    card(slug) {
      const c = db.prepare(`SELECT ${CARD} ${FROM} WHERE c.slug=?`).get(slug);
      if (!c) return null;
      const { id, ...card } = c, grades = gradesQ().all(id), sales = {};
      for (const g of grades) sales[g.grade] = salesQ().all(id, g.grade).map((s) => [s.t, s.price, s.ship, s.source, s.kind, s.url, s.status === 'likely' ? 1 : 0]);
      return {
        ...base(), card, grades, sales, offers: offers(id),
        listings: db.prepare("SELECT grade,price,shipping ship,source,kind,url,seller,ends_at ends,last_seen seen FROM listings WHERE card_id=? AND status='active' AND (ends_at IS NULL OR ends_at>?)").all(id, Date.now()),
        siblings: withGrades(db.prepare(`SELECT ${CARD} ${FROM} WHERE c.player_id=(SELECT player_id FROM cards WHERE id=?) AND c.id<>? ORDER BY (c.set_id=(SELECT set_id FROM cards WHERE id=?)) DESC,s.year LIMIT 12`).all(id, id, id)),
      };
    },
    /** {slug: {grade: prices over time}}, for the value chart on the collection page. */
    history(slugs, days, now = Date.now()) {
      const out = {};
      for (const slug of slugs.slice(0, 50)) {
        const id = db.prepare('SELECT id FROM cards WHERE slug=?').get(slug)?.id; if (!id) continue;
        out[slug] = Object.fromEntries(gradesQ().all(id).map((g) => [g.grade, priceHistory(salesQ().all(id, g.grade).map((s) => ({ t: s.t, v: s.price + s.ship, likely: s.status === 'likely' })), days, now)]));
      }
      return out;
    },
    /** Which known card each line of text means. Read only: a person's own spreadsheet never adds cards to the site. */
    match: (texts) => texts.slice(0, 20).map((t) => findCard(t.slice(0, 200), names(), (key) => db.prepare(`SELECT ${CARD} ${FROM} WHERE p.key=? AND p.sport='football' ORDER BY s.year,s.product,c.id`).all(key).map(({ id, ...c }) => c))),
    cards: (slugs) => slugs.slice(0, 200).map((s) => db.prepare(`SELECT ${CARD} ${FROM} WHERE c.slug=?`).get(s)).filter(Boolean).map((c) => ({ ...withGrades([c])[0], offers: offers(c.id) })),
    /** Understands "mahomes", "2017 prizm mahomes silver", "josh allen 205". */
    search(text, limit = 8) {
      const words = norm(text).split(' ').filter(Boolean).slice(0, 8);
      if (!words.length) return { players: [], cards: [] };
      const full = nameKey(text);
      const like = words.map(() => "(' '||key) LIKE ?").join(' AND ');
      const players = db.prepare(`SELECT ${PLAYER},(SELECT count(*) FROM cards c WHERE c.player_id=players.id) cards FROM players WHERE ${like}
        ORDER BY key=? DESC,cards>0 DESC,(' '||key) LIKE ? DESC,cards DESC,coalesce(last,0)-coalesce(first,0) DESC,last DESC LIMIT ?`)
        .all(...words.map((w) => `% ${w}%`), full, `% ${words.at(-1)}`, limit);
      const hay = "lower(' '||s.year||' '||s.product||' '||p.key||' '||c.number||' '||c.parallel||' '||c.insert_name||CASE WHEN c.auto THEN ' auto autograph' ELSE '' END||CASE WHEN c.rookie THEN ' rc rookie' ELSE '' END)";
      const cards = db.prepare(`SELECT ${CARD} ${FROM} LEFT JOIN (SELECT card_id,sum(n30) n FROM prices GROUP BY 1) x ON x.card_id=c.id
        WHERE ${words.map(() => `${hay} LIKE ?`).join(' AND ')} ORDER BY coalesce(x.n,0) DESC LIMIT ?`).all(...words.map((w) => `% ${w}%`), limit);
      return { players, cards: withGrades(cards) };
    },
    slugs: () => ({ players: db.prepare('SELECT slug FROM players WHERE id IN (SELECT player_id FROM cards)').all().map((r) => r.slug), cards: db.prepare('SELECT slug FROM cards').all().map((r) => r.slug), sets: db.prepare('SELECT slug FROM sets').all().map((r) => r.slug) }),
  };
  return q;
}
