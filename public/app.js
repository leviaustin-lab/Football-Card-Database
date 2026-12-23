import { views, esc, money, moverRows, cardGrid, panel, salesRows, setFlags, art, version, cardName, mainGrade } from './views.js';
import { flagSales } from './pricing.js';
import { drawChart } from './chart.js';

// Where data comes from: the server here, or bundled files in the clickable preview.
let api = {
  search: (q) => fetch('/api/search?q=' + encodeURIComponent(q)).then((r) => r.json()),
  cards: (slugs) => fetch('/api/cards?slugs=' + slugs.join(',')).then((r) => r.json()),
  url: (kind, slug) => `/${kind}/${slug}`,
};
export const setApi = (a) => { api = a; };
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

setFlags((d, grade) => new Set(flagSales(d.sales[grade].map(([t, p, s, , , , l]) => ({ t, v: p + s, likely: !!l }))).filter((s) => !s.used).map((s) => s.t)));
const watch = { get() { try { return JSON.parse(localStorage.getItem('watch') || '[]'); } catch { return []; } }, set(v) { try { localStorage.setItem('watch', JSON.stringify(v)); return true; } catch { return false; } } };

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

let resize;
const pages = {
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
    const btn = $('#watchbtn'), paint = () => { const on = watch.get().includes(d.card.slug); btn.setAttribute('aria-pressed', on); btn.textContent = on ? 'Watching' : 'Watch this card'; };
    btn.onclick = () => { const w = watch.get(), on = w.includes(d.card.slug); if (!watch.set(on ? w.filter((s) => s !== d.card.slug) : [...w, d.card.slug])) btn.textContent = 'This browser blocks saving'; else paint(); }; paint();
  },
  movers(d) { const go = () => { $('#list').innerHTML = moverRows(d.rows, $('[name=period]:checked').value, $('[name=dir]:checked').value, +$('#min').value); }; $$('.bar input,.bar select').forEach((x) => { x.onchange = go; }); go(); },
  player(d) {
    if (!d.cards.length) return;
    const v = (id) => $('#' + id).value, go = () => { $('#list').innerHTML = cardGrid(d.cards.filter((c) => (!v('fyear') || c.year === +v('fyear')) && (!v('fproduct') || c.product === v('fproduct')) && (!v('fparallel') || c.parallel === v('fparallel')) && (!$('#frc').checked || c.rc) && (!$('#fau').checked || c.auto)), v('fsort')); };
    $$('.bar input,.bar select').forEach((x) => { x.onchange = go; }); go();
  },
  async watchlist() { const s = watch.get(); if (s.length) { const c = await api.cards(s); if (c.length && $('#watch')) $('#watch').innerHTML = cardGrid(c, 'price'); } },
};
export function start(page, data) { resize?.disconnect(); $$('form.search').forEach(searchBox); pages[page]?.(data); }
const boot = document.getElementById('data');
if (boot) { const { page, data } = JSON.parse(boot.textContent); start(page, data); }
export { views };
