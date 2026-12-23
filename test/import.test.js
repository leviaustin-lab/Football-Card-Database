import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { openDb, seedCatalog } from '../src/db.js';
import { makeQueries } from '../src/queries.js';
import { csvRows } from '../public/csv.js';
import { readSheet, sheetDate, openSheet, markOwned, EXAMPLE } from '../public/import.js';
import { importRows } from '../public/views.js';
import { dateField } from '../public/collection.js';

const db = openDb(':memory:'); seedCatalog(db); const q = makeQueries(db);
const NOW = new Date(2026, 11, 23, 12).getTime(), read = (csv) => readSheet(csvRows(csv), NOW);
const find = (t) => { const [m] = q.match([t]); return m.card ? [m.card.slug, m.grade] : m.reason; };

test('the example file matches every row', () => {
  const { rows } = read(EXAMPLE);
  assert.deepEqual(rows.map((r) => find(r.text)), [['2017-panini-prizm-patrick-mahomes-269-silver', 'PSA 10'], ['1986-topps-jerry-rice-161', 'PSA 8'], ['2020-panini-prizm-joe-burrow-307', 'Raw']]);
  assert.deepEqual(rows.map((r) => [r.qty, r.paid, dateField(r.bought)]), [[1, 85000, '2024-03-05'], [1, 24000, '2023-11-18'], [2, 3550, '']]);
});
test('separate columns, in the names people use, find the same card', () => {
  const { rows, unused } = read('My cards\n\nPlayer,Year,Set,Card #,Parallel,Grader,Grade,Qty,Purchase Price,Purchase Date,Shelf\n"Mahomes, Patrick",2017,Panini Prizm,269,Silver,PSA,10,2,"$1,250.50",3/5/2024,B\nPatrick Mahomes II,2017,2017 Panini Prizm,#269,Base,,,,,,\n');
  assert.deepEqual(rows.map((r) => find(r.text)), [['2017-panini-prizm-patrick-mahomes-269-silver', 'PSA 10'], ['2017-panini-prizm-patrick-mahomes-269', 'Raw']]);
  assert.deepEqual([rows[0].qty, rows[0].paid, dateField(rows[0].bought), rows[1].paid, rows[1].problem], [2, 125050, '2024-03-05', null, null]); assert.deepEqual(unused, ['Shelf']);
});
test('a full title next to separate columns is not read twice', () => {
  const { rows } = read('Card,Year,Player,Number,Grade\n2017 Panini Prizm Patrick Mahomes #269 PSA 10,2017,Patrick Mahomes II,269,PSA 10\n');
  assert.deepEqual(find(rows[0].text), ['2017-panini-prizm-patrick-mahomes-269', 'PSA 10']);
});
test('rows that cannot be trusted are held back', () => {
  const { rows } = read('Card,Grade,Qty,Date sold\nA PSA 10,PSA 9,1,\nB,10,1,\nC,PSA 9,two,\nD,PSA 9,1,2024-01-01\n,PSA 9,1,\nE PSA10,PSA 10,1,\n');
  assert.deepEqual(rows.map((r) => !!r.problem), [true, true, true, true, true, false]);
});
test('unreadable prices and dates are left blank and said so', () => {
  const { rows: [r] } = read('Card,Paid,Date\nA,about 40,sometime\n'); assert.deepEqual([r.paid, r.bought, r.notes.length], [null, null, 2]);
  assert.equal(read('Card,Date\nA,2031-01-01\n').rows[0].bought, null);
});
test('dates in common styles', () => {
  for (const t of ['2024-03-05', '3/5/2024', '03/05/24', 'Mar 5, 2024', 'March 5 2024', '5-Mar-2024', '45356', '45356.5']) assert.equal(dateField(sheetDate(t)), '2024-03-05', t);
  assert.equal(dateField(sheetDate('5/3/2024', true)), '2024-03-05'); assert.equal(sheetDate(''), null);
  for (const t of ['2/30/2024', '13/13/2024', '2024', 'soon']) assert.equal(sheetDate(t), undefined, t);
  assert.deepEqual(read('Card,Date\nA,25/3/2024\nB,5/3/2024\n').rows.map((r) => dateField(r.bought)), ['2024-03-25', '2024-03-05']);
});
test('a sheet without usable column names is refused', () => { assert.equal(read('foo,bar\n1,2\n'), null); assert.equal(read(''), null); });
test('finding a card never guesses, and offers a list instead', () => {
  for (const t of ['2017 Prizm Patrick Mahomes #269 Zorblax', '2017 Prizm Patrick Mahomes #270', '2017 Prizm Patrick Mahomes #269 Blue Wave', '2017 Prizm Patrick Mahomes #269 Gold /99', '2019 Panini Prizm Josh Allen']) {
    const [m] = q.match([t]); assert.ok(!m.card && m.reason, t);
  }
  assert.ok(q.match(['2017 Prizm Patrick Mahomes #270'])[0].options.length > 1); assert.equal(q.match(['2017 Topps Chrome Patrick Mahomes #1'])[0].options.length, 0);
  assert.equal(typeof find('2020 Prizm Joe Burrow Lot of 5'), 'string'); assert.equal(typeof find('"><script>'), 'string');
});
test('looking up cards does not add any', () => {
  const n = () => db.prepare('SELECT count(*) n FROM cards').get().n, was = n(); q.match(['2017 Panini Prizm Patrick Mahomes #269 Blue Wave Prizm']); assert.equal(n(), was);
});
test('loading the same file twice adds nothing, but two equal rows are two cards', () => {
  const r = { card: { slug: 'x' }, grade: 'Raw', qty: 1, paid: 100, bought: null }, e = { slug: 'x', grade: 'Raw', qty: 1, paid: 100, bought: null };
  assert.deepEqual(markOwned([r, r], []).map((x) => x.already), [false, false]); assert.deepEqual(markOwned([r, r], [e]).map((x) => x.already), [true, false]);
});
test('text from a spreadsheet is shown as text', () => {
  const bad = '<img src=x onerror=alert(1)>', { rows, unused } = read(`Card,Grade,${bad}\n${bad},${bad} 1,1\n`);
  assert.ok(!importRows(rows, unused).includes('<img'));
});

