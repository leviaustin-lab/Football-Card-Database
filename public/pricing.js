// The price engine. Runs in the browser (charts) and on the server (rankings), so both always agree.
// A sale is {t: ms, v: buyer's total in cents, likely?: true}.
export const DAY = 864e5;
const RUN = 3;
const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Weighted quantile with interpolation. items: [value, weight][] */
export function weightedQuantile(items, q) {
  const s = [...items].sort((a, b) => a[0] - b[0]);
  const total = s.reduce((n, x) => n + x[1], 0);
  let run = 0, prev = null;
  for (const [v, w] of s) {
    const mid = (run + w / 2) / total;
    if (mid >= q) return prev ? prev[0] + ((v - prev[0]) * (q - prev[1])) / (mid - prev[1]) : v;
    prev = [v, mid]; run += w;
  }
  return s.at(-1)[0];
}

/**
 * Marks sales that should not move the price: likely (unconfirmed) sales, and odd ones out.
 * A sale is odd when it is far from its neighbours in time, unless it is part of a run: RUN sales in a row
 * that agree with each other. When a player breaks out, every new sale lands at the new level, so they count.
 * Bad matches and shill bids are scattered between normal sales, so they don't.
 */
export function flagSales(sales) {
  const s = [...sales].sort((a, b) => a.t - b.t);
  const ok = s.filter((x) => !x.likely);
  const logs = ok.map((x) => Math.log(x.v));
  const near = ok.map((_, i) => {
    let lo = i, hi = i; const out = [];
    while (out.length < 8 && (lo > 0 || hi < ok.length - 1)) {
      const a = lo > 0 ? ok[i].t - ok[lo - 1].t : Infinity, b = hi < ok.length - 1 ? ok[hi + 1].t - ok[i].t : Infinity;
      out.push(a <= b ? --lo : ++hi);
    }
    return out;
  });
  const residual = ok.map((_, i) => (near[i].length ? logs[i] - median(near[i].map((j) => logs[j])) : 0));
  const scale = Math.max(0.08, 1.4826 * median(residual.length ? residual.map(Math.abs) : [0]));
  const limit = Math.min(Math.log(2), Math.max(Math.log(1.45), 3.5 * scale));
  const odd = new Set();
  const agrees = (i, j) => Math.abs(logs[i] - logs[j]) < 0.3;
  const inRun = (i) => { let a = i, b = i; while (a > 0 && agrees(a - 1, i)) a--; while (b < ok.length - 1 && agrees(b + 1, i)) b++; return b - a + 1 >= RUN; };
  if (ok.length >= 5) ok.forEach((x, i) => {
    if (Math.abs(residual[i]) > limit && !inRun(i)) odd.add(x);
  });
  return s.map((x) => ({ ...x, used: !x.likely && !odd.has(x) }));
}

/** Market price at a moment, from sales already passed through flagSales(). */
export function priceAt(flagged, at) {
  const past = flagged.filter((x) => x.used && x.t <= at && x.t > at - 365 * DAY);
  if (!past.length) return null;
  const span = [14, 30, 60, 90, 180, 365].find((d) => past.filter((x) => x.t > at - d * DAY).length >= 4) ?? 365;
  const win = past.filter((x) => x.t > at - span * DAY);
  const half = span / 3;
  const items = win.map((x) => [Math.log(x.v), 0.5 ** ((at - x.t) / DAY / half)]);
  const price = Math.round(Math.exp(weightedQuantile(items, 0.5)));
  const low = Math.round(Math.exp(weightedQuantile(items, 0.2))), high = Math.round(Math.exp(weightedQuantile(items, 0.8)));
  const n30 = past.filter((x) => x.t > at - 30 * DAY).length, n90 = past.filter((x) => x.t > at - 90 * DAY).length;
  const confidence = n30 >= 8 && Math.log(high / low) < 0.35 ? 'high' : n90 >= 3 ? 'medium' : 'low';
  return { price, low, high, n30, n90, n: past.length, confidence, span };
}

export function priceLine(flagged, from, to, points = 180) {
  const step = Math.max(DAY, (to - from) / points);
  const out = [];
  for (let t = to; t >= from; t -= step) { const p = priceAt(flagged, t); if (p) out.push([t, p.price]); }
  return out.reverse();
}

export function summarize(sales, now) {
  const f = flagSales(sales);
  const cur = priceAt(f, now);
  const last = f.filter((x) => x.used).at(-1);
  const change = (d) => {
    const old = priceAt(f, now - d * DAY);
    // A change between two shaky prices is noise, so it is not reported.
    return cur && old && cur.confidence !== 'low' && old.confidence !== 'low' ? cur.price / old.price - 1 : null;
  };
  return { ...(cur ?? { price: null, low: null, high: null, n30: 0, n: 0, confidence: 'none' }), last, chg7: change(7), chg30: change(30), chg90: change(90) };
}
