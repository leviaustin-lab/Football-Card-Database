// Reads a person's own spreadsheet of cards. Everything here runs in their browser.
import { csvRows } from './csv.js';
import { readMoney } from './collection.js';

export const EXAMPLE = 'Card,Grade,Quantity,Price paid,Date bought\n2017 Panini Prizm Silver Patrick Mahomes #269,PSA 10,1,850.00,2024-03-05\n1986 Topps Jerry Rice #161,PSA 8,1,240,2023-11-18\n2020 Panini Prizm Joe Burrow #307,Raw,2,35.50,\n';
export const MAX_ROWS = 1000;

// Column names people use, in order of preference. Compared in lower case without punctuation.
const COLUMNS = {
  title: ['card', 'card name', 'title', 'card title', 'description', 'card description', 'item'],
  year: ['year', 'season', 'card year'], set: ['set', 'set name', 'product', 'brand', 'card set'],
  player: ['player', 'player name', 'athlete', 'name'], number: ['card number', 'card no', 'number'],
  parallel: ['parallel', 'variation', 'version', 'variant', 'parallel variation', 'color'], insert: ['insert', 'subset', 'insert set'],
  auto: ['auto', 'autograph', 'autographed', 'signed'], run: ['print run', 'numbered', 'serial', 'serial number', 'numbered to'],
  company: ['grader', 'grading company', 'graded by', 'company', 'grade company'], grade: ['grade', 'card grade', 'condition'],
  qty: ['quantity', 'qty', 'count', 'how many', 'copies'],
  paid: ['price paid', 'paid', 'purchase price', 'cost', 'buy price', 'price paid each', 'cost basis', 'amount paid', 'you paid', 'price'],
  bought: ['date bought', 'purchase date', 'date purchased', 'bought', 'buy date', 'date acquired', 'acquired', 'purchased', 'date'],
  sold: ['date sold', 'sold date', 'sale date', 'sold', 'sold price', 'sold for', 'sale price'],
};
// "Card #" is the number, "Card" is the whole card.
const plain = (h) => String(h ?? '').toLowerCase().replace(/#/g, ' number ').replace(/\([^)]*\)|[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
function columns(row) {
  const names = row.map(plain), at = {}, used = new Set();
  for (const [key, options] of Object.entries(COLUMNS)) for (const o of options) { const i = names.findIndex((n, k) => n === o && !used.has(k)); if (i >= 0) { at[key] = i; used.add(i); break; } }
  return at.title == null && at.player == null ? null : { at, unused: row.filter((h, i) => String(h).trim() && !used.has(i)).map((h) => String(h).trim()) };
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** A date as ms at midday, null when blank, undefined when unreadable. shift is for workbooks that count from 1904. */
export function sheetDate(text, dayFirst = false, shift = 0) {
  const s = String(text ?? '').trim(); if (!s) return null;
  const make = (y, m, d) => { y = +y < 70 ? 2000 + +y : +y < 100 ? 1900 + +y : +y; const t = new Date(y, m - 1, +d, 12); return y > 1900 && t.getMonth() === m - 1 && t.getDate() === +d ? t.getTime() : undefined; };
  let m;
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(s))) return make(m[1], +m[2], m[3]);
  if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?: .*)?$/.exec(s))) return dayFirst ? make(m[3], +m[2], m[1]) : make(m[3], +m[1], m[2]);
  if ((m = /^([a-z]{3})[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})$/i.exec(s))) return make(m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, m[2]);
  if ((m = /^(\d{1,2})[ -]([a-z]{3})[a-z]*\.?,?[ -](\d{4}|\d{2})$/i.exec(s))) return make(m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, m[1]);
  // Excel stores a date as a count of days.
  if (/^\d{5}(\.\d+)?$/.test(s) && +s >= 18000 && +s < 70000) return new Date(1899, 11, 30 + Math.floor(+s) + shift, 12).getTime();
  return undefined;
}

const COMPANY = /\b(psa|bgs|bvg|bccg|beckett|sgc|cgc|csg|hga|tag)(?![a-z])/i;
const gradeIn = (s) => { const m = /\b(psa|bgs|bvg|bccg|beckett|sgc|cgc|csg|hga|tag)(?![a-z])[^\d]{0,16}(10|[1-9](?:\.5)?)(?![\d.])/i.exec(s); return m && `${m[1]} ${m[2]}`.toLowerCase(); };
const has = (text, part) => ` ${text.toLowerCase()} `.includes(` ${part.toLowerCase()} `);

