import { views, esc, money, moverRows, cardGrid, panel, salesRows, setFlags, art, version, cardName, mainGrade, collectionRows, ownForm, saleForm, importRows, alertRows, alertForm, priceNow, savedNote, signForms, accountHome, codeBox } from './views.js';
import { owned, valued, sell, unsell, readMoney, readDate, dateField, toBackup, fromBackup, saved } from './collection.js';
import { alerts, checked, latest } from './alerts.js';
import { flagSales } from './pricing.js';
import { drawChart, drawValue } from './chart.js';
import { dealPage, savedDeal, saveDeal } from './deal-page.js';
import { account, begin, call, sync, syncState, syncProblem, unsaved, wipe } from './sync.js';
import { openSheet, readSheet, markOwned, EXAMPLE, MAX_ROWS } from './import.js';

// Where data comes from: the server here, or bundled files in the clickable preview.
let api = {
  search: (q) => fetch('/api/search?q=' + encodeURIComponent(q)).then((r) => r.json()),
  cards: (slugs) => fetch('/api/cards?slugs=' + slugs.join(',')).then((r) => r.json()),
  history: (slugs, days) => fetch(`/api/history?days=${days}&slugs=${slugs.join(',')}`).then((r) => r.json()),
  match: (texts) => fetch('/api/match?' + texts.map((t) => 't=' + encodeURIComponent(t)).join('&')).then((r) => r.json()),
  recent: (slug) => fetch('/api/recent?slug=' + encodeURIComponent(slug)).then((r) => r.json()),
  url: (kind, slug) => (slug ? `/${kind}/${slug}` : `/${kind}`),
};
export const setApi = (a) => { api = a; };
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

setFlags((d, grade) => new Set(flagSales(d.sales[grade].map(([t, p, s, , , , l]) => ({ t, v: p + s, likely: !!l }))).filter((s) => !s.used).map((s) => s.t)));
const watch = { get() { try { return JSON.parse(localStorage.getItem('watch') || '[]'); } catch { return []; } }, set(v) { try { localStorage.setItem('watch', JSON.stringify(v)); saved(); return true; } catch { return false; } } };

new MutationObserver(() => { for (const c of $$('.stack td:not([data-l])')) c.dataset.l = c.closest('table').rows[0].cells[c.cellIndex]?.textContent || ''; }).observe(document, { childList: true, subtree: true });

function searchBox(form) {
  const input = $('input', form), drop = $('.drop', form); let n = 0, timer, at = -1;
  const close = () => { drop.hidden = true; at = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const run = async () => {
    const q = input.value.trim(), me = ++n; if (q.length < 2) return close();
    let r; try { r = await api.search(q); } catch { return close(); } if (me !== n) return;
    const items = [...r.players.slice(0, 5).map((p) => [api.url('player', p.slug), `<span><b>${esc(p.name)}</b><small>${esc([p.pos, p.first && `${p.first}–${p.last}`, p.college].filter(Boolean).join(', '))}</small></span>${p.cards ? `<small>${p.cards} cards</small>` : ''}`]),
      ...r.cards.slice(0, 6).map((c) => { const g = mainGrade(c.grades); return [api.url('card', c.slug), `${art(c)}<span><b>${esc(cardName(c))}</b><small>${esc(version(c))}${g ? ' · ' + esc(g.grade) : ''}</small></span>${g ? `<b>${money(g.price)}</b>` : ''}`]; })];
    drop.innerHTML = items.length ? items.map(([u, h], i) => `<a role="option" id="${input.id}-o${i}" aria-selected="false" tabindex="-1" href="${esc(u)}">${h}</a>`).join('') : '<p>No match. Try just the last name.</p>';
    drop.hidden = false; at = -1; input.setAttribute('aria-expanded', 'true');
  };
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 120); });
  input.addEventListener('focus', () => input.value && run());
  input.addEventListener('keydown', (e) => {
    const a = $$('a', drop);
    if (e.key === 'Escape') return close();
    if (e.key === 'Enter' && at >= 0 && !drop.hidden) { e.preventDefault(); a[at].click(); return; }
    if (drop.hidden || !a.length || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + a.length) % a.length;
    a.forEach((x, i) => x.setAttribute('aria-selected', i === at)); a[at].scrollIntoView({ block: 'nearest' }); input.setAttribute('aria-activedescendant', a[at].id);
  });
  form.addEventListener('focusout', (e) => { if (!form.contains(e.relatedTarget)) setTimeout(close, 120); });
  form.addEventListener('submit', (e) => { close(); n++; if (!input.value.trim()) e.preventDefault(); else if (api.submit) { e.preventDefault(); api.submit(input.value.trim()); } });
}

