// Page templates. Plain functions from data to HTML, used by the server and by the browser.
import { TEAMS } from './teams.js';
import { liveLinks, cardQuery } from './links.js';
import { GRADES, dateField, totals, soldRows, soldTotals } from './collection.js';

export const SITE = 'Waxline';
let link = (kind, slug) => (kind === 'home' ? '/' : slug ? `/${kind}/${slug}` : `/${kind}`);
export const setLinks = (f) => { link = f; };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const money = (c) => (c == null ? '–' : c >= 100000 ? '$' + Math.round(c / 100).toLocaleString('en-US') : '$' + (c / 100).toFixed(2));
export const day = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const pct = (x) => `${Math.abs(x * 100).toFixed(1)}%`;
export const change = (x) => (x == null ? '<span class="flat">–</span>' : `<span class="${x >= 0 ? 'up' : 'down'}"><i aria-hidden="true">${x >= 0 ? '▲' : '▼'}</i><span class="sr">${x >= 0 ? 'up' : 'down'} </span>${pct(x)}</span>`);
const NAMES = { ebay: 'eBay', fanatics: 'Fanatics Collect', comc: 'COMC', myslabs: 'MySlabs', goldin: 'Goldin', heritage: 'Heritage', shop: 'Card shop', file: 'Imported' };
export const source = (s) => NAMES[s] ?? (s?.startsWith('shop:') ? s.slice(5) : s);
export const version = (c) => [c.insert, c.parallel !== 'Base' || !(c.insert || c.auto) ? c.parallel : '', c.auto ? 'Auto' : '', c.relic ? 'Relic' : '', c.run ? `/${c.run}` : ''].filter(Boolean).join(' ');
export const cardName = (c) => `${c.year} ${c.product} ${c.name}${c.number ? ' #' + c.number : ''}`;
const team = (t) => TEAMS[t] ?? ['#3a4152', '#aab2c5', ''];
const RANK = ['PSA', 'BGS', 'SGC', 'CGC', 'TAG', 'HGA'];
export const gradeSort = (a, b) => {
  const k = (g) => (g === 'Raw' ? [-1, 0] : [RANK.indexOf(g.split(' ')[0]) & 15, -parseFloat(g.split(' ')[1]) || 0]);
  const x = k(a), y = k(b); return x[0] - y[0] || x[1] - y[1];
};
/** The grade a card is best known by: the one that sells most. */
export const mainGrade = (gs) => [...gs].sort((a, b) => b.n30 - a.n30 || b.n - a.n)[0];

let uid = 0;
/** Drawn card. We have no rights to real card photos, so each card gets its own illustration. */
export function art(c, grade) {
  const [a, b] = team(c.team), id = 'a' + ++uid, old = c.year < 1980;
  const foil = /Gold/.test(c.parallel) ? ['#fff2b0', '#d9a514', '#fff7d1'] : c.parallel !== 'Base' ? ['#d8f3ff', '#ffd9f4', '#e2ffd9'] : null;
  const edge = /Gold/.test(c.parallel) ? '#e3b632' : foil ? '#cfd6df' : old ? '#f3ead3' : '#ffffff';
  const light = b === '#111111' || b === '#101820' || b === '#34302b' ? '#ffffff' : b;
  const last = c.name.replace(/ (Jr|Sr|II|III)\.?$/, '').split(' ').at(-1);
  const svg = `<svg viewBox="0 0 250 350" role="img" aria-label="Illustration of ${esc(cardName(c))}, not a photo of the card">
<defs><clipPath id="${id}c"><rect x="13" y="13" width="224" height="324" rx="${old ? 2 : 8}"/></clipPath>${foil ? `<linearGradient id="${id}f" x1="0" y1="0" x2="1" y2="1">${foil.map((f, i) => `<stop offset="${i / 2}" stop-color="${f}"/>`).join('')}</linearGradient>` : ''}</defs>
<rect width="250" height="350" rx="10" fill="${edge}"/><g clip-path="url(#${id}c)"><rect x="13" y="13" width="224" height="324" fill="${a}"/>
${old ? `<circle cx="125" cy="150" r="104" fill="${light}" opacity=".9"/>` : `<path d="M13 250 237 90V13H13z" fill="#fff" opacity=".1"/><path d="M13 262 237 102v34L13 296z" fill="${light}" opacity=".9"/>`}
${foil ? `<rect x="13" y="13" width="224" height="324" fill="url(#${id}f)" opacity=".42"/>` : ''}
<g transform="translate(-10 -6)"><path d="M58 192C50 112 106 74 160 82c46 7 66 44 63 82l-32 5c-11 2-14 9-12 20l4 28c-32 20-84 20-108 6-12-8-16-17-17-31z" fill="${old ? a : '#fff'}"/><path d="M58 192c2-40 18-66 40-82-14 34-14 76 0 118-14-1-39-14-40-36z" fill="#000" opacity=".16"/><path d="M92 101C118 78 172 74 200 104" fill="none" stroke="${old ? '#fff' : a}" stroke-width="13"/><circle cx="138" cy="183" r="10" fill="#000" opacity=".35"/><path d="M180 184l58 5-7 46-50-14M182 204l53 6M212 187l-4 41" fill="none" stroke="${old ? '#3b3b3b' : '#dfe3ea'}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/></g>
<rect x="13" y="272" width="224" height="65" fill="${old ? '#f3ead3' : '#0d0f1c'}"/></g>
<text x="24" y="38" class="at" fill="#fff" font-size="19">${c.year}</text>${c.rc ? `<path d="M202 20h26v20l-13 8-13-8z" fill="#ffd429"/><text x="215" y="37" text-anchor="middle" class="at" fill="#0d0f1c" font-size="14">RC</text>` : ''}
<text x="125" y="303" text-anchor="middle" class="at" fill="${old ? '#241d10' : '#fff'}" font-size="${last.length > 10 ? 24 : 30}">${esc(last.toUpperCase())}</text><text x="125" y="325" text-anchor="middle" class="at" fill="${old ? '#241d10' : '#ffd429'}" font-size="14">${esc(c.product)}${c.number ? ' #' + esc(c.number) : ''}</text></svg>`;
  return grade && grade !== 'Raw' ? `<div class="slab"><div class="flip"><span>${esc(c.year + ' ' + c.product)}<br>${esc(c.name)}</span><b>${esc(grade)}</b></div>${svg}</div>` : `<div class="loose">${svg}</div>`;
}

export function sparkline(v, label = 'Price trend') {
  if (!v || v.length < 2) return '<svg class="spark" viewBox="0 0 100 32"></svg>';
  const lo = Math.min(...v), hi = Math.max(...v), y = (x) => 29 - ((x - lo) / (hi - lo || 1)) * 26;
  const d = v.map((x, i) => `${i ? 'L' : 'M'}${((i / (v.length - 1)) * 100).toFixed(1)} ${y(x).toFixed(1)}`).join('');
  return `<svg class="spark" viewBox="0 0 100 32" preserveAspectRatio="none" role="img" aria-label="${label}, from ${money(v[0])} to ${money(v.at(-1))}"><path d="${d}" vector-effect="non-scaling-stroke"/></svg>`;
}

