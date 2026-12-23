// Turns a marketplace title such as
//   "2017 Panini Prizm Silver #269 Patrick Mahomes II RC PSA 10"
// into structured fields. Anything it does not understand is reported in `unknown`,
// so the matcher can refuse to guess. A wrong match poisons a price; a missed one does not.
import { PRODUCTS, TEAMS } from './catalog.js';
import { nameKey } from './text.js';

const REJECT = [
  [/\b(reprint|reprints|reprinted|rp|replica|proxy|custom|aceo|novelty|facsimile|fan art|art card|fake|counterfeit)\b/, 'reprint or custom'],
  [/\b(lot|lots|bundle|you pick|u pick|pick your|pick a|choose|complete set|team set|set of|your choice|singles?)\b|\bx ?\d{1,3}\b|\(\d{1,3}\)|\b\d{1,3} ?x\b|\b\d+ cards\b|\b\d+ card lot\b|\+ ?base\b/, 'multiple cards'],
  [/\b(break|breaks|razz|raffle|hobby box|blaster|mega box|hanger|cello|sealed|wax box|factory set|unopened|repack|mystery|packs?)\b/, 'not a single card'],
  [/\b(digital|topps bunt|nft|panini dunk)\b/, 'digital card'],
  [/\b(basketball|baseball|soccer|hockey|nba|wnba|mlb|nhl|ufc|wwe|pokemon|fifa)\b/, 'other sport'],
  [/\b(jsa|psa\/dna|psa dna|bas coa|in person|ip auto|hand signed|signed by)\b/, 'signed after the fact'],
  [/\b(trimmed|altered|recolored|recoloured)\b/, 'altered card'],
];

const INSERTS = ['downtown', 'uptown', 'kaboom', 'color blast', 'stained glass', 'manga', 'my house', 'night moves', 'fireworks', 'rookie gear',
  'emergent', 'the rookies', 'rated rookie portrait', 'gridiron kings', 'elite series', 'all time greats', 'instant impact', 'franchise feature',
  'record breakers', 'super bowl mvp', 'hype', 'illumination', 'color rush', 'zero gravity', 'micro mosaic', 'blank slate', 'white hot', 'explosive',
  'turbocharged', 'sensational', 'prizmatic', 'brilliance', 'fearless', 'all pro', '1000 yard club', 'highlight', 'record breaker', 'instant replay'];

// Parallels that need exact names. Everything else is read as colour + pattern.
const PARALLEL_PHRASES = [
  ['red white blue', 'Red White Blue'], ['red white and blue', 'Red White Blue'], ['rwb', 'Red White Blue'],
  ['gold vinyl', 'Gold Vinyl'], ['black finite', 'Black Finite'], ['cracked ice', 'Cracked Ice'], ['championship ticket', 'Championship Ticket'],
  ['playoff ticket', 'Playoff Ticket'], ['super bowl ticket', 'Super Bowl Ticket'], ['no huddle', 'No Huddle'], ['purple power', 'Purple Power'],
  ['neon green pulsar', 'Neon Green Pulsar'], ['black and white checker', 'Black White Checker'], ['black white checker', 'Black White Checker'],
  ['black and red checker', 'Black Red Checker'], ['red and black checker', 'Black Red Checker'], ['black red checker', 'Black Red Checker'], ['red black checker', 'Black Red Checker'],
  ['white sparkle', 'White Sparkle'], ['die cut', 'Die-Cut'], ['printing plate', 'Printing Plate'], ['superfractor', 'Superfractor'],
  ['x fractor', 'X-Fractor'], ['xfractor', 'X-Fractor'], ['x fractors', 'X-Fractor'], ['xfractors', 'X-Fractor'],
  // Same number, different photo.
  ['ball at shoulder', 'Ball at Shoulder'], ['turned sideways', 'Turned Sideways'], ['towel down', 'Towel Down'], ['towel up', 'Towel Up'], ['facing forward', 'Facing Forward'],
  ['stands in background', 'Stands in Background'], ['stands in the background', 'Stands in Background'], ['throwing hand visible', 'Throwing Hand Visible'], ['atomic refractor', 'Atomic Refractor'], ['press proof', 'Press Proof'],
  ['field level', 'Field Level'], ['club level', 'Club Level'], ['premier level', 'Premier Level'], ['concourse', 'Concourse'],
  ['fast break', 'Fast Break'], ['choice', 'Choice'], ['genesis', 'Genesis'],
];
const COLORS = ['silver', 'gold', 'black', 'white', 'red', 'blue', 'green', 'orange', 'purple', 'pink', 'yellow', 'teal', 'aqua', 'bronze', 'copper', 'camo', 'neon', 'lime', 'navy', 'sepia', 'light', 'platinum', 'emerald', 'ruby', 'sapphire'];
const PATTERNS = ['wave', 'ice', 'disco', 'shimmer', 'scope', 'hyper', 'velocity', 'mojo', 'pulsar', 'lazer', 'laser', 'holo', 'refractor', 'prizm', 'prizms', 'snakeskin', 'tiger', 'zebra', 'elephant',
  'sparkle', 'glitter', 'reactive', 'fluorescent', 'mosaic', 'seismic', 'cubic', 'diamond', 'stars', 'lava', 'dragon', 'scale', 'checkerboard', 'flash', 'foil', 'border', 'parallel', 'negative', 'variation', 'ssp', 'sp', 'vinyl', 'die-cut', 'pandora', 'canvas', 'shock', 'crystals', 'refractors', 'variations'];

