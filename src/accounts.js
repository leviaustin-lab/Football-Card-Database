// Accounts and each person's own lists. Kept in a separate file from the prices, so rebuilding the demo or the catalog never touches them.
// The website signs in with a cookie. A phone app sends {"app": true} when signing in and then "Authorization: Bearer <token>".
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { ROOT, tx } from './db.js';
import { BATCH, LISTS, MAX_ENTRIES, MAX_ENTRY, cleanOne } from '../public/lists.js';

const SCHEMA = `
-- uid is the name a browser knows the account by. A deleted account's uid never comes back.
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY, uid TEXT UNIQUE NOT NULL, email TEXT UNIQUE NOT NULL, password TEXT NOT NULL, recovery TEXT NOT NULL,
  rev INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
-- Only a fingerprint of each sign-in token is kept, so a copy of this file cannot be used to sign in.
CREATE TABLE IF NOT EXISTS sessions(
  token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, seen INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
-- One row per entry of a person's list. data is JSON, or null once removed, so other devices learn it is gone.
CREATE TABLE IF NOT EXISTS entries(
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, id TEXT NOT NULL,
  data TEXT, rev INTEGER NOT NULL, PRIMARY KEY(user_id, kind, id)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS entries_rev ON entries(user_id, rev);
`;
const DAY = 864e5, KEEP = 180 * DAY, MINUTE = 6e4;
const sha = (s) => createHash('sha256').update(s).digest('hex');

export class Refused extends Error { constructor(status, message) { super(message); this.status = status; } }

// Slow on purpose, so a stolen file is hard to guess from. Few at a time, so sign-ins cannot use up the server.
const COST = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
let busy = 0; const queue = [];
async function hash(password, salt) {
  if (queue.length > 30) throw new Refused(503, 'The site is busy. Please try again in a minute.');
  if (busy >= 2) await new Promise((go) => queue.push(go)); else busy++;
  try { return await new Promise((ok, bad) => scrypt(password.normalize('NFKC'), salt, 32, COST, (e, k) => (e ? bad(e) : ok(k)))); }
  finally { const next = queue.shift(); if (next) next(); else busy--; }
}
async function seal(password) { const salt = randomBytes(16); return `${salt.toString('hex')}:${(await hash(password, salt)).toString('hex')}`; }
async function matches(password, sealed) { const [salt, key] = sealed.split(':'); return timingSafeEqual(await hash(password, Buffer.from(salt, 'hex')), Buffer.from(key, 'hex')); }
const NOBODY = `${'0'.repeat(32)}:${'0'.repeat(64)}`;

// No 0, 1, I, L, O or U, which are easy to misread. 20 letters is about 98 bits.
const LETTERS = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
const newCode = () => Array.from({ length: 4 }, () => Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join('')).join('-');
const plain = (code) => String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

const readEmail = (v) => { const e = typeof v === 'string' ? v.trim().toLowerCase() : ''; if (e.length > 200 || !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(e)) throw new Refused(400, 'Enter your email address, such as name@example.com.'); return e; };
function readPassword(v, email) {
  if (typeof v !== 'string' || v.length < 10) throw new Refused(400, 'Use a password of at least 10 characters. A few words together works well.');
  if (v.length > 200) throw new Refused(400, 'Keep the password under 200 characters.');
  if (new Set(v).size < 5 || v.toLowerCase().includes(email) || /^(1234567890|password|qwertyuiop)/i.test(v)) throw new Refused(400, 'That password is too easy to guess. A few words together works well.');
  return v;
}

export function openAccounts(path = process.env.ACCOUNTS_DB || ROOT + 'data/accounts.db') {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA secure_delete=ON;');
  db.exec(SCHEMA);
  return db;
}

