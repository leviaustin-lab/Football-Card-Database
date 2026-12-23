import { ebay } from './ebay.js';
import { shopify } from './shopify.js';
import { compsapi } from './compsapi.js';

// Automatic feeds. Each has: key, name, ready() and sync(ctx) -> summary.
export const FEEDS = [ebay, shopify, compsapi];
export const SOURCE_NAMES = { ebay: 'eBay', fanatics: 'Fanatics Collect', comc: 'COMC', myslabs: 'MySlabs', goldin: 'Goldin', pristine: 'Pristine Auction', heritage: 'Heritage', shop: 'Card shop', file: 'Imported file' };

/** What the About page says about each market. Keep this honest. */
export function coverage() {
  const on = (f) => (f.ready() ? 'Connected' : 'Ready, needs a key or shop list');
  return [
    ['eBay listings', on(ebay), 'Official Browse API. Free developer key.'],
    ['Past eBay sales', on(compsapi), 'The last 3 years, from CompsAPI, an independent data company that is not part of eBay.'],
    ['Local card shops', on(shopify), "Reads the public product feed of shops on Shopify that have agreed to be listed."],
    ['Any spreadsheet of sales', 'Ready', 'Shop sales, card show sales, or a provider’s export, loaded from a file.'],
    ['Fanatics Collect, Goldin, MySlabs, Pristine Auction', on(compsapi), 'Past sales from the same company. Prices include the buyer’s fee.'],
    ['COMC, Heritage', 'Not connected', 'No open feed that we know of. Every card page links to a live search instead.'],
  ];
}
