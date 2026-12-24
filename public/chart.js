// Price chart: one dot per sale, a line for the market price, and a bar per period for how many sold.
import { DAY, flagSales, priceLine, priceAt } from './pricing.js';
import { valueSeries } from './value.js';
import { esc, money, day, gradeSort } from './views.js';

const nice = (lo, hi, n = 5) => { const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].find((m) => m * p >= raw) * p; const out = []; for (let v = Math.ceil(lo / s) * s; v <= hi + 1e-9; v += s) out.push(v); return out; };
const axisMoney = (c) => { const v = c / 100; return v >= 10000 ? `$${+(v / 1000).toFixed(1)}K` : v >= 100 || Number.isInteger(v) ? `$${Math.round(v).toLocaleString('en-US')}` : `$${v.toFixed(2)}`; };
const toSales = (rows) => rows.map(([t, p, s, , , , likely]) => ({ t, v: p + s, likely: !!likely }));

/** Dates along the bottom, spaced to suit the period and the width. */
function dates(from, now, x, { W, L, R, H }) {
  const months = [], span = (now - from) / DAY;
  if (span <= 45) for (let t = now, step = Math.max(1, Math.ceil(span / 6.5)); t > from; t -= step * DAY) months.push([t, new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })]);
  else { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(1); const step = Math.max(1, Math.ceil(span / 30 / Math.max(3, Math.floor(W / 95)))); for (; +d > from; d.setMonth(d.getMonth() - step)) months.push([+d, d.toLocaleDateString('en-US', span > 330 ? { month: 'short', year: '2-digit' } : { month: 'short' }).replace(/ (\d\d)$/, " '$1")]); }
  return months.filter(([t]) => x(t) > L + 12 && x(t) < W - R + 1).map(([t, n]) => `<text x="${Math.min(x(t), W - 24)}" y="${H - 6}" text-anchor="middle">${n}</text>`).join('');
}

/** The collection's value over time, with what was paid for the same cards when that is known for all of them. */
export function drawValue(box, rows, history, { days, now, demo }) {
  const pts = valueSeries(rows, history, days, now), sample = demo ? 'Sample value' : 'Value';
  if (pts.length < 2) { box.innerHTML = `<p class="cap">${pts.length ? 'The chart starts once there is more than one point in time to show. Check back in a few days.' : 'None of these cards has a market price in this period yet.'}</p>`; return; }
  const W = Math.max(280, box.clientWidth), L = 56, R = 14, T = 14, B = 26, H = Math.round(Math.min(340, Math.max(240, W * 0.36)));
  // With few days owned the chart starts at the first purchase, not with an empty stretch.
  const from = pts[0].t, end = pts.at(-1), paid = pts.every((p) => p.cost != null) && pts.some((p) => p.cost > 0);
  const all = pts.flatMap((p) => (paid ? [p.value, p.cost] : [p.value])), x = (t) => L + ((t - from) / (end.t - from)) * (W - L - R);
  let lo = Math.min(...all), hi = Math.max(...all); const pad = (hi - lo || hi * 0.2 || 100) * 0.1; lo = Math.max(0, lo - pad); hi += pad;
  const y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B), at = (p, k) => `${x(p.t).toFixed(1)} ${y(p[k]).toFixed(1)}`;
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${at(p, 'value')}`).join(''), steps = pts.map((p, i) => (i ? `H${x(p.t).toFixed(1)}V${y(p.cost).toFixed(1)}` : `M${at(p, 'cost')}`)).join('');
  const early = rows.some((r) => r.value != null && r.bought == null), sold = rows.some((r) => r.sale), pick = pts.filter((_, i) => (pts.length - 1 - i) % Math.ceil(pts.length / 12) === 0).reverse();
  box.innerHTML = `${paid ? `<p class="legend"><span><i style="background:var(--s1)"></i>${sample}</span><span><i style="background:var(--s2)"></i>You paid</span></p>` : ''}<svg height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${sample} of your collection from ${day(from)}, ${money(pts[0].value)}, to today, ${money(end.value)}. Use the arrow keys to read other days.">${nice(lo, hi).map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${axisMoney(v)}</text>`).join('')}${dates(from, end.t, x, { W, L, R, H })}