/**
 * Rows of cells to rows we can look up: {text, qty, paid, bought, notes, problem}. text is all that is ever sent to the server.
 * Null when there is no heading row we understand.
 */
export function readSheet(rows, now = Date.now(), shift = 0) {
  let head = -1, cols = null;
  for (let i = 0; i < Math.min(10, rows.length) && !cols; i++) { cols = columns(rows[i]); head = i; }
  if (!cols) return null;
  const { at, unused } = cols, body = rows.slice(head + 1).filter((r) => r.some((c) => String(c ?? '').trim()));
  const cell = (r, k) => (at[k] == null ? '' : String(r[at[k]] ?? '').replace(/\s+/g, ' ').trim());
  // 25/3/2024 can only be day first, and then the whole column is.
  const dayFirst = body.some((r) => +/^(\d{1,2})[-/.]\d{1,2}[-/.]\d/.exec(cell(r, 'bought'))?.[1] > 12);
  const out = body.slice(0, MAX_ROWS).map((r) => {
    let text = cell(r, 'title'), problem = null; const notes = [], add = (s) => { if (s) text = `${text} ${s}`.trim(); };
    // Next to a full card title, the other columns only fill in words the title leaves out.
    const titled = !!text, fill = (s) => { if (titled) s.split(' ').filter((w) => !has(text, w)).forEach(add); else add(s); };
    const set = cell(r, 'set'), year = cell(r, 'year'), num = cell(r, 'number').replace(/^#\s*/, ''), run = cell(r, 'run'), auto = cell(r, 'auto');
    if (year && !has(set, year)) fill(year);
    fill(set); fill(cell(r, 'player').replace(/^([^,]+), (?!(?:jr|sr|ii|iii|iv)\b)([^,]+)$/i, '$2 $1'));
    if (num && !has(text, `#${num}`)) add(`#${num}`);
    for (const k of ['insert', 'parallel']) if (!/^(none|n\/a|no|-)$/i.test(cell(r, k)) && !(titled && has(text, cell(r, k)))) add(cell(r, k));
    if (/^(y|yes|true|x|1|auto|autograph)$/i.test(auto) && !has(text, 'auto')) add('auto');
    const limit = /(?:^|\/)\s*(\d{1,4})$/.exec(run)?.[1]; if (limit && !new RegExp(`/\\s*${limit}\\b`).test(text)) add(`/${limit}`);

    const named = !!text; let grade = cell(r, 'grade'); const company = cell(r, 'company');
    if (COMPANY.test(company) && !COMPANY.test(grade) && grade) grade = `${company} ${grade}`;
    const isRaw = !grade || /^(raw|ungraded|not graded|none|n\/a|no|-)$/i.test(grade), inText = gradeIn(text);
    if (!isRaw && !COMPANY.test(grade)) { if (/\d/.test(grade)) problem = `grade "${grade}" has no grading company, such as PSA`; else notes.push(`condition "${grade}" is not a grade, so it is read as raw`); }
    else if (!isRaw && inText && gradeIn(grade) !== inText) problem = 'the card and the grade column give different grades';
    else if (grade && isRaw && inText) problem = 'the card and the grade column give different grades';
    else if (!isRaw && !inText) add(grade);
    else if (isRaw && COMPANY.test(company) && !inText) problem = 'grading company named but no grade found';

    const q = cell(r, 'qty'), qty = q === '' ? 1 : /^\d+(\.0+)?$/.test(q) ? +q : NaN;
    if (!(qty >= 1 && qty <= 9999)) problem ??= `quantity "${q}" is not a number of cards`;
    if (cell(r, 'sold') && !/^(no|n|false|0|-)$/i.test(cell(r, 'sold'))) problem ??= 'marked as sold';
    let paid = readMoney(cell(r, 'paid').replace(/\s*USD$/i, '')); if (paid === undefined) { notes.push(`price paid "${cell(r, 'paid')}" was not understood, so it is left blank`); paid = null; }
    let bought = sheetDate(cell(r, 'bought'), dayFirst, shift); if (bought === undefined || bought > now + 864e5) { notes.push(`date "${cell(r, 'bought')}" was not understood, so it is left blank`); bought = null; }
    return { text: text.slice(0, 200), qty, paid, bought, notes, problem: named ? problem : 'no card named' };
  });
  return { rows: out, unused, more: Math.max(0, body.length - MAX_ROWS) };
}

/** Marks rows already in the collection, so loading the same file twice adds nothing. Two equal rows in one file are two cards. */
export function markOwned(rows, entries) {
  const key = (x) => [x.slug, x.grade, x.qty, x.paid, x.bought].join('|'), have = new Map();
  for (const e of entries) have.set(key(e), (have.get(key(e)) || 0) + 1);
  return rows.map((r) => { const k = key({ ...r, slug: r.card?.slug }), n = r.card ? have.get(k) || 0 : 0; if (n) have.set(k, n - 1); return { ...r, already: n > 0 }; });
}

const unxml = (s) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (_, h, d, n) => (n ? { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[n.toLowerCase()] : String.fromCodePoint(h ? parseInt(h, 16) : +d)));
const textIn = (x) => [...x.replace(/<rPh[\s>][\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unxml(m[1])).join('');
const attr = (tag, name) => { const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag); return m ? unxml(m[1]) : null; };

/** Opens the files inside an .xlsx, which is a zip. Null when it is not a zip. */
function unzip(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), files = new Map();
  let e = bytes.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) return null;
  for (let n = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true); n--;) {
    const size = v.getUint32(p + 20, true), name = v.getUint16(p + 28, true), start = v.getUint32(p + 42, true);
    files.set(new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + name)), { method: v.getUint16(p + 10, true), size, start });
    p += 46 + name + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return async (path) => {
    const f = files.get(path); if (!f) return '';
    const from = f.start + 30 + v.getUint16(f.start + 26, true) + v.getUint16(f.start + 28, true), body = bytes.subarray(from, from + f.size);
    return f.method ? new Response(new Blob([body]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : new TextDecoder().decode(body);
  };
}
/** The first visible sheet of an Excel file, as {rows, shift}. */
async function xlsxRows(bytes) {
  const file = unzip(bytes), book = file && await file('xl/workbook.xml'); if (!book) return null;
  const sheet = [...book.matchAll(/<sheet\s[^>]*>/g)].map((m) => m[0]).find((t) => !/hidden/i.test(attr(t, 'state') ?? '')); if (!sheet) return null;
  const rel = [...(await file('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\s[^>]*>/g)].map((m) => m[0]).find((t) => attr(t, 'Id') === attr(sheet, 'r:id')); if (!rel) return null;
  const target = attr(rel, 'Target'), xml = await file(target[0] === '/' ? target.slice(1) : 'xl/' + target);
  const shared = [...(await file('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textIn(m[1]));
  const rows = [...xml.matchAll(/<row(?:\s[^>]*)?>([\s\S]*?)<\/row>/g)].map((r) => {
    const cells = []; let next = 0;
    for (const [, tag, inner = ''] of r[1].matchAll(/<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const a = tag ?? '', ref = /^[A-Z]+/.exec(attr(a, 'r') ?? '')?.[0], type = attr(a, 't');
      if (ref) next = [...ref].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
      if (next > 200) break;
      const raw = unxml(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(inner)?.[1] ?? '');
      // Excel can store 19.99 as 19.989999999999998.
      cells[next++] = type === 's' ? shared[+raw] ?? '' : type === 'inlineStr' ? textIn(inner) : type === 'b' ? (raw === '1' ? 'yes' : 'no') : type === 'e' ? '' : type || raw === '' ? raw : String(+Number(raw).toPrecision(12));
    }
    return Array.from(cells, (c) => c ?? '');
  });
  return { rows, shift: /<workbookPr\s[^>]*date1904="(1|true)"/.test(book) ? 1462 : 0 };
}

/** Any spreadsheet file as {rows, shift}, or null when it is a kind we cannot open. */
export async function openSheet(bytes) {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) { try { return await xlsxRows(bytes); } catch { return null; } }
  let text;
  if ((bytes[0] === 0xff && bytes[1] === 0xfe)) text = new TextDecoder('utf-16le').decode(bytes);
  else try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { text = new TextDecoder('windows-1252').decode(bytes); }
  if (text.includes('\0')) return null; // old .xls, a picture and so on
  const top = text.split(/\r?\n/, 10).join('\n'), sep = ['\t', ';', ','].map((s) => [s, top.split(s).length]).sort((a, b) => b[1] - a[1])[0];
  return { rows: csvRows(text, sep[1] > 1 ? sep[0] : ','), shift: 0 };
}
