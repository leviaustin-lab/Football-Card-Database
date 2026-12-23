# Waxline

Football card prices: search any player, pick the exact card and grade, see the market price, its history, and what is for sale now. ("Waxline" is a working name. Change it in one place: `SITE` in `public/views.js`.)

## See it on your computer

1. Install Node.js 22 or newer from [nodejs.org](https://nodejs.org) (the "LTS" button).
2. On this GitHub page click **Code**, then **Download ZIP**, and unzip it. Or use [GitHub Desktop](https://desktop.github.com): **File > Clone repository**.
3. Open a terminal in that folder and run:

```bash
npm start
```

4. Open http://localhost:3000. There is nothing else to install.

This is the **demo**: real players and cards, made-up prices, with a yellow banner saying so.

## Demo and live

| | Demo | Live |
|---|---|---|
| Start with | `npm start` | `npm run live` |
| Prices | Made up | Only real sales you feed it |
| Database file | `data/demo.db` | `data/live.db` |

They are separate files and never mix. Live starts empty and shows no price until it has real sales.

## Getting real data in

- **eBay listings (free key).** Make a developer account at developer.ebay.com, copy `.env.example` to `.env`, paste in the two keys, run `npm run live`. It has only been tested against sample responses so far, so watch the first run.
- **Past sales (free key).** Make an account at compsapi.com and put the key in `.env` as `COMPSAPI_KEY`. It brings in eBay sales from the last 3 years, plus Fanatics Collect, Goldin, MySlabs and Pristine Auction. The free plan is 100 searches a month, about enough to read every card in the starter catalog once. $9 a month buys 5,000. Things to know:
  - CompsAPI is not part of eBay and holds no eBay licence. Its terms let us store the sales for good and show them on this site, but not hand out the raw sales in bulk. Never commit them to this public repository or offer them as a download.
  - It says some eBay prices include the buyer's postage and tax, so a few sales read a little high.
  - For popular cards, older sales are a sample from each month, so the chart is right but the count of old sales is not complete.
  - One listing that sold several copies comes back as an average, so those are left out. So are unpaid sales.
- **Sold prices from eBay itself.** eBay's application form says this access "cannot be granted upon request". Leave `EBAY_RECORD_SALES=0`. Before switching on eBay's own listings next to past sales from another company, check eBay's API agreement: it may not allow showing the two together.
- **Card shops on Shopify (free).** Ask the shop, then copy `shops.example.json` to `shops.json`, add their address and set `"agreed": true`.
- **Any spreadsheet (free).** Save it as CSV with the columns in `imports/example.csv`, then `npm run import -- imports/your-file.csv`. Loading the same file twice is safe.

Titles the site can't place with certainty are never guessed at. See them with `npm run review`.

## My collection

Open a card, choose **Add to my collection**, and enter the grade, how many, and what you paid. The **My collection** page shows what each card cost, its market price now, and your gain or loss.

It is saved in your browser only, so it does not follow you to another device. The server is asked for the prices of those cards, but never told what you paid. Use **Download a copy** and **Load a copy** on that page to back it up or move it. In the demo the values are made up, like every other demo price.

## Commands

| Command | What it does |
|---|---|
| `npm start` | Demo site |
| `npm run live` | Live site, and pulls from connected feeds on a timer |
| `npm run sync` | Pull from connected feeds once |
| `npm run import -- file.csv` | Load sales or listings from a file |
| `npm run review` | Titles waiting for a person |
| `npm run rematch` | Read every stored sale title again, after improving the title reader. Uses no searches |
| `npm run players:update` | Refresh the NFL player list |
| `npm run demo:reset` | Rebuild the demo |
| `npm run backtest` | Check the price engine on simulated markets |
| `npm test` | Run every test |

## Working on it together

`main` is the good copy. Nobody edits it directly.

1. In GitHub Desktop, pull the latest `main`, then make a **new branch** named after what you're doing.
2. Make changes, write one line saying what changed, **Commit**, then **Push**.
3. Click **Create pull request**. The tests run by themselves.
4. The other person looks and clicks **Merge**.

Never commit `.env`. It holds your keys, and this repository is public.

## What is in here and what is missing

- **Players:** 26,500 from the free nflverse list (1974 to today) plus a hand-picked set of earlier legends. Most players whose careers ended before 1974 are missing.
- **Cards:** a starter catalog of 154 well-known cards. The catalog grows by itself as listings and sales come in; those cards are marked "not yet checked". A complete list of every card ever printed needs a licensed checklist.
- **Buying and selling on the site itself** is not built.
- **Before launch:** check the nflverse terms for commercial use, get permission for any real card photos, and move the database to a host with backups.

## Map of the code

| Where | What |
|---|---|
| `public/pricing.js` | The price engine |
| `src/parse-title.js` | Reads marketplace titles |
| `src/ingest.js` | The one door into the database |
| `src/sources/` | One file per marketplace |
| `src/catalog.js` | Sets, parallels, starter cards |
| `public/collection.js` | Cards you own: saving, totals, backup |
| `public/views.js`, `style.css`, `chart.js` | How it looks |
| `src/server.js`, `src/queries.js` | Pages and their data |

Player data: [nflverse](https://github.com/nflverse/nflverse-data).