${paid ? `<path d="${steps}" fill="none" stroke="var(--s2)" stroke-width="2"/>` : ''}<path d="${line}" fill="none" stroke="var(--s1)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/><line class="hair" y1="${T}" y2="${H - B}" stroke="var(--dim)" hidden/><circle class="dot" r="6" fill="var(--s1)" stroke="var(--bg)" stroke-width="2" hidden/></svg><div class="tip" hidden></div>
<p class="cap">${demo ? 'Sample prices, not real ones. ' : ''}A card joins the line on the day you bought it, or at its first recorded sale if that is later.${sold ? ' It leaves on the day you sold it.' : ''}${early ? ' Cards with no purchase date count for the whole period.' : ''}${paid ? '' : ' Enter what you paid for every card to see that line too.'}</p>
<details><summary>Show these numbers as a table</summary><div class="scroll"><table class="stack"><thead><tr><th>Date</th><th class="r">Cards</th><th class="r">${sample}</th>${paid ? '<th class="r">You paid</th>' : ''}</tr></thead><tbody>${pick.map((p) => `<tr><td>${day(p.t)}</td><td class="r">${p.qty}</td><td class="r"><b>${money(p.value)}</b></td>${paid ? `<td class="r">${money(p.cost)}</td>` : ''}</tr>`).join('')}</tbody></table></div></details>`;
  const dot = box.querySelector('.dot');
  hover(box, W, (px) => {
    const t = from + ((px - L) / (W - L - R)) * (end.t - from), p = pts.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
    dot.setAttribute('cx', x(p.t)); dot.setAttribute('cy', y(p.value));
    return { x: x(p.t), y: y(p.value), html: `<b>${money(p.value)}</b>${sample}, ${day(p.t)}${paid ? `<br>You paid ${money(p.cost)}` : ''}<br>${p.qty} ${p.qty === 1 ? 'card' : 'cards'}` };
  });
}

export function drawChart(box, data, grade, { range, view }) {
  const W = Math.max(280, box.clientWidth), now = Date.now(), L = 56, R = view === 'compare' ? 92 : 14, H = Math.round(Math.min(380, Math.max(260, W * 0.45))), T = 14, B = 26, VH = view === 'compare' ? 0 : 58;
  const flagged = flagSales(toSales(data.sales[grade]));
  const from = range ? now - range * DAY : Math.min(...flagged.map((s) => s.t)) - DAY;
  const x = (t) => L + ((t - from) / (now - from)) * (W - L - R);
  const span = (now - from) / DAY, ticksX = dates(from, now, x, { W, L, R, H });
  const grid = (ts, y, f) => ts.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${f(v)}</text>`).join('');
  const path = (pts, y) => pts.map(([t, v], i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)} ${y(v).toFixed(1)}`).join('');

  if (view === 'compare') {
    const names = data.grades.filter((g) => g.price && g.n >= 6).sort((a, b) => b.n - a.n).slice(0, 4).map((g) => g.grade).sort((a, b) => gradeSort(a, b));
    const series = names.map((n, i) => { const pts = priceLine(flagSales(toSales(data.sales[n])), from, now, 120); const base = pts[0]?.[1]; return { n, c: `var(--s${i + 1})`, pts: pts.map(([t, v]) => [t, (v / base - 1) * 100, v]) }; }).filter((s) => s.pts.length > 1);
    if (!series.length) { box.innerHTML = '<p class="cap">Not enough sales in this period to compare grades.</p>'; return; }
    const all = series.flatMap((s) => s.pts.map((p) => p[1])); let lo = Math.min(0, ...all), hi = Math.max(0, ...all); const pad = (hi - lo || 10) * 0.08; lo -= pad; hi += pad;
    const y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B);
    const ends = series.map((s) => ({ s, y: y(s.pts.at(-1)[1]) })).sort((a, b) => a.y - b.y); ends.forEach((e, i) => { e.ly = i ? Math.max(e.y, ends[i - 1].ly + 17) : e.y; });
    box.innerHTML = `<p class="legend">${series.map((s) => `<span><i style="background:${s.c}"></i>${esc(s.n)}</span>`).join('')}</p><svg height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Price change by grade since the start of the period">${grid(nice(lo, hi), y, (v) => `${v > 0 ? '+' : ''}${+v.toFixed(1)}%`)}${ticksX}${series.map((s) => `<path d="${path(s.pts, y)}" fill="none" stroke="${s.c}" stroke-width="2" stroke-linejoin="round"/>`).join('')}${ends.map((e) => `${Math.abs(e.ly - e.y) > 3 ? `<path d="M${W - R + 1} ${e.y}L${W - R + 9} ${e.ly}" stroke="${e.s.c}"/>` : ''}<text x="${W - R + 12}" y="${e.ly + 4}">${esc(e.s.n)}</text>`).join('')}<line class="hair" y1="${T}" y2="${H - B}" stroke="var(--dim)" hidden/></svg><div class="tip" hidden></div><p class="cap">Percent change in market price since the start of the period, so cheap and expensive grades can share one chart.</p>`;
    hover(box, W, (px) => { const t = from + ((px - L) / (W - L - R)) * (now - from); const rows = series.map((s) => [s, s.pts.reduce((a, b) => (Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a))]); return { x: x(rows[0][1][0]), y: T + 10, html: `${day(rows[0][1][0])}${rows.map(([s, p]) => `<div><i style="background:${s.c}"></i><b>${p[1] >= 0 ? '+' : ''}${p[1].toFixed(1)}%</b> ${esc(s.n)}, ${money(p[2])}</div>`).join('')}` }; });
    return;
  }
  const dots = flagged.filter((s) => s.t >= from), line = priceLine(flagged, from, now, 200);
  const used = dots.filter((s) => s.used).map((s) => s.v).concat(line.map((p) => p[1]));
  if (!used.length) { box.innerHTML = '<p class="cap">No counted sales in this period. Try a longer range.</p>'; return; }
  let lo = Math.min(...used), hi = Math.max(...used); const pad = (hi - lo || hi * 0.2) * 0.1; lo = Math.max(0, lo - pad); hi += pad;
  const y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const off = dots.filter((s) => s.v < lo || s.v > hi).length, inside = dots.filter((s) => s.v >= lo && s.v <= hi);
  const bins = Math.min(52, Math.max(8, Math.round((now - from) / DAY / 7))), count = Array(bins).fill(0);
  dots.forEach((s) => count[Math.min(bins - 1, Math.floor(((s.t - from) / (now - from)) * bins))]++);
  const top = Math.max(...count), bw = (W - L - R) / bins, thick = Math.min(24, bw - 2);
  box.innerHTML = `<svg height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(grade)} sales and market price over time. The same sales are listed in the table below.">${grid(nice(lo, hi), y, axisMoney)}${ticksX}
${inside.map((s) => `<circle cx="${x(s.t).toFixed(1)}" cy="${y(s.v).toFixed(1)}" r="4" fill="${s.used ? 'var(--s1)' : 'none'}" ${s.used ? 'fill-opacity=".35"' : 'stroke="var(--dim)" stroke-width="1.5"'}/>`).join('')}<path d="${path(line, y)}" fill="none" stroke="var(--bg)" stroke-width="5" stroke-linejoin="round"/><path d="${path(line, y)}" fill="none" stroke="var(--s1)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/><line class="hair" y1="${T}" y2="${H - B}" stroke="var(--dim)" hidden/><circle class="dot" r="6" fill="var(--s1)" stroke="var(--bg)" stroke-width="2" hidden/></svg>
<svg height="${VH}" viewBox="0 0 ${W} ${VH}" role="img" aria-label="Number of sales over time, up to ${top} per period"><text x="${L - 8}" y="14" text-anchor="end">${top}</text><text x="${L - 8}" y="${VH - 2}" text-anchor="end">0</text>${count.map((n, i) => { const h = (n / top) * (VH - 6); return n ? `<path d="M${(L + i * bw + (bw - thick) / 2).toFixed(1)} ${VH - 1}v${-(h - Math.min(3, h)).toFixed(1)}q0 -3 3 -3h${(thick - 6).toFixed(1)}q3 0 3 3v${(h - Math.min(3, h)).toFixed(1)}z" fill="var(--s1)" opacity=".55"/>` : ''; }).join('')}</svg><div class="tip" hidden></div>
<p class="cap">Line: market price. Dots: single sales. Hollow dots don't count towards the price.${off ? ` ${off} out-of-line ${off === 1 ? 'sale is' : 'sales are'} off the chart but in the table.` : ''} Bars: sales ${span > 60 ? 'per week' : 'per period'}.</p>`;
  const dot = box.querySelector('.dot');
  hover(box, W, (px, py) => {
    const near = inside.map((s) => [s, Math.hypot(x(s.t) - px, y(s.v) - py)]).sort((a, b) => a[1] - b[1])[0];
    if (near && near[1] < 14) { const s = near[0]; dot.setAttribute('cx', x(s.t)); dot.setAttribute('cy', y(s.v)); return { x: x(s.t), y: y(s.v), html: `<b>${money(s.v)}</b>Sold ${day(s.t)}${s.used ? '' : '<br>Not counted'}` }; }
    if (!line.length) return null;
    const t = from + ((px - L) / (W - L - R)) * (now - from), p = line.reduce((a, b) => (Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a)), r = priceAt(flagged, p[0]);
    dot.setAttribute('cx', x(p[0])); dot.setAttribute('cy', y(p[1]));
    return { x: x(p[0]), y: y(p[1]), html: `<b>${money(p[1])}</b>Market price, ${day(p[0])}<br>${money(r.low)} to ${money(r.high)}` };
  });
}

