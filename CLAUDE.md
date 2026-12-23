# Waxline

Football card price tracker. Plain JavaScript, Node 22+, built-in SQLite, no dependencies. Keep it that way unless there is a strong reason.

- Run `npm test` before every commit. Run `npm run backtest` after touching `public/pricing.js` and compare with the numbers before.
- Never show a made-up price as real. Demo data lives only in `data/demo.db`; live code must not read it.
- A wrong card match is worse than a missed one. `src/parse-title.js` reports words it does not know and `src/ingest.js` then sends the title to review. Add a test title for every matching fix.
- All sales and listings enter through `src/ingest.js`.
- Accounts live in `data/accounts.db`, never in the price database. A person's lists are private to them and never feed prices. New lists sync by adding a line to `LISTS` in `public/lists.js`; their `clean()` runs on the server too.
- Money is whole US cents. Times are milliseconds.
- `public/` files run in both the browser and the server, so no Node-only code there. Escape everything with `esc()`.
- No scraping of sites that forbid it. New marketplaces need an official feed, a licence or permission.
- `sport` columns exist on players and sets so other sports can be added later.
- The repository is public: no keys, no private data.
