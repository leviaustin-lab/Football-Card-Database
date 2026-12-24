// The rules behind the deal checker: is this a good price to buy at, sell at or trade at?
// Every amount is whole cents. The market price always comes from public/pricing.js and is never guessed here.
import { DAY, flagSales } from './pricing.js';

/** What counts as fair, as a share of the market price. The selling range was chosen by the site's owners. */
export const FAIR = { buy: [0.9, 1.05], sell: [0.85, 0.9], trade: 0.05 };
/** eBay's trading card fees (ebay.com/help/selling, December 2026) and a typical cost to post one card. */
export const EBAY = { rate: 0.1325, upTo: 750000, above: 0.0235, order: 40, smallOrder: 30, small: 1000, postage: 500 };

const step = (c) => (c >= 1000 ? 100 : 25);
const down = (c) => Math.max(25, Math.floor(c / step(c)) * step(c)), up = (c) => Math.ceil(c / step(c)) * step(c);
/** A number a person would say out loud: $68, or $225 for dearer cards. */
export const round = (c) => { const s = c >= 20000 ? 500 : step(c); return Math.max(25, Math.round(c / s) * s); };
const range = (market, [lo, hi]) => [Math.round(market * lo), Math.round(market * hi)];

/** What a seller keeps from one eBay sale at this price. Can be below zero for very cheap cards. */
export function keepFromEbay(price) {
  const fee = Math.min(price, EBAY.upTo) * EBAY.rate + Math.max(0, price - EBAY.upTo) * EBAY.above;
  return Math.round(price - fee) - (price > EBAY.small ? EBAY.order : EBAY.smallOrder) - EBAY.postage;
}
export function buyCheck(ask, market) {
  const fair = range(market, FAIR.buy);
  return { verdict: ask <= fair[0] ? 'good' : ask <= fair[1] ? 'fair' : 'bad', fair, say: Math.min(ask, round(Math.min(market * 0.85, ask * 0.9))), limit: down(fair[1]), resale: keepFromEbay(market) - ask };
}
export function sellCheck(offer, market) {
  const fair = range(market, FAIR.sell), say = round(market * 0.95), keep = keepFromEbay(market);
  return { verdict: offer > fair[1] ? 'good' : offer >= fair[0] ? 'fair' : 'bad', fair, say, limit: up(fair[0]), take: offer >= say, keep, versusEbay: offer - keep };
}
/** give and get are the market value of each side, with cash. */
export function tradeCheck(give, get) {
  const diff = get - give, room = Math.max(give, get) * FAIR.trade;
  return { verdict: diff > room ? 'good' : diff >= -room ? 'fair' : 'bad', diff, cash: diff < -room ? round(-diff) : 0 };
}

/** The newest sales that count towards the price, newest first, and how many there were in 90 days. rows are [time, price, shipping, , , , likely]. */
export function recentSales(rows, now, limit = 8) {
  const used = flagSales(rows.map(([t, p, s, , , , likely]) => ({ t, v: p + s, likely: !!likely }))).filter((x) => x.used && x.t <= now && x.t > now - 365 * DAY);
  return { n90: used.filter((x) => x.t > now - 90 * DAY).length, sales: used.slice(-limit).reverse().map((x) => [x.t, x.v]) };
}
