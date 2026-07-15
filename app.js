"use strict";

/* ============================================================
   CONFIG — the numbers behind the jokes.
   Financials are from SpaceX's June 2026 S-1/A SEC filing and
   contemporaneous reporting. Comparable-company figures are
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
  PEAK_PRICE_FALLBACK: 225.64,
  PEAK_DATE_FALLBACK: "2026-06-16",

  // Real companies, roughly bracketing SPCX's post-IPO market-cap range,
  // so wherever SPCX's live price lands it has real neighbors on both
  // sides. netIncome is annual (2025 FY or recent TTM); revenue is
  // included where a clean recent figure was available.
  MARKET_CAP_PEERS: [
    { name: "NVIDIA", ticker: "NVDA", marketCap: 4.74e12, netIncome: 159.6e9, revenue: null, note: "Sells the shovels for the AI gold rush." },
    { name: "Alphabet", ticker: "GOOGL", marketCap: 4.34e12, netIncome: 160e9, revenue: 402.8e9, note: "Ads. Still just ads." },
    { name: "Apple", ticker: "AAPL", marketCap: 4.30e12, netIncome: 122.6e9, revenue: 416.2e9, note: "iPhones, mostly." },
    { name: "Microsoft", ticker: "MSFT", marketCap: 2.83e12, netIncome: 125.2e9, revenue: 281.7e9, note: "Excel and the cloud." },
    { name: "Amazon", ticker: "AMZN", marketCap: 2.57e12, netIncome: 77.67e9, revenue: 716.9e9, note: "SPCX briefly passed this one on IPO week." },
    { name: "TSMC", ticker: "TSM", marketCap: 2.0e12, netIncome: 62.85e9, revenue: 122.4e9, note: "Makes the chips everyone else takes credit for." },
    { name: "Broadcom", ticker: "AVGO", marketCap: 1.9e12, netIncome: 23.13e9, revenue: 63.9e9, note: "Chips and enterprise software." },
    { name: "Meta", ticker: "META", marketCap: 1.7e12, netIncome: 70.59e9, revenue: null, note: "The metaverse, allegedly, still." },
    { name: "Saudi Aramco", ticker: "2222.SR", marketCap: 1.7e12, netIncome: 99e9, revenue: null, note: "Oil. Lots of oil." },
    { name: "Tesla", ticker: "TSLA", marketCap: 1.4e12, netIncome: 3.794e9, revenue: 94.827e9, note: "Elon's other company. Also struggling, just less dramatically." },
    { name: "Berkshire Hathaway", ticker: "BRK.A", marketCap: 1.0e12, netIncome: 72.54e9, revenue: null, note: "Warren Buffett reads 10-Ks for fun." },
  ],

  POLL_MS: 30_000,
  YAHOO_URL: "https://query1.finance.yahoo.com/v8/finance/chart/SPCX?range=1d&interval=5m",
  HISTORY_URL: "https://query1.finance.yahoo.com/v8/finance/chart/SPCX?range=3mo&interval=1d",
  PROXY_PREFIX: "https://api.allorigins.win/raw?url=",
  STORAGE_KEY: "spcx-last-quote",
  HISTORY_STORAGE_KEY: "spcx-history",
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
let historyPoints = []; // [{t: ms, price}], oldest -> newest
let peakPoint = { t: Date.parse(CONFIG.PEAK_DATE_FALLBACK), price: CONFIG.PEAK_PRICE_FALLBACK };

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
  leaderboard: document.getElementById("leaderboard"),
  peerCallout: document.getElementById("peer-callout"),
  psRatio: document.getElementById("ps-ratio"),
  trendSummary: document.getElementById("trend-summary"),
  trendChartSvg: document.getElementById("trend-chart-svg"),
  trendLabelPeak: document.getElementById("trend-label-peak"),
  trendLabelCurrent: document.getElementById("trend-label-current"),
  buyBtn: document.getElementById("buy-btn"),
  buyAnswer: document.getElementById("buy-answer"),
  lolNo: document.getElementById("lol-no"),
  subRoast: document.getElementById("sub-roast"),
  againBtn: document.getElementById("again-btn"),
};

if (latestQuote) render(latestQuote, { fromCache: true });
fetchAndRender();
fetchAndRenderHistory();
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
   Data fetching — live price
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
   Data fetching — price history (for the trend chart)
   ============================================================ */
