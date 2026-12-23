import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb, seedCatalog } from '../src/db.js';
import { makeIngest } from '../src/ingest.js';

const db = openDb(':memory:');
seedCatalog(db);
const ing = makeIngest(db);
const slug = (id) => db.prepare('SELECT slug FROM cards WHERE id=?').get(id)?.slug;

const HITS = [
  ['1982 Topps LAWRENCE TAYLOR #434 NFC All Pro Rookie RC New York Giants', '1982-topps-lawrence-taylor-434', 'Raw'],
  ['Topps 1984 Dan Marino Miami Dolphins Pro Bowl RC Base #123 Football Card', '1984-topps-dan-marino-123', 'Raw'],
  ['1989 Score - 1989 Rookie Barry Sanders #257 (RC) PSA 7', '1989-score-barry-sanders-257', 'PSA 7'],
  ['1990 Score Rookie & Traded Emmitt Smith RC #101T Cowboys', '1990-score-supplemental-emmitt-smith-101t', 'Raw'],
  ['1991 Ultra #283 Brett Favre NEAR MINT/MINT Atlanta Falcons ROOKIE RC Packers', '1991-fleer-ultra-brett-favre-283', 'Raw'],
  ['1998 SP Authentic Future Watch #14 Peyton Manning Colts RC Rookie /2000 BGS 10', '1998-sp-authentic-peyton-manning-14', 'BGS 10'],
  ['1998 Topps Draft Picks #360 PEYTON MANNING Rookie RC Indianapolis Colts PSA 9', '1998-topps-peyton-manning-360', 'PSA 9'],
  ['2005 BOWMAN CHROME AUTOGRAPH #221 AARON RODGERS RC #/199 PSA 8', '2005-bowman-chrome-aaron-rodgers-221-auto', 'PSA 8'],
  ['1957 Topps John Unitas Rookie RC #138 PSA 6', '1957-topps-johnny-unitas-138', 'PSA 6'],
  ['2000 PLAYOFF CONTENDERS AUTOGRAPHED #144 TOM BRADY ROOKIE RC PSA 6 AUTO 10', '2000-playoff-contenders-tom-brady-144-auto', 'PSA 6'],
  ['2019 Panini Prizm: #301 Kyler Murray NM-MT OR BETTER', '2019-panini-prizm-kyler-murray-301', 'Raw'],
  ['2012 Panini Prizm Andrew Luck Turned Sideways #203 Colts RC Rookie PSA 10', '2012-panini-prizm-andrew-luck-203-turned-sideways', 'PSA 10'],
  ['2012 Panini Prizm - SP Variation Russell Wilson #230 Towel Down (RC)', '2012-panini-prizm-russell-wilson-230-towel-down', 'Raw'],
  ['Topps 2005 Aaron Rodgers Rookie #431 50th Anniversary Green Bay Packers PSA 9', '2005-topps-aaron-rodgers-431', 'PSA 9'],
  ['2012 Topps Chrome Russell Wilson Xfractors Refractor Rookie RC #40 Seahawks PSA 10', '2012-topps-chrome-russell-wilson-40-x-fractor', 'PSA 10'],
  ['ADRIAN PETERSON 2007 Topps Chrome #TC181 PSA 9 MINT MINNESOTA VIKINGS', '2007-topps-chrome-adrian-peterson-tc181', 'PSA 9'],
  ['2020 Panini Prizm - Rookie Justin Jefferson #398 Silver Prizm Autographs (AU, RC)', '2020-panini-prizm-justin-jefferson-398-silver-auto', 'Raw'],
  ['2020 PANINI PRIZM RED CRACKED ICE ROOKIE RC #343 JALEN HURTS EAGLES', '2020-panini-prizm-jalen-hurts-343-red-ice', 'Raw'],
  ['Panini Prizm 2020 Justin Herbert RC Rookie Variation Negative SP #325 Chargers', '2020-panini-prizm-justin-herbert-325-negative-variation', 'Raw'],
  ['2020 JOE BURROW Rated Rookie PSA 9 Silver Holo Prizm Optic Cincinnati Bengals RC', '2020-donruss-optic-joe-burrow-151-holo', 'PSA 9'],
  ['2020 Justin Herbert Optic Blue Scope Prizm Rookie PSA 9 #153 PSA 9 Chargers', '2020-donruss-optic-justin-herbert-153-blue-scope', 'PSA 9'],
  ["2021 Panini Prizm - Ja'Marr Chase Rookie RC #337 Jamarr Bengals PSA 9", '2021-panini-prizm-jamarr-chase-337', 'PSA 9'],
  ['2021 Panini Prizm 331 Trevor Lawrence Rookie Light Blue PSA 10', '2021-panini-prizm-trevor-lawrence-331-light-blue', 'PSA 10'],
  ['2024 Prizm Jayden Daniels NEON GREEN PULSAR PRIZM RC RARE SP PSA 9 MINT', '2024-panini-prizm-jayden-daniels-347-neon-green-pulsar', 'PSA 9'],
  ['JAYDEN DANIELS 2024 PANINI PRIZM FOOTBALL SILVER ROOKIE RC COMMANDERS Q6646', '2024-panini-prizm-jayden-daniels-347-silver', 'Raw'],
  ['121354367 Jayden Daniels 2024 Panini Prizm #347 Silver Rookie RC PSA 8', '2024-panini-prizm-jayden-daniels-347-silver', 'PSA 8'],
  ['JAYDEN DANIELS SGC 9.5 2024 PANINI PRIZM #347 ROOKIE SILVER RC COMMANDERS 3079', '2024-panini-prizm-jayden-daniels-347-silver', 'SGC 9.5'],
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

test('loose numbers that could mean something still go to review', () => {
  for (const t of ['Panini 2021 Prizm Football Trevor Lawrence Jaguars Silver Prizm Rookie V-331', 'Playoff 2000 Contenders Tom Brady Reprinted Rookie Ticket #144 Auto', '2012 Prizm Andrew Luck #203 Rookie RC - SP Variation + Base RC', '2024 Panini Prizm Jayden Daniels #347 Silver 2025', '2024 Panini Prizm Jayden Daniels #347 $30.00 Commanders',
    'Panini 2020 Prizm Justin Herbert SP Rookie PSA 10 Chargers #325', '2020 Panini Donruss Optic Joe Burrow #151 Rated Rookie Prizm', 'JUSTIN HERBERT 2020 Panini Prizm #325 ROOKIE SP Black/White PSA 9 Mint', '2020 Donruss Optic Preview Pink Joe Burrow Rated Rookie RC #P301 PSA 9'])
    assert.equal(ing.match(t).cardId, undefined, t);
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