/** Opens a form in a pop-up. finish(saved) closes it and calls done(). */
function popup(html, done) {
  const box = document.createElement('dialog'); box.className = 'own'; box.innerHTML = html; document.body.append(box);
  const fail = (m, field) => { $('#ownerror', box).textContent = m; field?.focus(); }, finish = (ok) => { if (!ok) return fail('This browser blocks saving.'); box.close(); done(); };
  $('[data-act=cancel]', box).onclick = () => box.close();
  $('form', box).addEventListener('input', () => { $('#ownerror', box).textContent = ''; });
  box.addEventListener('close', () => box.remove()); box.showModal();
  return { box, form: $('form', box), fail, finish };
}
const dealOf = (f) => ({ via: f.via.value || null, note: f.note.value.trim() || null });
/** Records a sale of an owned card, or changes one already recorded. row is one from valued(). */
function editSale(row, mode, done, start) {
  const today = dateField(Date.now()), { box, form, fail, finish } = popup(saleForm(row, mode, today, start), done);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = form.elements, price = readMoney(f.price.value), date = f.date.value;
    if (price == null) return fail('Enter the price as a number, such as 45 or 45.50.', f.price);
    if (!readDate(date) || date > today) return fail('Enter the day you sold it, up to today.', f.date);
    if (row.bought != null && date < dateField(row.bought)) return fail('That is before the day you bought it.', f.date);
    const sale = { price, date: readDate(date), ...dealOf(f) }, all = owned.get();
    const next = row.sale ? all.map((x) => (x.id === row.id ? { ...x, sale } : x)) : sell(all, row.id, f.qty ? +f.qty.value : row.qty, sale, newId());
    if (!next) return fail('Your collection changed in another tab. Reload the page and try again.');
    finish(owned.set(next));
  });
  const undo = $('[data-act=undo]', box); if (undo) undo.onclick = () => finish(owned.set(unsell(owned.get(), row.id)));
}
/** Opens the add or edit form, then calls done() if anything was saved. */
function editOwned(entry, isNew, done) {
  const { box, form, fail, finish } = popup(ownForm(entry, isNew), done);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = form.elements, paid = readMoney(f.paid.value);
    if (paid === undefined) return fail('Enter the price as a number, such as 45 or 45.50.', f.paid);
    finish(owned.save({ ...entry, grade: f.grade.value, qty: +f.qty.value, paid, bought: readDate(f.bought.value), ...dealOf(f) }));
  });
  const rm = $('[data-act=remove]', box); if (rm) rm.onclick = () => { if (rm.dataset.sure) finish(owned.remove(entry.id)); else { rm.dataset.sure = '1'; rm.textContent = 'Yes, remove it'; } };
}
/** The same for a price alert. card needs its grades and offers, so the form can show today's prices. */
function editAlert(entry, card, mode, done) {
  const isNew = !alerts.get().some((a) => a.id === entry.id), { form, box, fail, finish } = popup(alertForm(entry, isNew), () => { countAlerts(); done(); });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = form.elements, target = readMoney(f.target.value);
    if (!target) return fail('Enter the price as a number above zero, such as 45 or 45.50.', f.target);
    finish(alerts.save({ ...entry, grade: f.grade.value, target }));
  });
  const rm = $('[data-act=remove]', box); if (rm) rm.onclick = () => { if (rm.dataset.sure) finish(alerts.remove(entry.id)); else { rm.dataset.sure = '1'; rm.textContent = 'Yes, remove it'; } };
  const now = () => { $('#nowhint', form).textContent = priceNow(checked([{ ...entry, grade: form.elements.grade.value }], card ? [card] : [])[0], mode); };
  form.elements.grade.onchange = now; now();
}
/** Puts the number of reached alerts beside Alerts in the menu, on every page. */
async function countAlerts() {
  const list = alerts.get(); let n = 0;
  if (list.length) try { n = checked(list, await cardsFor(list.map((a) => a.slug))).filter((r) => r.reached).length; } catch { return; }
  const a = $('[data-nav=alerts]'); if (!a) return;
  $('.count', a)?.remove(); if (n) a.insertAdjacentHTML('beforeend', ` <span class="count">${n}<span class="sr"> reached your price</span></span>`);
}
/** Asks in small batches, because the server takes a limited number of cards at once. */
async function cardsFor(slugs) {
  const all = [...new Set(slugs)], out = [];
  for (let i = 0; i < all.length; i += 50) out.push(...await api.cards(all.slice(i, i + 50)));
  return out;
}

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); }