async function fetchAndRenderHistory() {
  try {
    const points = await fetchHistory();
    if (points.length) {
      historyPoints = points;
      peakPoint = findPeak(points);
      cacheHistory(points);
    }
  } catch (err) {
    console.warn("SPCX history fetch failed:", err);
  }

  if (!historyPoints.length) {
    const cached = loadCachedHistory();
    if (cached && cached.length) {
      historyPoints = cached;
      peakPoint = findPeak(cached);
    } else {
      historyPoints = [
        { t: Date.parse("2026-06-12"), price: 135 },
        { t: Date.parse(CONFIG.PEAK_DATE_FALLBACK), price: CONFIG.PEAK_PRICE_FALLBACK },
        { t: Date.parse("2026-07-08"), price: 148 },
        { t: Date.now(), price: CONFIG.FALLBACK_PRICE },
      ];
      peakPoint = { t: Date.parse(CONFIG.PEAK_DATE_FALLBACK), price: CONFIG.PEAK_PRICE_FALLBACK };
    }
  }

  renderTrend(latestQuote ? latestQuote.price : historyPoints[historyPoints.length - 1].price);
}

function findPeak(points) {
  return points.reduce((max, p) => {
    const high = typeof p.high === "number" ? p.high : p.price;
    return high > max.price ? { t: p.t, price: high } : max;
  }, { t: points[0].t, price: typeof points[0].high === "number" ? points[0].high : points[0].price });
}

async function fetchHistory() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const url = CONFIG.PROXY_PREFIX + encodeURIComponent(CONFIG.HISTORY_URL);
    const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    const result = data?.chart?.result?.[0];
    const timestamps = result?.timestamp || [];
    const closes = result?.indicators?.quote?.[0]?.close || [];
    const highs = result?.indicators?.quote?.[0]?.high || [];
    return timestamps
      .map((t, i) => ({ t: t * 1000, price: closes[i], high: highs[i] }))
      .filter((p) => typeof p.price === "number");
  } finally {
    clearTimeout(timeout);
  }
}

