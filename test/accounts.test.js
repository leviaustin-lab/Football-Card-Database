import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, seedCatalog, setMeta } from '../src/db.js';
import { makeServer } from '../src/server.js';
import { makeAccounts, openAccounts } from '../src/accounts.js';
import { LISTS, changesIn, applyTo } from '../public/lists.js';

const db = openDb(':memory:'); seedCatalog(db); setMeta(db, 'mode', 'live');
const file = openAccounts(':memory:'); let clock = Date.now();
const accounts = makeAccounts(file, { now: () => clock }), server = makeServer(db, accounts).listen(0); after(() => server.close());
const base = () => `http://localhost:${server.address().port}`;
const PASS = 'four quiet blue foxes', card = (id, x) => ({ id, slug: 'x-1', label: 'Card', grade: 'PSA 10', qty: 1, paid: 1000, bought: null, ...x });

/** A pretend browser: its own cookie and saved lists, talking to the real server with the real merge code. */
function device() {
  const d = { cookie: '', lists: { collection: [], watch: [], alerts: [] }, uid: '', rev: 0, seen: {} };
  d.post = async (path, body, headers = {}) => {
    const r = await fetch(base() + '/api/' + path, { method: 'POST', headers: { 'content-type': 'application/json', cookie: d.cookie, ...headers }, body: JSON.stringify(body) });
    const c = r.headers.get('set-cookie'); if (c) d.cookie = c.split(';')[0];
    return { status: r.status, setCookie: c, ...(await r.json()) };
  };
  d.in = async (path, body) => { const r = await d.post('account/' + path, body); if (r.uid) d.uid = r.uid; return r; };
  d.sync = async () => {
    const changes = Object.keys(LISTS).flatMap((k) => changesIn(k, d.lists[k], d.seen[k] ?? {}));
    const r = await d.post('sync', { uid: d.uid, rev: d.rev, changes }); if (r.reset) { d.rev = 0; d.seen = {}; return d.sync(); }
    if (r.status !== 200) return r;
    for (const k of Object.keys(LISTS)) { const n = applyTo(k, d.lists[k], d.seen[k] ?? {}, r.changes.filter((c) => c.kind === k), changes); d.lists[k] = n.list; d.seen[k] = n.seen; }
    d.rev = r.rev; return r;
  };
  return d;
}
let n = 0;
async function pair() { const email = `p${++n}@example.com`, a = device(), b = device(); accounts.reset(); const s = await a.in('signup', { email, password: PASS }); await b.in('signin', { email, password: PASS }); return { a, b, email, code: s.code }; }