const search = (big, id) => `<form class="search${big ? ' wide' : ''}" action="${link('search')}" role="search"><input id="${id}" name="q" type="search" autocomplete="off" spellcheck="false" placeholder="Player, set, year or card number" aria-label="Search players and cards" role="combobox" aria-expanded="false" aria-controls="${id}-list" aria-autocomplete="list"><button>Search</button><div class="drop" id="${id}-list" role="listbox" hidden></div></form>`;
const NAV = [['check', 'Deal checker'], ['movers', 'Movers'], ['deals', 'Below market'], ['players', 'Players'], ['sets', 'Sets'], ['watchlist', 'Watchlist'], ['alerts', 'Alerts'], ['collection', 'My collection']];
export function frame(page, main, d) {
  return `<a class="skip" href="#main">Skip to content</a>${d.mode === 'demo' ? '<p class="sample"><b>Sample data.</b> The players and cards are real. Every price, sale and listing here is made up until a live feed is connected.</p>' : ''}
<header class="top"><div class="wrap"><a class="logo" href="${link('home')}">${SITE}</a><nav aria-label="Main">${NAV.map(([k, n]) => `<a href="${link(k)}"${k === page ? ' aria-current="page"' : ''} data-nav="${k}">${n}</a>`).join('')}${d.accounts ? `<a href="${link('account')}" id="accountlink"${page === 'account' ? ' aria-current="page"' : ''}>Sign in</a>` : ''}</nav>${page === 'home' ? '' : search(false, 'q')}</div></header>
<main id="main">${main}</main>
<footer><div class="wrap"><p><b>${SITE}</b> tracks football card prices. Card pictures are illustrations. Not affiliated with the NFL, any card maker, grader or marketplace.</p><p><a href="${link('about')}">How prices work and where they come from</a></p></div></footer>`;
}

const mini = (r, mid, right) => `<a class="mini" href="${link('card', r.slug)}">${art(r)}<span class="who"><b>${esc(r.name)}</b><small>${esc(`${r.year} ${r.product}`)}${r.number ? ' #' + esc(r.number) : ''}</small><small>${esc(version(r))} · ${esc(r.grade)}</small></span>${mid}<span class="num">${right}</span></a>`;
const empty = (t, p) => `<div class="empty"><h2>${t}</h2><p>${p}</p></div>`;

