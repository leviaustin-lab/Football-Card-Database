import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb, seedCatalog } from '../src/db.js';
import { makeIngest } from '../src/ingest.js';

const db = openDb(':memory:');
seedCatalog(db);
const ing = makeIngest(db);
const slug = (id) => db.prepare('SELECT slug FROM cards WHERE id=?').get(id)?.slug;

const HITS = [
  ['2017 Panini Prizm Patrick Mahomes II RC #269 PSA 10 GEM MINT Chiefs', '2017-panini-prizm-patrick-mahomes-269', 'PSA 10'],
  ['2017 Prizm Silver Patrick Mahomes Rookie #269 BGS 9.5', '2017-panini-prizm-patrick-mahomes-269-silver', 'BGS 9.5'],
  ['PATRICK MAHOMES 2017 Panini Prizm Silver Prizm #269 Rookie RC Kansas City Chiefs', '2017-panini-prizm-patrick-mahomes-269-silver', 'Raw'],
  ['2017 Donruss Optic Patrick Mahomes II Holo #177 Rated Rookie PSA 9 MINT', '2017-donruss-optic-patrick-mahomes-177-holo', 'PSA 9'],
  ['2017 Donruss Optic #177 Patrick Mahomes RC Rated Rookie SGC 10', '2017-donruss-optic-patrick-mahomes-177', 'SGC 10'],
  ['2018 Panini Prizm Josh Allen Rookie RC #205 Buffalo Bills QB', '2018-panini-prizm-josh-allen-205', 'Raw'],
  ['2018 Prizm Lamar Jackson #212 Gold Prizm 4/10 RC Ravens PSA 9', '2018-panini-prizm-lamar-jackson-212-gold', 'PSA 9'],
  ['1986 Topps Jerry Rice #161 Rookie PSA 8 NM-MT 49ers', '1986-topps-jerry-rice-161', 'PSA 8'],
  ['1981 Topps #216 Joe Montana RC San Francisco 49ers HOF PSA 7', '1981-topps-joe-montana-216', 'PSA 7'],
  ['1989 Score Barry Sanders Rookie #257 PSA10', '1989-score-barry-sanders-257', 'PSA 10'],
  ['2000 Playoff Contenders Tom Brady Rookie Ticket Auto #144 BGS 9/10', '2000-playoff-contenders-tom-brady-144-auto', 'BGS 9'],
  ['1998 Topps Chrome Refractor #165 Peyton Manning Colts RC BGS 9', '1998-topps-chrome-peyton-manning-165-refractor', 'BGS 9'],
  ['2005 Topps Chrome Aaron Rodgers Rookie Green Bay Packers #190', '2005-topps-chrome-aaron-rodgers-190', 'Raw'],
  ["2021 Panini Prizm Ja'Marr Chase Rookie #337 PSA 10", '2021-panini-prizm-jamarr-chase-337', 'PSA 10'],
  ['2023 Panini Prizm CJ Stroud RC #339 Texans', '2023-panini-prizm-cj-stroud-339', 'Raw'],
  ['2020 Prizm Joe Burrow #307 RC PSA 10 ready?', '2020-panini-prizm-joe-burrow-307', 'Raw'],
  ['1965 Topps Joe Namath #122 PSA Authentic', '1965-topps-joe-namath-122', 'PSA Authentic'],
];
for (const [t, want, grade] of HITS) test(`matches: ${t}`, () => {
  const m = ing.match(t);
  assert.equal(slug(m.cardId), want, m.reason);
  assert.equal(m.grade, grade);
});