export function makeAccounts(db, { now = Date.now } = {}) {
  const one = (sql, ...a) => db.prepare(sql).get(...a), run = (sql, ...a) => db.prepare(sql).run(...a);

  // Tries per name in the last 15 minutes. Forgotten on restart, which is fine.
  const tries = new Map();
  function limit(name, most) {
    const t = now(); if (tries.size > 20000) for (const [k, v] of tries) if (v.until < t) tries.delete(k);
    const x = tries.get(name), y = x && x.until > t ? x : { n: 0, until: t + 15 * MINUTE };
    if (++y.n > most) throw new Refused(429, 'Too many tries. Please wait 15 minutes and try again.');
    tries.set(name, y);
  }
  function start(user) {
    run('DELETE FROM sessions WHERE seen<?', now() - KEEP);
    const token = randomBytes(32).toString('base64url'); run('INSERT INTO sessions VALUES(?,?,?)', sha(token), user, now()); return token;
  }
  async function check(user, password) { if (!(await matches(typeof password === 'string' ? password.slice(0, 200) : '', user?.password ?? NOBODY)) || !user) throw new Refused(403, 'That email and password do not match.'); }
  const byId = (id) => one('SELECT * FROM users WHERE id=?', id);

  const api = {
    async signUp({ email, password }, ip = '') {
      email = readEmail(email); readPassword(password, email); limit('up ' + ip, 10);
      const uid = randomBytes(9).toString('base64url'), taken = () => { if (one('SELECT 1 FROM users WHERE email=?', email)) throw new Refused(409, 'There is already an account with that email. Sign in instead.'); };
      taken(); const sealed = await seal(password), code = newCode(); taken();
      const id = Number(run('INSERT INTO users(uid,email,password,recovery,created) VALUES(?,?,?,?,?)', uid, email, sealed, sha(plain(code)), now()).lastInsertRowid);
      return { uid, email, code, token: start(id) };
    },
    async signIn({ email, password }, ip = '') {
      email = readEmail(email); limit('ip ' + ip, 40); limit(`in ${ip} ${email}`, 8); limit('in ' + email, 60);
      const user = one('SELECT * FROM users WHERE email=?', email); await check(user, password);
      if (!byId(user.id)) throw new Refused(403, 'That email and password do not match.');
      tries.delete(`in ${ip} ${email}`);
      return { uid: user.uid, email, token: start(user.id) };
    },
    /** A forgotten password. The code works once; a new one comes back, and every device is signed out. */
    async recover({ email, code, password }, ip = '') {
      email = readEmail(email); limit('ip ' + ip, 40); limit(`re ${ip} ${email}`, 8);
      const user = one('SELECT * FROM users WHERE email=? AND recovery=?', email, sha(plain(code)));
      if (!user) throw new Refused(403, 'That email and recovery code do not match.');
      const sealed = await seal(readPassword(password, email)), next = newCode();
      if (!run('UPDATE users SET password=?,recovery=? WHERE id=? AND recovery=?', sealed, sha(plain(next)), user.id, user.recovery).changes) throw new Refused(403, 'That recovery code was already used.');
      run('DELETE FROM sessions WHERE user_id=?', user.id);
      return { uid: user.uid, email, code: next, token: start(user.id) };
    },
    /** The signed-in person for a token, or null. */
    who(token) {
      if (!token) return null;
      const s = one('SELECT s.token,s.seen,u.id,u.uid,u.email FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?', sha(token)), t = now();
      if (!s || s.seen < t - KEEP) return null;
      const renew = s.seen < t - DAY; if (renew) run('UPDATE sessions SET seen=? WHERE token=?', t, s.token);
      return { id: s.id, uid: s.uid, email: s.email, renew };
    },
    /** Forgets the counted tries. */
    reset: () => tries.clear(),
    signOut(token) { if (token) run('DELETE FROM sessions WHERE token=?', sha(token)); return {}; },
    /** Changes the password and signs out every other device. */
    async changePassword(me, token, { password, next }) {
      limit('pw ' + me.id, 8); const user = byId(me.id); await check(user, password);
      const sealed = await seal(readPassword(next, me.email));
      run('UPDATE users SET password=? WHERE id=?', sealed, me.id); run('DELETE FROM sessions WHERE user_id=? AND token<>?', me.id, sha(token)); return {};
    },
    async newRecovery(me, { password }) { limit('pw ' + me.id, 8); await check(byId(me.id), password); const code = newCode(); run('UPDATE users SET recovery=? WHERE id=?', sha(plain(code)), me.id); return { code }; },
    async remove(me, { password }) { limit('pw ' + me.id, 8); await check(byId(me.id), password); run('DELETE FROM users WHERE id=?', me.id); return {}; },

    /** Saves what one device changed and answers with everything it has not seen. rev counts the changes to an account. */
    sync(me, { uid, rev, changes }) {
      if (uid !== me.uid) throw new Refused(401, 'Sign in again to continue.');
      if (!Number.isSafeInteger(rev) || rev < 0 || !Array.isArray(changes) || changes.length > BATCH) throw new Refused(400, 'That request could not be read.');
      const ready = changes.map((c) => {
        if (!c || !Object.hasOwn(LISTS, c.kind) || typeof c.id !== 'string' || !c.id || c.id.length > 300) throw new Refused(400, 'An entry could not be read. Reload the page and try again.');
        const data = c.data == null ? null : cleanOne(c.kind, c.data);
        if (c.data != null && (data == null || LISTS[c.kind].id(data) !== c.id)) throw new Refused(400, 'An entry could not be read. Reload the page and try again.');
        const text = data == null ? null : JSON.stringify(data); if (text && text.length > MAX_ENTRY) throw new Refused(400, 'An entry is too long to save.');
        return { kind: c.kind, id: c.id, text, fresh: c.fresh === true };
      });
      return tx(db, () => {
        const at = one('SELECT rev FROM users WHERE id=?', me.id)?.rev; if (at == null) throw new Refused(401, 'Sign in again to continue.');
        if (rev > at) return { reset: true }; // the account was restored from an older backup
        const get = db.prepare('SELECT data,rev FROM entries WHERE user_id=? AND kind=? AND id=?'), put = db.prepare('INSERT INTO entries VALUES(?,?,?,?,?) ON CONFLICT DO UPDATE SET data=excluded.data,rev=excluded.rev');
        const next = at + 1; let wrote = false;
        for (const c of ready) {
          const old = get.get(me.id, c.kind, c.id);
          if ((old?.data ?? null) === c.text) continue;
          if (c.text == null && old.rev > rev) continue; // edited on another device since: an edit beats a removal
          if (c.fresh && old?.data != null) continue; // the account's copy is newer than one from an old backup
          put.run(me.id, c.kind, c.id, c.text, next); wrote = true;
        }
        if (wrote) {
          run('UPDATE users SET rev=? WHERE id=?', next, me.id);
          const n = one('SELECT count(data) live,count(*) n FROM entries WHERE user_id=?', me.id);
          if (ready.some((c) => c.text) && (n.live > MAX_ENTRIES || n.n > MAX_ENTRIES * 5)) throw new Refused(413, `An account can hold ${MAX_ENTRIES.toLocaleString('en-US')} entries, and this one is full.`);
        }
        const out = new Map(ready.map((c) => [c.kind + ' ' + c.id, { kind: c.kind, id: c.id, data: JSON.parse(get.get(me.id, c.kind, c.id)?.data ?? 'null') }]));
        for (const e of db.prepare('SELECT kind,id,data FROM entries WHERE user_id=? AND rev>?').all(me.id, rev)) out.set(e.kind + ' ' + e.id, { kind: e.kind, id: e.id, data: JSON.parse(e.data ?? 'null') });
        return { rev: wrote ? next : at, changes: [...out.values()] };
      });
    },
    /** Every person's entries of one kind, for jobs that run on the server. Emails are not confirmed, so do not write to them. */
    all: (kind) => db.prepare('SELECT u.id user,u.email,e.data FROM entries e JOIN users u ON u.id=e.user_id WHERE e.kind=? AND e.data IS NOT NULL').all(kind).map((r) => ({ ...r, data: JSON.parse(r.data) })),
  };
  return api;
}