/** The spreadsheet import on the collection page. Calls done() after cards are added. */
function importSheet(done) {
  const box = $('#sheetrows'), file = $('#sheetfile'), note = (t) => { $('#sheetnote').textContent = t; }; let rows = [], unused = [], turn = 0;
  const draw = () => {
    box.innerHTML = importRows(rows, unused);
    $$('[data-row]', box).forEach((c) => { c.onchange = () => { rows[c.dataset.row].pick = c.checked; draw(); $(`[data-row="${c.dataset.row}"]`, box).focus(); }; });
    $$('[data-choose]', box).forEach((s) => { s.onchange = () => {
      const r = rows[s.dataset.choose]; r.card = r.options.find((c) => c.slug === s.value) ?? null; r.already = !!r.card && markOwned([r], owned.get())[0].already; r.pick = !!r.card && !r.already;
      draw(); $(`[data-choose="${s.dataset.choose}"]`, box).focus(); }; });
    $('#sheetcancel').onclick = () => { box.innerHTML = ''; note(''); $('#sheet').focus(); };
    $('#sheetadd').onclick = () => {
      const add = rows.filter((r) => r.pick && r.card);
      if (!owned.set([...owned.get(), ...add.map((r) => ({ id: newId(), slug: r.card.slug, label: `${cardName(r.card)} ${version(r.card)}`, grade: r.grade, qty: r.qty, paid: r.paid, bought: r.bought }))])) return note('This browser blocks saving.');
      rows = rows.filter((r) => !add.includes(r));
      note(`Added ${count(add.reduce((n, r) => n + r.qty, 0), 'card')} to your collection.${rows.length ? ` ${count(rows.length, 'row was', 'rows were')} left out and ${rows.length === 1 ? 'is' : 'are'} listed below.` : ''}`);
      if (rows.length) draw(); else box.innerHTML = '';
      done(); $('#sheetnote').scrollIntoView({ block: 'center' });
    };
  };
  $('#sheet').onclick = () => file.click();
  $('#sheetexample').onclick = () => download('card-import-example.csv', EXAMPLE, 'text/csv');
  file.onchange = async () => {
    const f = file.files[0], me = ++turn; if (!f) return;
    box.innerHTML = ''; if (f.size > 10e6) { file.value = ''; return note('That file is too large. Keep it under 10 MB.'); }
    note('Reading your spreadsheet…');
    const sheet = await openSheet(new Uint8Array(await f.arrayBuffer())); file.value = ''; if (me !== turn) return;
    if (!sheet) return note('That file could not be opened. Save it as an Excel (.xlsx) or CSV file and try again.');
    const read = readSheet(sheet.rows, Date.now(), sheet.shift);
    if (!read) return note('No column names were found. The first row needs a Card column, or Year, Set and Player columns. Download the example to see how it looks.');
    if (!read.rows.length) return note('That spreadsheet has column names but no cards under them.');
    const ask = read.rows.filter((r) => !r.problem);
    try { for (let i = 0; i < ask.length; i += 15) { const part = ask.slice(i, i + 15), found = await api.match(part.map((r) => r.text)); part.forEach((r, k) => Object.assign(r, found[k])); if (me !== turn) return; } }
    catch { return note('The cards could not be looked up. Check your connection and try again.'); }
    if (!box.isConnected) return;
    unused = read.unused; rows = markOwned(read.rows, owned.get()); rows.forEach((r) => { r.pick = !!r.card && !r.already; });
    note(`${rows.filter((r) => r.card).length} of ${count(rows.length, 'row')} matched a card.${read.more ? ` Only the first ${MAX_ROWS} rows were read; put the other ${read.more} in a second file.` : ''}`); draw();
  };
}