const MISSES = [
  '2017 Panini Prizm Patrick Mahomes #269 REPRINT',
  '2020 Prizm Football You Pick Joe Burrow Justin Herbert #307',
  '(5) 2020 Prizm Joe Burrow #307 RC',
  '2020 Panini Prizm Football Hobby Box',
  '2020 Prizm Joe Burrow Justin Herbert dual #12',
  '2017 Prizm Patrick Mahomes #269 Blue Wave Zorblax RC', // unknown word
  '2017 Panini Prizm Patrick Mahomes #270 RC', // wrong number
  '2017 Panini Prizm Patrick Mahomes #269 12/99', // numbered, parallel not named
  'Patrick Mahomes Chiefs card',
  '2020 Panini Prizm Basketball Lamar Jackson #1',
  '1986 Topps Jerry Rice #161 PSA graded',
];
for (const t of MISSES) test(`refuses: ${t}`, () => assert.equal(ing.match(t).cardId, undefined));

test('a new parallel becomes its own card and is reused', () => {
  const a = ing.match('2017 Panini Prizm Patrick Mahomes #269 Blue Wave Prizm RC');
  assert.ok(a.created);
  const b = ing.match('Patrick Mahomes II 2017 Prizm Blue Wave #269 PSA 9');
  assert.equal(a.cardId, b.cardId);
  assert.equal(b.grade, 'PSA 9');
});

test('players who share a name are told apart by year', () => {
  const m = ing.match('2024 Panini Prizm Josh Allen #45 Buffalo Bills');
  assert.equal(db.prepare('SELECT p.pos FROM cards c JOIN players p ON p.id=c.player_id WHERE c.id=?').get(m.cardId).pos, 'QB');
});

test('one eBay sale reported by two feeds counts once; a likely sale is upgraded', () => {
  const x = { title: '2018 Panini Prizm Josh Allen #205 PSA 10', price: '100.00', soldAt: Date.now() - 1e6, url: 'https://www.ebay.com/itm/123456789012' };
  assert.equal(ing.sale({ ...x, source: 'ebay', externalId: 'v1|123456789012|0', status: 'likely' }).status, 'added');
  assert.equal(ing.sale({ ...x, source: 'feed', externalId: 'abc', price: '95' }).status, 'updated');
  assert.equal(ing.sale({ ...x, source: 'ebay', externalId: 'v1|123456789012|0' }).status, 'duplicate');
  assert.equal(db.prepare("SELECT price FROM sales WHERE dedupe='ebay:123456789012'").get().price, 9500);
});

test('unusable rows never reach prices', () => {
  const base = { source: 't', title: '2018 Panini Prizm Josh Allen #205', soldAt: Date.now(), price: 5 };
  assert.equal(ing.sale({ ...base, externalId: '1', currency: 'CAD' }).status, 'review');
  assert.equal(ing.sale({ ...base, externalId: '2', price: 'n/a' }).status, 'review');
  assert.equal(ing.sale({ ...base, externalId: '3', kind: 'offer' }).status, 'review');
  assert.equal(ing.sale({ ...base, externalId: '4', soldAt: NaN }).status, 'review');
  assert.equal(ing.listing({ ...base, externalId: '5', url: 'javascript:alert(1)' }).status, 'added');
  assert.equal(db.prepare("SELECT url FROM listings WHERE external_id='5'").get().url, null);
});

test('early players: vintage cards find them, newer cards never do', () => {
  const who = (t) => { const m = ing.match(t); return m.cardId ? db.prepare('SELECT p.id FROM cards c JOIN players p ON p.id=c.player_id WHERE c.id=?').get(m.cardId).id : m.reason; };
  assert.equal(who('1955 Bowman Lou Groza #37 Cleveland Browns'), 'E-lou-groza-1924-01-25');
  assert.equal(who('2025 Panini Prizm Lou Groza #37'), 'no known player in the title');
  // "Red Davis" played long ago; here red is the colour and the player is Davis Mills.
  assert.equal(who('2021 Panini Prizm Red Davis Mills #350 RC'), db.prepare("SELECT id FROM players WHERE slug='davis-mills'").get().id);
  // Two Jim Kellys: an end in the 1960s and the Bills quarterback.
  assert.equal(who('1987 Topps Jim Kelly #362 Bills'), db.prepare("SELECT id FROM players WHERE slug='jim-kelly'").get()?.id ?? '00-0009111');
});
