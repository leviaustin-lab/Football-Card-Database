// eBay Browse API. Needs EBAY_CLIENT_ID and EBAY_CLIENT_SECRET in .env (free developer account).
// Written from eBay's documented response format and tested against sample responses only;
// it has not yet talked to the real service.
const API = 'https://api.ebay.com';
const env = process.env;
let token = null;

async function auth(fetchFn) {
  if (token && token.until > Date.now() + 60e3) return token.value;
  const r = await fetchFn(`${API}/identity/v1/oauth2/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: 'Basic ' + Buffer.from(`${env.EBAY_CLIENT_ID}:${env.EBAY_CLIENT_SECRET}`).toString('base64') },
    body: 'grant_type=client_credentials&scope=' + encodeURIComponent(`${API}/oauth/api_scope`),
  });
  if (!r.ok) throw new Error(`eBay sign-in failed (${r.status}). Check the two eBay keys in .env`);
  const j = await r.json();
  token = { value: j.access_token, until: Date.now() + j.expires_in * 1000 };
  return token.value;
}

async function get(fetchFn, path) {
  const headers = { authorization: `Bearer ${await auth(fetchFn)}`, 'x-ebay-c-marketplace-id': 'EBAY_US' };
  // With an eBay Partner Network campaign id, clicks through to eBay can earn commission.
  if (env.EBAY_CAMPAIGN_ID) headers['x-ebay-c-enduserctx'] = `affiliateCampaignId=${env.EBAY_CAMPAIGN_ID}`;
  const r = await fetchFn(`${API}/buy/browse/v1${path}`, { headers });
  if (r.status === 404) return null;
  if (r.status === 429) throw Object.assign(new Error('eBay daily call limit reached'), { limit: true });
  if (!r.ok) throw new Error(`eBay answered ${r.status}`);
  return r.json();
}

export function toListing(i) {
  const auction = i.buyingOptions?.includes('AUCTION') && !i.buyingOptions?.includes('FIXED_PRICE');
  const price = auction ? i.currentBidPrice ?? i.price : i.price;
  const ship = i.shippingOptions?.map((s) => s.shippingCost?.value).filter((v) => v != null).map(Number);
  return {
    source: 'ebay', externalId: i.itemId, title: i.title, price: price?.value, currency: price?.currency,
    shipping: ship?.length ? Math.min(...ship) : null, url: i.itemAffiliateWebUrl || i.itemWebUrl, seller: i.seller?.username,
    kind: auction ? 'auction' : 'fixed', endsAt: i.itemEndDate ? Date.parse(i.itemEndDate) : null,
  };
}

export const ebay = {
  key: 'ebay', name: 'eBay',
  ready: () => !!(env.EBAY_CLIENT_ID && env.EBAY_CLIENT_SECRET),
  async sync({ db, ingest, touched, fetchFn = fetch, now = Date.now() }) {
    const out = { calls: 0, added: 0, updated: 0, review: 0, ended: 0, sold: 0 };
    const cap = Number(env.EBAY_CALLS_PER_SYNC || 150);
    // Up to half the searches keep players who have cards fresh. The rest find cards for players who have none yet,
    // newest players first, so the catalog keeps growing however many cards there are.
    const room = Math.ceil(cap * 0.7);
    const pick = (has, limit) => db.prepare(`SELECT id,name FROM players WHERE last_synced<=? AND id ${has ? '' : 'NOT '}IN (SELECT player_id FROM cards)
      ORDER BY last_synced, last DESC, draft_pick IS NULL, draft_pick LIMIT ?`).all(now - 6 * 36e5, limit);
    const known = pick(true, Math.ceil(room / 2)), players = [...known, ...pick(false, room - known.length)];
    const mark = db.prepare('UPDATE players SET last_synced=? WHERE id=?');
    for (const p of players) {
      const r = await get(fetchFn, `/item_summary/search?category_ids=261328&limit=200&filter=${encodeURIComponent('buyingOptions:{FIXED_PRICE|AUCTION}')}&q=${encodeURIComponent(p.name + ' football')}`);
      out.calls++;
      for (const i of r?.itemSummaries || []) {
        const x = ingest.listing({ ...toListing(i), seenAt: now });
        if (x.status in out) out[x.status]++;
        if (x.cardId) touched.add(x.cardId);
      }
      mark.run(now, p.id);
    }
    // A listing missing from search is not proof of a sale, so ask eBay about each one.
    const stale = db.prepare("SELECT * FROM listings WHERE source='ebay' AND status='active' AND (last_seen<? OR ends_at<?) ORDER BY last_seen LIMIT ?").all(now - 12 * 36e5, now, Math.max(0, cap - out.calls));
    const set = db.prepare('UPDATE listings SET status=?,last_seen=? WHERE id=?');
    for (const l of stale) {
      const i = await get(fetchFn, `/item/${encodeURIComponent(l.external_id)}`);
      out.calls++;
      const a = i?.estimatedAvailabilities?.[0];
      const sold = (a?.estimatedSoldQuantity ?? 0) > 0;
      const over = !i || (i.itemEndDate && Date.parse(i.itemEndDate) < now) || a?.estimatedAvailabilityStatus === 'OUT_OF_STOCK';
      if (!over) { set.run('active', now, l.id); continue; }
      set.run(sold ? 'sold' : 'ended', now, l.id);
      out.ended++;
      if (sold) out.sold++;
      // Off until eBay approves this use: their terms restrict building price averages from their data.
      if (sold && env.EBAY_RECORD_SALES === '1') {
        const x = toListing(i);
        const offers = i.buyingOptions?.includes('BEST_OFFER');
        ingest.sale({ ...x, cardId: l.card_id, grade: l.grade, soldAt: Math.min(now, x.endsAt || now), status: offers ? 'likely' : 'confirmed' });
      }
      touched.add(l.card_id);
    }
    return out;
  },
};
