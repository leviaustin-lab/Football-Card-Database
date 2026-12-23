// Rebuilds data/players.csv from the free nflverse player file.
// Usage: node scripts/update-players.js [path-to-already-downloaded-players.csv]
import { readFileSync, writeFileSync } from 'node:fs';
import { parseCsv, toCsv } from '../src/csv.js';

const URL_ = 'https://github.com/nflverse/nflverse-data/releases/download/players/players.csv';
const arg = process.argv[2];
const text = arg ? readFileSync(arg, 'utf8') : await (await fetch(URL_)).text();
const rows = parseCsv(text)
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
  }))
  .filter((r) => r.id)
  .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : 1));
writeFileSync(new URL('../data/players.csv', import.meta.url), toCsv(rows));
console.log(`Wrote ${rows.length} players`);
