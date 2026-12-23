export function norm(s) {
  return String(s ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`.]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
const SUFFIX = /\s+(jr|sr|ii|iii|iv|v)$/;
/** Name key: lower case, no punctuation, no Jr/II etc. "Patrick Mahomes II" -> "patrick mahomes" */
export function nameKey(s) {
  let n = norm(s).replace(SUFFIX, '');
  // "c j stroud" and "cj stroud" are the same person
  n = n.replace(/^([a-z]) ([a-z])(?= )/, '$1$2');
  return n;
}
export const slugify = (s) => norm(s).replace(/ /g, '-');