/** A small real .xlsx: stored and packed files, like Excel writes. */
function zip(files) {
  const parts = [], dir = []; let at = 0;
  for (const [name, text, packed = true] of files) {
    const n = Buffer.from(name), raw = Buffer.from(text), body = packed ? deflateRawSync(raw) : raw, h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50); h.writeUInt16LE(packed ? 8 : 0, 8); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50); c.writeUInt16LE(packed ? 8 : 0, 10); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(h, n, body); dir.push(c, n); at += 30 + n.length + body.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, d, e]));
}
test('an Excel file opens: first visible sheet, gaps, shared text, dates and rounding', async () => {
  const s = await openSheet(zip([
    ['xl/workbook.xml', '<workbook><sheets><sheet name="old" state="hidden" r:id="rId1"/><sheet name="Cards" r:id="rId2"/></sheets></workbook>', false],
    ['xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>'],
    ['xl/sharedStrings.xml', '<sst><si><t>Card</t></si><si><r><t>Price </t></r><r><t xml:space="preserve">paid</t></r></si><si><t>Bill &amp; Ted</t></si></sst>'],
    ['xl/worksheets/sheet2.xml', '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c><c r="D1" t="inlineStr"><is><t>Date</t></is></c></row><row r="2"/><row r="3"><c r="A3" t="s"><v>2</v></c><c r="B3" s="1"/><c r="C3"><v>19.989999999999998</v></c><c r="D3"><v>45356</v></c></row></sheetData></worksheet>'],
  ]));
  assert.deepEqual(s.rows.at(-1), ['Bill & Ted', '', '19.99', '45356']);
  const [r] = readSheet(s.rows, NOW, s.shift).rows; assert.deepEqual([r.text, r.paid, dateField(r.bought)], ['Bill & Ted', 1999, '2024-03-05']);
});
test('other files: semicolons, old Excel text, and things that are not spreadsheets', async () => {
  assert.deepEqual((await openSheet(Buffer.from('Card;Paid\nA;5\n'))).rows, [['Card', 'Paid'], ['A', '5']]);
  assert.equal((await openSheet(Buffer.from('Card\nPok\xe9', 'latin1'))).rows[1][0], 'Poké');
  assert.equal(await openSheet(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0])), null); assert.equal(await openSheet(zip([['a.txt', 'x']])), null);
});
