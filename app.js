"use strict";

/* ============================================================
   CONFIG — the numbers behind the jokes.
   Financials are from SpaceX's June 2026 S-1/A SEC filing and
   contemporaneous reporting. Comparable-company profits are
   recent public 2025 / trailing-12-month figures. Everything
   is approximate — see the footer for sources.
   ============================================================ */
const CONFIG = {
  SYMBOL: "SPCX",
  SHARES_OUTSTANDING: 13_076_000_000, // ~13.076B per S-1 / FactSet
  FAIR_VALUE: 14, // our opinion, not a fact

  SPCX_2025_REVENUE: 18.674e9,
  SPCX_2025_NET_LOSS: -4.937e9,

  // Used only if the live feed is completely unreachable on first load,
  // so the page never shows a blank/broken state. Real price takes over
  // the moment a fetch succeeds.
  FALLBACK_PRICE: 136.08,
  FALLBACK_PREV_CLOSE: 139.14,

  COMPARISONS: [
    { name: "Apple", ticker: "AAPL", netIncome: 122.6e9, note: "iPhones, mostly." },
    { name: "Microsoft", ticker: "MSFT", netIncome: 125.2e9, note: "Excel and the cloud." },
    { name: "Alphabet", ticker: "GOOGL", netIncome: 160e9, note: "Ads. Just... ads." },
    { name: "NVIDIA", ticker: "NVDA", netIncome: 159.6e9, note: "Selling shovels in the AI rush." },
    { name: "Saudi Aramco", ticker: "2222.SR", netIncome: 104.7e9, note: "Oil. Lots of oil." },
  ],

  POLL_MS: 30_000,
  YAHOO_URL: "https://query1.finance.yahoo.com/v8/finance/chart/SPCX?range=1d&interval=5m",
  PROXY_PREFIX: "https://api.allorigins.win/raw?url=",
  STORAGE_KEY: "spcx-last-quote",
};

const DOWN_CAPTIONS = [
  "RAPID UNSCHEDULED DISASSEMBLY",
  "GRAVITY: UNDEFEATED",
  "TO THE GROUND, NOT THE MOON",
  "THIS IS FINE (it is not fine)",
  "TELEMETRY LOST. SO IS YOUR MONEY.",
];

const UP_CAPTIONS = [
  "TO THE MOON* (*not a real destination for this stock)",
  "NUMBER GO UP (why though)",
  "HOPIUM LEVELS: MAXIMUM",
  "BAGHOLDERS REJOICE (temporarily)",
  "STILL HASN'T LANDED ON PROFITABILITY",
];

const ROASTS = [
  "The only thing 'reusable' here is your regret.",
  "P/E ratio: undefined. Regret ratio: infinite.",
  "Buy the rocket, they said. It'll be fun, they said.",
  "This isn't a stock, it's a fan club with a ticker symbol.",
  "Ask again after the next 10-Q. Bring snacks.",
  "Rapid Unscheduled Disassembly isn't just for rockets.",
  "It's fine, it's just 'adjusted' EBITDA. Everything's fine.",
  "Even the Falcon 9 lands more often than this thesis.",
  "You could also just set the money on fire. Less paperwork.",
  "Mars colony ETA: unknown. Margin call ETA: sooner.",
  "We ran the numbers again. Still no.",
  "Past performance doesn't guarantee future results. Neither does a tweet.",
  "Independently verified by our team of one (1) skeptic.",
  "Ask your financial advisor. Then ask them again, slower.",
  "The stock may go up. Our answer will not.",
];

/* ============================================================
   State + DOM refs
   ============================================================ */
let latestQuote = loadCachedQuote();
let pollTimer = null;

