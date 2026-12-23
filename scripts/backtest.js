// Checks the price engine against simulated markets where the true price is known.
// It cannot prove accuracy on real cards; run a real backtest once real sales are flowing.
import { DAY, flagSales, priceAt } from '../public/pricing.js';
import { rng } from './random.js';
const r = rng(+process.argv[2] || 7), g = r.gauss, now = Date.UTC(2026, 0, 1);
const err = { waxline: [], 'plain average, 30 days': [], 'plain median, 90 days': [], 'last sale': [] };
for (let k = 0; k < 600; k++) {
  const rate = [0.05, 0.2, 0.8][k % 3], drift = g() * 0.003, truth = []; let p = 1000 + r() * 50000;
  for (let d = 0; d < 365; d++) { p *= Math.exp(drift + g() * 0.02 + (r() < 0.003 ? (r() < 0.6 ? 1 : -1) * (0.3 + r() * 0.6) : 0)); truth.push(p); }
  const sales = [];
  truth.forEach((v, d) => { for (let n = r.poisson(rate); n--;) { const junk = r(); sales.push({ t: now - (364 - d) * DAY - r() * DAY * 0.9, v: v * Math.exp(g() * 0.1) * (junk < 0.03 ? 0.2 + r() * 0.3 : junk < 0.06 ? 1.6 + r() * 2 : 1) }); } });
  if (!sales.length) continue;
  sales.sort((a, b) => a.t - b.t);
  const row = {};
  const add = (n, v) => { row[n] = v ? Math.abs(v / p - 1) : null; };
  const w = (d) => sales.filter((s) => s.t > now - d * DAY).map((s) => s.v).sort((a, b) => a - b);
  add('waxline', priceAt(flagSales(sales), now)?.price);
  const a = w(30); add('plain average, 30 days', a.length && a.reduce((x, y) => x + y) / a.length);
  const m = w(90); add('plain median, 90 days', m[m.length >> 1]);
  add('last sale', sales.at(-1).v);
  // Only compare markets that every method can price, so nobody gets to skip the hard ones.
  if (Object.values(row).every((v) => v != null)) for (const n in row) err[n].push(row[n]);
}
console.log('Simulated markets, typical (median) and bad-case (90th percentile) error:');
for (const [n, e] of Object.entries(err)) { e.sort((a, b) => a - b); const q = (x) => (e[Math.floor(e.length * x)] * 100).toFixed(1).padStart(5) + '%'; console.log(n.padEnd(24), q(0.5), q(0.9), ` (${e.length} markets)`); }