let resize, onMoved = null, hasAccounts = false;
/** Shows who is signed in, and whether their lists have reached the account. */
function paintAccount() {
  const a = account(), l = $('#accountlink'), n = $('#saved'); if (l) l.textContent = a && !a.out ? 'Account' : 'Sign in';
  if (n) { const h = savedNote(a, hasAccounts, syncState(), syncProblem()); if (n.dataset.h !== h) { n.dataset.h = h; n.innerHTML = h; } }
}
function watchAccount() {
  addEventListener('saved', () => { if (!account()?.out) sync(); });
  addEventListener('synced', (e) => { paintAccount(); if (e.detail.moved) { onMoved?.(); countAlerts(); } });
  // Coming back to the page or the internet picks up what changed on another device.
  addEventListener('online', () => sync()); document.addEventListener('visibilitychange', () => { if (!document.hidden && !account()?.out) sync(); });
  addEventListener('storage', (e) => { if (e.key === 'account') paintAccount(); if (['collection', 'watch', 'alerts'].includes(e.key)) onMoved?.(); });
  paintAccount(); if (!account()?.out) sync();
}
const pages = {
  async check(d) {
    onMoved = await dealPage(d, { api, add: (entry, done) => editOwned({ id: newId(), ...entry }, true, done), sold: (entry, card, start, done) => editSale(valued([entry], [card])[0], d.mode, done, start) });
  },
  card(d) {
    let grade = mainGrade(d.grades)?.grade ?? 'Raw'; const opt = { range: 365, view: 'price' };
    const chart = () => { const b = $('#chart'); if (b) drawChart(b, d, grade, opt); };
    const draw = () => {
      $('#panel').innerHTML = panel(d, grade); $('#art').innerHTML = art(d.card, grade);
      $$('.grades button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.grade === grade));
      $$('[name=range]').forEach((r) => { r.checked = +r.value === opt.range; r.onchange = () => { opt.range = +r.value; chart(); }; });
      $$('[name=view]').forEach((r) => { r.checked = r.value === opt.view; r.onchange = () => { opt.view = r.value; chart(); }; });
      const more = $('#moresales'); if (more) more.onclick = () => { $('#salesrows').innerHTML = salesRows(d, grade, 1e9); more.remove(); };
      chart();
    };
    $$('.grades button').forEach((b) => { b.onclick = () => { grade = b.dataset.grade; draw(); }; });
    draw(); let w = $('#panel').clientWidth;
    resize = new ResizeObserver(() => { const n = $('#panel')?.clientWidth; if (n && n !== w) { w = n; chart(); } }); resize.observe($('#panel'));
    $('#dealbtn').onclick = () => { const s = savedDeal(); saveDeal({ ...s, mode: s.mode === 'trade' ? 'buy' : s.mode, card: { slug: d.card.slug, grade }, buy: '', sell: '' }); };
    const btn = $('#watchbtn'), paint = () => { const on = watch.get().includes(d.card.slug); btn.setAttribute('aria-pressed', on); btn.textContent = on ? 'Watching' : 'Watch this card'; };
    btn.onclick = () => { const w = watch.get(), on = w.includes(d.card.slug); if (!watch.set(on ? w.filter((s) => s !== d.card.slug) : [...w, d.card.slug])) btn.textContent = 'This browser blocks saving'; else paint(); }; paint();
    const count = () => { const n = owned.get().filter((e) => e.slug === d.card.slug && !e.sale).reduce((a, e) => a + e.qty, 0); $('#ownnote').innerHTML = n ? `You own ${n}. <a href="${esc(api.url('collection'))}">See my collection</a>` : ''; };
    $('#ownbtn').onclick = () => editOwned({ id: newId(), slug: d.card.slug, label: `${cardName(d.card)} ${version(d.card)}`, grade, qty: 1, paid: null, bought: null, via: null, note: null }, true, count); count();
    const mine = () => latest(alerts.get()).filter((a) => a.slug === d.card.slug), full = { ...d.card, grades: d.grades, offers: d.offers };
    const told = () => { const as = checked(mine(), [full]); $('#alertnote').innerHTML = as.length ? `${as.map((a) => `${esc(a.grade)} alert at ${money(a.target)}${a.reached ? ', <b>price reached</b>' : ''}.`).join(' ')} <a href="${esc(api.url('alerts'))}">See my alerts</a>` : ''; };
    $('#alertbtn').onclick = () => editAlert(mine().find((a) => a.grade === grade) ?? { id: newId(), slug: d.card.slug, label: `${cardName(d.card)} ${version(d.card)}`, grade, target: null, created: Date.now() }, full, d.mode, told); told();
  },
  movers(d) { const go = () => { $('#list').innerHTML = moverRows(d.rows, $('[name=period]:checked').value, $('[name=dir]:checked').value, +$('#min').value); }; $$('.bar input,.bar select').forEach((x) => { x.onchange = go; }); go(); },
  player(d) {
    if (!d.cards.length) return;
    const v = (id) => $('#' + id).value, go = () => { $('#list').innerHTML = cardGrid(d.cards.filter((c) => (!v('fyear') || c.year === +v('fyear')) && (!v('fproduct') || c.product === v('fproduct')) && (!v('fparallel') || c.parallel === v('fparallel')) && (!$('#frc').checked || c.rc) && (!$('#fau').checked || c.auto)), v('fsort')); };
    $$('.bar input,.bar select').forEach((x) => { x.onchange = go; }); go();
  },
  async collection(d) {
    let rows = [], days = 365, turn = 0, last = null;
    const paint = () => { const b = $('#valuechart'); if (b && last) drawValue(b, rows, last.history, { days: last.days, now: last.now, demo: d.mode === 'demo' }); };
    const chart = async () => {
      const me = ++turn, want = [...new Set(rows.filter((r) => r.card).map((r) => r.slug))], history = {}, now = Date.now();
      try { for (let i = 0; i < want.length; i += 50) Object.assign(history, await api.history(want.slice(i, i + 50), days)); } catch { if (me === turn && $('#valuechart')) $('#valuechart').innerHTML = '<p class="cap">The chart could not load. Check your connection and reload.</p>'; return; }
      if (me === turn) { last = { history, days, now }; paint(); }
    };
    const show = async () => {
      const mine = owned.get(); let cards = [];
      try { cards = await cardsFor(mine.map((e) => e.slug)); } catch { if ($('#owned')) $('#owned').innerHTML = '<p>Prices could not load. Your cards are still saved. Check your connection and reload.</p>'; return; }
      const box = $('#owned'); if (!box) return;
      rows = valued(mine, cards); box.innerHTML = collectionRows(rows, d.mode);
      $$('[name=range]', box).forEach((r) => { r.checked = +r.value === days; r.onchange = () => { days = +r.value; chart(); }; });
      if ($('#valuechart')) chart(); else turn++;
      $$('[data-sell],[data-sale]', box).forEach((b) => { b.onclick = () => editSale(rows.find((r) => r.id === (b.dataset.sell ?? b.dataset.sale)), d.mode, show); });
      $$('[data-edit]', box).forEach((b) => { b.onclick = () => editOwned(mine.find((e) => e.id === b.dataset.edit), false, show); });
    };
    const note = (t) => { $('#backupnote').textContent = t; }, file = $('#restorefile');
    $('#backup').onclick = () => { const mine = owned.get(); if (!mine.length) return note('There are no cards to download yet.'); download('my-card-collection.json', toBackup(mine), 'application/json'); note('Copy downloaded.'); };
    $('#restore').onclick = () => file.click();
    file.onchange = async () => { const f = file.files[0]; if (!f) return; const r = fromBackup(await f.text(), owned.get()); file.value = ''; if (!r) return note('That file is not a collection copy from this site.'); if (!owned.set(r.all)) return note('This browser blocks saving.'); note(r.added ? `Added ${r.added} ${r.added === 1 ? 'entry' : 'entries'}.` : 'Everything in that copy is already here.'); show(); };
    importSheet(show);
    let w = $('#owned').clientWidth; resize = new ResizeObserver(() => { const n = $('#owned')?.clientWidth; if (n && n !== w) { w = n; paint(); } }); resize.observe($('#owned'));
    onMoved = show; await show();
  },
  async watchlist() {
    const blank = $('#watch').innerHTML, show = async () => { const s = watch.get(), c = s.length ? await api.cards(s) : []; if ($('#watch')) $('#watch').innerHTML = c.length ? cardGrid(c, 'price') : blank; };
    onMoved = show; await show();
  },
  account() {
    const box = $('#account'), head = (t) => { $('#accounthead').textContent = t; };
    const wire = (did) => $$('[data-form]', box).forEach((f) => { f.addEventListener('submit', async (e) => {
      e.preventDefault(); const bad = $('[role=alert]', f), go = $('button.solid', f), act = f.dataset.form; bad.textContent = ''; go.disabled = true;
      try { await did(act, Object.fromEntries(new FormData(f)), f); } catch (x) { bad.textContent = x.message; } finally { go.disabled = false; }
    }); });
    const code = (c) => { head('Your recovery code'); box.innerHTML = codeBox(c); $('#codedone').onclick = draw; $('#codecopy').onclick = async () => { try { await navigator.clipboard.writeText(c); $('#codecopy').textContent = 'Copied'; } catch { $('#codecopy').textContent = 'Copy it by hand'; } }; };
    let dropped = '';
    const out = (which, email = '') => {
      const a = account(); head('Your account');
      box.innerHTML = (a?.out ? `<p>You were signed out. Sign in again as ${esc(a.email)} to keep saving to your account.</p>` : '') + signForms(which, email || a?.email, a ? 0 : owned.get().length + watch.get().length + alerts.get().length);
      $$('[data-show]', box).forEach((b) => { b.onclick = () => { out(b.dataset.show, $('[name=email]', box)?.value); $('input', box).focus(); }; });
      wire(async (act, v) => {
        // Somebody else's unsent changes in this browser are only dropped after a second, clear yes.
        const old = account(), next = v.email.trim().toLowerCase();
        if (old && old.email !== next && unsaved() && dropped !== next) { dropped = next; throw new Error(`This browser has changes for ${old.email} that never reached that account. Sign in as ${old.email} to save them, or press the button again to drop them.`); }
        const r = await call('account/' + act, v); begin(r); paintAccount();
        if (r.code) code(r.code); else draw();
      });
    };
    const inside = () => {
      head('Your account'); box.innerHTML = accountHome(account()); paintAccount();
      let sure = false;
      $('#signout').onclick = async () => {
        const b = $('#signout'); b.disabled = true; await sync();
        if (unsaved() && !sure) { sure = true; b.disabled = false; b.textContent = 'Sign out anyway'; $('#outerror').textContent = 'Some changes have not reached your account. Signing out now would lose them.'; return; }
        try { await call('account/signout', {}); } catch (x) { b.disabled = false; $('#outerror').textContent = x.message; return; }
        wipe(); paintAccount(); countAlerts(); draw();
      };
      wire(async (act, v, f) => {
        const r = await call('account/' + act, v); f.reset();
        if (act === 'recovery') return code(r.code);
        if (act === 'delete') { wipe(); paintAccount(); countAlerts(); out('signup'); $('#account').insertAdjacentHTML('afterbegin', '<p role="status">Your account was deleted.</p>'); return; }
        f.closest('details').open = false; $('#accountnote').textContent = 'Password changed. Your other devices were signed out.';
      });
    };
    const draw = () => { const a = account(); if (a && !a.out) inside(); else out('signin'); };
    draw();
  },
  async alerts(d) {
    const show = async () => {
      const mine = alerts.get(); let cards = [];
      try { cards = await cardsFor(mine.map((a) => a.slug)); } catch { if ($('#alerts')) $('#alerts').innerHTML = '<p>Prices could not load. Your alerts are still saved. Check your connection and reload.</p>'; return; }
      const box = $('#alerts'); if (!box) return;
      box.innerHTML = alertRows(checked(mine, cards), d.mode);
      $$('[data-edit]', box).forEach((b) => { b.onclick = () => { const a = mine.find((x) => x.id === b.dataset.edit); editAlert(a, cards.find((c) => c.slug === a.slug), d.mode, show); }; });
    };
    onMoved = show; await show();
  },
};
export function start(page, data) { resize?.disconnect(); $$('form.search').forEach(searchBox); pages[page]?.(data); countAlerts(); }
const boot = document.getElementById('data');
if (boot) { const { page, data } = JSON.parse(boot.textContent); start(page, data); if (data.accounts) { hasAccounts = true; watchAccount(); } }
export { views };
