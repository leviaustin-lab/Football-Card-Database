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
- **eBay sold prices.** Need eBay's approval. Their agreement limits building price averages from eBay data and mixing it with other sites' data. Leave `EBAY_RECORD_SALES=0` until they say yes, or buy the data from a licensed provider. Losing the key would hurt the site far more than waiting.
- **Card shops on Shopify (free).** Ask the shop, then copy `shops.example.json` to `shops.json`, add their address and set `"agreed": true`.
- **Any spreadsheet (free).** Save it as CSV with the columns in `imports/example.csv`, then `npm run import -- imports/your-file.csv`. Loading the same file twice is safe.

Titles the site can't place with certainty are never guessed at. See them with `npm run review`.

## My collection

Open a card, choose **Add to my collection**, and enter the grade, how many, and what you paid. The **My collection** page shows what each card cost, its market price now, and your gain or loss.

Choose **Record sale** when you sell a card, including deals made in person. It moves to **Sold cards** with its profit or loss, and selling some of several copies keeps the rest. You can note how and where you bought or sold it. These deals are a person's own notes: they are never sent to the server and never count towards a market price.

**Value over time** charts what those cards were worth, next to what you paid. A card joins the line on the day you bought it, or at its first recorded sale if that is later, so an unknown price is never filled in.

**Import from a spreadsheet** adds many cards at once from an Excel (.xlsx) or CSV file. Use one row per card, either with the whole card in a `Card` column or split into `Year`, `Set`, `Player`, `Card #` and `Parallel`, plus `Grade`, `Quantity`, `Price paid` (for one card) and `Date bought`. You see every match before it is added. A row that does not fit one known card for certain is held back, and only cards in the site's own list can be added.

It is saved in your browser only, so it does not follow you to another device. The server is asked for the prices of those cards, and is sent the card names from an import to look them up, but never told what you paid. Use **Download a copy** and **Load a copy** on that page to back it up or move it. In the demo the values are made up, like every other demo price.

## Price alerts

Open a card, choose **Set a price alert**, and enter the grade and the price you are waiting for. An alert is reached when the market price, or the cheapest buy-now listing with shipping, is at or under that price. Reached alerts are counted beside **Alerts** in the menu and listed first on that page.

Alerts are saved in your browser only and are checked when a page opens. Email or phone alerts need accounts and a server that is always on. In the demo they run on made-up prices.

## Deal checker

Pick a card and grade, then enter a price. **Buy** says if it is a good deal, what to offer first and when to walk away. **Sell** compares an offer with the market price and with roughly what an eBay sale would leave after fees. **Trade** adds up both sides, with cash. When a card has too few sales the verdict turns grey and says "maybe", and with no recorded sales there is no verdict.

Bought or sold it? One tap opens the My collection form with the price filled in. What you type stays in your browser. The limits for good and fair, and eBay's fees, are at the top of `public/deal.js`; the page's own explanation is in `public/views.js`, so change both.

## Commands

| Command | What it does |
|---|---|
| `npm start` | Demo site |
| `npm run live` | Live site, and pulls from connected feeds on a timer |
| `npm run sync` | Pull from connected feeds once |
| `npm run import -- file.csv` | Load sales or listings from a file |
| `npm run review` | Titles waiting for a person |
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

- **Players:** 34,700, everyone on an NFL roster from 1920 to today in the free nflverse data, including the AFL and AAFC. `data/legends.csv` holds hand-checked corrections. Players from before 1974 have no college listed, and about 2,400 of them show no team because theirs folded.
- **Cards:** a starter catalog of 154 well-known cards. The catalog grows by itself as listings and sales come in; those cards are marked "not yet checked". A complete list of every card ever printed needs a licensed checklist.
- **Buying and selling on the site itself** is not built.
- **Before launch:** get permission for any real card photos, and move the database to a host with backups.

## Map of the code

| Where | What |
|---|---|
| `public/pricing.js` | The price engine |
| `src/parse-title.js` | Reads marketplace titles |
| `src/ingest.js` | The one door into the database |
| `src/sources/` | One file per marketplace |
| `src/catalog.js` | Sets, parallels, starter cards |
| `public/value.js`, `public/import.js` | Collection chart numbers, and reading a person's spreadsheet |
| `public/deal.js`, `public/deal-page.js` | Deal checker: its rules, and its page |
| `public/collection.js` | Cards you own: saving, totals, backup |
| `public/alerts.js` | Price alerts: saving, and checking them against prices |
| `public/views.js`, `style.css`, `chart.js` | How it looks |
| `src/server.js`, `src/queries.js` | Pages and their data |

Player data: adapted from [nflverse](https://github.com/nflverse/nflverse-data), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Commercial use is fine as long as this credit stays.