const PHOTOS = new Set(['Ball at Shoulder', 'Turned Sideways', 'Towel Down', 'Towel Up', 'Facing Forward', 'Stands in Background', 'Throwing Hand Visible']);

const FILLER = new Set(('football card cards nfl rookie rookies rc rated gem mint mt nm ex vg vgex exmt nmmt good poor fair pristine perfect hot invest investment investor rare look wow hof hofer mvp goat trading base sharp centered beautiful ' +
  'nice clean free ship shipping shipped fast the and of in with a an for by from on at to new year yr first 1st case hit graded slab slabbed grade certified authentic cert population pop color match qb wr rb te ol dl db lb cb de dt k quarterback receiver running back super bowl champion champ legend star superstar great iconic ' +
  'panini topps upper deck vintage original real official licensed collection insert set usa combined read see pics photos raw ungraded ready psa bgs sgc cgc crossover candidate potential worthy possible tough low number numbered no card# hobby retail team teams player ' +
  'ticket rookieticket autograph autographs autographed auto signature signatures ink on oncard sticker patch jersey relic memorabilia rpa collectible collectibles sports english stunning high end gorgeous key hall fame og classic investment-grade ud nflpa pwe bmwt tracked insured lsu bama clemson oregon ducks sooners usc ucla wolverines buckeyes future').split(' '));
const PLACES = new Set(Object.values(TEAMS).flatMap((t) => t[2].toLowerCase().split(' ')).concat(
  ('arizona st louis oakland los angeles la las vegas san diego francisco indianapolis baltimore redskins commanders football houston oilers phoenix cardinals raiders chargers rams colts niners 49ers bucs pats jags fins boston patriots new york ny ne kc sf gb tb buf bal cin dal den det').split(' ')));

const GRADER = '(psa|bgs|bvg|bccg|beckett|sgc|cgc|csg|hga|tag)';
const WORDS = '(?:gem[ -]?mint|gem[ -]?mt|gem|mint|nm[ -]?mt\\+?|nm|near|ex[ -]?mt|ex|vg[ -]?ex|vg|good|poor|fair|pristine|perfect|graded|grade|vintage|authentic auto|\\+|:|-|\\s)*';
const GRADE_RE = new RegExp(`\\b${GRADER}${WORDS}\\s*(black label|10|[1-9](?:\\.5)?|auth(?:entic)?|a(?=\\b))(?!\\d)(?:\\s*\\/\\s*(10|9\\.5|9|8\\.5|8))?`, 'i');
const NOT_GRADED = new RegExp(`(\\b(ready for|send to|submit|possible|potential|looks like|look like|could be|candidate for|like a)\\s+(a\\s+)?${GRADER})|${GRADER}\\s*\\d*\\s*(\\?|ready|candidate|potential|worthy|contender|bound)`, 'i');
const NAMES = { psa: 'PSA', bgs: 'BGS', bvg: 'BGS', beckett: 'BGS', bccg: 'BCCG', sgc: 'SGC', cgc: 'CGC', csg: 'CGC', hga: 'HGA', tag: 'TAG' };

const ALIASES = PRODUCTS.flatMap(([name, , aliases]) => aliases.map((a) => [a, name])).sort((a, b) => b[0].length - a[0].length);
const title = (s) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