const el = {
  price: document.getElementById("price"),
  change: document.getElementById("change"),
  lastUpdated: document.getElementById("last-updated"),
  refreshBtn: document.getElementById("refresh-btn"),
  stage: document.getElementById("animation-stage"),
  caption: document.getElementById("stage-caption"),
  particleWrap: document.getElementById("particle-wrap"),
  smokeWrap: document.getElementById("smoke-wrap"),
  fvFill: document.getElementById("fv-fill"),
  fvCurrent: document.getElementById("fv-current"),
  fvMultiple: document.getElementById("fv-multiple"),
  fvSubmath: document.getElementById("fv-submath"),
  spcxMcap: document.getElementById("spcx-mcap"),
  comparisonGrid: document.getElementById("comparison-grid"),
  psRatio: document.getElementById("ps-ratio"),
  buyBtn: document.getElementById("buy-btn"),
  buyAnswer: document.getElementById("buy-answer"),
  lolNo: document.getElementById("lol-no"),
  subRoast: document.getElementById("sub-roast"),
  againBtn: document.getElementById("again-btn"),
};

buildComparisonCards();
if (latestQuote) render(latestQuote, { fromCache: true });
fetchAndRender();
startPolling();

el.refreshBtn.addEventListener("click", () => fetchAndRender());
el.buyBtn.addEventListener("click", showAnswer);
el.againBtn.addEventListener("click", showAnswer);

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    stopPolling();
  } else {
    fetchAndRender();
    startPolling();
  }
});

/* ============================================================
   Data fetching
   ============================================================ */
function startPolling() {
  stopPolling();
  pollTimer = setInterval(fetchAndRender, CONFIG.POLL_MS);
}
function stopPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}

async function fetchAndRender() {
  try {
    const quote = await fetchQuote();
    latestQuote = quote;
    cacheQuote(quote);
    render(quote, { fromCache: false });
  } catch (err) {
    console.warn("SPCX live feed hiccup:", err);
    if (latestQuote) {
      render(latestQuote, { fromCache: true, error: true });
    } else {
      render(
        { price: CONFIG.FALLBACK_PRICE, prevClose: CONFIG.FALLBACK_PREV_CLOSE, time: null },
        { fromCache: true, error: true }
      );
    }
  }
}

async function fetchQuote() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const url = CONFIG.PROXY_PREFIX + encodeURIComponent(CONFIG.YAHOO_URL);
    const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    const meta = data?.chart?.result?.[0]?.meta;
    if (!meta || typeof meta.regularMarketPrice !== "number") {
      throw new Error("Unexpected response shape");
    }
    return {
      price: meta.regularMarketPrice,
      prevClose: meta.previousClose ?? meta.chartPreviousClose ?? meta.regularMarketPrice,
      time: meta.regularMarketTime ? meta.regularMarketTime * 1000 : Date.now(),
    };
  } finally {
    clearTimeout(timeout);
  }
}