test('a collection follows its owner to a second device, and edits and removals go both ways', async () => {
  const { a, b } = await pair();
  a.lists = { collection: [card('1'), card('2')], watch: ['x-1'] }; b.lists.collection = [card('3')];
  await a.sync(); await b.sync(); await a.sync();
  assert.deepEqual(a.lists.collection.map((e) => e.id).sort(), ['1', '2', '3']); assert.deepEqual(b.lists.collection.map((e) => e.id).sort(), ['1', '2', '3']); assert.deepEqual(b.lists.watch, ['x-1']);
  b.lists.collection = b.lists.collection.filter((e) => e.id !== '1').map((e) => (e.id === '2' ? { ...e, qty: 5 } : e)); b.lists.watch = [];
  await b.sync(); await a.sync();
  assert.deepEqual(a.lists.collection.map((e) => [e.id, e.qty]).sort(), [['2', 5], ['3', 1]]); assert.deepEqual(a.lists.watch, []);
  const rev = a.rev; await a.sync(); assert.equal(a.rev, rev); // nothing changed, nothing written
});
test('a deal made in person reaches the second device with its note and sale', async () => {
  const { a, b } = await pair(); a.lists.collection = [card('1', { via: 'person', note: 'Dallas show', sale: { price: 5000, date: 1.7e12, via: 'person', note: 'cash' } })];
  await a.sync(); await b.sync(); const [e] = b.lists.collection; assert.deepEqual([e.via, e.note, e.sale.price, e.sale.note], ['person', 'Dallas show', 5000, 'cash']);
  assert.equal(db.prepare('SELECT count(*) n FROM sales').get().n, 0);
});
test('price alerts reach the second device', async () => {
  const { a, b } = await pair(), alert = { id: 'q', slug: 'x-1', label: 'Card', grade: 'Raw', target: 900, created: 1.7e12 }; a.lists.alerts = [alert];
  await a.sync(); await b.sync(); assert.deepEqual(b.lists.alerts, [alert]); assert.ok(accounts.all('alerts').some((r) => r.data.id === 'q'));
});
test('changed on one device and removed on the other: the change is kept', async () => {
  const { a, b } = await pair(); a.lists.collection = [card('1')]; await a.sync(); await b.sync();
  a.lists.collection = [card('1', { qty: 7 })]; b.lists.collection = []; await a.sync(); await b.sync();
  assert.equal(b.lists.collection[0].qty, 7); await b.sync(); await a.sync(); assert.equal(a.lists.collection[0].qty, 7);
});
test('a change made while the answer is on its way is not lost', () => {
  const sent = [card('1', { qty: 2 })], changes = changesIn('collection', sent, {});
  const r = applyTo('collection', [card('1', { qty: 3 })], {}, [{ id: '1', data: sent[0] }], changes);
  assert.equal(r.list[0].qty, 3); assert.equal(changesIn('collection', r.list, r.seen)[0].data.qty, 3);
});
test('an old copy joining an account does not undo newer changes', async () => {
  const { a, b } = await pair(); a.lists.collection = [card('1', { qty: 9 })]; await a.sync();
  b.lists.collection = [card('1', { qty: 1 })]; await b.sync(); assert.equal(b.lists.collection[0].qty, 9);
});
test('an account restored from an older backup is filled up again from the devices', async () => {
  const { a } = await pair(); a.lists.collection = [card('1'), card('2')]; await a.sync();
  file.exec(`DELETE FROM entries; UPDATE users SET rev=0`); a.lists.collection.push(card('3')); await a.sync();
  assert.equal(accounts.all('collection').length, 3);
});
test('nobody sees or changes another account', async () => {
  const x = await pair(), y = await pair(); x.a.lists.collection = [card('1', { label: 'secret' })]; await x.a.sync(); await y.a.sync();
  assert.deepEqual(y.a.lists.collection, []);
  y.a.lists.collection = [card('1', { label: 'mine' })]; await y.a.sync(); await x.b.sync(); assert.equal(x.b.lists.collection[0].label, 'secret');
  assert.equal((await y.a.post('sync', { uid: x.a.uid, rev: 0, changes: [] })).status, 401);
  assert.equal((await device().post('sync', { uid: x.a.uid, rev: 0, changes: [] })).status, 401);
});
test('bad entries are refused whole, with nothing saved', async () => {
  const { a } = await pair(), go = (c) => a.post('sync', { uid: a.uid, rev: 0, changes: [{ kind: 'collection', id: 'ok', data: card('ok') }, c] });
  for (const c of [{ kind: 'collection', id: '1', data: card('1', { qty: -1 }) }, { kind: 'collection', id: '1', data: card('2') }, { kind: 'users', id: '1', data: {} }, { kind: '__proto__', id: '1', data: {} }, { kind: 'watch', id: 'A B', data: 'A B' }, null]) assert.equal((await go(c)).status, 400);
  assert.equal((await a.sync()).changes.length, 0);
  assert.equal((await a.post('sync', { uid: a.uid, rev: 0, changes: Array(201).fill({}) })).status, 400);
});
test('sign up refuses weak passwords, bad emails and a taken address', async () => {
  accounts.reset(); const d = device(), up = (email, password) => d.post('account/signup', { email, password });
  for (const [e, p] of [['nope', PASS], ['a@b.co', 'short'], ['a@b.co', 'aaaaaaaaaaaaa'], ['long.name@b.co', 'long.name@b.co!'], ['a@b.co', { a: 1 }], [null, PASS]]) assert.equal((await up(e, p)).status, 400);
  assert.equal((await up('Same@Example.com ', PASS)).status, 200); assert.equal((await up('same@example.com', PASS)).status, 409);
});
test('a wrong password and an unknown email give the same answer, and guessing is stopped', async () => {
  const { email } = await pair(), d = device(), go = (e, password) => d.post('account/signin', { email: e, password });
  const wrong = await go(email, 'not the password'), none = await go('nobody@example.com', PASS); assert.deepEqual([wrong.status, wrong.error], [none.status, none.error]);
  for (let i = 0; i < 7; i++) await go(email, 'not the password'); assert.equal((await go(email, PASS)).status, 429);
  clock += 16 * 6e4; assert.equal((await go(email, PASS)).status, 200);
});
test('the recovery code works once and signs out the other devices', async () => {
  const { a, email, code } = await pair(), d = device();
  assert.equal((await d.in('recover', { email, code: 'AAAAA-AAAAA-AAAAA-AAAAA', password: PASS + '2' })).status, 403);
  const r = await d.in('recover', { email, code: code.toLowerCase().replaceAll('-', ' '), password: PASS + '2' });
  assert.equal(r.status, 200); assert.notEqual(r.code, code); assert.equal((await d.sync()).status, 200); assert.equal((await a.sync()).status, 401);
  assert.equal((await d.in('recover', { email, code, password: PASS })).status, 403); assert.equal((await d.in('signin', { email, password: PASS })).status, 403);
});
test('changing the password keeps this device and signs out the rest; signing out ends the sign-in', async () => {
  const { a, b } = await pair();
  assert.equal((await a.post('account/password', { password: 'wrong wrong', next: PASS + '2' })).status, 403);
  assert.equal((await a.post('account/password', { password: PASS, next: PASS + '2' })).status, 200);
  assert.equal((await a.sync()).status, 200); assert.equal((await b.sync()).status, 401);
  const old = a.cookie; await a.post('account/signout', {}); a.cookie = old; assert.equal((await a.sync()).status, 401);
});
test('deleting an account needs the password and removes everything', async () => {
  const { a, b } = await pair(); a.lists.collection = [card('gone')]; await a.sync();
  assert.equal((await a.post('account/delete', { password: 'wrong wrong' })).status, 403); assert.equal((await a.post('account/delete', { password: PASS })).status, 200);
  assert.ok(!accounts.all('collection').some((e) => e.data.id === 'gone')); assert.equal((await b.sync()).status, 401);
});
test('an app can sign in with a token instead of a cookie', async () => {
  const { email } = await pair(), d = device(), r = await d.post('account/signin', { email, password: PASS, app: true });
  assert.equal(r.setCookie, null); assert.equal((await d.post('sync', { uid: r.uid, rev: 0, changes: [] }, { authorization: 'Bearer ' + r.token })).status, 200);
  assert.equal((await device().in('signin', { email, password: PASS })).token, undefined); // never shown to page scripts
});
test('the cookie is locked down, other websites are refused, and secrets are not stored as they are', async () => {
  const { a, email, code } = await pair(), r = await a.post('account/signin', { email, password: PASS }, { 'x-forwarded-proto': 'https' });
  for (const f of [/HttpOnly/, /SameSite=Lax/, /Secure/]) assert.match(r.setCookie, f);
  assert.equal((await a.post('sync', { uid: a.uid, rev: 0, changes: [] }, { 'content-type': 'text/plain' })).status, 403); assert.equal((await a.post('sync', { uid: a.uid, rev: 0, changes: [] }, { 'sec-fetch-site': 'cross-site' })).status, 403);
  const all = JSON.stringify([file.prepare('SELECT * FROM users').all(), file.prepare('SELECT * FROM sessions').all()]);
  for (const s of [PASS, code, code.replaceAll('-', ''), a.cookie.split('=')[1]]) assert.ok(!all.includes(s));
});
test('a sign-in ends after 180 days without a visit', async () => { const { a } = await pair(); clock += 100 * 864e5; assert.match((await a.sync()).setCookie, /Max-Age/); clock += 100 * 864e5; assert.equal((await a.sync()).status, 200); clock += 181 * 864e5; assert.equal((await a.sync()).status, 401); });
test('unreadable requests get a clear answer, and the site works without accounts', async () => {
  const send = (body) => fetch(base() + '/api/account/signin', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
  for (const b of ['', '{', '[]', 'null']) assert.equal((await send(b)).status, 400); assert.equal((await send('x'.repeat(1.5e6))).status, 413);
  assert.match(await (await fetch(base() + '/account')).text(), /Your account/);
  const plain = makeServer(db).listen(0), at = `http://localhost:${plain.address().port}`;
  assert.equal((await fetch(at + '/account')).status, 404); assert.ok(!(await (await fetch(at + '/collection')).text()).includes('Sign in')); plain.close();
});