function cacheHistory(points) {
  try {
    localStorage.setItem(CONFIG.HISTORY_STORAGE_KEY, JSON.stringify(points));
  } catch {
    /* storage unavailable, ignore */
  }
}
function loadCachedHistory() {
  try {
    const raw = localStorage.getItem(CONFIG.HISTORY_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/* ============================================================
   Rendering — price, stage animation, fair value, leaderboard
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
  renderLeaderboard(marketCap);
  if (historyPoints.length) renderTrend(price);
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

/* ---------- market cap leaderboard ---------- */
function renderLeaderboard(spcxMarketCap) {
  const spcxEntry = {
    name: "SPCX",
    ticker: "SPCX",
    marketCap: spcxMarketCap,
    netIncome: CONFIG.SPCX_2025_NET_LOSS,
    revenue: CONFIG.SPCX_2025_REVENUE,
    note: "That's it. That's the company.",
    isSpcx: true,
  };
  const all = [...CONFIG.MARKET_CAP_PEERS, spcxEntry].sort((a, b) => b.marketCap - a.marketCap);
  const spcxRank = all.findIndex((c) => c.isSpcx);

  el.leaderboard.innerHTML = all.map((c, i) => leaderboardRowHTML(c, i + 1)).join("");

  const above = all[spcxRank - 1]; // bigger than SPCX
  const below = all[spcxRank + 1]; // smaller than SPCX
  const lossStr = formatUSD(Math.abs(CONFIG.SPCX_2025_NET_LOSS));

  let callout;
  if (above && below) {
    callout =
      `Right now SPCX's market cap sits between <strong>${below.name}</strong> (${formatUSD(below.marketCap)}) ` +
      `and <strong>${above.name}</strong> (${formatUSD(above.marketCap)}). ${below.name} turned a profit of ` +
      `<strong class="good">${formatUSD(below.netIncome)}</strong> last year. SPCX lost <strong class="bad">${lossStr}</strong>.`;
  } else if (!above) {
    callout =
      `SPCX is currently worth more than every company on this list — including ${below ? below.name : "NVIDIA"}, ` +
      `the most valuable company on Earth. It still lost <strong class="bad">${lossStr}</strong> last year.`;
  } else {
    callout =
      `SPCX has fallen below every company on this list, including ${above.name}. They all still beat it on one metric: ` +
      `actually making money.`;
  }
  el.peerCallout.innerHTML = callout;
}

function leaderboardRowHTML(c, rank) {
  const profit = c.netIncome >= 0;
  const pe = profit ? c.marketCap / c.netIncome : null;
  const kpi = profit
    ? `<span class="good">+${formatUSD(c.netIncome)}/yr</span> · P/E ${pe.toFixed(1)}x`
    : `<span class="bad">${formatUSD(c.netIncome)}/yr</span> · P/E —`;
  const revenueBit = c.revenue ? ` · ${formatUSD(c.revenue)} revenue` : "";
  return `
    <div class="leaderboard-row${c.isSpcx ? " is-spcx" : ""}">
      <span class="lb-rank">${rank}</span>
      <span class="lb-name">${c.isSpcx ? "🚀 " : ""}${c.name} <span class="lb-ticker">${c.ticker}</span></span>
      <span class="lb-mcap">${formatUSD(c.marketCap)}</span>
      <span class="lb-kpi">${kpi}${revenueBit}</span>
      <span class="lb-note">${c.note}</span>
    </div>`;
}

/* ---------- trend chart ---------- */
function renderTrend(currentPrice) {
  if (!historyPoints.length) return;

  if (currentPrice > peakPoint.price) {
    peakPoint = { t: Date.now(), price: currentPrice };
  }

  const points = historyPoints.slice();
  points[points.length - 1] = { ...points[points.length - 1], price: currentPrice };

  if (currentPrice >= peakPoint.price) {
    el.trendSummary.innerHTML = `Currently sitting at an all-time high of <strong>$${currentPrice.toFixed(2)}</strong>. Front-run the crash accordingly.`;
  } else {
    const pct = ((peakPoint.price - currentPrice) / peakPoint.price) * 100;
    const dateStr = new Date(peakPoint.t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
    el.trendSummary.innerHTML = `Down <strong class="bad">${pct.toFixed(1)}%</strong> from its all-time high of <strong>$${peakPoint.price.toFixed(2)}</strong>, set ${dateStr}.`;
  }

  const { svg, peakPct, lastPct } = buildTrendChart(points, peakPoint);
  el.trendChartSvg.innerHTML = svg;

  el.trendLabelPeak.style.left = peakPct.x + "%";
  el.trendLabelPeak.style.top = peakPct.y + "%";
  el.trendLabelPeak.style.display = "";

  el.trendLabelCurrent.style.left = lastPct.x + "%";
  el.trendLabelCurrent.style.top = lastPct.y + "%";
  el.trendLabelCurrent.style.display = "";
}

function buildTrendChart(points, peak) {
  const prices = points.map((p) => p.price);
  const minP = Math.min(...prices, peak.price) * 0.96;
  const maxP = Math.max(...prices, peak.price) * 1.04;
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const span = Math.max(1, t1 - t0);

  // inset slightly so edge labels (e.g. "now" at the last point) don't
  // get clipped by the chart wrapper's overflow: hidden
  const xPct = (t) => 3 + ((t - t0) / span) * 94;
  const yPct = (price) => 100 - ((price - minP) / (maxP - minP)) * 100;

  const coords = points.map((p) => [xPct(p.t), yPct(p.price)]);
  const line = coords.map(([x, y], i) => (i === 0 ? "M" : "L") + x.toFixed(2) + "," + y.toFixed(2)).join(" ");
  const area = line + ` L ${coords[coords.length - 1][0].toFixed(2)},100 L ${coords[0][0].toFixed(2)},100 Z`;

  // peak marker uses the true intraday high (peak.price), not the
  // closing-price line, so it can sit above the close on its day
  let peakIdx = 0;
  let minDiff = Infinity;
  points.forEach((p, i) => {
    const diff = Math.abs(p.t - peak.t);
    if (diff < minDiff) {
      minDiff = diff;
      peakIdx = i;
    }
  });
  const peakX = coords[peakIdx][0];
  const peakY = yPct(peak.price);

  const svg =
    `<svg viewBox="0 0 100 100" preserveAspectRatio="none" class="trend-svg">` +
    `<defs><linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0%" stop-color="#ff4d4d" stop-opacity="0.4"/>` +
    `<stop offset="100%" stop-color="#ff4d4d" stop-opacity="0"/>` +
    `</linearGradient></defs>` +
    `<path d="${area}" fill="url(#trendFill)" stroke="none"/>` +
    `<path d="${line}" fill="none" stroke="#ff6161" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/>` +
    `</svg>`;

  return {
    svg,
    peakPct: { x: peakX, y: peakY },
    lastPct: { x: coords[coords.length - 1][0], y: coords[coords.length - 1][1] },
  };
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
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  if (abs >= 1e12) return sign + "$" + (abs / 1e12).toFixed(2) + "T";
  if (abs >= 1e9) return sign + "$" + (abs / 1e9).toFixed(2) + "B";
  if (abs >= 1e6) return sign + "$" + (abs / 1e6).toFixed(2) + "M";
  return sign + "$" + abs.toFixed(0);
}
