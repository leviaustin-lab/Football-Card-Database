import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb, loadPlayers, readPlayers } from '../src/db.js';
import { addEarly, EARLY, franchise } from '../src/early-players.js';

const row = (season, team, full_name, birth_date, position = 'QB') => ({ season: String(season), team, full_name, birth_date, position });

test('rosters add early players once and correct careers the main list cuts off', () => {
  const known = [{ id: 'X1', name: 'Joe Example', first: '1974', last: '1977', born: '1943-05-31' }];
  const out = addEarly(known, [row(1956, 'BAL', 'Al Sample', '1933-05-07'), row(1957, 'CHC', 'Al Sample', '1933-05-07'), row(1957, 'CHC', 'Al Sample', '1930-01-01', 'DL'),
    row(1965, 'NYJ', 'Joe Example', '1943-05-31'), row(1920, 'DET', '? Gates', '')]);
  assert.equal(out.length, 3);
  assert.equal(out[0].first, '1965');
  assert.deepEqual([out[1].id, out[1].first, out[1].last, out[1].team], ['E-al-sample-1933-05-07', '1956', '1957', 'ARI']);
  assert.equal(out[2].pos, 'DL'); // same name, different birthday: two people
});
test('old team codes point at the right franchise for their year', () => {
  assert.deepEqual([franchise('BAL', 1958), franchise('BAL', 1948), franchise('CLE', 1940), franchise('CLE', 1950), franchise('BOS', 1933), franchise('BOS', 1965), franchise('DAY', 1925)], ['IND', '', 'LA', 'CLE', 'WAS', 'NE', '']);
});
test('every player is listed once and legends keep their ids', () => {
  const all = readPlayers(), ids = new Set(all.map((p) => p.id));
  assert.equal(ids.size, all.length); assert.ok(all.length > 34000);
  for (const n of ['Johnny Unitas', 'Dick Lane', 'Joe Namath', 'O.J. Simpson']) assert.equal(all.filter((p) => p.name === n).length, 1, n);
  assert.ok(ids.has('L-UNITAS')); assert.equal(all.find((p) => p.name === 'Joe Namath').first, '1965');
});
test('loading the list again keeps every address, and early players never take one from a later player', () => {
  const db = openDb(':memory:'), slugs = () => db.prepare('SELECT id,slug FROM players ORDER BY id').all();
  loadPlayers(db); const a = slugs(); loadPlayers(db); assert.deepEqual(slugs(), a);
  assert.ok(!db.prepare("SELECT id FROM players WHERE slug='steve-young'").get()?.id.startsWith(EARLY));
});
