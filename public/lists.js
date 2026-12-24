// The lists that belong to a person. Each is saved in the browser and, when they are signed in, copied to their account.
// To sync another list, add a line to LISTS. Runs in the browser and on the server.
import { clean } from './collection.js';
import { cleanAlerts } from './alerts.js';

const slugs = (list) => [...new Set((Array.isArray(list) ? list : []).filter((s) => typeof s === 'string' && s.length <= 300 && /^[a-z0-9-]+$/.test(s)))];
/** name (also the localStorage key) to {clean: keeps well-formed entries, id: what tells two entries apart}. */
export const LISTS = {
  collection: { clean, id: (e) => e.id },
  alerts: { clean: cleanAlerts, id: (e) => e.id },
  watch: { clean: slugs, id: (s) => s },
};
export const MAX_ENTRY = 4000, MAX_ENTRIES = 10000, BATCH = 200;

/** The one well-formed entry in x, or null. */
export const cleanOne = (kind, x) => LISTS[kind].clean([x])[0] ?? null;

/** A short fingerprint, so the browser can tell what changed without keeping a second copy of everything. */
export function print(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
const prints = (kind, list) => new Map(LISTS[kind].clean(list).map((e) => [LISTS[kind].id(e), [e, print(JSON.stringify(e))]]));

/** What changed in a list since the last sync. seen is {id: fingerprint}. fresh means this browser never knew the account had it. */
export function changesIn(kind, list, seen) {
  const now = prints(kind, list), out = [];
  for (const [id, [data, p]] of now) if (id !== '__proto__' && seen[id] !== p) out.push({ kind, id, data, ...(id in seen ? {} : { fresh: true }) });
  for (const id of Object.keys(seen)) if (!now.has(id)) out.push({ kind, id, data: null });
  return out;
}

/** Puts entries from the account into a list. sent is what we just sent up. An entry changed here after that is left alone and goes up next time. */
export function applyTo(kind, list, seen, incoming, sent = []) {
  const known = new Map(Object.entries(seen));
  for (const c of sent) if (c.kind === kind) known.set(c.id, c.data == null ? undefined : print(JSON.stringify(c.data)));
  const now = prints(kind, list), next = { ...seen }, out = new Map([...now].map(([id, [e]]) => [id, e]));
  for (const { id, data } of incoming) {
    const e = data == null ? null : cleanOne(kind, data);
    if (data != null && !e) continue;
    const untouched = now.get(id)?.[1] === known.get(id);
    if (e) next[id] = print(JSON.stringify(e)); else delete next[id];
    if (untouched) { if (e) out.set(id, e); else out.delete(id); }
  }
  return { list: [...out.values()], seen: next };
}