function cacheQuote(quote) {
  try {
    localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(quote));
  } catch {
    /* storage unavailable, ignore */
  }
}
function loadCachedQuote() {
  try {
    const raw = localStorage.getItem(CONFIG.STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/* ============================================================
   Rendering
   ============================================================ */
function render(quote, { fromCache = false, error = false } = {}) {
  const { price, prevClose, time } = quote;
  const changePct = ((price - prevClose) / prevClose) * 100;
  const isDown = changePct < 0;

  el.price.textContent = "$" + price.toFixed(2);
  el.change.textContent = (isDown ? "▼ " : "▲ ") + Math.abs(changePct).toFixed(2) + "% today";
  el.change.classList.toggle("down", isDown);
  el.change.classList.toggle("up", !isDown);

  if (error) {
    el.lastUpdated.textContent = "live feed hiccup — showing last known price";
  } else if (time) {
    el.lastUpdated.textContent =
      (fromCache ? "last known: " : "updated ") + new Date(time).toLocaleTimeString();
  } else {
    el.lastUpdated.textContent = "updated just now";
  }

  updateStage(isDown);

  const marketCap = price * CONFIG.SHARES_OUTSTANDING;
  el.spcxMcap.textContent = "≈" + formatUSD(marketCap);

  const psRatio = marketCap / CONFIG.SPCX_2025_REVENUE;
  el.psRatio.textContent = psRatio.toFixed(1) + "x";

  renderFairValue(price, marketCap);
  renderComparisons(marketCap);
}

function updateStage(isDown) {
  const wasDown = el.stage.classList.contains("state-down");
  const wasUp = el.stage.classList.contains("state-up");
  const stateChanged = isDown ? !wasDown : !wasUp;

  el.stage.classList.toggle("state-down", isDown);
  el.stage.classList.toggle("state-up", !isDown);

  if (stateChanged) {
    const captions = isDown ? DOWN_CAPTIONS : UP_CAPTIONS;
    el.caption.textContent = captions[Math.floor(Math.random() * captions.length)];
    restartParticleLoop(isDown);
  }
}

let particleTimer = null;
function restartParticleLoop(isDown) {
  if (particleTimer) clearInterval(particleTimer);
  const wrap = isDown ? el.smokeWrap : el.particleWrap;
  const glyphs = isDown ? ["💨", "🌫️", "🔥"] : ["✨", "💸", "🎉"];

  // clear any leftover particles from the previous state
  el.smokeWrap.innerHTML = "";
  el.particleWrap.innerHTML = "";

  spawnParticle(wrap, glyphs);
  particleTimer = setInterval(() => spawnParticle(wrap, glyphs), 2600);
}

function spawnParticle(wrap, glyphs) {
  const span = document.createElement("span");
  span.className = "particle";
  span.textContent = glyphs[Math.floor(Math.random() * glyphs.length)];
  span.style.left = 30 + Math.random() * 40 + "%";
  span.style.animationDuration = 2 + Math.random() * 1.2 + "s";
  wrap.appendChild(span);
  setTimeout(() => span.remove(), 3600);
}

function renderFairValue(price, marketCap) {
  const multiple = price / CONFIG.FAIR_VALUE;
  const pctOver = (multiple - 1) * 100;
  const fairMarketCap = CONFIG.FAIR_VALUE * CONFIG.SHARES_OUTSTANDING;

  el.fvCurrent.textContent = "$" + price.toFixed(2) + " (the market, being unhinged)";
  // fill represents the "overvaluation" portion of the bar, capped visually at 92%
  const fillPct = Math.max(0, Math.min(92, 100 - 100 / multiple));
  el.fvFill.style.width = fillPct + "%";
  el.fvMultiple.innerHTML =
    "Currently trading at <strong>" +
    multiple.toFixed(1) +
    "x</strong> our estimate of fair value (that's " +
    Math.round(pctOver) +
    "% "+"over, give or take).";
  el.fvSubmath.textContent =
    "At $14/share, this company would be worth about " +
    formatUSD(fairMarketCap) +
    " — still generous, for a company that lost $4.9B last year.";
}

function buildComparisonCards() {
  el.comparisonGrid.innerHTML = CONFIG.COMPARISONS.map(
    (c) => `
    <div class="comp-card">
      <p class="comp-name">${c.name}</p>
      <p class="comp-ticker">${c.ticker}</p>
      <p class="comp-profit">+${formatUSD(c.netIncome)}/yr</p>
      <p class="comp-years" data-ticker="${c.ticker}">calculating…</p>
      <p class="note">${c.note}</p>
    </div>`
  ).join("");
}

function renderComparisons(marketCap) {
  CONFIG.COMPARISONS.forEach((c) => {
    const years = marketCap / c.netIncome;
    const node = el.comparisonGrid.querySelector(`[data-ticker="${CSS.escape(c.ticker)}"]`);
    if (node) {
      node.innerHTML = `SPCX's market cap = <strong>${years.toFixed(1)} years</strong> of ${c.name}'s entire profit`;
    }
  });
}

/* ============================================================
   Buy button
   ============================================================ */
function showAnswer() {
  el.buyAnswer.classList.remove("hidden");
  el.subRoast.textContent = ROASTS[Math.floor(Math.random() * ROASTS.length)];

  el.lolNo.style.animation = "none";
  // force reflow so the shake animation restarts every click
  void el.lolNo.offsetWidth;
  el.lolNo.style.animation = "";

  el.buyAnswer.scrollIntoView({ behavior: "smooth", block: "center" });
}

/* ============================================================
   Helpers
   ============================================================ */
function formatUSD(n) {
  const abs = Math.abs(n);
  if (abs >= 1e12) return "$" + (n / 1e12).toFixed(2) + "T";
  if (abs >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
  if (abs >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
  return "$" + n.toFixed(0);
}
