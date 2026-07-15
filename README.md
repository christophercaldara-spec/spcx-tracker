# SPCX Reality Check

A dumb, memey, live-updating tracker for **SPCX** (Space Exploration Technologies Corp. — SpaceX's stock, post its June 2026 IPO). Plain HTML/CSS/JS, no build step, no framework, no domain — built to be hosted for free on GitHub Pages.

It shows:
- Live-ish SPCX price + daily change (rocket crashes into the ground on red days, wobbles hype-nonsense on green days)
- A "$14 fair value" tracker vs. the actual price
- SPCX's live market cap vs. real profit figures from Apple, Microsoft, Alphabet, NVIDIA, and Saudi Aramco
- A segment breakdown pulled from the S-1 (Starlink profitable, "AI" segment lighting money on fire)
- A big button that answers "Should I buy SPCX?" — it always says no

All financial figures are real and sourced (see the footer on the page). Opinions (like "$14 is fair value") are clearly framed as opinions. It's satire, not financial advice.

## Running it locally

No install, no build. Any static file server works, e.g.:

```bash
npx serve .
# or
python -m http.server 8000
```

Then open the printed localhost URL.

## How the live price works

`app.js` polls Yahoo Finance's public chart endpoint every 30 seconds:

```
https://query1.finance.yahoo.com/v8/finance/chart/SPCX
```

Yahoo doesn't send CORS headers on that endpoint, so browser `fetch` can't read it directly from a page hosted on `github.io`. The script routes the request through a free CORS proxy (`api.allorigins.win`) to work around that. This is fine for a hobby project but has two implications worth knowing:

- **It depends on a third-party proxy's uptime.** If allorigins is down, the page falls back to the last price it successfully fetched (cached in `localStorage`), and shows a "live feed hiccup" note instead of breaking.
- **No API key is needed**, which keeps this a true zero-config static site. If you want a more reliable feed later, swap `fetchQuote()` in `app.js` for a proper provider (e.g. Finnhub or Twelve Data's free tier) — both support browser CORS directly, no proxy required. Just know that any key you put in client-side JS is public to anyone who views source, since this is a static site with no backend.

Shares outstanding (used to compute live market cap) is hardcoded from the S-1 (~13.076B shares) since it doesn't change minute to minute. Comparable-company profit figures are hardcoded too, for the same reason — see `CONFIG` at the top of `app.js` to update any of it.

## Deploying to GitHub Pages

1. Create a new **public** repo on GitHub (e.g. `spcx-tracker`) — don't initialize it with a README since one already exists here.
2. From this folder:
   ```bash
   git init
   git add .
   git commit -m "SPCX reality check"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<repo-name>.git
   git push -u origin main
   ```
3. On GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, branch `main`, folder `/ (root)`. Save.
4. Your site goes live at `https://<your-username>.github.io/<repo-name>/` (takes a minute or two on first deploy).

No build step, no Actions workflow needed — it's just static files.
