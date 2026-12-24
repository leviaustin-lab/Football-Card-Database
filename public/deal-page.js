// The deal checker page: picking cards, typing prices and showing the verdict. The rules are in deal.js.
import { esc, money, day, art, version, cardName, gradeSort, mainGrade } from './views.js';
import { owned, readMoney } from './collection.js';
import { cardQuery, liveLinks } from './links.js';
import { buyCheck, sellCheck, tradeCheck } from './deal.js';

const KEY = 'deal';
const blank = () => ({ mode: 'buy', card: null, buy: '', sell: '', give: [], get: [], giveCash: '', getCash: '' });
/** Kept for this tab only, so a reload or a look at another page does not lose what was typed. */
export function savedDeal() {
  const s = blank(); let v; try { v = JSON.parse(sessionStorage.getItem(KEY)); } catch { return s; }
  const pick = (x) => (typeof x?.slug === 'string' && /^[a-z0-9-]+$/.test(x.slug) && typeof x.grade === 'string' ? { slug: x.slug, grade: x.grade.slice(0, 40) } : null);
  if (['buy', 'sell', 'trade'].includes(v?.mode)) s.mode = v.mode;
  s.card = pick(v?.card);
  for (const k of ['give', 'get']) if (Array.isArray(v?.[k])) s[k] = v[k].map(pick).filter(Boolean).slice(0, 20);
  for (const k of ['buy', 'sell', 'giveCash', 'getCash']) if (typeof v?.[k] === 'string') s[k] = v[k].slice(0, 12);
  return s;
}
export function saveDeal(s) { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch { /* the page still works */ } }