function hover(box, W, at) {
  const svg = box.querySelector('svg'), tip = box.querySelector('.tip'), extra = [...box.querySelectorAll('.hair,.dot')];
  const hide = () => { tip.hidden = true; extra.forEach((e) => e.setAttribute('hidden', '')); };
  const show = (px, py) => {
    const h = at(px, py); if (!h) return hide();
    tip.innerHTML = h.html; tip.hidden = false; extra.forEach((e) => e.removeAttribute('hidden'));
    const hair = box.querySelector('.hair'); hair.setAttribute('x1', h.x); hair.setAttribute('x2', h.x);
    const w = tip.offsetWidth; tip.style.translate = `${h.x + 14 + w > W ? Math.max(0, h.x - w - 14) : h.x + 14}px ${Math.max(0, svg.getBoundingClientRect().top - box.getBoundingClientRect().top + h.y - 30)}px`;
  };
  svg.tabIndex = 0; let k = W;
  svg.onpointermove = (e) => { const r = svg.getBoundingClientRect(); k = ((e.clientX - r.left) / r.width) * W; show(k, ((e.clientY - r.top) / r.height) * svg.viewBox.baseVal.height); };
  svg.onpointerleave = svg.onblur = hide;
  svg.onfocus = () => svg.matches(':focus-visible') && show(k, -99);
  svg.onkeydown = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); k = Math.min(W, Math.max(0, k + (d * W) / 60)); show(k, -99); } };
}
