// Seeded random numbers so the demo looks the same every time.
export function rng(seed) {
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  r.poisson = (l) => { let k = 0, p = Math.exp(-l), s = p, u = r(); while (u > s && k < 50) { k++; p *= l / k; s += p; } return k; };
  r.pick = (list) => { let x = r() * list.reduce((n, i) => n + i[1], 0); for (const [v, w] of list) if ((x -= w) <= 0) return v; return list.at(-1)[0]; };
  return r;
}