const short = (c) => money(c).replace(/\.00$/, '');
const gradeOf = (card, grade) => card.grades.find((g) => g.grade === grade);
const verdict = (kind, title, text) => `<div class="verdict ${kind}"><strong>${title}</strong><p>${text}</p></div>`;
const moves = (list) => `<div class="moves">${list.map(([k, v]) => `<p>${k}<b>${v}</b></p>`).join('')}</div>`;
const facts = (list) => `<dl class="facts">${list.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const WORDS = {
  buy: { good: 'Good deal', fair: 'Fair price', bad: 'Too high' }, sell: { good: 'Good offer', fair: 'Fair offer', bad: 'Too low' }, trade: { good: 'Good for you', fair: 'Even trade', bad: 'You give too much' },
};
const UNSURE = { buy: { good: 'Maybe a good deal', fair: 'Probably fair', bad: 'Probably too high' }, sell: { good: 'Maybe a good offer', fair: 'Probably fair', bad: 'Probably too low' }, trade: { good: 'Maybe good for you', fair: 'Probably even', bad: 'Probably too much' } };
/** With too few sales the verdict loses its colour and its certainty. */
const say = (mode, kind, unsure, text) => verdict(unsure ? 'none' : kind, (unsure ? UNSURE : WORDS)[mode][kind], text);

function scale(sales, price, [a, b], colors, name) {
  const all = [...sales.map((s) => s[1]), price, a, b], lo = Math.min(...all) * 0.94, hi = Math.max(...all) * 1.06, at = (v) => ((v - lo) / (hi - lo)) * 100;
  let la = at(a), lb = at(b); if (lb - la < 18) { const mid = Math.min(82, Math.max(18, (la + lb) / 2)); la = mid - 9; lb = mid + 9; }
  return `<div class="scale" role="img" aria-label="${name} ${short(price)}. The fair range is ${short(a)} to ${short(b)}.">${[[0, at(a)], [at(a), at(b)], [at(b), 100]].map(([x, y], i) => `<i class="zone" style="left:${x}%;width:${y - x}%;background:var(--${colors[i]})"></i>`).join('')}${sales.map((s) => `<i class="dot" style="left:${at(s[1])}%"></i>`).join('')}<i class="pin" style="left:${at(price)}%"></i><span class="at" style="left:${Math.min(86, Math.max(14, at(price)))}%">${name} ${short(price)}</span><span class="edge" style="left:${la}%">${short(a)}</span><span class="edge" style="left:${lb}%">${short(b)}</span></div><small>Yellow is the fair range.${sales.length ? ` Dots are the last ${sales.length === 1 ? 'sale' : `${sales.length} sales`}.` : ''}</small>`;
}
const thin = (n90) => `<p class="note"><b>Not enough sales to be sure.</b> ${n90 == null ? 'There were very few recently' : `There ${n90 === 1 ? 'was 1' : `were ${n90 || 'none'}`} in the last 90 days`}, so treat this as a rough guide.</p>`;
const soldLink = (card, grade) => `<a href="${esc(liveLinks(cardQuery(card, grade)).find(([n]) => n === 'eBay, sold prices')[1])}" target="_blank" rel="noopener">See sold prices on eBay</a>`;

/** The answer for one card. recent is from recentSales(), or null while it loads. paid is what the person paid, when known. */
export function priceAnswer(mode, card, grade, typed, recent, { demo, paid } = {}) {
  const g = gradeOf(card, grade), market = demo ? 'sample market price' : 'market price';
  if (!g?.price) return verdict('none', 'No price yet', `There are no recorded sales of this card in this grade, so there is nothing to compare with. ${soldLink(card, grade)}.`);
  const price = readMoney(typed);
  if (price === undefined) return verdict('none', 'Check the price', 'Enter it as a number, such as 45 or 45.50.');
  if (!price) return verdict('none', 'Enter a price', `The ${market} is ${short(g.price)}.`);
  const unsure = g.confidence === 'low', sales = recent?.sales ?? [];
  const list = sales.length ? `<details><summary>See the last ${sales.length === 1 ? 'sale' : `${sales.length} sales`}</summary>${facts(sales.map(([t, v]) => [day(t), money(v)]))}</details>` : '';
  const Market = market[0].toUpperCase() + market.slice(1);
  if (mode === 'buy') {
    const r = buyCheck(price, g.price), off = Math.round(Math.abs(price / g.price - 1) * 100);
    return say('buy', r.verdict, unsure, off ? `${off}% ${price < g.price ? 'under' : 'over'} the ${market} of ${short(g.price)}.` : `Right at the ${market} of ${short(g.price)}.`) + (unsure ? thin(recent?.n90) : '')
      + moves([[r.verdict === 'good' ? 'You could try' : 'Offer first', short(r.say)], ['Walk away above', short(r.limit)]]) + scale(sales, price, r.fair, ['up', 'pop', 'down'], 'Asking')
      + facts([['If you resold it on eBay', `About ${money(Math.abs(r.resale))} ${r.resale < 0 ? 'loss' : 'profit'}`], ['Most sell for', `${short(g.low)} to ${short(g.high)}`]]) + list;
  }
  const r = sellCheck(price, g.price), d = r.versusEbay;
  const ebay = Math.abs(d) < 100 ? 'About what you would keep from an eBay sale.' : d < 0 ? `You would keep about ${short(-d)} more selling it on eBay.` : `That is about ${short(d)} more than you would keep from an eBay sale.`;
  return say('sell', r.verdict, unsure, `${Math.floor((price / g.price) * 100)}% of the ${market}. ${ebay}`) + (unsure ? thin(recent?.n90) : '')
    + moves([r.take ? ['Best move', 'Take it'] : ['Ask for', short(r.say)], ['Your floor', short(r.limit)]]) + scale(sales, price, r.fair, ['down', 'pop', 'up'], 'Offer')
    + facts([[Market, money(g.price)], ['You would keep from eBay', r.keep > 0 ? `About ${money(r.keep)}` : 'Nothing after fees'], ...(paid == null ? [] : [['Compared with what you paid', price === paid ? 'Even' : `${money(Math.abs(price - paid))} ${price > paid ? 'profit' : 'loss'}`]])]) + list;
}

/** One side of a trade: the total of the priced cards and cash, and any card that has no price. */
export function side(items, cards, cash) {
  const extra = readMoney(cash), out = { total: extra || 0, badCash: extra === undefined, missing: [], unsure: [], empty: !items.length && !extra };
  for (const x of items) {
    const card = cards.get(x.slug), g = card && gradeOf(card, x.grade), name = card ? `${card.name} ${x.grade}` : 'a card that is no longer listed';
    if (!g?.price) out.missing.push(name); else { out.total += g.price; if (g.confidence === 'low') out.unsure.push(name); }
  }
  return out;
}
export function tradeAnswer(give, get) {
  if (give.badCash || get.badCash) return verdict('none', 'Check the cash', 'Enter it as a number, such as 45 or 45.50.');
  if (give.empty || get.empty) return verdict('none', 'Add both sides', 'Put at least one card or some cash on each side.');
  const missing = [...give.missing, ...get.missing], unsure = [...give.unsure, ...get.unsure], most = Math.max(give.total, get.total);
  if (missing.length) return verdict('none', 'Can’t compare yet', `There is no market price for ${esc(missing.join(' and '))}. Take it out to compare the rest.`);
  const r = tradeCheck(give.total, get.total), bar = (n, v) => `<div><span>${n}</span><i style="width:${(v / most) * 100}%"></i></div>`;
  return say('trade', r.verdict, unsure.length, Math.abs(r.diff) < 100 ? 'Both sides are worth about the same.' : `You come out ${money(Math.abs(r.diff))} ${r.diff > 0 ? 'ahead' : 'behind'}.`)
    + (r.cash ? `<p class="note">Ask for <b>${short(r.cash)} cash</b>, or another card worth about that, to make it even.</p>` : '')
    + (unsure.length ? `<p class="note"><b>Not enough sales to be sure</b> about ${esc(unsure.join(' and '))}.</p>` : '')
    + `<div class="bars">${bar('You give', give.total)}${bar('You get', get.total)}</div>` + facts([['For each $1 you give, you get', money((get.total / give.total) * 100)]]);
}

/** Runs the page, and returns a function that redraws the answer after the collection changes. tools from app.js: api, add(entry, done) and sold(entry, card, start, done). */
export async function dealPage(d, { api, add, sold }) {
  const root = document.querySelector('.check'), $ = (s) => root.querySelector(s), S = savedDeal(), demo = d.mode === 'demo';
  const cards = new Map(), recent = new Map(); let added = '';
  const keep = (list) => list.forEach((c) => cards.set(c.slug, c));
  const name = (c) => `<b>${esc(c.name)}</b><small>${esc(`${c.year} ${c.product}${c.number ? ' #' + c.number : ''}`)}</small>`;
  const mine = (x) => owned.get().filter((e) => !e.sale && e.slug === x.slug && e.grade === x.grade);

  const answer = () => {
    saveDeal(S);
    if (S.mode === 'trade') {
      const give = side(S.give, cards, S.giveCash), get = side(S.get, cards, S.getCash);
      $('#givetotal').textContent = money(give.total); $('#gettotal').textContent = money(get.total); $('#answer').innerHTML = tradeAnswer(give, get); $('#next').innerHTML = ''; return;
    }
    const c = S.card && cards.get(S.card.slug);
    if (!c) { $('#answer').innerHTML = verdict('none', 'Pick a card', `Then enter ${S.mode === 'buy' ? 'what the seller wants' : 'what you are being offered'}.`); $('#next').innerHTML = ''; return; }
    const own = mine(S.card), price = readMoney(S[S.mode]);
    $('#answer').innerHTML = priceAnswer(S.mode, c, S.card.grade, S[S.mode], recent.get(c.slug)?.[S.card.grade], { demo, paid: own.length === 1 ? own[0].paid : null });
    $('#next').innerHTML = added ? `<p class="note" role="status">${added} <a href="${esc(api.url('collection'))}">See my collection</a></p>` : !price ? '' : S.mode === 'buy' ? '<button class="btn solid" id="bought">I bought it, add it to my collection</button>'
      : own.length ? own.map((e, i) => `<button class="btn solid" data-sold="${i}">${own.length === 1 ? 'I sold it, record the sale' : `I sold the one ${e.paid == null ? 'with no price entered' : `I paid ${short(e.paid)} for`}`}</button>`).join('') : '<p class="src">If this card were in your collection, you could record the sale here.</p>';
    const b = $('#bought'); if (b) b.onclick = () => add({ slug: c.slug, label: `${cardName(c)} ${version(c)}`, grade: S.card.grade, qty: 1, paid: price, bought: Date.now(), via: 'person', note: null }, () => { added = 'Added.'; answer(); });
    root.querySelectorAll('[data-sold]').forEach((x) => { x.onclick = () => sold(own[x.dataset.sold], c, { price, via: 'person' }, () => { added = 'Sale recorded.'; answer(); }); });
  };
  const loadRecent = async () => {
    const slug = S.card?.slug; if (!slug || !cards.has(slug) || recent.has(slug)) return;
    // Without this the verdict still stands; only the dots and the list of sales are missing.
    try { recent.set(slug, await api.recent(slug)); } catch { return; }
    if (root.isConnected && S.card?.slug === slug && S.mode !== 'trade') answer();
  };
  const draw = () => {
    const trade = S.mode === 'trade', c = S.card && cards.get(S.card.slug);
    root.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === S.mode));
    $('#one').hidden = trade; $('#both').hidden = !trade;
    $('#pick').innerHTML = c ? `${art(c)}<span>${name(c)}<small>${esc(version(c))}</small></span><u>Change</u>` : '<span><b>Pick a card</b><small>Search by player, set or year</small></span><u>Search</u>';
    const grades = c ? [...new Set([...c.grades.map((g) => g.grade), S.card.grade])].sort(gradeSort) : [];
    $('#dealgrades').innerHTML = grades.map((g) => `<button data-grade="${esc(g)}" aria-pressed="${g === S.card.grade}">${esc(g)}</button>`).join('');
    $('#asklabel').textContent = S.mode === 'sell' ? 'What are they offering you?' : 'What does the seller want?';
    if (!trade) $('#ask').value = S[S.mode];
    for (const k of ['give', 'get']) {
      $(`#${k}cash`).value = S[k + 'Cash'];
      $(`#${k}list`).innerHTML = S[k].map((x, i) => { const c = cards.get(x.slug), p = c && gradeOf(c, x.grade)?.price; return `<li>${c ? art(c) : ''}<span>${c ? name(c) : '<b>No longer listed</b>'}<small>${esc(x.grade)}</small></span><b>${p ? money(p) : 'no price yet'}</b><button data-drop="${k}" data-i="${i}" aria-label="Remove ${esc(c?.name ?? 'card')} ${esc(x.grade)}">×</button></li>`; }).join('');
    }
    answer(); loadRecent();
  };

  /** Asks for a card and grade. Starts with the person's own cards, which is what they usually sell or trade. */
  const choose = (title, mineFirst, done) => {
    const box = document.createElement('dialog'); box.className = 'own pickcard';
    box.innerHTML = `<div class="pickhead"><h2>${title}</h2><button class="btn" data-close>Close</button></div><input type="search" id="dealfind" placeholder="Player, set, year or number" aria-label="Search cards" autocomplete="off" spellcheck="false"><div id="dealfound" aria-live="polite"></div>`;
    document.body.append(box); const input = box.querySelector('input'), out = box.querySelector('#dealfound'); let turn = 0, timer;
    const show = (list, head, none) => {
      keep(list.map((x) => x.card));
      out.innerHTML = list.length ? `${head ? `<p>${head}</p>` : ''}${list.map(({ card: c, grades }) => `<div class="found">${art(c)}<div>${name(c)}<small>${esc(version(c))}</small><p>${grades.map((g) => { const p = gradeOf(c, g)?.price; return `<button data-slug="${esc(c.slug)}" data-g="${esc(g)}">${esc(g)}${p ? ` <b>${money(p)}</b>` : ''}</button>`; }).join('')}</p></div></div>`).join('')}` : `<p>${none}</p>`;
    };
    const all = (c) => ({ card: c, grades: c.grades.length ? c.grades.map((g) => g.grade).sort(gradeSort) : ['Raw'] });
    const run = async () => {
      const q = input.value.trim(), me = ++turn;
      try {
        if (q.length >= 2) { const r = await api.search(q); if (me === turn) show(r.cards.map(all), '', r.players.length ? 'We know this player but have no cards listed for them yet.' : 'No match. Try just the last name.'); return; }
        const mine = mineFirst ? owned.get().filter((e) => !e.sale) : [], slugs = [...new Set(mine.map((e) => e.slug))].slice(0, 50), found = slugs.length ? await api.cards(slugs) : [];
        if (me === turn) show(found.map((c) => ({ card: c, grades: [...new Set(mine.filter((e) => e.slug === c.slug).map((e) => e.grade))] })), 'From your collection', 'Type a player’s name to start.');
      } catch { if (me === turn) out.innerHTML = '<p>Cards could not load. Check your connection and try again.</p>'; }
    };
    input.oninput = () => { clearTimeout(timer); timer = setTimeout(run, 120); };
    box.onclick = (e) => { const b = e.target.closest('button'); if (b?.dataset.slug) { box.close(); done({ slug: b.dataset.slug, grade: b.dataset.g }); } else if (b || e.target === box) box.close(); };
    box.addEventListener('close', () => { turn++; clearTimeout(timer); box.remove(); }); box.showModal(); run();
  };

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; const x = b.dataset;
    if (x.mode) { S.mode = x.mode; added = ''; draw(); }
    else if (x.grade) { S.card.grade = x.grade; added = ''; draw(); $('#dealgrades [aria-pressed=true]').focus(); }
    else if (x.step) { const v = Math.max(0, (readMoney(S[S.mode]) || 0) + +x.step); S[S.mode] = v ? (v / 100).toFixed(2).replace('.00', '') : ''; $('#ask').value = S[S.mode]; added = ''; answer(); }
    else if (x.drop) { S[x.drop].splice(+x.i, 1); draw(); $(`[data-add=${x.drop}]`).focus(); }
    else if (x.add) choose(x.add === 'give' ? 'Add a card you give' : 'Add a card you get', x.add === 'give', (c) => { S[x.add].push(c); draw(); });
    else if (b.id === 'pick') choose('Pick a card', S.mode === 'sell', (c) => { S.card = c; added = ''; draw(); $('#ask').focus(); });
  });
  $('#ask').addEventListener('input', (e) => { S[S.mode] = e.target.value; added = ''; answer(); });
  for (const k of ['give', 'get']) $(`#${k}cash`).addEventListener('input', (e) => { S[k + 'Cash'] = e.target.value; answer(); });

  const want = [...new Set([S.card, ...S.give, ...S.get].filter(Boolean).map((x) => x.slug))];
  try { if (want.length) keep(await api.cards(want)); } catch { if (root.isConnected) $('#answer').innerHTML = verdict('none', 'Prices could not load', 'Check your connection and reload.'); return; }
  if (S.card && !S.card.grade) S.card.grade = mainGrade(cards.get(S.card.slug)?.grades ?? [])?.grade ?? 'Raw';
  if (root.isConnected) draw();
  return answer;
}