const COOKIE = 'waxline_session', MAX_BODY = 1e6;
function body(req) {
  return new Promise((ok, bad) => {
    const parts = []; let n = 0;
    req.on('data', (d) => { n += d.length; if (n <= MAX_BODY) parts.push(d); else if (n > MAX_BODY * 4) req.destroy(); });
    req.on('end', () => {
      if (n > MAX_BODY) return bad(new Refused(413, 'That is too much at once.'));
      try { const v = JSON.parse(Buffer.concat(parts).toString('utf8')); if (!v || typeof v !== 'object' || Array.isArray(v)) throw 0; ok(v); } catch { bad(new Refused(400, 'That request could not be read.')); }
    });
    req.on('error', bad); req.on('close', () => { if (!req.complete) bad(new Refused(400, 'The connection closed.')); });
  });
}

/** Answers /api/account... and /api/sync. */
export function accountRoutes(accounts) {
  return async (req, path, reply) => {
    const send = (code, d, cookie) => reply(code, 'application/json', JSON.stringify(d), { 'cache-control': 'no-store', ...(cookie ? { 'set-cookie': cookie } : {}) });
    const secure = req.headers['x-forwarded-proto']?.split(',')[0].trim() === 'https' || !!req.socket.encrypted;
    const cookie = (v, age) => `${COOKIE}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? '; Secure' : ''}`;
    // PROXIES is how many of the host's own servers stand in front of this one. Anything before them could be faked.
    const ip = (process.env.PROXIES > 0 && req.headers['x-forwarded-for']?.split(',').at(-process.env.PROXIES)?.trim()) || req.socket.remoteAddress || '';
    const bearer = /^Bearer ([\w-]{20,100})$/.exec(req.headers.authorization ?? '')?.[1];
    const token = bearer ?? new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]{20,100})`).exec(req.headers.cookie ?? '')?.[1];
    const signedIn = ({ token: t, ...d }, app) => (app === true ? send(200, { ...d, token: t }) : send(200, d, cookie(t, KEEP / 1000)));
    try {
      const me = accounts.who(token);
      if (path === 'account' && req.method === 'GET') return send(200, { uid: me?.uid ?? null, email: me?.email ?? null });
      if (req.method !== 'POST') return send(405, { error: 'Not allowed' });
      // Another website cannot send JSON here on a visitor's behalf; the browser asks us first and we never agree.
      if (!/^application\/json\b/.test(req.headers['content-type'] ?? '') || req.headers['sec-fetch-site'] === 'cross-site') return send(403, { error: 'Not allowed' });
      const b = await body(req);
      if (path === 'account/signup') return signedIn(await accounts.signUp(b, ip), b.app);
      if (path === 'account/signin') return signedIn(await accounts.signIn(b, ip), b.app);
      if (path === 'account/recover') return signedIn(await accounts.recover(b, ip), b.app);
      if (path === 'account/signout') return send(200, accounts.signOut(token), cookie('', 0));
      if (!me) throw new Refused(401, 'Sign in to continue.');
      if (path === 'sync') return send(200, accounts.sync(me, b), me.renew && !bearer ? cookie(token, KEEP / 1000) : null);
      if (path === 'account/password') return send(200, await accounts.changePassword(me, token, b));
      if (path === 'account/recovery') return send(200, await accounts.newRecovery(me, b));
      if (path === 'account/delete') return send(200, await accounts.remove(me, b), cookie('', 0));
      return send(404, { error: 'Not found' });
    } catch (e) {
      if (!(e instanceof Refused)) console.error(e);
      return send(e instanceof Refused ? e.status : 500, { error: e instanceof Refused ? e.message : 'Something went wrong. Please try again.' });
    }
  };
}
