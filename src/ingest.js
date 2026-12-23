// The single door into the database for every marketplace, shop and file.
import { parseTitle } from './parse-title.js';
import { addCard, getSet } from './db.js';

export function makeIngest(db) {
  const index = new Map();
  for (const p of db.prepare("SELECT id,key,first,last,pos,team FROM players WHERE sport='football'").all())
    (index.get(p.key) ?? index.set(p.key, []).get(p.key)).push(p);

  // Names sellers use for legends whose cards are listed under another first name.
  for (const [said, real] of [['john unitas', 'johnny unitas'], ['jimmy brown', 'jim brown'], ['brett farve', 'brett favre']])
    if (!index.has(said) && index.has(real)) index.set(said, index.get(real));

  const q = {
    cards: db.prepare('SELECT * FROM cards WHERE player_id=? AND set_id=? AND insert_name=? AND auto=? AND relic=?'),
    all: db.prepare('SELECT * FROM cards WHERE player_id=? AND set_id=?'),
    run: db.prepare('UPDATE cards SET print_run=? WHERE id=?'),
    review: db.prepare('INSERT INTO review(what,source,external_id,title,reason,payload,created) VALUES(?,?,?,?,?,?,?) ON CONFLICT DO NOTHING'),
    sale: db.prepare('INSERT INTO sales(card_id,grade,price,shipping,sold_at,source,kind,url,title,dedupe,status) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(dedupe) DO NOTHING'),
    upgrade: db.prepare("UPDATE sales SET status='confirmed',price=?,shipping=?,sold_at=? WHERE dedupe=? AND status='likely'"),
    seen: db.prepare('SELECT * FROM listings WHERE source=? AND external_id=?'),
    touch: db.prepare("UPDATE listings SET price=?,shipping=?,ends_at=?,last_seen=?,status='active' WHERE id=?"),
    listing: db.prepare(`INSERT INTO listings(card_id,grade,price,shipping,source,external_id,kind,url,title,seller,ends_at,first_seen,last_seen)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`),
  };

  function pickPlayer(p) {
    let c = index.get(p.player) || [];
    // College products can come out the year before the first NFL season.
    c = c.filter((x) => !x.first || p.year >= x.first - 1);
    if (p.rookie && c.length > 1) { const r = c.filter((x) => Math.abs(x.first - p.year) <= 1); if (r.length) c = r; }
    if (c.length > 1) { const a = c.filter((x) => p.year <= (x.last || 9999) + 1); if (a.length) c = a; }
    return c.length === 1 ? c[0] : null;
  }

  /** Returns {cardId, grade} or {reason}. Never guesses. */
  function match(title) {
    const p = parseTitle(title, index);
    if (p.reject) return { reason: p.reject, drop: true };
    if (!p.player) return { reason: 'no known player in the title' };
    if (!p.year || !p.product) return { reason: 'year or set missing' };
    const set = getSet(db, p.year, p.product);
    // Two players, one name: the card number settles it when it is a card we have checked.
    const player = pickPlayer(p) ?? (p.number ? index.get(p.player).filter((x) => q.all.all(x.id, set.id).some((c) => c.verified && c.number.toUpperCase() === p.number)) : []).find((x, i, a) => a.length === 1);
    if (!player) return { reason: 'several players share this name' };
    let options = q.cards.all(player.id, set.id, p.insert, +p.auto, +p.relic);
    // "Prizm 331 Trevor Lawrence": a bare number that is exactly his card number in this set.
    if (!p.number && p.unknown.length === 1 && options.some((c) => c.verified && c.number.toUpperCase() === p.unknown[0].toUpperCase())) p.number = p.unknown.pop().toUpperCase();
    if (p.unknown.length) return { reason: `words not understood: ${p.unknown.join(' ')}` };
    // Some cards are only ever signed (rookie tickets); a title that leaves "auto" out still means that card.
    if (!options.length && !p.insert) {
      const all = q.all.all(player.id, set.id);
      if (all.some((c) => c.verified) && all.filter((c) => c.verified).every((c) => c.auto) && p.number && all.some((c) => c.number.toUpperCase() === p.number)) options = all.filter((c) => c.verified);
    }
    const sameNumber = p.number ? options.filter((c) => c.number.toUpperCase() === p.number) : options;
    if (p.number && options.length && !sameNumber.length) return { reason: `card number ${p.number} does not match the known card` };
    let hit = sameNumber.filter((c) => c.parallel.toLowerCase() === p.parallel.toLowerCase());
    if (hit.length > 1) return { reason: 'more than one card fits; no card number in title' };
    if (hit.length === 1) {
      const c = hit[0];
      // A "/25" on something we think is unnumbered (or numbered differently) is some other parallel.
      // A card first added from a title without the number learns it from the next one.
      if (p.printRun && c.print_run == null && !c.verified && c.parallel !== 'Base') q.run.run(p.printRun, c.id);
      else if (p.printRun && p.printRun !== c.print_run) return { reason: `print run /${p.printRun} does not match` };
      return { cardId: c.id, grade: p.grade };
    }
    const number = p.number || (new Set(options.map((c) => c.number)).size === 1 ? options[0].number : '');
    if (!number) return { reason: 'new card with no card number in title' };
    if (p.printRun && p.parallel === 'Base') return { reason: `numbered /${p.printRun} but the parallel is not named` };
    const cardId = addCard(db, { player_id: player.id, set_id: set.id, number, parallel: p.parallel, insert_name: p.insert, print_run: p.printRun,
      auto: p.auto, relic: p.relic, rookie: p.rookie && Math.abs((player.first || 0) - p.year) <= 1, team: player.team, verified: 0 });
    return { cardId, grade: p.grade, created: true };
  }

  const cents = (v) => { const n = Math.round(Number(String(v).replace(/[$,\s]/g, '')) * 100); return Number.isFinite(n) ? n : NaN; };
  const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : null);
  /** The same eBay item reported by two feeds must count once. */
  const dedupeKey = (x) => {
    const e = /ebay\.[a-z.]+\/itm\/(?:[^/?]+\/)?(\d{9,})/.exec(x.url || '')?.[1] ?? (x.source === 'ebay' ? /\d{9,}/.exec(x.externalId || '')?.[0] : null);
    return e ? `ebay:${e}` : `${x.source}:${x.externalId}`;
  };
  function problem(x) {
    if (!x.externalId) return 'no listing id';
    if (x.currency && x.currency !== 'USD') return `price is in ${x.currency}`;
    if (!(cents(x.price) > 0)) return 'no usable price';
    return null;
  }
  const review = (what, x, reason) => { q.review.run(what, x.source, x.externalId || x.title || '?', x.title ?? null, reason, JSON.stringify(x), Date.now()); return { status: 'review', reason }; };

  /** x: {source, externalId, title, price, shipping, currency, url, seller, kind, endsAt, seenAt, cardId?, grade?} */
  function listing(x) {
    const bad = problem(x);
    if (bad) return review('listing', x, bad);
    const now = x.seenAt ?? Date.now();
    const ship = x.shipping == null || x.shipping === '' ? null : cents(x.shipping);
    const old = q.seen.get(x.source, x.externalId);
    if (old) { q.touch.run(cents(x.price), ship, x.endsAt ?? null, now, old.id); return { status: 'updated', cardId: old.card_id }; }
    const m = x.cardId ? { cardId: x.cardId, grade: x.grade || 'Raw' } : match(x.title);
    if (m.drop) return { status: 'skipped', reason: m.reason };
    if (!m.cardId) return review('listing', x, m.reason);
    q.listing.run(m.cardId, m.grade, cents(x.price), ship, x.source, x.externalId, x.kind ?? 'fixed', safeUrl(x.url), x.title ?? null, x.seller ?? null, x.endsAt ?? null, now, now);
    return { status: 'added', cardId: m.cardId, created: m.created };
  }

  /** x: {source, externalId, title, price, shipping, currency, soldAt, url, kind, status: 'confirmed'|'likely', cardId?, grade?, statedGrade?} */
  function sale(x) {
    const bad = problem(x) ?? (Number.isFinite(x.soldAt) && x.soldAt <= Date.now() + 864e5 ? null : 'no usable sale date')
      ?? (x.kind === 'offer' && !x.finalPrice ? 'best offer accepted, real price unknown' : null);
    if (bad) return review('sale', x, bad);
    const m = x.cardId ? { cardId: x.cardId, grade: x.grade || 'Raw' } : match(x.title);
    if (m.drop) return { status: 'skipped', reason: m.reason };
    if (!m.cardId) return review('sale', x, m.reason);
    // Some feeds know the grade even when the title leaves it out. If the two disagree, a person decides.
    if (x.statedGrade && !x.cardId && !(x.statedGrade === 'unknown' ? m.grade !== 'Raw' : `${m.grade} `.startsWith(x.statedGrade + ' '))) {
      if (m.grade !== 'Raw' || x.statedGrade === 'unknown') return review('sale', x, `title reads as ${m.grade}, the feed says ${x.statedGrade}`);
      m.grade = x.statedGrade;
    }
    const price = cents(x.price), ship = x.shipping ? cents(x.shipping) || 0 : 0, status = x.status ?? 'confirmed', key = dedupeKey(x);
    const r = q.sale.run(m.cardId, m.grade, price, ship, x.soldAt, x.source, x.kind ?? 'fixed', safeUrl(x.url), x.title ?? null, key, status);
    if (r.changes) return { status: 'added', cardId: m.cardId };
    if (status === 'confirmed' && q.upgrade.run(price, ship, x.soldAt, key).changes) return { status: 'updated', cardId: m.cardId };
    return { status: 'duplicate', cardId: m.cardId };
  }
  return { listing, sale, match, dedupeKey };
}
