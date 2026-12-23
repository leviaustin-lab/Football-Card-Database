import { openLive } from '../src/open.js';
import { syncAll } from '../src/sync.js';
const n = await syncAll(openLive());
console.log(`${n} cards touched`);
