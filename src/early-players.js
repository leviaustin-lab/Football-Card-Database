// Players from before 1974, read from the nflverse season rosters.
import { nameKey, slugify } from './text.js';

/** Marks a player whose whole career was before 1974. src/ingest.js is stricter with these. */
export const EARLY = 'E-';

// [code in the rosters, first season, last season, code of today's franchise]. The same letters meant different
// teams in different years. Teams that folded are not here, so their players show no team.
const FRANCHISES = [
  ['ATL', 1966, 1973, 'ATL'], ['BAL', 1953, 1973, 'IND'], ['BOS', 1932, 1936, 'WAS'], ['BOS', 1960, 1970, 'NE'], ['BUF', 1960, 1973, 'BUF'],
  ['CHB', 1922, 1959, 'CHI'], ['CHC', 1920, 1959, 'ARI'], ['CHI', 1960, 1973, 'CHI'], ['CHR', 1960, 1960, 'LAC'], ['CHS', 1921, 1921, 'CHI'],
  ['CIN', 1968, 1973, 'CIN'], ['CLE', 1937, 1945, 'LA'], ['CLE', 1946, 1973, 'CLE'], ['COW', 1960, 1962, 'DAL'], ['DAL', 1963, 1973, 'DAL'],
  ['DEC', 1920, 1920, 'CHI'], ['DEN', 1960, 1973, 'DEN'], ['DET', 1934, 1973, 'DET'], ['GB', 1921, 1973, 'GB'], ['HOU', 1960, 1973, 'HOI'],
  ['KC', 1963, 1973, 'KC'], ['LA', 1950, 1973, 'LA'], ['MIA', 1966, 1973, 'MIA'], ['MIN', 1961, 1973, 'MIN'], ['NE', 1971, 1973, 'NE'],
  ['NO', 1967, 1973, 'NO'], ['NY', 1925, 1959, 'NYG'], ['NYG', 1927, 1973, 'NYG'], ['NYJ', 1963, 1973, 'NYJ'], ['NYT', 1960, 1962, 'NYJ'],
  ['OAK', 1960, 1973, 'LV'], ['PHI', 1933, 1973, 'PHI'], ['PIT', 1933, 1973, 'PIT'], ['POR', 1930, 1933, 'DET'], ['RAM', 1946, 1960, 'LA'],
  ['SD', 1961, 1973, 'LAC'], ['SF', 1946, 1973, 'SF'], ['STL', 1960, 1973, 'ARI'], ['TEX', 1960, 1962, 'KC'], ['WAS', 1937, 1973, 'WAS'],
];
export const franchise = (code, year) => FRANCHISES.find((f) => f[0] === code && year >= f[1] && year <= f[2])?.[3] ?? '';

// The rosters use this nickname as his first name. His cards and data/legends.csv do not.
const RENAME = { 'Night Train Lane': 'Dick Lane' };

/**
 * known: players from the main list, each with `born`. seasons: roster rows, oldest first.
 * Someone in both keeps the main list's row and gets the true first season. Everyone else is added.
 */
export function addEarly(known, seasons) {
  const people = new Map();
  for (const r of seasons) {
    const name = RENAME[r.full_name] ?? r.full_name.trim();
    if (!name || name.startsWith('?')) continue; // first name unknown
    const k = `${nameKey(name)}|${r.birth_date}`;
    (people.get(k) ?? people.set(k, { name, born: r.birth_date, rows: [] }).get(k)).rows.push(r);
  }
  const main = new Map(known.filter((p) => p.born).map((p) => [`${nameKey(p.name)}|${p.born}`, p]));
  const out = [...known];
  for (const [k, { name, born, rows }] of people) {
    const years = rows.map((r) => +r.season), first = Math.min(...years), last = Math.max(...years);
    const same = main.get(k);
    if (same) { if (!same.first || +same.first > first) same.first = String(first); continue; }
    const count = {};
    for (const r of rows) if (r.position) count[r.position] = (count[r.position] || 0) + 1;
    const final = rows.findLast((r) => +r.season === last);
    out.push({ id: `${EARLY}${slugify(name)}-${born || first}`, name, pos: Object.keys(count).sort((a, b) => count[b] - count[a])[0] ?? '', college: '',
      first: String(first), last: String(last), team: franchise(final.team, last), draft_year: '', draft_round: '', draft_pick: '', born });
  }
  return out;
}
