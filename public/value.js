// The value of a collection over time. The price history half also runs on the server.
import { DAY, flagSales, priceAt } from './pricing.js';

export const RANGES = [30, 90, 180, 365];
export const steps = (days) => Math.min(days, 73);
const timeAt = (i, days, now) => now - days * DAY * (1 - i / steps(days));

/** Market price of one card and grade at evenly spaced moments, oldest first, ending now. Null where nothing was known yet. */
export function priceHistory(sales, days, now) {
  const f = flagSales(sales);
  return Array.from({ length: steps(days) + 1 }, (_, i) => priceAt(f, timeAt(i, days, now))?.price ?? null);
}

/**
 * Adds the cards up at each moment. rows come from valued(); history is {slug: {grade: prices}} from priceHistory().
 * A card counts from the day it was bought (or throughout, when that is not known) until the day it was sold, and only while it has a price,
 * in both the value and the cost, so the two lines always describe the same cards.
 */
export function valueSeries(rows, history, days, now) {
  const n = steps(days), out = [];
  for (let i = 0; i <= n; i++) {
    const t = timeAt(i, days, now), p = { t, value: 0, cost: 0, qty: 0 }; let held = 0;
    for (const r of rows) {
      if (r.bought != null && Math.min(r.bought, now) > t) continue;
      if (r.sale && Math.min(r.sale.date, now) <= t) continue;
      held++;
      // The last point uses the same price as the table, so the chart ends on the total shown above it.
      const value = i === n ? r.value : history[r.slug]?.[r.grade]?.[i] == null ? null : history[r.slug][r.grade][i] * r.qty;
      if (value == null) continue;
      p.value += value; p.qty += r.qty; p.cost = r.cost == null || p.cost == null ? null : p.cost + r.cost;
    }
    // Nothing held after a sale is a true zero. Cards held without a known price are not.
    if (p.qty || (out.length && !held)) out.push(p);
  }
  return out;
}
