// Live searches on real marketplaces for any player or card. Free, and they work without any API key.
const enc = encodeURIComponent;
export function cardQuery(c, grade) {
  return [c.year, c.product, c.name, c.number && `#${c.number}`, c.insert, c.parallel !== 'Base' && c.parallel, c.auto && 'auto', grade && grade !== 'Raw' && grade].filter(Boolean).join(' ');
}
export function liveLinks(query) {
  const ebay = 'https://www.ebay.com/sch/i.html?_sacat=261328&_nkw=' + enc(query);
  const on = (site) => 'https://www.google.com/search?q=' + enc(`site:${site} ${query.replaceAll('#', '')}`);
  return [
    ['eBay, cheapest first', ebay + '&_sop=15'],
    ['eBay, ending soon', ebay + '&LH_Auction=1&_sop=1'],
    ['eBay, sold prices', ebay + '&LH_Sold=1&LH_Complete=1'],
    ['Fanatics Collect', on('fanaticscollect.com')],
    ['COMC', on('comc.com')],
    ['MySlabs', on('myslabs.com')],
    ['Goldin', on('goldin.co')],
    ['PSA auction prices', on('psacard.com/auctionprices')],
  ];
}
