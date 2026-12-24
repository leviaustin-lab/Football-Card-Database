// Rebuilds data/players.csv from the free nflverse files: their player list, which starts in 1974,
// and the season rosters from 1920 to 1973 for everyone who played before that.
// Usage: node scripts/update-players.js [folder with already downloaded players.csv and roster_YEAR.csv files]
import { readFileSync, writeFileSync } from 'node:fs';
import { parseCsv, toCsv } from '../src/csv.js';
import { addEarly } from '../src/early-players.js';

const BASE = 'https://github.com/nflverse/nflverse-data/releases/download/';
const dir = process.argv[2];
async function read(release, file) {
  if (dir) return parseCsv(readFileSync(`${dir}/${file}`, 'utf8'));
  const r = await fetch(`${BASE}${release}/${file}`);
  if (!r.ok) throw new Error(`${file}: the download answered ${r.status}`); // never save a half-empty list
  return parseCsv(await r.text());
}
const rows = (await read('players', 'players.csv'))
  .filter((r) => r.display_name?.trim())
  .map((r) => ({
    id: r.gsis_id || r.esb_id,
    name: r.display_name.trim(),
    pos: r.position,
    college: (r.college_name || '').split(';')[0].trim().replace(/^NA$/, ''),
    first: r.rookie_season,
    last: r.last_season,
    team: r.latest_team,
    draft_year: r.draft_year,
    draft_round: r.draft_round,
    draft_pick: r.draft_pick,
    born: r.birth_date,
  }))
  .filter((r) => r.id);
const seasons = [];
for (let y = 1920; y <= 1973; y++) seasons.push(...await read('rosters', `roster_${y}.csv`));
const all = addEarly(rows, seasons)
  .map(({ born, ...r }) => r)
  .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : 1));
writeFileSync(new URL('../data/players.csv', import.meta.url), toCsv(all));
console.log(`Wrote ${all.length} players, ${all.length - rows.length} of them from before 1974`);
