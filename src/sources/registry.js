import { ebay } from './ebay.js';
import { shopify } from './shopify.js';

// Automatic feeds. Each has: key, name, ready() and sync(ctx) -> summary.
export const FEEDS = [ebay, shopify];
export const SOURCE_NAMES = { ebay: 'eBay', fanatics: 'Fanatics Collect', comc: 'COMC', myslabs: 'MySlabs', goldin: 'Goldin', heritage: 'Heritage', shop: 'Card shop', file: 'Imported file' };

/** What the About page says about each market. Keep this honest. */
export function coverage() {
  const on = (f) => (f.ready() ? 'Connected' : 'Ready, needs a key or shop list');
  return [
    ['eBay listings', on(ebay), 'Official Browse API. Free developer key.'],
    ['eBay sold prices', process.env.EBAY_RECORD_SALES === '1' && ebay.ready() ? 'Connected' : 'Needs approval from eBay', "Sold data and price averages need eBay's sign-off, or a licensed data provider."],
    ['Local card shops', on(shopify), "Reads the public product feed of shops on Shopify that have agreed to be listed."],
    ['Any spreadsheet of sales', 'Ready', 'Shop sales, card show sales, or a provider’s export, loaded from a file.'],
    ['Fanatics Collect, COMC, MySlabs, Goldin, Heritage', 'Not connected', 'No open feed that we know of. Each needs a partnership or a licensed provider. Every card page links to a live search instead.'],
  ];
}
