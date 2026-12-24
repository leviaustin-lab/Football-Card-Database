// Price alerts: a card, a grade and the price a person is waiting for. Saved in their own browser and synced to their account, like the collection.
// An entry is {id, slug, label, grade, target, created}: target is cents, created is ms. One alert is shown per card and grade.
// Whether an alert is reached is worked out from today's prices and never saved.
import { saved } from './collection.js';

const KEY = 'alerts';
const same = (a, b) => a.slug === b.slug && a.grade === b.grade;

/** Keeps only well-formed entries. Two for the same card and grade both stay, since two devices can each add one; latest() picks between them. */
export function cleanAlerts(list) {
  const out = [], whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  for (const e of Array.isArray(list) ? list : []) {
    if (!(e && typeof e.id === 'string' && e.id && typeof e.slug === 'string' && /^[a-z0-9-]+$/.test(e.slug) && typeof e.grade === 'string' && e.grade && whole(e.target, 1, 1e11))) continue;
    const a = { id: e.id, slug: e.slug, label: String(e.label ?? e.slug).slice(0, 200), grade: e.grade.slice(0, 40), target: e.target, created: whole(e.created, 0, 1e13) ? e.created : null };
    if (!out.some((x) => x.id === a.id)) out.push(a);
  }
  return out;
}

/** The newest alert for each card and grade. */
export const latest = (list) => list.filter((e, i) => !list.some((x, j) => same(x, e) && ((x.created ?? 0) - (e.created ?? 0) || i - j) > 0));

/** Adds or changes an alert. It replaces any other alert for the same card and grade. */
export const withAlert = (list, e) => [...list.filter((x) => x.id !== e.id && !same(x, e)), e];

export const alerts = {
  get() { try { return cleanAlerts(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch { return []; } },
  /** False when the browser refuses to save. */
  set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); saved(); return true; } catch { return false; } },
  save(e) { return this.set(withAlert(this.get(), e)); },
  /** Also removes hidden duplicates, so an older one does not come back. */
  remove(id) { const all = this.get(), gone = all.find((e) => e.id === id); return this.set(gone ? all.filter((e) => !same(e, gone)) : all); },
};

/** Joins alerts to today's prices. An alert is reached by the market price or by the cheapest buy-now listing; an unknown price never reaches it. */
export function checked(list, cards) {
  const by = new Map(cards.map((c) => [c.slug, c]));
  return latest(list).map((e) => {
    const card = by.get(e.slug) ?? null, g = card?.grades.find((x) => x.grade === e.grade), offer = card?.offers?.[e.grade] ?? null, market = g?.price ?? null;
    const byMarket = market != null && market <= e.target, byOffer = offer != null && offer.ask <= e.target;
    return { ...e, card, market, confidence: g?.confidence ?? null, offer, byMarket, byOffer, reached: byMarket || byOffer };
  });
}
