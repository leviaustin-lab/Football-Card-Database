// Finds which known card a line of text means. Only looks: unlike src/ingest.js it never adds a card.
// Has no Node-only code, because the clickable preview runs it in the browser.
import { parseTitle } from './parse-title.js';
import { nameKey } from './text.js';

/**
 * names: Map of player key to how many players share it. cardsOf(key) gives every known card of that name.
 * Returns {card, grade} when exactly one card fits, or {reason, options, grade} for a person to decide.
 */
export function findCard(text, names, cardsOf) {
  const p = parseTitle(text, names), no = (reason, options = []) => ({ reason, options: options.slice(0, 40), grade: p.grade });
  if (p.reject) return no(p.reject);
  if (!p.player) return no('no known player found');
  const all = cardsOf(p.player).filter((c) => nameKey(c.name) === p.player);
  const near = all.filter((c) => !p.year || c.year === p.year), inSet = near.filter((c) => p.product && c.product === p.product);
  // A card from another set is never offered as a stand-in for one we don't have.
  const options = p.product ? inSet : near;
  if (!p.year || !p.product) return no('year or set missing', options);
  if (!inSet.length) return no('not in the card list yet', options);
  if (p.unknown.length) return no(`words not understood: ${p.unknown.join(' ')}`, options);
  if (!p.number && names.get(p.player) > 1) return no('several players share this name; add the card number', options);
  let fit = inSet.filter((c) => c.insert === p.insert && !!c.auto === p.auto && !!c.relic === p.relic);
  // Some cards are only ever signed, so a line that leaves "auto" out still means that card.
  if (!fit.length && !p.insert && p.number && inSet.every((c) => c.auto)) fit = inSet;
  if (p.number) fit = fit.filter((c) => c.number.toUpperCase() === p.number);
  fit = fit.filter((c) => c.parallel.toLowerCase() === p.parallel.toLowerCase());
  if (!fit.length) return no('this version is not in the card list yet', options);
  if (fit.length > 1) return no('more than one card fits', fit);
  if (p.printRun && p.printRun !== fit[0].run) return no(`numbered /${p.printRun}, which does not match`, options);
  return { card: fit[0], grade: p.grade };
}