const V = {
  home(d) {
    const f = d.featured, st = d.stats;
    return `<section class="hero"><div class="wrap"><div><h1>Know what the card is worth before you buy it</h1><p>Search any football player. See what each version sells for, raw or graded, and how the price has moved.</p>${search(true, 'hq')}
<p class="acts more"><a class="btn solid" href="${link('check')}">Buying, selling or trading? Check the deal</a></p>
<p class="chips">${d.popular.slice(0, 6).map((p) => `<a href="${link('player', p.slug)}">${esc(p.name)}</a>`).join('')}</p></div>
${f ? `<a class="feature" href="${link('card', f.slug)}">${art(f, f.grade)}<span><small>${esc(cardName(f))}</small><small>${esc(version(f))} · ${esc(f.grade)}</small><strong>${money(f.price)}</strong>${sparkline(f.spark, 'Price over one year')}<small>One year · ${change(f.chg30)} in 30 days</small></span></a>` : ''}</div></section>
<section class="strip"><div class="wrap"><p><b>${st.players.toLocaleString('en-US')}</b> players</p><p><b>${st.cards.toLocaleString('en-US')}</b> cards tracked</p><p><b>${st.sales.toLocaleString('en-US')}</b> ${d.mode === 'demo' ? 'sample ' : ''}sales</p><p><b>${st.listings.toLocaleString('en-US')}</b> ${d.mode === 'demo' ? 'sample ' : ''}listings</p></div></section>
${d.up.length ? `<section class="wrap two"><div><h2>Climbing this month</h2>${d.up.map((r) => mini(r, sparkline(r.spark), `<b>${money(r.price)}</b>${change(r.chg30)}`)).join('')}</div><div><h2>Falling this month</h2>${d.down.map((r) => mini(r, sparkline(r.spark), `<b>${money(r.price)}</b>${change(r.chg30)}`)).join('')}</div></section><p class="wrap more"><a class="btn" href="${link('movers')}">See all movers</a></p>` : `<div class="wrap">${empty('No prices yet', 'Connect a feed or import sales to start tracking. Player search and the live marketplace links already work.')}</div>`}
${d.deals.length || d.sales.length ? `<section class="wrap two"><div><h2>Listed below market</h2>${d.deals.map((r) => mini(r, `<span class="tag">${Math.round((1 - r.ask / r.price) * 100)}% under</span>`, `<b>${money(r.ask)}</b><small>market ${money(r.price)}</small>`)).join('')}</div><div><h2>Latest sales</h2>${d.sales.slice(0, 6).map((r) => mini(r, `<span class="src">${esc(source(r.source))}</span>`, `<b>${money(r.price)}</b><small>${day(r.t)}</small>`)).join('')}</div></section>` : ''}`;
  },
  check: () => `<section class="wrap page check"><h1>Is it a good deal?</h1><div class="cols"><div><div class="modes" role="group" aria-label="What are you doing?"><button data-mode="buy" aria-pressed="true">Buy</button><button data-mode="sell" aria-pressed="false">Sell</button><button data-mode="trade" aria-pressed="false">Trade</button></div>
<div id="one"><button id="pick"><span><b>Pick a card</b><small>Search by player, set or year</small></span><u>Search</u></button><div id="dealgrades" role="group" aria-label="Grade"></div><label id="asklabel" for="ask">What does the seller want?</label><div class="ask"><button data-step="-500" aria-label="5 dollars less">−5</button><span>$<input id="ask" inputmode="decimal" autocomplete="off" maxlength="10"></span><button data-step="500" aria-label="5 dollars more">+5</button></div></div>
<div id="both" hidden>${[['give', 'You give'], ['get', 'You get']].map(([k, n]) => `<div class="side"><h2>${n}<span id="${k}total"></span></h2><ul id="${k}list"></ul><div class="acts"><button class="btn" data-add="${k}">Add a card</button><span class="cash">$<input id="${k}cash" inputmode="decimal" autocomplete="off" maxlength="10" placeholder="cash" aria-label="${n} in cash, in US dollars"></span></div></div>`).join('')}</div></div>
<div><div id="answer" aria-live="polite"><noscript><p>Turn on JavaScript to check a deal.</p></noscript></div><div id="next"></div>
<details><summary>How the verdict works</summary><p><b>Buying.</b> Good is at least 10% under the market price. Fair runs up to 5% over it.</p><p><b>Selling.</b> Fair is 85% to 90% of the market price, and good is anything above that. We also show about what you would keep from an eBay sale, after its 13.25% card fee, a small order fee and about $5 postage.</p><p><b>Trading.</b> Both sides count at market price, plus cash. Within 5% is even.</p><p>Condition matters, so look closely at any card that is not graded. <a href="${link('about')}">How market prices work</a></p></details></div></div></section>`,
  movers: (d) => `<section class="wrap page"><h1>Movers</h1><p class="lede">Cards whose market price changed most. Only cards with at least three sales in the last 30 days count.</p>
<div class="bar"><fieldset><legend>Period</legend>${[['chg7', '7 days'], ['chg30', '30 days'], ['chg90', '90 days']].map(([v, n]) => `<label><input type="radio" name="period" value="${v}"${v === 'chg30' ? ' checked' : ''}><span>${n}</span></label>`).join('')}</fieldset>
<fieldset><legend>Direction</legend>${[['up', 'Up'], ['down', 'Down']].map(([v, n], i) => `<label><input type="radio" name="dir" value="${v}"${i ? '' : ' checked'}><span>${n}</span></label>`).join('')}</fieldset>
<label class="sel">Minimum price<select id="min"><option value="0">Any</option><option value="1000" selected>$10</option><option value="5000">$50</option><option value="25000">$250</option><option value="100000">$1,000</option></select></label></div><div id="list">${moverRows(d.rows, 'chg30', 'up', 1000)}</div></section>`,
  deals: (d) => `<section class="wrap page"><h1>Listed below market</h1><p class="lede">Buy-now listings priced at least 5% under the market price, shipping included. Check the card's condition before you buy: a cheap raw card is often cheap for a reason.</p>${d.rows.length ? `<div class="grid2">${d.rows.map((r) => mini(r, `<span class="tag">${Math.round((1 - r.ask / r.price) * 100)}% under</span>`, `<b>${money(r.ask)}</b><small>market ${money(r.price)}</small>`)).join('')}</div>` : empty('Nothing under market right now', 'This fills up once live listings and enough sales are in.')}</section>`,
  players: (d) => `<section class="wrap page"><h1>Players</h1><p class="lede">Browse by last name.</p><p class="letters">${[...'abcdefghijklmnopqrstuvwxyz'].map((l) => `<a href="${link('players', l)}"${l === d.letter ? ' aria-current="page"' : ''}>${l.toUpperCase()}</a>`).join('')}</p><ul class="names">${d.rows.map((p) => `<li><a href="${link('player', p.slug)}">${esc(p.name)}</a> <small>${esc([p.pos, years(p)].filter(Boolean).join(', '))}</small></li>`).join('')}</ul></section>`,
  player(d) {
    const p = d.player, [a] = team(p.team), t = team(p.team)[2];
    const facts = [p.pos, t, years(p), p.college, p.draft_pick ? `Drafted ${p.draft_year}, round ${p.draft_round}, pick ${p.draft_pick}` : ''].filter(Boolean);
    const uniq = (k) => [...new Set(d.cards.map((c) => c[k]))].sort();
    return `<section class="band" style="--team:${a}"><div class="wrap"><h1>${esc(p.name)}</h1><p>${facts.map(esc).join(' · ')}</p></div></section><section class="wrap page">
${d.cards.length ? `<h2>${d.cards.length} ${d.cards.length === 1 ? 'card' : 'cards'} tracked</h2><div class="bar">${pick('fyear', 'Year', uniq('year'))}${pick('fproduct', 'Set', uniq('product'))}${pick('fparallel', 'Version', uniq('parallel'))}
<label class="sel">Sort by<select id="fsort"><option value="price">Highest price</option><option value="low">Lowest price</option><option value="year">Year</option><option value="chg">30-day change</option></select></label><label class="chk"><input type="checkbox" id="frc"> Rookie cards</label><label class="chk"><input type="checkbox" id="fau"> Autographs</label></div><div id="list">${cardGrid(d.cards, 'price')}</div>`
      : empty('No cards tracked yet', `We don't have a card catalogued for ${esc(p.name)} yet. Use the searches below to see what is for sale right now.`)}
<h2>Search ${esc(p.name)} on live marketplaces</h2>${live(`${p.name} football card`)}</section>`;
  },
  sets: (d) => { const by = Map.groupBy ? Map.groupBy(d.rows, (r) => r.year) : d.rows.reduce((m, r) => m.set(r.year, [...(m.get(r.year) || []), r]), new Map());
    return `<section class="wrap page"><h1>Sets</h1><p class="lede">Sets with at least one tracked card.</p>${[...by].map(([y, rs]) => `<div class="year"><h2>${y}</h2><ul>${rs.map((r) => `<li><a href="${link('set', r.slug)}">${esc(r.product)}</a> <small>${r.cards} ${r.cards === 1 ? 'card' : 'cards'}</small></li>`).join('')}</ul></div>`).join('')}</section>`; },
  set: (d) => `<section class="wrap page"><h1>${esc(`${d.set.year} ${d.set.product}`)}</h1><p class="lede">${d.cards.length} tracked ${d.cards.length === 1 ? 'card' : 'cards'} from this set.</p>${cardGrid(d.cards, 'number')}</section>`,
  watchlist: (d) => `<section class="wrap page"><h1>Watchlist</h1><p class="lede" id="saved">${savedNote(null, d.accounts)}</p><div id="watch">${empty('Nothing saved yet', 'Open a card and choose Watch this card.')}</div></section>`,
  alerts: (d) => `<section class="wrap page"><h1>Price alerts</h1><p class="lede">Pick a card and the price you are waiting for. When it drops that low, it is marked here and the number beside Alerts goes up. They are checked each time you open the site. <span id="saved">${savedNote(null, d.accounts)}</span></p><div id="alerts">${alertRows([])}</div>
<h2>Add an alert</h2><p>Find the card, open its page and choose Set a price alert.</p>${search(true, 'aq')}</section>`,
  collection: (d) => `<section class="wrap page"><h1>My collection</h1><p class="lede">The cards you own, what you paid, and what they sell for now. Record deals made in person too, such as at a card show. Your prices and notes never change the market prices. <span id="saved">${savedNote(null, d.accounts)}</span></p><div id="owned">${collectionRows([])}</div>
<h2>Add a card</h2><p>Find the card, open its page and choose Add to my collection.</p>${search(true, 'cq')}
<h2>Import from a spreadsheet</h2><p>Add many cards at once from an Excel (.xlsx) or CSV file. In Google Sheets or Numbers, download or export your sheet as one of those first. Put one card on each row, with column names in the first row, such as Card, Grade, Quantity, Price paid and Date bought. You check every match before anything is added.</p><p class="acts"><button class="btn" id="sheet">Choose a spreadsheet</button><button class="btn" id="sheetexample">Download an example</button><input type="file" id="sheetfile" accept=".xlsx,.csv,.tsv,.txt,text/csv" aria-label="Spreadsheet to import" hidden></p><p id="sheetnote" role="status"></p><div id="sheetrows"></div>
<h2>Backup</h2><p>Download a copy to keep it safe or move it to another device. Without an account, clearing your browser's data also clears your collection.</p><p class="acts"><button class="btn" id="backup">Download a copy</button><button class="btn" id="restore">Load a copy</button><input type="file" id="restorefile" accept=".json,application/json" aria-label="Collection copy to load" hidden></p><p id="backupnote" role="status"></p></section>`,
  account: () => `<section class="wrap page"><h1 id="accounthead">Your account</h1><div id="account"><noscript><p>Turn on JavaScript to sign in.</p></noscript></div></section>`,
  search: (d) => `<section class="wrap page"><h1>Results for “${esc(d.q)}”</h1>${d.players.length ? `<h2>Players</h2><ul class="names">${d.players.map((p) => `<li><a href="${link('player', p.slug)}">${esc(p.name)}</a> <small>${esc([p.pos, years(p), p.cards ? `${p.cards} cards` : ''].filter(Boolean).join(', '))}</small></li>`).join('')}</ul>` : ''}${d.cards.length ? `<h2>Cards</h2>${cardGrid(d.cards)}` : ''}${d.players.length || d.cards.length ? '' : empty('No match', 'Check the spelling, or try just the last name.')}${d.q ? `<h2>Search live marketplaces</h2>${live(d.q)}` : ''}</section>`,
  card(d) {
    const c = d.card, g = [...d.grades].sort((a, b) => gradeSort(a.grade, b.grade)), main = mainGrade(d.grades)?.grade ?? 'Raw';
    return `<section class="band" style="--team:${team(c.team)[0]}"><div class="wrap"><p><a href="${link('player', c.player)}">${esc(c.name)}</a> / <a href="${link('set', c.set)}">${esc(`${c.year} ${c.product}`)}</a></p><h1>${esc(cardName(c))}</h1><p class="chips"><span>${esc(version(c))}</span>${c.rc ? '<span>Rookie card</span>' : ''}${c.run ? `<span>${c.run} made</span>` : ''}${c.verified ? '' : '<span>Added from a listing, not yet checked</span>'}</p></div></section>
<section class="wrap cardpage"><aside><div id="art">${art(c, main)}</div><button class="btn" id="watchbtn" data-slug="${esc(c.slug)}" aria-pressed="false">Watch this card</button><a class="btn" id="dealbtn" href="${link('check')}">Check a deal</a><button class="btn" id="alertbtn">Set a price alert</button><button class="btn" id="ownbtn">Add to my collection</button><p id="alertnote" role="status"></p><p id="ownnote" role="status"></p></aside><div>
${g.length ? `<div class="grades" role="group" aria-label="Grade">${g.map((x) => `<button data-grade="${esc(x.grade)}" aria-pressed="${x.grade === main}"><span>${esc(x.grade)}</span><b>${money(x.price)}</b></button>`).join('')}</div>` : ''}<div id="panel">${panel(d, main)}</div></div></section>
${d.siblings.length ? `<section class="wrap page"><h2>More ${esc(c.name)} cards</h2>${cardGrid(d.siblings)}</section>` : ''}`;
  },
  about: (d) => `<section class="wrap page prose"><h1>How prices work</h1>
<h2>Market price</h2><p>It answers one question: what would this exact card, in this exact grade, sell for today?</p><ul><li>Only finished sales count. Asking prices never do.</li><li>Every version and every grade is priced on its own. A PSA 10 never affects a PSA 9.</li><li>Shipping is included, because a $20 card with $5 shipping cost the buyer $25.</li><li>Newer sales count more than older ones. Busy cards use the last two weeks; slow cards look back up to a year.</li><li>A sale far from every sale around it is left out. If three or more in a row agree on a new level, the price has really moved and they count.</li></ul>
<h2>Confidence</h2><ul><li><b>High:</b> at least eight sales in 30 days at similar prices.</li><li><b>Medium:</b> at least three sales in 90 days.</li><li><b>Low:</b> fewer than that. Treat it as a hint.</li></ul>
<h2>Where the data comes from</h2><div class="scroll"><table class="stack"><thead><tr><th>Source</th><th>Status</th><th>Notes</th></tr></thead><tbody>${d.coverage.map((r) => `<tr>${r.map((x, i) => (i ? `<td>${esc(x)}</td>` : `<th scope="row">${esc(x)}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>
<h2>What is not covered</h2><p>Private sales, cash deals at shows, and marketplaces that don't share data. You can record your own deals in My collection, but they are only for you and never count towards a market price. When a shop's card goes out of stock we show it as a likely sale and keep it out of the price.</p><p>Player list: every NFL player since 1920 in the free <a href="https://github.com/nflverse/nflverse-data">nflverse</a> data (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>), adapted, with a few corrections of our own.</p></section>`,
  missing: () => `<section class="wrap page">${empty('Page not found', `Try a search, or go back to the <a href="${link('home')}">home page</a>.`)}</section>`,
};
/** Where a person's lists are kept. a comes from account() in sync.js, or is null when signed out. */
export function savedNote(a, accounts, state, problem) {
  if (!a) return accounts ? `Saved in this browser only. <a href="${link('account')}">Sign in</a> to have it on your other devices.` : 'Saved in this browser only.';
  if (a.out) return `You were signed out, so new changes stay in this browser. <a href="${link('account')}">Sign in again</a>.`;
  if (problem) return `Saved in this browser, but not in your account. ${esc(problem)}`;
  return state === 'failed' ? 'Saved in this browser. It could not reach your account just now and will try again.' : state === 'done' ? 'Saved to your account.' : 'Saving to your account…';
}
const field = (label, attrs, hint) => `<label>${label}<input ${attrs} required>${hint ? `<small>${hint}</small>` : ''}</label>`;
const EMAIL = (v) => field('Email', `name="email" type="email" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="200" value="${esc(v)}"`);
const NEWPASS = (name, label = 'Password') => field(label, `name="${name}" type="password" autocomplete="new-password" minlength="10" maxlength="200"`, 'At least 10 characters. A few words together works well.');
const NOWPASS = (label) => field(label, 'name="password" type="password" autocomplete="current-password" maxlength="200"');
const form = (act, fields, button, extra = '') => `<form class="form" data-form="${act}">${fields}<p class="down" role="alert"></p><p class="acts"><button class="btn solid">${button}</button>${extra}</p></form>`;
const tab = (act, text) => `<button class="btn" type="button" data-show="${act}">${text}</button>`;
/** The signed-out account page. which is signin, signup or recover; waiting is how many entries this browser already holds. */
export function signForms(which, email = '', waiting = 0) {
  const join = waiting ? `<p>What is already saved in this browser will be added to your account.</p>` : '';
  return {
    signin: `<h2>Sign in</h2>${join}${form('signin', EMAIL(email) + NOWPASS('Password'), 'Sign in', tab('recover', 'Forgot password'))}<h2>New here?</h2><p>A free account keeps your collection, watchlist and price alerts the same on your computer and phone.</p>${tab('signup', 'Create an account')}`,
    signup: `<h2>Create an account</h2><p>It is free, and keeps your collection, watchlist and price alerts the same on your computer and phone.</p>${join}${form('signup', EMAIL(email) + NEWPASS('password'), 'Create account', tab('signin', 'I have an account'))}<p class="src">What you save, including what you paid and your notes, is stored on this site and shown only to you. You can delete it at any time.</p>`,
    recover: `<h2>Reset your password</h2><p>Use the recovery code you were given when you made your account. This signs out your other devices.</p>${form('recover', EMAIL(email) + field('Recovery code', 'name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40"') + NEWPASS('password', 'New password'), 'Set new password', tab('signin', 'Back to sign in'))}`,
  }[which];
}
export const codeBox = (code) => `<div class="empty"><h2>Save your recovery code</h2><p>This is the only way back in if you forget your password. Write it down or keep it with your passwords. It will not be shown again.</p><p class="code">${esc(code)}</p><p class="acts"><button class="btn solid" id="codedone">I saved it</button><button class="btn" id="codecopy">Copy</button></p></div>`;
export const accountHome = (a) => `<p>Signed in as <b>${esc(a.email)}</b>.</p><p id="saved" role="status">${savedNote(a, true)}</p><p class="acts"><a class="btn solid" href="${link('collection')}">My collection</a><button class="btn" id="signout">Sign out</button></p><p class="src">Signing out also takes your collection, watchlist and alerts out of this browser. They stay in your account.</p><p class="down" role="alert" id="outerror"></p>
<h2>Security</h2><details><summary>Change password</summary>${form('password', NOWPASS('Password now') + NEWPASS('next', 'New password'), 'Change password')}</details>
<details><summary>Get a new recovery code</summary><p>The old code stops working.</p>${form('recovery', NOWPASS('Password'), 'Get a new code')}</details>
<details><summary>Delete my account</summary><p>This deletes your account and everything saved in it for good, on every device. To keep a copy, download one from My collection first.</p>${form('delete', NOWPASS('Password'), 'Delete my account')}</details><p id="accountnote" role="status"></p>`;
const years = (p) => (p.first ? (p.first === p.last ? `${p.first}` : `${p.first}–${p.last ?? ''}`) : '');
const pick = (id, label, vals) => `<label class="sel">${label}<select id="${id}"><option value="">All</option>${vals.map((v) => `<option>${esc(v)}</option>`).join('')}</select></label>`;
const live = (q) => `<ul class="live">${liveLinks(q).map(([n, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a></li>`).join('')}</ul>`;

export function moverRows(rows, key, dir, min) {
  const r = rows.filter((x) => x[key] != null && x.price >= min && (dir === 'up' ? x[key] > 0 : x[key] < 0)).sort((a, b) => (dir === 'up' ? b[key] - a[key] : a[key] - b[key])).slice(0, 60);
  return r.length ? `<div class="grid2">${r.map((x) => mini(x, `<span class="src">${x.n30} sales in 30 days</span>`, `<b>${money(x.price)}</b>${change(x[key])}`)).join('')}</div>` : empty('No movers match', 'Try a lower minimum price or another period.');
}
export function cardGrid(cards, sort) {
  const top = (c) => mainGrade(c.grades.filter((g) => g.price != null));
  const s = { price: (a, b) => (top(b)?.price ?? -1) - (top(a)?.price ?? -1), low: (a, b) => (top(a)?.price ?? 1e12) - (top(b)?.price ?? 1e12), year: (a, b) => a.year - b.year, chg: (a, b) => (top(b)?.chg30 ?? -9) - (top(a)?.chg30 ?? -9) }[sort];
  const list = s ? [...cards].sort(s) : cards;
  return list.length ? `<div class="cards">${list.map((c) => { const g = top(c), raw = c.grades.find((x) => x.grade === 'Raw');
    return `<a class="tile" href="${link('card', c.slug)}">${art(c)}<b>${esc(`${c.year} ${c.product}`)}${c.number ? ' #' + esc(c.number) : ''}</b><small>${esc(c.name)} · ${esc(version(c))}</small>${g ? `<span class="row"><span>${esc(g.grade)}</span><strong>${money(g.price)}</strong></span>${raw && raw !== g ? `<span class="row"><span>Raw</span><span>${money(raw.price)}</span></span>` : ''}<span class="row"><span>30 days</span>${change(g.chg30)}</span>` : '<span class="row"><span>No sales yet</span></span>'}</a>`; }).join('')}</div>` : empty('No cards match', 'Clear a filter to see more.');
}

const gainText = (c, p) => (c == null ? '<span class="flat">–</span>' : c === 0 ? '<span class="flat">$0.00</span>' : `<span class="${c > 0 ? 'up' : 'down'}"><i aria-hidden="true">${c > 0 ? '▲' : '▼'}</i><span class="sr">${c > 0 ? 'up' : 'down'} </span>${money(Math.abs(c))}${p == null ? '' : ` (${pct(p)})`}</span>`);
const cardsN = (n) => `${n.toLocaleString('en-US')} ${n === 1 ? 'card' : 'cards'}`;
const WAY = { person: 'In person', online: 'Online' };
const dealText = (d) => { const t = [WAY[d.via], d.note].filter(Boolean).join(', '); return t ? `<small>${esc(t)}</small>` : ''; };
const each = (r, v) => (r.qty > 1 && v != null ? `<small>${money(v / r.qty)} each</small>` : '');
const ownedCard = (r) => (r.card ? `<a href="${link('card', r.card.slug)}">${art(r.card)}<span>${esc(cardName(r.card))}<small>${esc(version(r.card))}</small></span></a>` : `<span>${esc(r.label)}<small>Not in the card list right now</small></span>`);
const paidCell = (r) => `<td class="r">${r.cost == null ? 'not entered' : money(r.cost)}${each(r, r.cost)}${r.bought == null ? '' : `<small>${day(r.bought)}</small>`}${dealText(r)}</td>`;
/** The totals and tables on the collection page. all comes from valued() and includes sold cards. */
export function collectionRows(all, mode) {
  const rows = all.filter((r) => !r.sale), sold = soldTable(soldRows(all));
  if (!rows.length) return sold ? empty('No cards right now', 'Every card you added is marked as sold. Search below to add another.') + sold : empty('No cards yet', 'Search for a card you own below to add the first one.');
  const t = totals(rows), sample = mode === 'demo' ? 'Sample value' : 'Value now';
  const left = [t.noValue ? `${cardsN(t.noValue)} with no market price yet` : '', t.noCost ? `${cardsN(t.noCost)} with no price paid` : ''].filter(Boolean);
  return `<div class="read own"><div><p>${sample}</p><strong class="big">${money(t.value)}</strong></div><dl><div><dt>Cards</dt><dd>${t.qty.toLocaleString('en-US')}</dd></div><div><dt>You paid</dt><dd>${money(t.cost)}</dd></div><div><dt>Gain or loss</dt><dd>${gainText(t.gain, t.pct)}</dd></div></dl></div>
${left.length ? `<p class="src">Gain or loss leaves out ${left.join(' and ')}.</p>` : ''}${mode === 'demo' ? '<p class="src">Values are made up until real prices are connected. What you paid is your own number.</p>' : ''}
<div class="bar tight"><h2>${mode === 'demo' ? 'Sample value over time' : 'Value over time'}</h2><fieldset><legend>Range</legend>${[['30', '1M'], ['90', '3M'], ['180', '6M'], ['365', '1Y']].map(([v, n]) => `<label><input type="radio" name="range" value="${v}"><span>${n}</span></label>`).join('')}</fieldset></div><div class="chart" id="valuechart"><p class="cap">Loading the chart…</p></div>
<h2>Your cards</h2><div class="scroll"><table class="stack owned"><thead><tr><th>Card</th><th>Grade</th><th class="r">Quantity</th><th class="r">You paid</th><th class="r">${sample}</th><th class="r">Gain or loss</th><th><span class="sr">Change</span></th></tr></thead><tbody>${rows.map((r) => { const label = `${esc(r.label)}, ${esc(r.grade)}`;
    return `<tr><th scope="row">${ownedCard(r)}</th><td>${esc(r.grade)}</td><td class="r">${r.qty}</td>${paidCell(r)}<td class="r">${r.value == null ? 'no price yet' : `<b>${money(r.value)}</b>${each(r, r.value)}${r.confidence === 'low' ? '<small>low confidence</small>' : ''}`}</td><td class="r">${gainText(r.gain, r.cost ? r.gain / r.cost : null)}</td><td class="r"><span class="acts"><button class="btn" data-sell="${esc(r.id)}" aria-label="Record a sale of ${label}">Record sale</button><button class="btn" data-edit="${esc(r.id)}" aria-label="Edit ${label}">Edit</button></span></td></tr>`; }).join('')}</tbody></table></div>${sold}`;
}
/** Cards the person has sold. rows come from soldRows(). */
function soldTable(rows) {
  if (!rows.length) return '';
  const t = soldTotals(rows);
  return `<h2>Sold cards</h2><p>${cardsN(t.qty)} sold for ${money(t.got)}. ${t.profit == null ? 'Enter what you paid to see your profit.' : `Profit or loss: ${gainText(t.profit, t.pct)}${t.noCost ? `, leaving out ${cardsN(t.noCost)} with no price paid` : ''}`}</p>
<div class="scroll"><table class="stack owned"><thead><tr><th>Card</th><th>Grade</th><th class="r">Quantity</th><th class="r">You paid</th><th class="r">Sold for</th><th class="r">Profit or loss</th><th><span class="sr">Change</span></th></tr></thead><tbody>${rows.map((r) => `<tr><th scope="row">${ownedCard(r)}</th><td>${esc(r.grade)}</td><td class="r">${r.qty}</td>${paidCell(r)}<td class="r"><b>${money(r.got)}</b>${each(r, r.got)}<small>${day(r.sale.date)}</small>${dealText(r.sale)}</td><td class="r">${gainText(r.profit, r.cost ? r.profit / r.cost : null)}</td><td class="r"><button class="btn" data-sale="${esc(r.id)}" aria-label="Edit the sale of ${esc(r.label)}, ${esc(r.grade)}">Edit sale</button></td></tr>`).join('')}</tbody></table></div>`;
}
/** The check before an import. Each row is one from readSheet() plus what the card finder said: {card, reason, options, grade, already, pick}. */
export function importRows(rows, unused) {
  const ready = rows.filter((r) => r.pick).length, name = (c) => `${cardName(c)} ${version(c)}`, last = unused.length ? ` Columns not used: ${esc(unused.join(', '))}.` : '';
  return `<p>Tick the rows to add. Rows that did not match one card for certain are never guessed; choose the card yourself where a list is offered.${last}</p>
<div class="scroll"><table class="stack"><thead><tr><th>Add</th><th>In your spreadsheet</th><th>Card on this site</th><th>Grade</th><th class="r">Quantity</th><th class="r">Paid for each</th><th>Date bought</th></tr></thead><tbody>${rows.map((r, i) => { const can = !r.problem && r.card, why = r.problem ?? r.reason;
    return `<tr${can || r.options?.length ? '' : ' class="off"'}><td><label class="chk"><input type="checkbox" data-row="${i}" aria-label="Add ${esc(r.text)}"${r.pick ? ' checked' : ''}${can ? '' : ' disabled'}></label></td><td>${esc(r.text || '(empty)')}</td><td>${why && !r.problem && r.options?.length ? `<select data-choose="${i}" aria-label="Card for ${esc(r.text)}"><option value="">Choose the card, or leave out</option>${r.options.map((c) => `<option value="${esc(c.slug)}"${r.card?.slug === c.slug ? ' selected' : ''}>${esc(name(c))}</option>`).join('')}</select>` : can ? esc(name(r.card)) : 'Not added'}${[why, r.already ? 'already in your collection' : '', ...r.notes].filter(Boolean).map((n) => `<small>${esc(n[0].toUpperCase() + n.slice(1))}</small>`).join('')}</td><td>${r.problem ? '–' : esc(r.grade)}</td><td class="r">${Number.isFinite(r.qty) ? r.qty : '–'}</td><td class="r">${r.paid == null ? 'not entered' : money(r.paid)}</td><td>${r.bought == null ? 'not entered' : day(r.bought)}</td></tr>`; }).join('')}</tbody></table></div>
<p class="acts more"><button class="btn solid" id="sheetadd"${ready ? '' : ' disabled'}>${ready ? `Add ${ready} ${ready === 1 ? 'row' : 'rows'} to my collection` : 'Nothing ticked yet'}</button><button class="btn" id="sheetcancel">Close this list</button></p>`;
}
/** The alerts page. rows come from checked(); reached ones are listed first. */
export function alertRows(rows, mode) {
  if (!rows.length) return empty('No alerts yet', 'Search for a card below to set the first one.');
  const demo = mode === 'demo', hits = rows.filter((r) => r.reached), rest = rows.filter((r) => !r.reached);
  const row = (r) => { const c = r.card, o = r.offer, b = (on, v) => (on ? `<b>${v}</b>` : v);
    const why = r.reached ? `<span class="tag">Price reached</span><small>${[r.byOffer ? 'listing' : '', r.byMarket ? 'market price' : ''].filter(Boolean).join(' and ')} at or under yours</small>` : !c || (r.market == null && !o) ? 'No price yet' : `Waiting<small>${money(Math.min(r.market ?? Infinity, o?.ask ?? Infinity) - r.target)} to go</small>`;
    return `<tr${r.reached ? ' class="best"' : ''}><th scope="row">${c ? `<a href="${link('card', c.slug)}">${art(c)}<span>${esc(cardName(c))}<small>${esc(version(c))}</small></span></a>` : `<span>${esc(r.label)}<small>Not in the card list right now</small></span>`}</th><td>${esc(r.grade)}</td><td class="r">${money(r.target)}</td><td class="r">${r.market == null ? 'no price yet' : b(r.byMarket, money(r.market))}${r.market != null && r.confidence === 'low' ? '<small>low confidence</small>' : ''}</td><td class="r">${o ? `${b(r.byOffer, money(o.ask))}<small>${o.url ? `<a href="${esc(o.url)}" target="_blank" rel="noopener">${esc(source(o.source))}</a>` : esc(source(o.source))}</small>` : 'none found'}</td><td>${why}</td><td class="r"><button class="btn" data-edit="${esc(r.id)}" aria-label="Edit alert for ${esc(r.label)}, ${esc(r.grade)}">Edit</button></td></tr>`; };
  return `<p>${hits.length ? `<b>${hits.length} of ${rows.length}</b> ${rows.length === 1 ? 'alert has' : 'alerts have'} reached your price.` : 'Nothing has dropped to your price yet.'}${demo ? ' <span class="src">These are sample prices, made up until real prices are connected, so a reached alert is not a real deal.</span>' : ''}</p>
<div class="scroll"><table class="stack owned"><thead><tr><th>Card</th><th>Grade</th><th class="r">Your price</th><th class="r">${demo ? 'Sample market' : 'Market price'}</th><th class="r">${demo ? 'Sample listing' : 'Cheapest listing'}</th><th>Status</th><th><span class="sr">Change</span></th></tr></thead><tbody>${[...hits, ...rest].map(row).join('')}</tbody></table></div><p class="src">Listing prices are buy-now with shipping included. Listings that don't state shipping are left out.</p>`;
}
/** The form for setting or changing an alert. */
export const alertForm = (e, isNew) => `<form method="dialog"><h2>${isNew ? 'Set a price alert' : 'Edit alert'}</h2><p>${esc(e.label)}</p>
${gradePick(e.grade)}
<label>Tell me when it drops to, in US dollars<input name="target" inputmode="decimal" autocomplete="off" required aria-describedby="nowhint" value="${e.target == null ? '' : (e.target / 100).toFixed(2)}"><small id="nowhint"></small></label>
<p class="down" role="alert" id="ownerror"></p><p class="acts"><button class="btn solid" value="save">Save</button><button class="btn" type="button" data-act="cancel">Cancel</button>${isNew ? '' : '<button class="btn" type="button" data-act="remove">Remove alert</button>'}</p></form>`;
/** What the chosen grade costs today, shown under the target price. */
export const priceNow = (r, mode) => { const parts = [r.market != null ? `market price ${money(r.market)}` : '', r.offer ? `cheapest listing ${money(r.offer.ask)}` : ''].filter(Boolean); return parts.length ? `${mode === 'demo' ? 'Sample prices' : 'Right now'}: ${parts.join(', ')}.` : 'No price yet in this grade. The alert waits until there is one.'; };
const gradePick = (grade) => {
  const known = grade === 'Raw' || GRADES.some(([, gs]) => gs.includes(grade)), opt = (g, n = g) => `<option value="${esc(g)}"${g === grade ? ' selected' : ''}>${esc(n)}</option>`;
  return `<label>Grade<select name="grade">${opt('Raw', 'Raw (not graded)')}${known ? '' : opt(grade)}${GRADES.map(([g, gs]) => `<optgroup label="${g}">${gs.map((x) => opt(x)).join('')}</optgroup>`).join('')}</select></label>`;
};
/** How and where a deal was made. The same two fields serve buying and selling. */
const dealFields = (d, label) => `<label>${label} (optional)<select name="via"><option value="">Not entered</option>${Object.entries(WAY).map(([v, n]) => `<option value="${v}"${d.via === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
<label>Note (optional)<input name="note" maxlength="120" autocomplete="off" placeholder="Such as the card show or shop" value="${esc(d.note)}"></label>`;
/** The form for recording a sale, or changing one already recorded. row is one from valued(); today is a date field value. */
/** start fills in a new sale, such as the price from the deal checker. */
export function saleForm(r, mode, today, start = {}) {
  const s = r.sale ?? start, one = r.value == null ? null : r.value / r.qty;
  return `<form method="dialog"><h2>${r.sale ? 'Edit sale' : 'Record a sale'}</h2><p>${esc(r.label)}, ${esc(r.grade)}${r.sale && r.qty > 1 ? `, ${r.qty} cards` : ''}</p>
${r.sale || one == null ? '' : `<p class="src">${mode === 'demo' ? 'Sample market price, not a real one' : 'Market price now'}: ${money(one)}</p>`}
${r.sale || r.qty === 1 ? '' : `<label>How many did you sell?<input name="qty" type="number" inputmode="numeric" min="1" max="${r.qty}" step="1" required value="1"><small>You have ${r.qty}.</small></label>`}
<label>Price you got for each, in US dollars<input name="price" inputmode="decimal" autocomplete="off" required aria-describedby="pricehint" value="${s.price == null ? '' : (s.price / 100).toFixed(2)}"><small id="pricehint">Take off any fees or shipping you paid.</small></label>
<label>Date sold<input name="date" type="date" required max="${today}" value="${s.date == null ? today : dateField(s.date)}"></label>
${dealFields(s, 'How you sold it')}
<p class="down" role="alert" id="ownerror"></p><p class="acts"><button class="btn solid" value="save">Save</button><button class="btn" type="button" data-act="cancel">Cancel</button>${r.sale ? '<button class="btn" type="button" data-act="undo">Undo this sale</button>' : ''}</p></form>`;
}
/** The form for adding or changing an owned card. */
export function ownForm(e, isNew) {
  return `<form method="dialog"><h2>${isNew ? 'Add to my collection' : 'Edit card'}</h2><p>${esc(e.label)}</p>
${gradePick(e.grade)}
<label>How many<input name="qty" type="number" inputmode="numeric" min="1" max="9999" step="1" required value="${e.qty}"></label>
<label>Price paid for each, in US dollars<input name="paid" inputmode="decimal" autocomplete="off" aria-describedby="paidhint" value="${e.paid == null ? '' : (e.paid / 100).toFixed(2)}"><small id="paidhint">Include shipping and grading fees. Leave blank if you don't know.</small></label>
<label>Date bought (optional)<input name="bought" type="date" value="${dateField(e.bought)}"></label>
${dealFields(e, 'How you bought it')}
<p class="down" role="alert" id="ownerror"></p><p class="acts"><button class="btn solid" value="save">Save</button><button class="btn" type="button" data-act="cancel">Cancel</button>${isNew ? '' : '<button class="btn" type="button" data-act="remove">Remove from collection</button>'}</p></form>`;
}

/** Everything on a card page that depends on the chosen grade. */
export function panel(d, grade) {
  const g = d.grades.find((x) => x.grade === grade), demo = d.mode === 'demo';
  const query = cardQuery(d.card, grade), search = liveLinks(query);
  const ls = d.listings.filter((l) => l.grade === grade), cost = (l) => l.price + (l.ship ?? 0);
  const buy = ls.filter((l) => l.kind !== 'auction').sort((a, b) => cost(a) - cost(b) || (a.ship == null) - (b.ship == null)), bids = ls.filter((l) => l.kind === 'auction').sort((a, b) => a.ends - b.ends);
  const best = buy[0];
  const go = (l) => (l.url ? `<a class="btn${l === best ? ' solid' : ''}" href="${esc(l.url)}" target="_blank" rel="noopener">View</a>` : demo ? '<span class="src">Sample</span>' : '');
  const row = (l) => `<tr class="${l === best ? 'best' : ''}"><th scope="row">${esc(l.seller || source(l.source))}${l === best ? ' <span class="tag">Lowest price</span>' : ''}</th><td>${l.kind === 'auction' ? `Auction, ends ${day(l.ends)}` : 'Buy now'}</td><td class="r">${money(l.price)}</td><td class="r">${l.ship == null ? 'not listed' : l.ship ? money(l.ship) : 'free'}</td><td class="r"><b>${money(cost(l))}</b></td><td class="r">${go(l)}</td></tr>`;
  const sales = [...(d.sales[grade] || [])].reverse();
  const vs = best && g?.price ? best.price + (best.ship ?? 0) - g.price : null;
  return `<div class="read"><div><p>Market price, ${esc(grade)}</p><strong class="big">${money(g?.price)}</strong>${g?.price ? `<p class="src">Most sell for ${money(g.low)} to ${money(g.high)}</p>` : ''}</div>
<dl><div><dt>7 days</dt><dd>${change(g?.chg7)}</dd></div><div><dt>30 days</dt><dd>${change(g?.chg30)}</dd></div><div><dt>90 days</dt><dd>${change(g?.chg90)}</dd></div><div><dt>Last sale</dt><dd>${g?.last ? `${money(g.last)}<small>${day(g.lastAt)}</small>` : '–'}</dd></div><div><dt>Confidence</dt><dd class="conf ${g?.confidence ?? 'none'}"><i aria-hidden="true"></i>${g?.confidence ? g.confidence[0].toUpperCase() + g.confidence.slice(1) : 'None'}<small>${g?.n30 ?? 0} sales in 30 days</small></dd></div></dl></div>
${sales.length ? `<div class="bar tight"><fieldset><legend>Range</legend>${[['30', '1M'], ['90', '3M'], ['180', '6M'], ['365', '1Y'], ['0', 'All']].map(([v, n]) => `<label><input type="radio" name="range" value="${v}"${v === '365' ? ' checked' : ''}><span>${n}</span></label>`).join('')}</fieldset>${d.grades.length > 1 ? `<fieldset><legend>Show</legend><label><input type="radio" name="view" value="price" checked><span>Price</span></label><label><input type="radio" name="view" value="compare"><span>Compare grades</span></label></fieldset>` : ''}</div><div class="chart" id="chart"></div>` : ''}
<h2>For sale now</h2>${ls.length ? `${best && vs != null && Math.abs(vs) > g.price * 0.01 ? `<p>The lowest price is <b>${money(Math.abs(vs))} ${vs < 0 ? 'under' : 'over'}</b> market${best.ship == null ? ', before shipping' : ', with shipping'}.</p>` : ''}<div class="scroll"><table class="stack"><thead><tr><th>Seller</th><th>Type</th><th class="r">Price</th><th class="r">Shipping</th><th class="r">Total</th><th></th></tr></thead><tbody>${buy.map(row).join('')}${bids.map(row).join('')}</tbody></table></div>` : `<p>No ${esc(grade)} listings tracked right now.</p>`}
<h3>Search this card on live marketplaces</h3><ul class="live">${search.map(([n, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a></li>`).join('')}</ul>
<h2>Sales history</h2>${sales.length ? `<div class="scroll"><table class="stack"><thead><tr><th>Date</th><th>Sold on</th><th>Type</th><th class="r">Price</th><th class="r">Shipping</th><th class="r">Total</th></tr></thead><tbody id="salesrows">${salesRows(d, grade, 15)}</tbody></table></div>${sales.length > 15 ? `<button class="btn" id="moresales">Show all ${sales.length} sales</button>` : ''}` : '<p>No recorded sales in this grade yet.</p>'}`;
}
let flags = () => new Set();
export const setFlags = (f) => { flags = f; };
export function salesRows(d, grade, limit) {
  const out = flags(d, grade);
  return [...d.sales[grade]].reverse().slice(0, limit).map(([t, p, s, src, kind, url, likely]) => `<tr${likely || out.has(t) ? ' class="off"' : ''}><td>${day(t)}</td><td>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(source(src))}</a>` : esc(source(src))}</td><td>${kind === 'auction' ? 'Auction' : 'Buy now'}${likely ? ' · likely sale, not counted' : out.has(t) ? ' · out of line, not counted' : ''}</td><td class="r">${money(p)}</td><td class="r">${s ? money(s) : 'free'}</td><td class="r"><b>${money(p + s)}</b></td></tr>`).join('');
}
export const views = V;
export function pageTitle(page, d) {
  const t = { home: 'Football card prices', check: 'Deal checker', movers: 'Movers', deals: 'Listed below market', players: 'Players', sets: 'Sets', watchlist: 'Watchlist', collection: 'My collection', alerts: 'Price alerts', account: 'Your account', about: 'How prices work', search: 'Search', missing: 'Not found' }[page];
  return `${t ?? (page === 'player' ? `${d.player.name} cards` : page === 'set' ? `${d.set.year} ${d.set.product}` : `${cardName(d.card)} ${version(d.card)}`)} · ${SITE}`;
}
