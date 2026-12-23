// The cards a person owns. Saved in their own browser, and copied to their account only when they are signed in.
// An entry is {id, slug, label, grade, qty, paid, bought}: paid is cents for ONE card or null when unknown, bought is ms or null.
const KEY = 'collection';
/** Tells the page that a list was saved, so it can be copied to the person's account. */
export const saved = () => { globalThis.dispatchEvent?.(new Event('saved')); };

const HALVES = ['10', '9.5', '9', '8.5', '8', '7.5', '7', '6.5', '6', '5.5', '5', '4.5', '4', '3.5', '3', '2.5', '2', '1.5', '1', 'Authentic'];
const EXTRA = { BGS: ['10 Black Label'], CGC: ['10 Pristine'] };
/** Grades spelled exactly as src/parse-title.js spells them, so an owned card finds its price. */
export const GRADES = ['PSA', 'BGS', 'SGC', 'CGC', 'TAG', 'HGA'].map((g) => [g, [...(EXTRA[g] ?? []), ...HALVES.filter((n) => g !== 'PSA' || n !== '9.5')].map((n) => `${g} ${n}`)]);

/** "$1,250.50" to 125050. Blank gives null (not known), anything unreadable gives undefined. */
export function readMoney(text) {
  const t = String(text ?? '').trim().replace(/^\$\s*/, '');
  if (!t) return null;
  if (!/^(\d+|\d{1,3}(,\d{3})+)?(\.\d{1,2})?$/.test(t)) return undefined;
  const c = Math.round(Number(t.replaceAll(',', '')) * 100);
  return c <= 1e11 ? c : undefined;
}

// Kept at midday so the date reads the same after a clock change.
export function readDate(text) { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text || ''); return m ? new Date(+m[1], m[2] - 1, +m[3], 12).getTime() : null; }
export function dateField(ms) { if (ms == null) return ''; const d = new Date(ms), p = (n, w = 2) => String(n).padStart(w, '0'); return `${p(d.getFullYear(), 4)}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }

/** Keeps only well-formed entries. Saved data and backup files both pass through here. */
export function clean(list) {
  const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi, seen = new Set();
  return (Array.isArray(list) ? list : []).filter((e) => {
    const ok = e && typeof e.id === 'string' && e.id && !seen.has(e.id) && typeof e.slug === 'string' && /^[a-z0-9-]+$/.test(e.slug) && typeof e.grade === 'string' && e.grade && whole(e.qty, 1, 9999) && (e.paid == null || whole(e.paid, 0, 1e11));
    if (ok) seen.add(e.id);
    return ok;
  }).map((e) => ({ id: e.id, slug: e.slug, label: String(e.label ?? e.slug).slice(0, 200), grade: e.grade.slice(0, 40), qty: e.qty, paid: e.paid ?? null, bought: whole(e.bought, -1e13, 1e13) ? e.bought : null }));
}

export const owned = {
  get() { try { return clean(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch { return []; } },
  /** False when the browser refuses to save. */
  set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); saved(); return true; } catch { return false; } },
  save(e) { const all = this.get(), i = all.findIndex((x) => x.id === e.id); if (i < 0) all.push(e); else all[i] = e; return this.set(all); },
  remove(id) { return this.set(this.get().filter((e) => e.id !== id)); },
};

/** Joins entries to today's prices. A grade with no market price stays null and is never estimated from another grade. */
export function valued(entries, cards) {
  const by = new Map(cards.map((c) => [c.slug, c]));
  return entries.map((e) => {
    const card = by.get(e.slug) ?? null, g = card?.grades.find((x) => x.grade === e.grade);
    const value = g?.price != null ? g.price * e.qty : null, cost = e.paid != null ? e.paid * e.qty : null;
    return { ...e, card, confidence: g?.confidence ?? null, value, cost, gain: value != null && cost != null ? value - cost : null };
  });
}

/** Gain only compares cards where both sides are known, so a missing price never looks like a loss. */
export function totals(rows) {
  const sum = (a, k) => a.reduce((n, r) => n + r[k], 0), count = (a) => sum(a, 'qty');
  const priced = rows.filter((r) => r.value != null), paid = rows.filter((r) => r.cost != null), both = rows.filter((r) => r.gain != null);
  const base = sum(both, 'cost');
  return { qty: count(rows), value: priced.length ? sum(priced, 'value') : null, cost: paid.length ? sum(paid, 'cost') : null,
    gain: both.length ? sum(both, 'gain') : null, pct: base ? sum(both, 'gain') / base : null, noValue: count(rows) - count(priced), noCost: count(rows) - count(paid) };
}

export const toBackup = (entries) => JSON.stringify({ waxline: 'collection', version: 1, cards: entries }, null, 1);
/** Adds the cards in a backup that are not already here. Null when the file is not one of ours. */
export function fromBackup(text, now) {
  let d; try { d = JSON.parse(text); } catch { return null; }
  if (d?.waxline !== 'collection' || !Array.isArray(d.cards)) return null;
  const have = new Set(now.map((e) => e.id)), add = clean(d.cards).filter((e) => !have.has(e.id));
  return { all: [...now, ...add], added: add.length };
}
