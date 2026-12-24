// Keeps the lists in this browser and in the person's account the same. The browser copy is always complete, so the site works offline.
import { LISTS, BATCH, changesIn, applyTo } from './lists.js';

const KEY = 'account';
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
/** {uid, email, rev, seen: {list: {id: fingerprint}}} while signed in, otherwise null. */
export const account = () => { const a = read(KEY); return a?.uid ? a : null; };
const save = (a) => localStorage.setItem(KEY, JSON.stringify(a));

export async function call(path, body) {
  let r; try { r = await fetch('/api/' + path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw new Error('Could not reach the site. Check your connection and try again.'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || 'Something went wrong. Please try again.'), { status: r.status });
  return d;
}

/** Everything here not yet in the account. A list that is missing or unreadable is never taken to mean "delete it all". */
function pending(a) {
  const out = [];
  for (const kind of Object.keys(LISTS)) {
    const list = read(kind);
    if (Array.isArray(list)) out.push(...changesIn(kind, list, a.seen[kind] ?? {}));
    else if (Object.keys(a.seen[kind] ?? {}).length) return null;
  }
  return out;
}

async function round() {
  let moved = false;
  for (let turn = 0; turn < 200; turn++) {
    let a = account(); if (!a) return moved;
    let all = pending(a);
    if (!all) { a = { ...a, rev: 0, seen: {} }; save(a); all = pending(a); }
    const send = all.slice(0, BATCH), r = await call('sync', { uid: a.uid, rev: a.rev, changes: send });
    const now = account(); if (now?.uid !== a.uid) return moved; // signed out while waiting
    if (r.reset) { save({ ...a, rev: 0, seen: {} }); continue; }
    const seen = { ...a.seen };
    for (const kind of Object.keys(LISTS)) {
      const came = r.changes.filter((c) => c.kind === kind); if (!came.length) continue;
      const next = applyTo(kind, read(kind) ?? [], seen[kind] ?? {}, came, send);
      seen[kind] = next.seen;
      const text = JSON.stringify(next.list); if (text !== localStorage.getItem(kind)) { localStorage.setItem(kind, text); moved = true; }
    }
    save({ ...a, rev: r.rev, seen });
    if (all.length <= send.length && !pending(account())?.length) return moved;
  }
  return moved;
}

let state = 'idle', problem = '', running = null, again = false;
const tell = (s, detail = {}) => { state = s; dispatchEvent(new CustomEvent('synced', { detail: { state: s, ...detail } })); };
/** Why the account refused the last sync, when trying again will not help. */
export const syncProblem = () => (state === 'failed' ? problem : '');
export const syncState = () => state;
/** Syncs now. Tabs take turns, so two of them never overwrite each other. */
export function sync() {
  if (!account()) return Promise.resolve();
  if (running) { again = true; return running; }
  tell('busy');
  const go = () => (navigator.locks ? navigator.locks.request('waxline-sync', round) : round());
  running = go().then((moved) => tell('done', { moved }), (e) => {
    if (e.status === 401) { const a = account(); if (a) save({ ...a, out: true }); }
    problem = [400, 413].includes(e.status) ? e.message : '';
    tell('failed', { message: e.status === 401 ? 'You were signed out. Sign in again to keep your account up to date.' : e.message });
  }).finally(() => { running = null; if (again) { again = false; return sync(); } });
  return running;
}

/** After signing in or up. Cards already in this browser join the account, unless they belong to somebody else's. */
export function begin({ uid, email }) {
  const old = account();
  if (old && old.email !== email) wipe();
  if (old?.uid === uid) { const { out, ...a } = old; save(a); } else save({ uid, email, rev: 0, seen: {} });
  return sync();
}
/** True when something here has not reached the account yet. */
export const unsaved = () => { const a = account(); return !!a && (pending(a)?.length ?? 0) > 0; };
/** Takes the account and its lists out of this browser. */
export function wipe() { for (const k of [KEY, ...Object.keys(LISTS)]) localStorage.removeItem(k); }