export function parseTitle(raw, nameIndex) {
  let t = ' ' + String(raw ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’`]/g, "'").replace(/&amp;|&/g, ' and ') + ' ';
  const out = { raw, grade: 'Raw', year: null, product: null, number: '', parallel: 'Base', insert: '', printRun: null, auto: false, relic: false, rookie: false, player: null, unknown: [], reject: null };
  for (const [re, why] of REJECT) if (re.test(t)) { out.reject = why; return out; }

  // Grade first, so its digits are not mistaken for card numbers.
  if (NOT_GRADED.test(t)) t = t.replace(new RegExp(`${GRADER}\\s*(10|[1-9](\\.5)?)?`, 'ig'), ' ');
  else {
    const g = t.match(GRADE_RE);
    if (g) {
      const black = g[2] === 'black label' || (/\bblack label\b/.test(t) && g[2] === '10');
      const auth = /^a/.test(g[2]);
      out.grade = `${NAMES[g[1]]} ${black ? '10 Black Label' : auth ? 'Authentic' : g[2]}`;
      if (NAMES[g[1]] === 'CGC' && g[2] === '10' && /pristine/.test(t)) out.grade = 'CGC 10 Pristine';
      t = t.replace(g[0], ' ').replace(/\bblack label\b/, ' ');
      // The signature's own grade: "PSA 6 AUTO 10".
      t = t.replace(/\b(auto|autograph) (10|[89](?:\.5)?)(?=\s)/, '$1 ');
    } else if (new RegExp(`\\b${GRADER}\\b`).test(t)) {
      out.reject = 'grading company named but no grade found';
      return out;
    }
  }
  t = t.replace(/\b(psa|bgs|sgc|cgc)?\s*pop\.?\s*\d+\b/g, ' ').replace(/\bcert\s*#?\s*\d+\b/g, ' ');

  // Sellers' own stock codes: "121354367", "Q7689-1".
  t = t.replace(/(?<![#\w-])(?:\d{7,}|q\d{4}(?:-\w)?)(?![\w-])/g, ' ');

  const y = t.match(/\b(19[2-9]\d|20[0-3]\d)(?:\s*[-/]\s*(?:\d{4}|\d{2}))?\b/);
  if (y) { out.year = +y[1]; t = t.replace(y[0], ' '); }

  // Serial numbers: "12/99", "/25", "#/10", "1 of 1"
  const s = t.match(/\b1\s*(?:of|\/)\s*1\b/) || t.match(/#?\s*(?:\b\d{1,4}\s*)?\/\s*(\d{1,4})\b/);
  if (s) { out.printRun = s[1] ? +s[1] : 1; t = t.replace(s[0], ' '); }
  const n = t.match(/(?:#|\bno\.?\s*)\s*([a-z]{0,5}-?\d{1,4}[a-z]{0,3})\b/) || t.match(/#\s*([a-z]{1,4}-[a-z]{1,4})\b/)
    // "V-331" is a photo variation of card 331, even without the "#".
    || t.match(/\b([vp]-?\d{2,4})\b/);
  if (n) { out.number = n[1].toUpperCase(); t = t.replace(n[0], ' '); }

  t = ' ' + t.replace(/['.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  const take = (phrase) => { if (!t.includes(` ${phrase} `)) return false; t = t.replace(` ${phrase} `, ' '); return true; };

  // "Rookies & Stars" etc. must be read before "rookie" and star words are thrown away.
  for (const [alias, name] of ALIASES) if (take(alias)) {
    out.product = name;
    // "Optic Blue Scope Prizm" is Donruss Optic; there "Prizm" only describes the finish.
    if (alias === 'prizm' && take('optic')) { out.product = 'Donruss Optic'; t += 'prizm '; }
    break;
  }
  // A bare "Contenders" is Playoff-branded through 2011 and Panini after.
  if (out.product === 'Playoff Contenders' && out.year >= 2012) out.product = 'Panini Contenders';
  if (out.product === 'Donruss' && take('optic')) out.product = 'Donruss Optic';
  if (out.product === 'Donruss Optic') take('optic');

  // In the 1990s "Ultra" alone was the Fleer set; later it is just a seller's word.
  if (!out.product && out.year >= 1991 && out.year <= 2007 && take('ultra')) out.product = 'Fleer Ultra';
  // "1989 Score - 1989 Rookie", "SCORE 1989 Score": the seller said it twice.
  if (out.year) take(String(out.year));
  if (out.product) take(out.product.toLowerCase());
  for (const x of ['or better', 'near mint', 'mint condition', 'great condition']) take(x);
  // Names printed on the normal card, not special versions of it.
  if (out.product === 'SP Authentic') { take('future watch'); take('rookie authentics'); }
  if (/^(Topps|Topps Chrome|Fleer Ultra)$/.test(out.product || '')) take('draft picks');
  if (out.product === 'Topps' && out.year < 1990) for (const x of ['nfc', 'afc', 'all pro', 'pro bowl']) take(x);
  // Every 2005 Topps card carries the 50th anniversary logo.
  if (out.year === 2005 && /^Topps/.test(out.product || '')) take('50th anniversary');
  // "(AU, RC)" at the end of a title means signed.
  if (/\(\s*au\b/i.test(String(raw)) && take('au')) t += 'auto ';

  out.auto = /\b(auto|autos|autograph|autographs|autographed|signature|signatures|signed|rpa)\b/.test(t);
  out.relic = /\b(patch|jersey|relic|memorabilia|rpa)\b/.test(t);
  out.rookie = /\b(rc|rookie|rookies)\b/.test(t);

  if (nameIndex) {
    const w = t.trim().split(' ');
    const hits = [];
    for (let i = 0; i < w.length; i++) for (let len = Math.min(4, w.length - i); len >= 2; len--) {
      const key = nameKey(w.slice(i, i + len).join(' '));
      if (key.includes(' ') && nameIndex.has(key)) { hits.push([key, w.slice(i, i + len).join(' ')]); i += len - 1; break; }
    }
    const keys = [...new Set(hits.map((h) => h[0]))];
    if (keys.length > 1) { out.reject = 'more than one player named'; return out; }
    if (keys.length) { out.player = keys[0]; take(hits[0][1]); for (const x of ['ii', 'iii', 'jr', 'sr', ...keys[0].split(' ')]) take(x); }
  }

  for (const ins of INSERTS) if (take(ins)) { out.insert = title(ins); break; }
  const found = [];
  for (const [phrase, name] of PARALLEL_PHRASES) if (take(phrase)) found.push(name);
  // Team names carry colours ("Green Bay"), so remove full team phrases before reading colours.
  for (const x of ['green bay packers', 'green bay', 'cleveland browns']) take(x);
  const words = t.trim().split(' ').filter(Boolean);
  const colour = words.filter((x) => COLORS.includes(x));
  let pattern = words.filter((x) => PATTERNS.includes(x)).map((x) => (x === 'prizms' ? 'prizm' : x === 'variations' ? 'variation' : x === 'refractors' ? 'refractor' : x === 'laser' ? 'lazer' : x));
  pattern = [...new Set(pattern)].filter((x) => x !== 'parallel' && !(x === 'prizm' && /Prizm/.test(out.product || '')) && !(x === 'foil' && colour.length));
  const unsure = [];
  // Every X-Fractor is a refractor.
  if (found.includes('X-Fractor')) pattern = pattern.filter((x) => x !== 'refractor');
  // A named photo version already says it is a variation.
  if (found.some((x) => PHOTOS.has(x))) pattern = pattern.filter((x) => x !== 'variation');
  // "SP" next to a named parallel is the seller saying it is scarce, not another version. Alone, it could be either.
  const scarce = pattern.some((x) => /^s?sp$/.test(x));
  pattern = pattern.filter((x) => !/^s?sp$/.test(x));
  if (scarce && !colour.length && !pattern.length && !found.length) unsure.push('sp');
  // "Green Prizm", "Green Mosaic Prizm" and "Green" are one card: the finish is only worth naming when nothing else is.
  if (colour.length || pattern.length > 1 || found.length) pattern = pattern.filter((x) => x !== 'prizm');
  if (/Mosaic/.test(out.product || '') && colour.length) pattern = pattern.filter((x) => x !== 'mosaic');
  if (/Optic/.test(out.product || '')) {
    if (colour.length || pattern.length > 1) pattern = pattern.filter((x) => x !== 'holo');
    if (pattern.join() === 'prizm') unsure.push('prizm');
  }
  if ([...colour].sort().join() === 'black,white' && !pattern.length && !found.length) unsure.push('black white');
  // One order for "Variation Negative" and "Negative Variation".
  pattern.sort((x, y) => ['negative', 'variation'].indexOf(x) - ['negative', 'variation'].indexOf(y));
  // Sellers call Prizm's Red Ice "Red Cracked Ice".
  if (/Prizm/.test(out.product || '') && colour.length && found[0] === 'Cracked Ice') { found.shift(); pattern.push('ice'); }
  // On Optic, sellers call the plain Holo "Silver Holo" or "Silver Prizm".
  if (/Optic/.test(out.product || '') && colour.join() === 'silver' && !pattern.length) found.push('Holo');
  else if (colour.length || pattern.length) found.push(title([...new Set(colour), ...new Set(pattern)].join(' ')));
  out.parallel = [...new Set(found)].join(' ') || 'Base';
  out.unknown = words.filter((x) => !COLORS.includes(x) && !PATTERNS.includes(x) && !FILLER.has(x) && !PLACES.has(x) && x.length > 1
    // With the card number already known, a loose four-digit number at the end is a stock code.
    && !(out.number && /^(?!19|20)\d{4}$/.test(x) && new RegExp(`(?<![$.\\d])\\b${x}\\s*$`).test(String(raw)))).concat(unsure);
  return out;
}
