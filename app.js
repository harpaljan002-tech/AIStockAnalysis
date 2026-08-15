// Core application logic for Stock Research & Portfolio Dashboard

document.addEventListener("DOMContentLoaded", () => {
  initTabs();
  initResearch();
  initAlgoHub();
  initArchitecture();
  initMultibaggerScreener();
  initPortfolio();
  initFooterArchitectureLink();
  initAuth();
  fetchTickerBand();
});


// ==========================================
// 0. LIVE TICKER BAND
// ==========================================
// Auto-detect backend URL (works on both localhost and network)
const API_BASE = window.location.origin.includes('file://') 
  ? 'http://localhost:5000' 
  : window.location.origin;

async function fetchTickerBand() {
  const tickerContainer = document.getElementById("live-ticker-band");
  try {
    const response = await fetch(`${API_BASE}/api/ticker-band`);
    if (!response.ok) throw new Error(`Ticker band API returned ${response.status}`);
    const data = await response.json();
    
    if (data.tickers && data.tickers.length > 0) {
      tickerContainer.innerHTML = data.tickers.map(t => {
        const direction = t.direction;
        const sign = t.changePct >= 0 ? "+" : "";
        return `<div class="ticker__item">${t.name} <span class="${direction}">${t.price} (${sign}${t.changePct}%)</span></div>`;
      }).join("");
    } else {
      tickerContainer.innerHTML = `<div class="ticker__item">Market data temporarily unavailable</div>`;
    }
  } catch (err) {
    console.warn("[Ticker Band] Could not fetch live data:", err.message);
    tickerContainer.innerHTML = `<div class="ticker__item">⚠️ Backend offline — Start the Flask server (python backend.py) to see live ticker data</div>`;
  }
}

// ==========================================
// 1. TABS SYSTEM
// ==========================================
function initTabs() {
  const navLinks = document.querySelectorAll(".nav-link");
  const tabPanels = document.querySelectorAll(".tab-panel");

  navLinks.forEach(link => {
    link.addEventListener("click", () => {
      const tabId = link.getAttribute("data-tab");
      
      navLinks.forEach(l => l.classList.remove("active"));
      tabPanels.forEach(p => p.classList.remove("active"));
      
      link.classList.add("active");
      const targetPanel = document.getElementById(`tab-${tabId}`);
      if (targetPanel) {
        targetPanel.classList.add("active");
        
        if (tabId === "research") {
          setTimeout(() => {
            renderAlgoChart();
            renderAlgoExplainer();
          }, 50);
        }
        if (tabId === "portfolio") {
          renderPortfolioTables();
        }
      }
    });
  });
}

// ==========================================
// 2. STOCK RESEARCH TAB (Overview / Value / Technical / News / Compare / Ideas)
// ==========================================
function getResearchTickerValue() {
  const el = document.getElementById("research-ticker");
  return el ? el.value.trim().toUpperCase() : "AAPL";
}

function initResearch() {
  const tickerInput = document.getElementById("research-ticker");
  const loadBtn = document.getElementById("btn-research-load");
  const statusEl = document.getElementById("research-status");
  const subTabs = document.querySelectorAll("#research-subtabs .res-tab");
  if (!tickerInput || !loadBtn) return;

  subTabs.forEach(tab => {
    tab.addEventListener("click", () => {
      subTabs.forEach(t => t.classList.remove("active"));
      document.querySelectorAll("#tab-research .res-content").forEach(c => c.classList.remove("active"));
      tab.classList.add("active");
      const id = tab.getAttribute("data-research-tab");
      const panel = document.getElementById(`research-tab-${id}`);
      if (panel) panel.classList.add("active");
      if (id === "technical") setTimeout(() => { renderAlgoChart(); renderAlgoExplainer(); }, 50);
    });
  });

  async function loadStock() {
    const symbol = tickerInput.value.trim().toUpperCase();
    if (!symbol) return;
    loadBtn.disabled = true;
    loadBtn.querySelector(".btn-text").classList.add("hidden");
    loadBtn.querySelector(".spinner").classList.remove("hidden");
    statusEl.textContent = `⏳ Fetching ${symbol}...`;

    if (!STOCK_DATA[symbol]) await fetchLiveStockData(symbol);
    const s = STOCK_DATA[symbol];
    if (!s) {
      statusEl.textContent = `❌ Could not fetch data for ${symbol}. Check backend is running.`;
    } else {
      statusEl.textContent = `✅ Loaded ${s.name} — ${s.asOf}`;
      renderRecommendationBanner(symbol);
      renderListingHistoryChart(symbol);
      renderResearchOverview(symbol);
      renderResearchValue(symbol);
      renderResearchNews(symbol);
      renderAlgoChart();
      renderAlgoExplainer();
    }
    loadBtn.disabled = false;
    loadBtn.querySelector(".btn-text").classList.remove("hidden");
    loadBtn.querySelector(".spinner").classList.add("hidden");
  }

  loadBtn.addEventListener("click", loadStock);
  tickerInput.addEventListener("keypress", e => { if (e.key === "Enter") loadStock(); });
  loadStock();

  const compareBtn = document.getElementById("btn-research-compare");
  if (compareBtn) {
    compareBtn.addEventListener("click", async () => {
      const checks = document.querySelectorAll("#research-tab-compare .compare-check:checked");
      const symbols = Array.from(checks).map(c => c.value);
      const container = document.getElementById("research-compare-container");
      if (symbols.length < 2) {
        container.innerHTML = `<p style="color:#f43f5e;padding:16px;">Please select at least 2 stocks to compare.</p>`;
        return;
      }
      container.innerHTML = `<div style="text-align:center;padding:30px;"><div class="spinner" style="display:inline-block;"></div></div>`;
      for (const sym of symbols) { if (!STOCK_DATA[sym]) await fetchLiveStockData(sym); }
      renderResearchCompare(symbols);
    });
  }

  // Allow user to add ANY custom ticker to the Compare checkbox list
  const compareAddBtn = document.getElementById("btn-compare-add-ticker");
  const compareAddInput = document.getElementById("compare-add-ticker");
  if (compareAddBtn && compareAddInput) {
    const addCompareTicker = () => {
      const sym = compareAddInput.value.trim().toUpperCase();
      if (!sym) return;
      const group = document.getElementById("compare-checkbox-group");
      const existing = group ? group.querySelector(`.compare-check[value="${sym}"]`) : null;
      if (existing) {
        existing.checked = true;
      } else if (group) {
        const label = document.createElement("label");
        label.className = "checkbox-label";
        label.innerHTML = `<input type="checkbox" class="compare-check" value="${sym}" checked> ${sym}`;
        group.appendChild(label);
      }
      compareAddInput.value = "";
    };
    compareAddBtn.addEventListener("click", addCompareTicker);
    compareAddInput.addEventListener("keypress", e => { if (e.key === "Enter") { e.preventDefault(); addCompareTicker(); } });
  }

  const ideasBtn = document.getElementById("btn-research-ideas");
  if (ideasBtn) ideasBtn.addEventListener("click", renderResearchIdeas);
}

// ── Deterministic BUY/HOLD/SELL recommendation banner (computed server-side by backend.py) ──
function renderRecommendationBanner(symbol) {
  const s = STOCK_DATA[symbol];
  const banner = document.getElementById("research-recommendation-banner");
  if (!banner) return;
  const rec = s && s.recommendation;
  if (!rec) { banner.style.display = "none"; return; }

  const colorMap = { BUY: "#10b981", SELL: "#f43f5e", HOLD: "#f59e0b" };
  const emojiMap = { BUY: "📈", SELL: "📉", HOLD: "⏸️" };
  const color = colorMap[rec.action] || "#64748b";
  const emoji = emojiMap[rec.action] || "ℹ️";

  banner.style.display = "block";
  banner.style.borderLeft = `4px solid ${color}`;
  banner.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">
      <div style="display:flex;align-items:center;gap:14px;">
        <span style="font-size:28px;">${emoji}</span>
        <div>
          <div style="font-size:20px;font-weight:800;color:${color};letter-spacing:0.5px;">${rec.action}</div>
          <div style="font-size:12px;color:#94a3b8;">Confidence: <strong style="color:${color};">${rec.confidence}</strong> · Technical Score: ${rec.score > 0 ? "+" : ""}${rec.score}</div>
        </div>
      </div>
      <div style="flex:1;min-width:240px;font-size:12px;color:#cbd5e1;">
        <ul style="margin:0;padding-left:18px;list-style:disc;">
          ${rec.reasons.map(r => `<li style="margin-bottom:2px;">${r}</li>`).join("")}
        </ul>
      </div>
    </div>
    <div style="margin-top:10px;font-size:11px;color:#64748b;font-style:italic;">
      ⚠️ Deterministic technical signal computed from EMA(9/21), RSI(14) &amp; 50-day trend — for educational purposes only. Not personalized financial advice.
    </div>
  `;
}

// ── Full "Since Listing" historical price chart ──
function renderListingHistoryChart(symbol) {
  const s = STOCK_DATA[symbol];
  const canvas = document.getElementById("listing-history-chart");
  if (!canvas || !s) return;
  const fullHistory = (s.historicalPricesFull && s.historicalPricesFull.length >= 2) ? s.historicalPricesFull : s.historicalPrices;
  if (!fullHistory || fullHistory.length < 2) return;

  const titleEl = document.getElementById("listing-chart-title");
  if (titleEl) {
    const firstDate = fullHistory[0].date;
    const lastDate = fullHistory[fullHistory.length - 1].date;
    titleEl.textContent = `${s.name} (${s.ticker}) — Since Listing (${firstDate} → ${lastDate})`;
  }

  const ctx = canvas.getContext("2d");
  const prices = fullHistory.map(h => h.close);
  const dates = fullHistory.map(h => h.date);

  const W = canvas.width, H = canvas.height;
  const pL = 60, pR = 30, pT = 20, pB = 30;
  const chartW = W - pL - pR, chartH = H - pT - pB;

  let minP = Math.min(...prices), maxP = Math.max(...prices);
  const pad = (maxP - minP) * 0.08 || 5;
  minP -= pad; maxP += pad;

  const getX = i => pL + (i / (prices.length - 1)) * chartW;
  const getY = p => pT + chartH - ((p - minP) / (maxP - minP)) * chartH;

  ctx.clearRect(0, 0, W, H);

  // Grid lines
  ctx.strokeStyle = "#1b253b"; ctx.lineWidth = 0.5;
  ctx.font = "10px Fira Code, monospace"; ctx.fillStyle = "#64748b";
  for (let i = 0; i <= 5; i++) {
    const v = minP + (i / 5) * (maxP - minP);
    const y = getY(v);
    ctx.beginPath(); ctx.moveTo(pL, y); ctx.lineTo(W - pR, y); ctx.stroke();
    ctx.fillText(v.toFixed(v > 1000 ? 0 : 2), 4, y + 3);
  }
  // Date labels (year markers)
  const step = Math.max(1, Math.floor(dates.length / 8));
  for (let i = 0; i < dates.length; i += step) {
    ctx.fillText(dates[i].slice(0, 7), getX(i) - 20, H - 8);
  }

  // Area gradient fill
  const grad = ctx.createLinearGradient(0, pT, 0, pT + chartH);
  grad.addColorStop(0, "rgba(6,182,212,0.22)");
  grad.addColorStop(1, "rgba(6,182,212,0.01)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(getX(0), getY(prices[0]));
  for (let i = 1; i < prices.length; i++) ctx.lineTo(getX(i), getY(prices[i]));
  ctx.lineTo(getX(prices.length - 1), pT + chartH);
  ctx.lineTo(getX(0), pT + chartH);
  ctx.closePath();
  ctx.fill();

  // Price line
  ctx.strokeStyle = "#06b6d4"; ctx.lineWidth = 1.8;
  ctx.shadowColor = "rgba(6,182,212,0.35)"; ctx.shadowBlur = 5;
  ctx.beginPath();
  ctx.moveTo(getX(0), getY(prices[0]));
  for (let i = 1; i < prices.length; i++) ctx.lineTo(getX(i), getY(prices[i]));
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Listing point marker
  ctx.fillStyle = "#8b5cf6";
  ctx.beginPath(); ctx.arc(getX(0), getY(prices[0]), 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#c4b5fd"; ctx.font = "10px Inter, sans-serif";
  ctx.fillText(`Listed: ${prices[0].toFixed(2)}`, getX(0) + 6, getY(prices[0]) - 6);

  // Latest price marker
  const lastI = prices.length - 1;
  ctx.fillStyle = "#06b6d4";
  ctx.beginPath(); ctx.arc(getX(lastI), getY(prices[lastI]), 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = "bold 11px Inter, sans-serif";
  ctx.fillText(prices[lastI].toFixed(2), getX(lastI) - 40, getY(prices[lastI]) - 10);

  // Overall % change since listing
  const totalChangePct = ((prices[lastI] - prices[0]) / prices[0]) * 100;
  ctx.fillStyle = totalChangePct >= 0 ? "#10b981" : "#f43f5e";
  ctx.font = "bold 12px Inter, sans-serif";
  ctx.fillText(`${totalChangePct >= 0 ? "+" : ""}${totalChangePct.toFixed(1)}% since listing`, pL + 4, pT + 14);
}

function renderResearchOverview(symbol) {
  const s = STOCK_DATA[symbol];
  const container = document.getElementById("research-overview-container");
  if (!container) return;
  if (!s) { container.innerHTML = `<p style="color:#f43f5e;">No data available for ${symbol}.</p>`; return; }

  const analysisSection = s.analysis ? `
    <h2>Strengths & Risk Factors (Screener.in)</h2>
    ${s.analysis.pros && s.analysis.pros.length ? `<p><strong>✅ Strengths:</strong></p><ul>${s.analysis.pros.map(p => `<li>${p}</li>`).join("")}</ul>` : ""}
    ${s.analysis.cons && s.analysis.cons.length ? `<p><strong>⚠️ Risk Factors:</strong></p><ul>${s.analysis.cons.map(c => `<li>${c}</li>`).join("")}</ul>` : ""}
  ` : "";

  container.innerHTML = `
    <div class="report-body advisor-report-theme">
      <span class="report-as-of">📡 Live Data as of: ${s.asOf}</span>
      <h2>Company Overview</h2>
      <p><strong>${s.name} (${s.ticker})</strong> — Sector: <strong>${s.sector || "N/A"}</strong>. Economic moat: <strong>${s.moat}</strong>.</p>

      <h2>Financial Health</h2>
      <ul>
        <li><strong>Revenue Growth:</strong> ${s.financials.revenueGrowth || "N/A"}</li>
        <li><strong>Net Profit Margin:</strong> ${s.financials.netProfitMargin || "N/A"}</li>
        <li><strong>Debt/Equity:</strong> ${s.financials.debtToEquity || "N/A"}</li>
        <li><strong>Free Cash Flow:</strong> ${s.financials.freeCashFlow || "N/A"}</li>
        <li><strong>Dividend Yield:</strong> ${s.financials.dividendYield || "N/A"}</li>
      </ul>

      <h2>Valuation</h2>
      <ul>
        <li><strong>P/E:</strong> ${s.financials.pe || "N/A"}</li>
        <li><strong>P/B:</strong> ${s.financials.pb || "N/A"}</li>
        <li><strong>EV/EBITDA:</strong> ${s.financials.evEbitda || "N/A"}</li>
        <li><strong>52W High/Low:</strong> ${s.financials["52weekHigh"] || "N/A"} / ${s.financials["52weekLow"] || "N/A"}</li>
      </ul>

      ${analysisSection}

      <h2>Management</h2>
      <p>${s.management || "Data not available"}</p>

      ${s.shareholding && s.shareholding.length ? (() => {
        const dateKeys = Object.keys(s.shareholding[0]).filter(k => k !== 'label');
        const monthOrder = {Jan:1,Feb:2,Mar:3,Apr:4,May:5,Jun:6,Jul:7,Aug:8,Sep:9,Oct:10,Nov:11,Dec:12};
        const sortedKeys = dateKeys.sort((a,b) => {
          const [mA,yA] = a.split(' '); const [mB,yB] = b.split(' ');
          return (parseInt(yA)-parseInt(yB)) || ((monthOrder[mA]||0)-(monthOrder[mB]||0));
        }).slice(-4);
        return `<h2>Shareholding Pattern</h2><table><thead><tr><th>Category</th>${sortedKeys.map(k=>`<th>${k}</th>`).join("")}</tr></thead><tbody>${s.shareholding.map(r=>`<tr><td><strong>${r.label}</strong></td>${sortedKeys.map(k=>`<td>${r[k]||""}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
      })() : ""}

      ${s.blockDeals && s.blockDeals.length ? `
      <h2>Recent Block/Bulk Deals</h2>
      <table><thead><tr><th>Type</th><th>Date</th><th>Client</th><th>Action</th><th>Qty</th><th>Price</th></tr></thead>
      <tbody>${s.blockDeals.map(d=>`<tr><td>${d.type}</td><td>${d.date}</td><td>${d.client}</td><td><strong style="color:${d.action==='Buy'||d.action==='BUY'?'#10b981':'#f43f5e'}">${d.action}</strong></td><td>${d.quantity}</td><td>${d.price}</td></tr>`).join("")}</tbody></table>` : ""}

      <div class="report-disclaimer">⚠️ Data sourced live from Yahoo Finance, Screener.in & NSE. Educational only — not financial advice.</div>
    </div>
  `;
}

function renderResearchValue(symbol) {
  const s = STOCK_DATA[symbol];
  const container = document.getElementById("research-value-container");
  if (!container) return;
  if (!s) { container.innerHTML = `<p style="color:#f43f5e;">No data available.</p>`; return; }
  const moatDetails = s.moatDetails || {};
  const moatFactors = moatDetails.factors || [];
  container.innerHTML = `
    <div class="report-body value-report-theme">
      <span class="report-as-of">📡 ${s.asOf}</span>
      <h2>Economic Moat</h2>
      <p>Classification: <strong>${s.moat}</strong> (Score: ${moatDetails.score || "N/A"}/8)</p>
      <ul>${moatFactors.map(f=>`<li>${f}</li>`).join("") || "<li>Insufficient data</li>"}</ul>
      <h2>Management & Capital Allocation</h2>
      <p>${s.management || "Data not available"}</p>
      <h2>Financial Strength</h2>
      <ul>
        <li><strong>Free Cash Flow:</strong> ${s.financials.freeCashFlow || "N/A"}</li>
        <li><strong>Debt/Equity:</strong> ${s.financials.debtToEquity || "N/A"}</li>
        <li><strong>Net Profit Margin:</strong> ${s.financials.netProfitMargin || "N/A"}</li>
      </ul>
      <h2>Price vs Value Inputs</h2>
      <ul>
        <li><strong>Current Price:</strong> ${s.financials.price}</li>
        <li><strong>P/E:</strong> ${s.financials.pe || "N/A"}</li>
        <li><strong>P/B:</strong> ${s.financials.pb || "N/A"}</li>
      </ul>
      <div class="report-disclaimer" style="color:#6ee7b7;border-color:rgba(16,185,129,0.3);background-color:var(--success-glow);">Educational value-investing framework only — not personalized advice.</div>
    </div>
  `;
}

function renderResearchNews(symbol) {
  const s = STOCK_DATA[symbol];
  const container = document.getElementById("research-news-container");
  if (!container) return;
  if (!s) { container.innerHTML = `<p style="color:#f43f5e;">No data available.</p>`; return; }
  let newsHtml = (s.news && s.news.length) ? s.news.map(n => `
    <li><strong>${n.title}</strong><br><em>${n.source}</em> | ${n.publishedAt || "Recent"}
    ${n.link ? `<br><a href="${n.link}" target="_blank" style="color:#06b6d4;font-size:12px;">Read more →</a>` : ""}</li>
  `).join("") : "<li>No recent news found.</li>";
  container.innerHTML = `
    <div class="report-body value-report-theme">
      <span class="report-as-of">📡 ${s.name} (${s.ticker}) — ${s.asOf}</span>
      <h2>Latest Headlines</h2>
      <ul>${newsHtml}</ul>
      <div class="report-disclaimer">News sourced live from Yahoo Finance. Educational purposes only.</div>
    </div>
  `;
}

function renderResearchCompare(symbols) {
  const container = document.getElementById("research-compare-container");
  let rows = "";
  symbols.forEach(sym => {
    const d = STOCK_DATA[sym];
    if (d) rows += `<tr><td><strong>${d.ticker}</strong></td><td>${d.name}</td><td>${d.sector||"N/A"}</td><td>${d.financials.revenueGrowth||"N/A"}</td><td>${d.financials.pe||"N/A"}</td><td>${d.financials.netProfitMargin||"N/A"}</td><td>${d.financials.debtToEquity||"N/A"}</td><td>${d.financials.dividendYield||"N/A"}</td><td>${d.financials.price||"N/A"}</td><td>${d.moat||"N/A"}</td></tr>`;
  });
  container.innerHTML = `
    <div class="report-body">
      <span class="report-as-of">📡 Live Comparison</span>
      <h2>Stock Comparison Matrix</h2>
      <table><thead><tr><th>Ticker</th><th>Name</th><th>Sector</th><th>Rev.Growth</th><th>P/E</th><th>Margin</th><th>D/E</th><th>Div Yield</th><th>Price</th><th>Moat</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="report-disclaimer">Educational comparison only — not investment advice.</div>
    </div>
  `;
}

function renderResearchIdeas() {
  const risk = document.getElementById("idea-risk").value;
  const horizon = document.getElementById("idea-horizon").value;
  const amount = document.getElementById("idea-amount").value;
  const container = document.getElementById("research-ideas-container");
  const candidates = Object.values(STOCK_DATA);
  const list = candidates.length ? candidates.map(s => `<li><strong>${s.ticker}</strong> (${s.name}) — Sector: ${s.sector||"N/A"}, Yield: ${s.financials.dividendYield||"N/A"}, Moat: ${s.moat||"N/A"}</li>`).join("") : "<li>Load some stocks in Overview first to see candidate ideas here.</li>";
  container.innerHTML = `
    <div class="report-body advisor-report-theme">
      <span class="report-as-of">Risk: ${risk.toUpperCase()} | Horizon: ${horizon}yrs | Budget: ₹${amount}</span>
      <h2>Candidate Assets (from stocks you've researched)</h2>
      <ul>${list}</ul>
      <div class="report-disclaimer">Educational diversification ideas only — not personalized investment advice. Add any of these to your Portfolio tab to track them.</div>
    </div>
  `;
}

function initFooterArchitectureLink() {
  const link = document.getElementById("footer-architecture-link");
  const backBtn = document.getElementById("btn-back-from-architecture");
  if (link) {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
      document.getElementById("tab-architecture").classList.add("active");
      document.querySelectorAll(".nav-link").forEach(l => l.classList.remove("active"));
      window.scrollTo(0, 0);
    });
  }
  if (backBtn) {
    backBtn.addEventListener("click", () => {
      document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
      document.getElementById("tab-research").classList.add("active");
      const navBtn = document.querySelector('.nav-link[data-tab="research"]');
      if (navBtn) navBtn.classList.add("active");
      window.scrollTo(0, 0);
    });
  }
}

// ==========================================
// 3. QUANT ALGO HUB SECTION (CHARTS) — driven by research ticker
// ==========================================
let activeStrategyId = "ema_cross";

function initAlgoHub() {
  renderStrategyCards();
  // Chart/explainer render is triggered from initResearch() once a ticker is loaded.
}

function renderStrategyCards() {
  const grid = document.getElementById("algo-strategy-grid");
  if (!grid) return;
  grid.innerHTML = "";

  Object.entries(ALGO_STRATEGIES).forEach(([key, strat]) => {
    const card = document.createElement("div");
    card.className = `strategy-card${key === activeStrategyId ? " active" : ""}`;
    card.dataset.strategyId = key;
    card.innerHTML = `
      <div class="sc-header">
        <span class="sc-name">${strat.priority}. ${strat.name}</span>
        <span class="sc-diff-badge" style="color:${strat.difficultyColor};border-color:${strat.difficultyColor}33">${strat.difficultyEmoji} ${strat.difficulty}</span>
      </div>
      <span class="sc-category">${strat.category}</span>
    `;
    card.addEventListener("click", () => {
      activeStrategyId = key;
      document.querySelectorAll(".strategy-card").forEach(c => c.classList.remove("active"));
      card.classList.add("active");
      renderAlgoChart();
      renderAlgoExplainer();
    });
    grid.appendChild(card);
  });
}

function renderAlgoExplainer() {
  const stockId = getResearchTickerValue();
  const strategy = ALGO_STRATEGIES[activeStrategyId];
  if (stockId && !STOCK_DATA[stockId]) { fetchLiveStockData(stockId).then(() => renderAlgoExplainer()); return; }
  const stock = STOCK_DATA[stockId];
  if (!strategy || !stock) return;

  // Update sidebar
  document.getElementById("strategy-name").textContent = strategy.name;
  document.getElementById("strategy-category").textContent = strategy.category;
  document.getElementById("strategy-desc").textContent = strategy.description;
  document.getElementById("strategy-formula").textContent = strategy.formula;

  const container = document.getElementById("algo-explainer-report");
  const t = stock.ticker;

  const explainerData = {
    ema_cross: {
      concept: `EMA Crossover is the most widely taught trend-following strategy. Unlike SMA, the Exponential Moving Average gives heavier weight to recent prices, making it faster to respond to momentum shifts. The 9-period (fast) and 21-period (slow) combination is the most common setup across retail and institutional desks.`,
      signals: `<ul><li><strong>Golden Cross (BUY):</strong> Fast EMA(9) crosses above slow EMA(21) — bullish momentum confirmed.</li><li><strong>Death Cross (SELL):</strong> Fast EMA(9) crosses below slow EMA(21) — bearish momentum confirmed.</li></ul>`,
      useCase: `Best for trending, liquid markets on daily and 4H timeframes. Used heavily in systematic CTA trend-following funds.`,
      limitation: `Produces significant whipsaw signals during sideways/choppy markets. Multiple false crossovers in a tight range can erode capital quickly.`,
      context: `On <strong>${t}</strong>, EMA crossovers historically catch the big directional moves but create noise during earnings consolidation and sector rotation phases.`
    },
    rsi: {
      concept: `RSI (Relative Strength Index), developed by J. Welles Wilder in 1978, measures the velocity and magnitude of directional price changes on a 0–100 scale. An RSI below 30 signals the asset is statistically oversold; above 70 signals overbought exhaustion.`,
      signals: `<ul><li><strong>BUY Signal:</strong> RSI drops below 30 (oversold) — expect price reversal back toward fair value.</li><li><strong>SELL Signal:</strong> RSI rises above 70 (overbought) — expect exhaustion and mean reversion downward.</li></ul>`,
      useCase: `Swing trading in cyclical markets. Particularly powerful when RSI diverges from price — a key leading indicator of trend exhaustion.`,
      limitation: `In strong trending markets, RSI can remain in overbought/oversold territory for extended periods. Selling a strong uptrend at RSI 70 is a common novice mistake.`,
      context: `For <strong>${t}</strong>, RSI is most effective when combined with a trend filter. RSI < 30 on a stock in an overall uptrend produces significantly higher-quality reversal signals.`
    },
    macd: {
      concept: `MACD (Moving Average Convergence Divergence), invented by Gerald Appel in the 1970s, measures the relationship between two EMAs. The MACD line (EMA12 - EMA26) oscillates above/below zero. The Signal line (EMA9 of MACD) acts as a trigger, and the Histogram shows distance between them.`,
      signals: `<ul><li><strong>BUY Signal:</strong> MACD line crosses above the Signal line. Strongest when MACD is below zero (confirming new momentum).</li><li><strong>SELL Signal:</strong> MACD line crosses below the Signal line. Strongest when histogram turns negative.</li><li><strong>Zero-Line Cross:</strong> MACD crossing above/below zero confirms a full trend change.</li></ul>`,
      useCase: `Trend confirmation and momentum identification. Excellent for timing entries within a larger trend. Used as a secondary momentum confirmation filter.`,
      limitation: `MACD is a lagging indicator — all signals arrive after the price move has partially occurred. In fast-moving news-driven markets, signals can arrive too late.`,
      context: `For <strong>${t}</strong>, MACD histogram divergence (price rising while histogram bars shrink) often precedes trend reversals by 3–5 sessions.`
    },
    vwap: {
      concept: `VWAP (Volume-Weighted Average Price) is the gold standard for institutional trade execution. It represents the true average price a security traded at during the session, weighted by volume at each price level.`,
      signals: `<ul><li><strong>BUY Signal:</strong> Price drops below VWAP with increasing volume — suggests institutional accumulation zone.</li><li><strong>SELL Signal:</strong> Price rises above VWAP upper band and stalls — suggests distribution and potential fade.</li><li><strong>Anchored VWAP:</strong> VWAP computed from a significant event acts as dynamic support/resistance.</li></ul>`,
      useCase: `Intraday execution algorithm and mean-reversion anchor. Pension funds and market makers use VWAP as a daily benchmark.`,
      limitation: `VWAP resets daily, making it meaningless for multi-day position analysis. Also loses effectiveness in low-volume or illiquid periods.`,
      context: `For <strong>${t}</strong>, VWAP reclaim (price recrossing VWAP from below) is often a high-probability intraday long entry used by momentum day traders.`
    },
    supertrend_ema: {
      concept: `Supertrend is an ATR-based trailing stop indicator that plots a line either below price (bullish) or above price (bearish), flipping sides when price crosses the line. Combined with EMA-20 as a directional filter, it dramatically reduces false flips.`,
      signals: `<ul><li><strong>BUY Signal:</strong> Supertrend flips from red (above price) to green (below price) AND price is above EMA(20).</li><li><strong>SELL Signal:</strong> Supertrend flips from green to red AND price is below EMA(20).</li><li><strong>Trailing Stop:</strong> The Supertrend line acts as a dynamic stop-loss that tightens as trend matures.</li></ul>`,
      useCase: `Swing and position trading in trending markets. Very popular in Indian retail trading for Nifty/BankNifty options and futures.`,
      limitation: `ATR-based stops can be very wide during high-volatility regimes. In choppy markets, it produces rapid flip-flop signals with high transaction costs.`,
      context: `On <strong>${t}</strong>, Supertrend with ATR(10) × 3.0 aligns well with weekly trend cycles, providing cleaner signals than simple EMA crossovers.`
    },
    ema_rsi_vol: {
      concept: `Triple-confirmation composite strategy requiring three independent signals to align: (1) price must be above EMA-20 confirming the trend, (2) RSI must be in the 40–70 healthy momentum zone, and (3) volume must exceed 1.5× the 20-day average confirming institutional conviction.`,
      signals: `<ul><li><strong>BUY:</strong> Price > EMA(20) AND 40 < RSI < 70 AND Volume > 1.5× AvgVol. All three must align simultaneously.</li><li><strong>EXIT:</strong> Price crosses below EMA(20) OR RSI rises above 75 OR volume collapses below average.</li><li><strong>No Partial Signals:</strong> 2 of 3 conditions is a NO trade — discipline is the edge.</li></ul>`,
      useCase: `Swing trading with precision entry filters. Reduces overtrading by requiring institutional-level volume confirmation.`,
      limitation: `The strict multi-condition filter reduces signal frequency significantly — potentially 60–80% fewer trades than single-indicator systems.`,
      context: `For <strong>${t}</strong>, volume surge confirmation is critical — without it, EMA+RSI signals alone can lead to trap entries during low-conviction moves.`
    },
    breakout_atr: {
      concept: `Breakout + ATR combines price breakout detection with volatility-adjusted position sizing. ATR measures daily price volatility, setting stop-losses proportional to the market's own rhythm. Breakouts from consolidation zones confirmed by above-average ATR have high follow-through probability.`,
      signals: `<ul><li><strong>BUY Breakout:</strong> Price exceeds the 20-day resistance level by more than 0.5× ATR — filters false breakouts.</li><li><strong>Stop-Loss:</strong> Entry price − 2× ATR — dynamically sized to the volatility regime.</li><li><strong>Target:</strong> Entry + 3× ATR — giving a 1.5 risk/reward minimum.</li></ul>`,
      useCase: `Momentum/growth stock trading. Particularly powerful at earnings releases, product launches, or macro data events that trigger volatility expansion.`,
      limitation: `Breakout failures (bull traps) are common in low-liquidity markets. Also underperforms during trending markets without consolidation phases.`,
      context: `For <strong>${t}</strong>, ATR-based stops adapt to earnings seasonality — naturally widening before high-risk events and tightening during calm trending periods.`
    },
    momentum_rank: {
      concept: `Cross-sectional momentum is one of the most robustly documented return premia in finance. Stocks that have outperformed their peers over the past 12 months (excluding the most recent month) tend to continue outperforming over the next 1–3 months.`,
      signals: `<ul><li><strong>LONG:</strong> Buy top 10% of stocks ranked by 12-1 month momentum score. Rebalance monthly.</li><li><strong>SHORT (optional):</strong> Short bottom 10% of stocks for market-neutral exposure.</li><li><strong>Momentum Score:</strong> Return(12M) − Return(1M) — the 1-month skip filters short-term reversal bias.</li></ul>`,
      useCase: `Systematic portfolio construction for quantitative funds. Works best as a factor overlay on a large universe (500+ stocks). Not suitable for trading single stocks in isolation.`,
      limitation: `Momentum strategies suffer severe crashes during sharp market reversals (momentum crash). January effect, industry momentum, and high-beta factor tilts introduce unintended risks.`,
      context: `Applied to a universe including <strong>${t}</strong>, momentum ranking naturally tilts toward growth sectors in bull markets and defensives in bear markets.`
    },
    pairs: {
      concept: `Pairs Trading (Statistical Arbitrage) exploits the historical price relationship between two correlated assets. When the spread between them widens beyond its historical norm (measured by Z-score), the strategy bets on mean reversion — buying the laggard and shorting the leader.`,
      signals: `<ul><li><strong>ENTER LONG SPREAD:</strong> Z-score < −2.0 → Buy underperformer, Short outperformer.</li><li><strong>ENTER SHORT SPREAD:</strong> Z-score > +2.0 → Short underperformer, Buy outperformer.</li><li><strong>EXIT:</strong> |Z-score| < 0.5 — spread has reverted to mean. Close both legs simultaneously.</li></ul>`,
      useCase: `Market-neutral absolute-return strategy for hedge funds and prop desks. Classic pairs: Infosys/TCS, HDFC Bank/ICICI Bank, Goldman/Morgan Stanley.`,
      limitation: `Correlation breakdown (pairs diverging permanently due to fundamental change) is the primary risk. Requires simultaneous long/short execution — higher operational complexity.`,
      context: `A classic pair includes <strong>${t}</strong> with a highly correlated peer in the same sector. The strategy profits regardless of whether the market rises or falls, only requiring the spread to revert.`
    },
    xgboost: {
      concept: `XGBoost (eXtreme Gradient Boosting) is an ensemble ML model that builds sequential decision trees, each correcting the errors of the previous one. In trading, it is trained on 50+ engineered features to classify next-day direction with a probability score.`,
      signals: `<ul><li><strong>BUY:</strong> P(Up) > 0.60 — model has high confidence in next-day upward movement.</li><li><strong>SELL / AVOID:</strong> P(Up) < 0.40 — high confidence in downward movement.</li><li><strong>NO TRADE:</strong> 0.40–0.60 probability band — model is uncertain; no position taken.</li></ul>`,
      useCase: `Systematic daily trading signal generation. Used by quant hedge funds as a signal overlay on top of traditional execution algos. Requires retraining every 252 trading days.`,
      limitation: `Feature engineering quality determines model quality — garbage in, garbage out. Models trained on historical data cannot anticipate unprecedented macro shocks.`,
      context: `For <strong>${t}</strong>, an XGBoost model trained on 2–3 years of OHLCV data plus fundamental snapshots achieves typical out-of-sample accuracy of 54–58%.`
    },
    lstm: {
      concept: `LSTM (Long Short-Term Memory) is a type of Recurrent Neural Network specifically designed to learn long-range dependencies in sequential data. In price prediction, the model ingests a 60-day sequence of OHLCV data and outputs a predicted price for the next session.`,
      signals: `<ul><li><strong>BUY Signal:</strong> Predicted Close > Current Close × 1.005 (predicted gain > 0.5%).</li><li><strong>SELL Signal:</strong> Predicted Close < Current Close × 0.995 (predicted loss > 0.5%).</li><li><strong>Confidence Filter:</strong> Only trade when prediction deviates significantly from last-N average prediction to avoid noise.</li></ul>`,
      useCase: `Medium-frequency systematic trading (daily predictions). Best in stable, trending market regimes. Also applied to macro time series (FX, commodities).`,
      limitation: `Extremely data-hungry — requires thousands of clean training samples. Performance degrades sharply during market regime changes not seen in training data (distribution shift).`,
      context: `An LSTM trained on <strong>${t}</strong> would encode patterns like earnings run-ups, ex-dividend drops, and options expiry effects — patterns invisible to simple technical indicators.`
    },
    rl_trading: {
      concept: `Reinforcement Learning trading agents (PPO or DQN) learn to trade by interacting with a simulated market environment over millions of steps. The agent receives a state (recent OHLCV data + portfolio status) and learns to output actions (BUY, HOLD, SELL) to maximize cumulative reward (Sharpe Ratio).`,
      signals: `<ul><li><strong>Action Space:</strong> {BUY, HOLD, SELL} — the agent dynamically selects the highest expected-reward action given current state.</li><li><strong>State Space:</strong> Last 60-day OHLCV normalized + current portfolio allocation + unrealized PnL.</li><li><strong>Reward Function:</strong> Daily Sharpe Ratio increment — encourages risk-adjusted returns, penalizing excessive volatility.</li></ul>`,
      useCase: `Adaptive trading in non-stationary markets. The agent can theoretically adapt to regime changes. Active area of research at top quant funds (Two Sigma, Renaissance Technologies).`,
      limitation: `Extremely complex to implement correctly. Suffers from overfitting to simulation — the "sim-to-real" gap means strategies that work perfectly in backtests often fail in live markets with slippage and latency.`,
      context: `An RL agent trained on <strong>${t}</strong> in a realistic simulation (with 0.1% per-trade costs and market impact) would learn to be patient — a key behavioral trait simple rule-based systems cannot replicate.`
    }
  };

  const d = explainerData[activeStrategyId] || {};
  const diffBadge = `<span style="color:${strategy.difficultyColor};font-weight:600">${strategy.difficultyEmoji} ${strategy.difficulty}</span>`;

  container.innerHTML = `
    <div class="explainer-header-row">
      <span class="explainer-priority-badge">Priority #${strategy.priority}</span>
      ${diffBadge}
      <span class="explainer-category-tag">${strategy.category}</span>
    </div>
    <p><strong>1. Core Concept:</strong><br>${d.concept || ""}</p>
    <p><strong>2. Signal Generation Rules:</strong><br>${d.signals || ""}</p>
    <p><strong>3. Use Case &amp; Best Markets:</strong><br>${d.useCase || ""}</p>
    <p><strong>4. Key Limitations &amp; Failure Modes:</strong><br>${d.limitation || ""}</p>
    <p><strong>5. Applied Context for ${stock.name} (${stock.ticker}):</strong><br>${d.context || ""}</p>
    <div class="params-grid">
      ${Object.entries(strategy.params).map(([k,v]) => `<div class="param-pill"><span class="param-k">${k}</span><span class="param-v">${v}</span></div>`).join("")}
    </div>
    <p class="help-text" style="margin-top:16px;font-style:italic;">⚠️ Educational simulation only. Past backtest performance is not indicative of future live market results.</p>
  `;
}

// ── Chart helpers ──
function calcEMA(data, period) {
  const k = 2 / (period + 1);
  const result = new Array(data.length).fill(null);
  let sum = 0;
  for (let i = 0; i < period; i++) sum += data[i];
  result[period - 1] = sum / period;
  for (let i = period; i < data.length; i++) {
    result[i] = data[i] * k + result[i - 1] * (1 - k);
  }
  return result;
}

function calcRSI(data, period = 14) {
  const result = new Array(data.length).fill(null);
  if (data.length < period + 1) return result;
  let gainSum = 0, lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const d = data[i] - data[i - 1];
    if (d > 0) gainSum += d; else lossSum -= d;
  }
  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  result[period] = 100 - 100 / (1 + (avgGain / (avgLoss || 0.001)));
  for (let i = period + 1; i < data.length; i++) {
    const d = data[i] - data[i - 1];
    avgGain = (avgGain * (period - 1) + Math.max(d, 0)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(-d, 0)) / period;
    result[i] = 100 - 100 / (1 + (avgGain / (avgLoss || 0.001)));
  }
  return result;
}

function calcATR(prices, period = 14) {
  const tr = [0];
  for (let i = 1; i < prices.length; i++) {
    tr.push(Math.abs(prices[i] - prices[i - 1]) * (1 + Math.random() * 0.3));
  }
  return calcEMA(tr, period);
}

function drawLine(ctx, arr, getX, getY, color, width = 1.5, dash = []) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  let first = true;
  arr.forEach((v, i) => {
    if (v === null) { first = true; return; }
    if (first) { ctx.moveTo(getX(i), getY(v)); first = false; }
    else ctx.lineTo(getX(i), getY(v));
  });
  ctx.stroke();
  ctx.setLineDash([]);
}

function renderAlgoChart() {
  const canvas = document.getElementById("strategy-chart");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const stockId = getResearchTickerValue();
  if (stockId && !STOCK_DATA[stockId]) { fetchLiveStockData(stockId).then(() => renderAlgoChart()); return; }
  const stock = STOCK_DATA[stockId];
  if (!stock) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  document.getElementById("chart-symbol-title").textContent =
    `${stock.name} (${stock.ticker}) — ${ALGO_STRATEGIES[activeStrategyId]?.name || ""} Backtest`;

  const prices = stock.historicalPrices.map(h => h.close);
  const dates = stock.historicalPrices.map(h => h.date);

  // For MACD & Pairs we use a split layout
  const useSplit = ["macd", "pairs", "momentum_rank"].includes(activeStrategyId);
  const pL = 60, pR = 40, pT = 30, pB = 35;
  const mainH = useSplit ? Math.floor((canvas.height - pT - pB) * 0.6) : (canvas.height - pT - pB);
  const subH = useSplit ? (canvas.height - pT - pB - mainH - 10) : 0;
  const W = canvas.width - pL - pR;

  let minP = Math.min(...prices), maxP = Math.max(...prices);
  const pr = maxP - minP;
  minP -= pr * 0.15; maxP += pr * 0.15;

  const getX = i => pL + (i / (prices.length - 1)) * W;
  const getY = p => pT + mainH - ((p - minP) / (maxP - minP)) * mainH;

  // Grid
  ctx.strokeStyle = "#1b253b"; ctx.lineWidth = 1;
  ctx.font = "10px Fira Code"; ctx.fillStyle = "#64748b";
  for (let i = 0; i <= 5; i++) {
    const v = minP + (i / 5) * (maxP - minP);
    const y = getY(v);
    ctx.beginPath(); ctx.moveTo(pL, y); ctx.lineTo(canvas.width - pR, y); ctx.stroke();
    ctx.fillText(v.toFixed(1), 5, y + 3);
  }
  for (let i = 0; i < dates.length; i += 6) {
    ctx.fillText(dates[i].slice(5), getX(i) - 12, canvas.height - 8);
  }

  let legendHtml = `<div class="legend-item"><span class="legend-color" style="background:#06b6d4"></span>Price</div>`;

  // ── Strategy-specific indicator rendering ──
  if (activeStrategyId === "ema_cross") {
    const ema9 = calcEMA(prices, 9);
    const ema21 = calcEMA(prices, 21);
    drawLine(ctx, ema21, getX, getY, "#8b5cf6", 1.5);
    drawLine(ctx, ema9, getX, getY, "#f59e0b", 1.5);
    for (let i = 22; i < prices.length; i++) {
      if (ema9[i] && ema9[i-1] && ema21[i] && ema21[i-1]) {
        if (ema9[i-1] <= ema21[i-1] && ema9[i] > ema21[i]) drawMarker(ctx, getX(i), getY(prices[i]), "BUY", true);
        if (ema9[i-1] >= ema21[i-1] && ema9[i] < ema21[i]) drawMarker(ctx, getX(i), getY(prices[i]), "SELL", false);
      }
    }
    legendHtml += `<div class="legend-item"><span class="legend-color" style="background:#f59e0b"></span>EMA(9)</div><div class="legend-item"><span class="legend-color" style="background:#8b5cf6"></span>EMA(21)</div>`;

  } else if (activeStrategyId === "rsi") {
    const rsiVals = calcRSI(prices, 14);
    for (let i = 0; i < prices.length; i++) {
      if (rsiVals[i] !== null && rsiVals[i] < 30) drawMarker(ctx, getX(i), getY(prices[i]), "BUY", true);
      else if (rsiVals[i] !== null && rsiVals[i] > 70) drawMarker(ctx, getX(i), getY(prices[i]), "SELL", false);
    }
    // RSI sub-band shading
    ctx.fillStyle = "rgba(16,185,129,0.07)";
    ctx.fillRect(pL, getY(prices.reduce((a,b)=>a<b?a:b)), W, getY(minP) - getY(prices.reduce((a,b)=>a<b?a:b)));
    legendHtml += `<div class="legend-item"><span style="color:#10b981;font-size:11px">▲</span> RSI < 30 = BUY</div><div class="legend-item"><span style="color:#f43f5e;font-size:11px">▼</span> RSI > 70 = SELL</div>`;

  } else if (activeStrategyId === "macd") {
    const ema12 = calcEMA(prices, 12);
    const ema26 = calcEMA(prices, 26);
    const macdLine = ema12.map((v, i) => v !== null && ema26[i] !== null ? v - ema26[i] : null);
    const macdClean = macdLine.filter(v => v !== null);
    const macdFull = new Array(macdLine.length).fill(null);
    let mIdx = 0;
    macdLine.forEach((v, i) => { if (v !== null) macdFull[i] = macdClean[mIdx++]; });
    const signalLine = calcEMA(macdClean, 9);
    // place signal back into full-length array
    const signalFull = new Array(macdLine.length).fill(null);
    let sIdx = 0;
    macdLine.forEach((v, i) => { if (v !== null) signalFull[i] = signalLine[sIdx++] !== undefined ? signalLine[sIdx-1] : null; });

    // Sub-panel for MACD
    const subY0 = pT + mainH + 10;
    const subMid = subY0 + subH / 2;
    const macdVals = macdFull.filter(v => v !== null);
    const macdMax = Math.max(...macdVals.map(Math.abs)) || 1;
    const getMY = v => subMid - (v / macdMax) * (subH / 2.2);

    // Histogram bars
    macdFull.forEach((v, i) => {
      if (v === null) return;
      const barColor = v >= 0 ? "rgba(16,185,129,0.5)" : "rgba(244,63,94,0.5)";
      ctx.fillStyle = barColor;
      const bw = Math.max(2, W / prices.length - 1);
      ctx.fillRect(getX(i) - bw/2, subMid, bw, getMY(v) - subMid);
    });
    // MACD line
    drawLine(ctx, macdFull.map((v,i) => v !== null ? v : null), getX, getMY, "#06b6d4", 1.5);
    drawLine(ctx, signalFull.map((v,i) => v !== null ? v : null), getX, getMY, "#f59e0b", 1.5, [3,3]);
    // Zero line
    ctx.strokeStyle = "#334155"; ctx.lineWidth = 1; ctx.setLineDash([2,2]);
    ctx.beginPath(); ctx.moveTo(pL, subMid); ctx.lineTo(canvas.width - pR, subMid); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#64748b"; ctx.font = "9px Fira Code";
    ctx.fillText("MACD", pL + 4, subY0 + 11);
    // Crossover signals on price
    for (let i = 27; i < prices.length; i++) {
      if (macdFull[i] !== null && signalFull[i] !== null && macdFull[i-1] !== null && signalFull[i-1] !== null) {
        if (macdFull[i-1] <= signalFull[i-1] && macdFull[i] > signalFull[i]) drawMarker(ctx, getX(i), getY(prices[i]), "BUY", true);
        if (macdFull[i-1] >= signalFull[i-1] && macdFull[i] < signalFull[i]) drawMarker(ctx, getX(i), getY(prices[i]), "SELL", false);
      }
    }
    legendHtml += `<div class="legend-item"><span class="legend-color" style="background:#06b6d4"></span>MACD</div><div class="legend-item"><span class="legend-color" style="background:#f59e0b"></span>Signal</div>`;

  } else if (activeStrategyId === "vwap") {
    // Simulated VWAP (SMA with simulated volume weight)
    const cumPV = [], cumV = [];
    const vwap = [];
    for (let i = 0; i < prices.length; i++) {
      const vol = 1 + Math.sin(i * 0.8) * 0.4 + Math.random() * 0.3;
      cumPV.push((cumPV[i-1] || 0) + prices[i] * vol);
      cumV.push((cumV[i-1] || 0) + vol);
      vwap.push(cumPV[i] / cumV[i]);
    }
    const meanV = vwap.reduce((a,b) => a+b) / vwap.length;
    const stdV = Math.sqrt(vwap.reduce((a,b) => a + Math.pow(b - meanV, 2), 0) / vwap.length);
    const upper = vwap.map(v => v + 1.5 * stdV);
    const lower = vwap.map(v => v - 1.5 * stdV);
    drawLine(ctx, upper, getX, getY, "rgba(249,115,22,0.35)", 1, [3,3]);
    drawLine(ctx, lower, getX, getY, "rgba(249,115,22,0.35)", 1, [3,3]);
    drawLine(ctx, vwap, getX, getY, "#f97316", 2);
    for (let i = 1; i < prices.length; i++) {
      if (prices[i] < lower[i] && prices[i-1] >= lower[i-1]) drawMarker(ctx, getX(i), getY(prices[i]), "BUY", true);
      if (prices[i] > upper[i] && prices[i-1] <= upper[i-1]) drawMarker(ctx, getX(i), getY(prices[i]), "SELL", false);
    }
    legendHtml += `<div class="legend-item"><span class="legend-color" style="background:#f97316"></span>VWAP</div><div class="legend-item"><span class="legend-color" style="background:rgba(249,115,22,0.35)"></span>±1.5σ Band</div>`;

  } else if (activeStrategyId === "supertrend_ema") {
    const ema20 = calcEMA(prices, 20);
    const atr = calcATR(prices, 10);
    const mult = 3.0;
    // Supertrend
    const upper = prices.map((p, i) => ((p + (prices[i > 0 ? i - 1 : 0])) / 2) + mult * (atr[i] || 0));
    const lower = prices.map((p, i) => ((p + (prices[i > 0 ? i - 1 : 0])) / 2) - mult * (atr[i] || 0));
    const st = [...lower];
    let trend = 1; // 1=bull, -1=bear
    for (let i = 1; i < prices.length; i++) {
      if (trend === 1 && prices[i] < st[i]) { trend = -1; st[i] = upper[i]; }
      else if (trend === -1 && prices[i] > st[i]) { trend = 1; st[i] = lower[i]; }
      else st[i] = trend === 1 ? lower[i] : upper[i];
    }
    // Draw Supertrend colored line
    for (let i = 1; i < prices.length; i++) {
      const isBull = prices[i] > st[i];
      ctx.strokeStyle = isBull ? "rgba(16,185,129,0.6)" : "rgba(244,63,94,0.6)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(getX(i-1), getY(st[i-1])); ctx.lineTo(getX(i), getY(st[i])); ctx.stroke();
    }
    drawLine(ctx, ema20, getX, getY, "#f59e0b", 1.5, [4,3]);
    // Signals on flips
    for (let i = 1; i < prices.length; i++) {
      if (prices[i-1] <= st[i-1] && prices[i] > st[i]) drawMarker(ctx, getX(i), getY(prices[i]), "BUY", true);
      if (prices[i-1] >= st[i-1] && prices[i] < st[i]) drawMarker(ctx, getX(i), getY(prices[i]), "SELL", false);
    }
    legendHtml += `<div class="legend-item"><span class="legend-color" style="background:#10b981"></span>Supertrend ↑</div><div class="legend-item"><span class="legend-color" style="background:#f43f5e"></span>Supertrend ↓</div><div class="legend-item"><span class="legend-color" style="background:#f59e0b"></span>EMA(20)</div>`;

  } else if (activeStrategyId === "ema_rsi_vol") {
    const ema20 = calcEMA(prices, 20);
    const rsiVals = calcRSI(prices, 14);
    const avgVol = 1.0;
    drawLine(ctx, ema20, getX, getY, "#f59e0b", 1.5);
    for (let i = 15; i < prices.length; i++) {
      const simVol = 0.8 + Math.sin(i * 1.3) * 0.5 + Math.random() * 0.4;
      const aboveEMA = ema20[i] !== null && prices[i] > ema20[i];
      const rsiOk = rsiVals[i] !== null && rsiVals[i] > 40 && rsiVals[i] < 70;
      const volOk = simVol > 1.5;
      if (aboveEMA && rsiOk && volOk) {
        // Triple-confirmed BUY — bigger glow marker
        ctx.fillStyle = "#10b981";
        ctx.shadowColor = "rgba(16,185,129,0.5)"; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.arc(getX(i), getY(prices[i]), 7, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = "#fff"; ctx.font = "bold 7px Inter";
        ctx.fillText("3✓", getX(i) - 6, getY(prices[i]) + 3);
      }
    }
    legendHtml += `<div class="legend-item"><span class="legend-color" style="background:#f59e0b"></span>EMA(20)</div><div class="legend-item"><span style="color:#10b981;font-size:12px">●</span> Triple Confirm</div>`;

  } else if (activeStrategyId === "breakout_atr") {
    const atr = calcATR(prices, 14);
    // Rolling 10-day resistance
    for (let i = 10; i < prices.length; i++) {
      const resist = Math.max(...prices.slice(i - 10, i));
      const breakoutLevel = resist + 0.5 * (atr[i] || 0);
      if (prices[i] > breakoutLevel && prices[i - 1] <= breakoutLevel) {
        drawMarker(ctx, getX(i), getY(prices[i]), "BUY", true);
        // Draw ATR stop line
        const stopPrice = prices[i] - 2 * (atr[i] || 0);
        ctx.strokeStyle = "rgba(244,63,94,0.4)";
        ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.moveTo(getX(i), getY(stopPrice));
        ctx.lineTo(getX(Math.min(i + 5, prices.length - 1)), getY(stopPrice));
        ctx.stroke(); ctx.setLineDash([]);
      }
    }
    // ATR envelope
    const upper = prices.map((p, i) => p + 2 * (atr[i] || 0));
    const lower = prices.map((p, i) => p - 2 * (atr[i] || 0));
    drawLine(ctx, upper, getX, getY, "rgba(139,92,246,0.3)", 1, [3,3]);
    drawLine(ctx, lower, getX, getY, "rgba(139,92,246,0.3)", 1, [3,3]);
    legendHtml += `<div class="legend-item"><span class="legend-color" style="background:rgba(139,92,246,0.3)"></span>ATR ±2× Channel</div>`;

  } else if (activeStrategyId === "momentum_rank") {
    // Draw momentum bar chart for 6 simulated "stocks"
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const tickers = ["AAPL", "MSFT", "TCS", "RELIANCE", "TSLA", "HDFC", "INFY", "SBIN"];
    const scores = tickers.map(() => (Math.random() * 40 - 10));
    const maxScore = Math.max(...scores.map(Math.abs)) || 1;
    const barW = W / tickers.length - 8;
    ctx.fillStyle = "#64748b"; ctx.font = "10px Inter";
    ctx.fillText("Momentum Score (12–1 Month Return %)", pL, pT - 8);
    scores.forEach((score, i) => {
      const x = pL + i * (W / tickers.length) + 4;
      const isTop = score > 5;
      const isBot = score < -2;
      const barColor = isTop ? "#10b981" : isBot ? "#f43f5e" : "#64748b";
      const barH = Math.abs(score / maxScore) * (mainH * 0.7);
      const baseline = pT + mainH * 0.5;
      ctx.fillStyle = barColor + "99";
      ctx.fillRect(x, score >= 0 ? baseline - barH : baseline, barW, barH);
      ctx.strokeStyle = barColor; ctx.lineWidth = 1.5;
      ctx.strokeRect(x, score >= 0 ? baseline - barH : baseline, barW, barH);
      ctx.fillStyle = "#94a3b8"; ctx.font = "9px Fira Code";
      ctx.fillText(tickers[i], x, baseline + (score >= 0 ? 14 : -4));
      ctx.fillStyle = barColor; ctx.font = "bold 9px Inter";
      ctx.fillText(score.toFixed(1) + "%", x, score >= 0 ? baseline - barH - 4 : baseline + barH + 12);
      if (isTop) { ctx.fillStyle = "#10b981"; ctx.fillText("LONG ↑", x, score >= 0 ? baseline - barH - 14 : baseline + barH + 22); }
      if (isBot) { ctx.fillStyle = "#f43f5e"; ctx.fillText("SHORT ↓", x, score >= 0 ? baseline - barH - 14 : baseline + barH + 22); }
    });
    // Zero line
    const zeroY = pT + mainH * 0.5;
    ctx.strokeStyle = "#334155"; ctx.lineWidth = 1; ctx.setLineDash([3,3]);
    ctx.beginPath(); ctx.moveTo(pL, zeroY); ctx.lineTo(canvas.width - pR, zeroY); ctx.stroke();
    ctx.setLineDash([]);
    legendHtml = `<div class="legend-item"><span class="legend-color" style="background:#10b981"></span>LONG (Top Decile)</div><div class="legend-item"><span class="legend-color" style="background:#f43f5e"></span>SHORT (Bottom Decile)</div>`;

  } else if (activeStrategyId === "pairs") {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Generate spread series
    const spread = prices.map((p, i) => (p - prices[0]) - (prices[Math.min(i + 2, prices.length - 1)] - prices[2]) * 0.9 + (Math.random() - 0.5) * 2);
    const meanSpread = spread.reduce((a, b) => a + b) / spread.length;
    const stdSpread = Math.sqrt(spread.reduce((a, b) => a + Math.pow(b - meanSpread, 2), 0) / spread.length) || 1;
    const zScores = spread.map(s => (s - meanSpread) / stdSpread);
    ctx.fillStyle = "#64748b"; ctx.font = "10px Inter";
    ctx.fillText("Spread Z-Score vs Time", pL, pT - 8);
    // Map zScore to canvas
    const zMin = -3, zMax = 3;
    const getZY = z => pT + mainH - ((z - zMin) / (zMax - zMin)) * mainH;
    // Bands
    [[2, "rgba(244,63,94,0.12)"], [-2, "rgba(16,185,129,0.12)"]].forEach(([z, c]) => {
      ctx.fillStyle = c;
      if (z > 0) ctx.fillRect(pL, getZY(z), W, getZY(zMax) - getZY(z));
      else ctx.fillRect(pL, getZY(zMin), W, getZY(z) - getZY(zMin));
    });
    // Z-score threshold lines
    [[2, "#f43f5e"], [-2, "#10b981"], [0, "#334155"]].forEach(([z, c]) => {
      ctx.strokeStyle = c; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(pL, getZY(z)); ctx.lineTo(canvas.width - pR, getZY(z)); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = c; ctx.font = "9px Fira Code";
      ctx.fillText(z === 0 ? "mean" : `z=${z}`, canvas.width - pR + 2, getZY(z) + 3);
    });
    // Z-score line
    drawLine(ctx, zScores, getX, getZY, "#06b6d4", 2);
    // Signals
    zScores.forEach((z, i) => {
      if (i === 0) return;
      if (zScores[i-1] >= -2 && z < -2) drawMarker(ctx, getX(i), getZY(z), "BUY", true);
      if (zScores[i-1] <= 2 && z > 2) drawMarker(ctx, getX(i), getZY(z), "SELL", false);
    });
    legendHtml = `<div class="legend-item"><span class="legend-color" style="background:#06b6d4"></span>Z-Score</div><div class="legend-item"><span class="legend-color" style="background:#f43f5e"></span>z > +2 Sell</div><div class="legend-item"><span class="legend-color" style="background:#10b981"></span>z < -2 Buy</div>`;

  } else if (activeStrategyId === "xgboost") {
    // Simulated ML confidence
    const conf = prices.map(() => 0.4 + Math.random() * 0.35);
    // Draw confidence background gradient band
    for (let i = 0; i < prices.length; i++) {
      const c = conf[i];
      const clr = c > 0.6 ? `rgba(16,185,129,${(c-0.6)*2.5*0.3})` : c < 0.4 ? `rgba(244,63,94,${(0.4-c)*5*0.3})` : "transparent";
      if (clr !== "transparent") {
        ctx.fillStyle = clr;
        ctx.fillRect(getX(i) - 2, pT, 5, mainH);
      }
    }
    prices.forEach((p, i) => {
      if (conf[i] > 0.60) {
        drawMarker(ctx, getX(i), getY(p), "BUY", true);
        ctx.fillStyle = "#10b981"; ctx.font = "bold 8px Fira Code";
        ctx.fillText((conf[i] * 100).toFixed(0) + "%", getX(i) + 8, getY(p) - 8);
      } else if (conf[i] < 0.42) {
        drawMarker(ctx, getX(i), getY(p), "SELL", false);
        ctx.fillStyle = "#f43f5e"; ctx.font = "bold 8px Fira Code";
        ctx.fillText((conf[i] * 100).toFixed(0) + "%", getX(i) + 8, getY(p) + 16);
      }
    });
    legendHtml += `<div class="legend-item"><span style="color:#10b981;font-size:11px">▲</span> P(Up) > 60%</div><div class="legend-item"><span style="color:#f43f5e;font-size:11px">▼</span> P(Up) < 42%</div>`;

  } else if (activeStrategyId === "lstm") {
    // LSTM predicted line (slightly smoothed / shifted version of actual)
    const predicted = prices.map((p, i) => {
      const shift = (Math.sin(i * 0.5) * 2 + (Math.random() - 0.5) * 1.5);
      return p + shift;
    });
    // Shift predicted 1 day ahead (it's a forecast)
    const predShifted = [null, ...predicted.slice(0, -1)];
    drawLine(ctx, predShifted, getX, getY, "rgba(139,92,246,0.8)", 1.5, [5,3]);
    // Signal when predicted significantly diverges from price
    for (let i = 2; i < prices.length; i++) {
      if (predShifted[i] === null) continue;
      const diff = (predShifted[i] - prices[i]) / prices[i];
      if (diff > 0.008) drawMarker(ctx, getX(i), getY(prices[i]), "BUY", true);
      else if (diff < -0.008) drawMarker(ctx, getX(i), getY(prices[i]), "SELL", false);
    }
    legendHtml += `<div class="legend-item"><span class="legend-color" style="background:#8b5cf6"></span>LSTM Predicted</div>`;

  } else if (activeStrategyId === "rl_trading") {
    // RL agent actions — simulate with a more complex mix
    const actions = prices.map((p, i) => {
      const r = Math.random();
      if (i < 3) return "HOLD";
      const trend = prices[i] - prices[i - 3];
      if (trend > 1.5 && r > 0.4) return "BUY";
      if (trend < -1.5 && r > 0.4) return "SELL";
      return "HOLD";
    });
    actions.forEach((action, i) => {
      if (action === "BUY") drawMarker(ctx, getX(i), getY(prices[i]), "BUY", true);
      else if (action === "SELL") drawMarker(ctx, getX(i), getY(prices[i]), "SELL", false);
      else {
        ctx.fillStyle = "rgba(148,163,184,0.4)";
        ctx.beginPath(); ctx.arc(getX(i), getY(prices[i]), 3, 0, Math.PI*2); ctx.fill();
      }
    });
    legendHtml += `<div class="legend-item"><span style="color:#10b981;font-size:11px">▲</span> BUY</div><div class="legend-item"><span style="color:#f43f5e;font-size:11px">▼</span> SELL</div><div class="legend-item"><span style="color:#94a3b8;font-size:11px">●</span> HOLD</div>`;
  }

  // Draw price line (on top of all indicators)
  ctx.strokeStyle = "#06b6d4"; ctx.lineWidth = 2.5;
  ctx.shadowColor = "rgba(6,182,212,0.3)"; ctx.shadowBlur = 8;
  ctx.beginPath(); ctx.moveTo(getX(0), getY(prices[0]));
  for (let i = 1; i < prices.length; i++) ctx.lineTo(getX(i), getY(prices[i]));
  ctx.stroke(); ctx.shadowBlur = 0;

  document.getElementById("chart-legend").innerHTML = legendHtml;
}

function drawMarker(ctx, x, y, label, isBuy) {
  ctx.fillStyle = isBuy ? "#10b981" : "#f43f5e";
  
  // Draw dot
  ctx.beginPath();
  ctx.arc(x, y, 6, 0, Math.PI * 2);
  ctx.fill();
  
  // Label text background
  ctx.fillStyle = "rgba(11, 17, 26, 0.8)";
  ctx.fillRect(x - 14, y - 24, 28, 14);
  
  // Label text border
  ctx.strokeStyle = isBuy ? "#10b981" : "#f43f5e";
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 14, y - 24, 28, 14);
  
  // Label character
  ctx.fillStyle = isBuy ? "#10b981" : "#f43f5e";
  ctx.font = "bold 9px var(--font-body)";
  ctx.fillText(label, x - 10, y - 14);
}

// ==========================================
// 4. DATA ARCHITECTURE SECTION (CODE SAMPLES)
// ==========================================

const ARCH_CODE_SAMPLES = {
  sec: `import requests
import json

# The SEC requires a descriptive User-Agent header to avoid 403 blocks
headers = {
    "User-Agent": "AIQuant support@aiquantsystems.com"
}

# Apple's Central Index Key (CIK) padded to 10 digits
cik = "0000320193"
url = f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik}.json"

print(f"Fetching official SEC facts for CIK {cik}...")
response = requests.get(url, headers=headers)

if response.status_code == 200:
    company_facts = response.json()
    # Extract specific corporate balances (e.g. Net Income, Assets)
    assets_data = company_facts['facts']['us-gaap']['Assets']['units']['USD']
    latest_asset_cell = assets_data[-1]
    
    print(json.dumps(latest_asset_cell, indent=2))
else:
    print(f"Failed to fetch. Status code: {response.status_code}")`,

  yfinance: `import yfinance as yf
import json

ticker_symbol = "AAPL"
print(f"Connecting to Yahoo Finance for {ticker_symbol}...")

# Initialize yfinance ticker object
ticker = yf.Ticker(ticker_symbol)

# Retrieve current financial metrics and company profiles
info = ticker.info
financials = {
    "ticker": ticker_symbol,
    "current_price": info.get("currentPrice"),
    "market_cap": info.get("marketCap"),
    "trailing_pe": info.get("trailingPE"),
    "dividend_yield": info.get("dividendYield"),
    "debt_to_equity": info.get("debtToEquity")
}

# Retrieve past 30 days of market historical closing values
history = ticker.history(period="30d")
historical_closes = history['Close'].tolist()

payload = {
    "financials": financials,
    "historical_prices_30d": historical_closes
}

print(json.dumps(payload, indent=2))`
};

function initArchitecture() {
  const codeBlock = document.getElementById("arch-code-block");
  const codeTabs = document.querySelectorAll(".code-tab");
  
  function updateCodeSample(codeKey) {
    if (ARCH_CODE_SAMPLES[codeKey]) {
      codeBlock.textContent = ARCH_CODE_SAMPLES[codeKey];
    }
  }
  
  codeTabs.forEach(tab => {
    tab.addEventListener("click", () => {
      codeTabs.forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      const key = tab.getAttribute("data-code");
      updateCodeSample(key);
    });
  });
  
  // Initial load
  updateCodeSample("sec");
}

// ==========================================
// 5. LIVE DATA FETCHING FROM BACKEND API
// ==========================================
async function fetchLiveStockData(symbol) {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000); // 30s timeout
    
    const response = await fetch(`${API_BASE}/api/stock/${symbol}`, { signal: controller.signal });
    clearTimeout(timeoutId);
    
    if (!response.ok) throw new Error(`API returned ${response.status}`);
    const data = await response.json();
    
    if (data.error) throw new Error(data.error);
    
    // Transform backend response into the STOCK_DATA format used by the UI
    const stockEntry = {
      name: data.name || symbol,
      ticker: data.ticker || symbol,
      sector: data.sector || "N/A",
      industry: data.industry || "N/A",
      moat: data.moat || "Data not available",
      moatDetails: data.moatDetails || null,
      management: data.management || "Data not available",
      managementDetails: data.managementDetails || [],
      asOf: data.asOf || "Live Market Data",
      recommendation: data.recommendation || null,
      financials: data.financials || {},
      historicalPrices: data.historicalPrices || [],
      historicalPricesFull: data.historicalPricesFull || data.historicalPrices || [],
      news: data.news || [],
      screener: data.screener || null,
      quarterlyHighlights: data.quarterlyHighlights || null,
      analysis: data.analysis || null,
      companyDescription: data.companyDescription || null,
      shareholding: data.shareholding || null,
      blockDeals: data.blockDeals || null
    };
    
    // Store in cache
    STOCK_DATA[symbol] = stockEntry;
    console.log(`[Live Data] Fetched real data for ${symbol}: ${stockEntry.financials.price}`);
    return stockEntry;
  } catch (err) {
    console.error(`[Live Data] Failed to fetch ${symbol} from backend: ${err.message}`);
    return null;
  }
}

// Render a historical price line chart on the given canvas using stock historical data
function renderReportHistoryChart(symbol) {
  const canvas = document.getElementById("report-history-chart");
  if (!canvas || !STOCK_DATA[symbol]) return;
  const ctx = canvas.getContext("2d");
  const stock = STOCK_DATA[symbol];
  const prices = stock.historicalPrices.map(h => h.close);
  const dates = stock.historicalPrices.map(h => h.date);
  if (prices.length < 2) return;

  const W = canvas.width, H = canvas.height;
  const pL = 50, pR = 20, pT = 20, pB = 25;
  const chartW = W - pL - pR, chartH = H - pT - pB;

  let minP = Math.min(...prices), maxP = Math.max(...prices);
  const pad = (maxP - minP) * 0.1 || 5;
  minP -= pad; maxP += pad;

  const getX = i => pL + (i / (prices.length - 1)) * chartW;
  const getY = p => pT + chartH - ((p - minP) / (maxP - minP)) * chartH;

  ctx.clearRect(0, 0, W, H);

  // Grid lines
  ctx.strokeStyle = "#1b253b"; ctx.lineWidth = 0.5;
  ctx.font = "9px Fira Code, monospace"; ctx.fillStyle = "#64748b";
  for (let i = 0; i <= 4; i++) {
    const v = minP + (i / 4) * (maxP - minP);
    const y = getY(v);
    ctx.beginPath(); ctx.moveTo(pL, y); ctx.lineTo(W - pR, y); ctx.stroke();
    ctx.fillText(v.toFixed(2), 2, y + 3);
  }
  // Date labels
  const step = Math.max(1, Math.floor(dates.length / 6));
  for (let i = 0; i < dates.length; i += step) {
    ctx.fillText(dates[i].slice(5), getX(i) - 12, H - 5);
  }

  // Area gradient fill
  const grad = ctx.createLinearGradient(0, pT, 0, pT + chartH);
  grad.addColorStop(0, "rgba(6,182,212,0.25)");
  grad.addColorStop(1, "rgba(6,182,212,0.01)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(getX(0), getY(prices[0]));
  for (let i = 1; i < prices.length; i++) ctx.lineTo(getX(i), getY(prices[i]));
  ctx.lineTo(getX(prices.length - 1), pT + chartH);
  ctx.lineTo(getX(0), pT + chartH);
  ctx.closePath();
  ctx.fill();

  // Price line
  ctx.strokeStyle = "#06b6d4"; ctx.lineWidth = 2;
  ctx.shadowColor = "rgba(6,182,212,0.4)"; ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.moveTo(getX(0), getY(prices[0]));
  for (let i = 1; i < prices.length; i++) ctx.lineTo(getX(i), getY(prices[i]));
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Latest price dot
  const lastI = prices.length - 1;
  ctx.fillStyle = "#06b6d4";
  ctx.beginPath(); ctx.arc(getX(lastI), getY(prices[lastI]), 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = "bold 10px Inter, sans-serif";
  ctx.fillText(prices[lastI].toFixed(2), getX(lastI) - 20, getY(prices[lastI]) - 10);
}

// ==========================================
// 6. MULTIBAGGER SCREENER
// ==========================================
function initMultibaggerScreener() {
  const btn = document.getElementById("btn-scan-multibagger");
  if (!btn) return;
  
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    btn.querySelector(".btn-text").classList.add("hidden");
    btn.querySelector(".spinner").classList.remove("hidden");
    document.getElementById("mb-scan-status").textContent = "⏳ Scanning 30 stocks... this takes ~30-60 seconds";
    document.getElementById("multibagger-results").innerHTML = `<div style="text-align:center;padding:40px;"><div class="spinner" style="display:inline-block;"></div><h4 style="color:#06b6d4;margin-top:12px;">Scanning stocks for multibagger potential...</h4></div>`;
    
    try {
      const r = await fetch(`${API_BASE}/api/multibagger-scan`);
      const data = await r.json();
      
      if (data.stocks && data.stocks.length > 0) {
        let html = `<div class="card-glow" style="padding:16px;margin-bottom:12px;"><strong>📊 Scanned ${data.totalScanned} stocks</strong> | <strong style="color:#10b981">${data.qualified} qualified</strong> | As of: ${data.scannedAt}</div>`;
        const budget = parseFloat(document.getElementById("mb-budget").value) || 100000;
        html += `<div class="card-glow" style="overflow-x:auto;"><table><thead><tr><th>#</th><th>Stock</th><th>Sector</th><th>Score</th><th>Price (₹)</th><th>Mkt Cap</th><th>Rev Growth</th><th>Margin</th><th>ROE</th><th>P/E</th><th>D/E</th><th>Why</th><th>Suggested Qty<br><span style="font-size:10px;color:#64748b;">Budget: ₹${budget.toLocaleString()}</span></th><th>Buy</th></tr></thead><tbody>`;
        data.stocks.forEach((s, i) => {
          const scoreColor = s.score >= 60 ? "#10b981" : s.score >= 40 ? "#f59e0b" : "#64748b";
          const suggestedQty = s.price > 0 ? Math.floor(budget / s.price) : 0;
          const investAmt = suggestedQty * s.price;
          html += `<tr>
            <td>${i+1}</td>
            <td><strong>${s.symbol.replace('.NS','')}</strong><br><span style="font-size:11px;color:#64748b">${s.name}</span></td>
            <td>${s.sector}</td>
            <td><strong style="color:${scoreColor};font-size:16px;">${s.score}</strong>/100</td>
            <td>₹${s.price}</td>
            <td>${s.marketCapStr}</td>
            <td>${s.revGrowth}</td>
            <td>${s.profitMargin}</td>
            <td>${s.roe}</td>
            <td>${s.pe}</td>
            <td>${s.debtEquity}</td>
            <td style="font-size:11px;">${s.reasons.join("<br>")}</td>
            <td style="text-align:center;">
              <input type="number" class="mb-qty-input" data-symbol="${s.symbol}" value="${suggestedQty}" min="0" style="width:60px;padding:3px 6px;background:#0f172a;color:#e2e8f0;border:1px solid #334155;border-radius:4px;text-align:center;font-size:12px;">
              <br><span style="font-size:10px;color:#64748b;">≈₹${investAmt.toLocaleString()}</span>
            </td>
            <td><button class="btn btn-accent mb-add-pf" data-symbol="${s.symbol}" data-price="${s.price}" data-name="${s.name}" style="font-size:11px;padding:4px 10px;white-space:nowrap;">➕ Buy</button></td>
          </tr>`;
        });
        html += `</tbody></table></div>`;
        html += `<div class="report-disclaimer" style="margin-top:16px;">⚠️ This screener uses quantitative metrics only. High scores do NOT guarantee future returns. Always conduct thorough due diligence before investing.</div>`;
        document.getElementById("multibagger-results").innerHTML = html;
      } else {
        document.getElementById("multibagger-results").innerHTML = `<p style="color:#f43f5e;">No stocks qualified. Try again later.</p>`;
      }
      document.getElementById("mb-scan-status").textContent = `✅ Scan complete at ${data.scannedAt}`;
      
      // Wire up "Buy" buttons — reads quantity from the editable input
      document.querySelectorAll(".mb-add-pf").forEach(addBtn => {
        addBtn.addEventListener("click", () => {
          const symbol = addBtn.dataset.symbol;
          const price = parseFloat(addBtn.dataset.price) || 0;
          const name = addBtn.dataset.name || "";
          // Read quantity from the input field in the same row
          const qtyInput = document.querySelector(`.mb-qty-input[data-symbol="${symbol}"]`);
          const qty = qtyInput ? parseInt(qtyInput.value) || 0 : 0;
          const pf = loadPortfolio();
          if (pf.find(s => s.ticker === symbol)) {
            addBtn.textContent = "✅ Already";
            addBtn.disabled = true;
            return;
          }
          pf.push({ ticker: symbol, qty, buyPrice: price, addedAt: new Date().toISOString(), currentPrice: price, name });
          savePortfolio(pf);
          addBtn.textContent = qty > 0 ? `✅ ${qty} shares` : "✅ Watchlist";
          addBtn.disabled = true;
          addBtn.style.background = "#10b981";
        });
      });
    } catch (err) {
      document.getElementById("multibagger-results").innerHTML = `<p style="color:#f43f5e;">Error: ${err.message}. Make sure backend is running.</p>`;
      document.getElementById("mb-scan-status").textContent = "❌ Scan failed";
    }
    
    btn.disabled = false;
    btn.querySelector(".btn-text").classList.remove("hidden");
    btn.querySelector(".spinner").classList.add("hidden");
  });
}

// ==========================================
// 7. MY PORTFOLIO & WATCHLIST (Broker-style tables)
// ==========================================
const PF_KEY = "rsts_portfolio_v1";
const PF_PROFILE_KEY = "rsts_profile_v1";

function loadPortfolio() { try { return JSON.parse(localStorage.getItem(PF_KEY) || "[]"); } catch { return []; } }
function savePortfolio(pf) { localStorage.setItem(PF_KEY, JSON.stringify(pf)); }
function loadProfile() { try { return JSON.parse(localStorage.getItem(PF_PROFILE_KEY) || "{}"); } catch { return {}; } }
function saveProfile(p) { localStorage.setItem(PF_PROFILE_KEY, JSON.stringify(p)); }

function fmtInr(n) {
  const num = Number(n) || 0;
  return "₹" + num.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

function initPortfolio() {
  const profile = loadProfile();
  if (profile.name) {
    document.getElementById("pf-name").value = profile.name;
    document.getElementById("pf-risk").value = profile.risk || "Moderate";
    document.getElementById("pf-capital").value = profile.capital || "";
  }
  renderProfileDisplay();
  renderPortfolioTables();

  // Toggle profile edit panel
  document.getElementById("pf-edit-profile-btn").addEventListener("click", () => {
    document.getElementById("pf-profile-edit-panel").classList.toggle("hidden");
  });

  document.getElementById("pf-save-profile").addEventListener("click", () => {
    const p = { name: document.getElementById("pf-name").value.trim(), risk: document.getElementById("pf-risk").value, capital: document.getElementById("pf-capital").value.trim() };
    saveProfile(p);
    renderProfileDisplay();
    showPfFeedback("✅ Profile saved!", "#10b981");
    document.getElementById("pf-profile-edit-panel").classList.add("hidden");
  });

  document.getElementById("pf-add-stock").addEventListener("click", async () => {
    const ticker = document.getElementById("pf-add-ticker").value.trim().toUpperCase();
    const qty = parseInt(document.getElementById("pf-add-qty").value) || 0;
    const buyPrice = parseFloat(document.getElementById("pf-add-buy-price").value) || 0;
    if (!ticker) { showPfFeedback("⚠️ Enter a ticker!", "#f43f5e"); return; }

    const pf = loadPortfolio();
    if (pf.find(s => s.ticker === ticker)) { showPfFeedback("⚠️ Already in portfolio!", "#f59e0b"); return; }

    pf.push({ ticker, qty, buyPrice, addedAt: new Date().toISOString(), currentPrice: null, name: "" });
    savePortfolio(pf);
    document.getElementById("pf-add-ticker").value = "";
    document.getElementById("pf-add-qty").value = "0";
    document.getElementById("pf-add-buy-price").value = "0";
    showPfFeedback("✅ Stock added!", "#10b981");
    renderPortfolioTables();

    // Auto-fetch live price for the newly added stock
    if (!STOCK_DATA[ticker]) {
      await fetchLiveStockData(ticker);
      const s = STOCK_DATA[ticker];
      if (s) {
        const updated = loadPortfolio();
        const item = updated.find(x => x.ticker === ticker);
        if (item) {
          item.currentPrice = s.financials.priceRaw ?? item.currentPrice;
          item.name = s.name;
          if (item.buyPrice === 0 && item.currentPrice) item.buyPrice = item.currentPrice;
          savePortfolio(updated);
          renderPortfolioTables();
        }
      }
    }
  });

  document.getElementById("pf-refresh-btn").addEventListener("click", refreshPortfolioPrices);
  document.getElementById("pf-clear-btn").addEventListener("click", () => {
    if (confirm("Clear entire portfolio & watchlist?")) { savePortfolio([]); renderPortfolioTables(); }
  });
}

function showPfFeedback(msg, color) {
  const fb = document.getElementById("pf-feedback");
  fb.textContent = msg; fb.style.color = color; fb.classList.remove("hidden");
  setTimeout(() => fb.classList.add("hidden"), 2500);
}

function renderProfileDisplay() {
  const p = loadProfile();
  const el = document.getElementById("pf-profile-display");
  el.textContent = p.name ? `👤 ${p.name} | Risk: ${p.risk} | Capital: ₹${p.capital || "N/A"}` : "No profile set";
}

async function refreshPortfolioPrices() {
  const pf = loadPortfolio();
  const btn = document.getElementById("pf-refresh-btn");
  if (btn) { btn.disabled = true; btn.textContent = "⏳ Refreshing..."; }
  for (let item of pf) {
    try {
      if (!STOCK_DATA[item.ticker]) await fetchLiveStockData(item.ticker);
      const s = STOCK_DATA[item.ticker];
      if (s) {
        item.currentPrice = (s.financials.priceRaw ?? item.currentPrice);
        item.name = s.name;
        item.dayChangePct = s.financials.changePct ?? item.dayChangePct;
        item.high52 = s.financials["52weekHigh"] ?? item.high52;
        item.low52 = s.financials["52weekLow"] ?? item.low52;
      }
    } catch (e) { console.warn(`Portfolio refresh failed for ${item.ticker}`); }
  }
  savePortfolio(pf);
  renderPortfolioTables();
  if (btn) { btn.disabled = false; btn.textContent = "🔄 Refresh Prices"; }
}

function renderPortfolioTables() {
  const pf = loadPortfolio();
  const holdings = pf.filter(s => (s.qty || 0) > 0);
  const watchlist = pf.filter(s => !(s.qty > 0));

  // ── Summary cards ──
  let totalInvested = 0, totalCurrent = 0;
  holdings.forEach(s => {
    totalInvested += s.qty * s.buyPrice;
    totalCurrent += s.qty * (s.currentPrice || s.buyPrice);
  });
  const totalPnl = totalCurrent - totalInvested;
  const totalPnlPct = totalInvested > 0 ? (totalPnl / totalInvested) * 100 : 0;
  const pnlColor = totalPnl >= 0 ? "#10b981" : "#f43f5e";

  document.getElementById("pf-stat-invested").textContent = fmtInr(totalInvested);
  document.getElementById("pf-stat-current").textContent = fmtInr(totalCurrent);
  const pnlEl = document.getElementById("pf-stat-pnl");
  pnlEl.textContent = `${totalPnl >= 0 ? "+" : ""}${fmtInr(totalPnl)}`;
  pnlEl.style.color = pnlColor;
  const pnlPctEl = document.getElementById("pf-stat-pnl-pct");
  pnlPctEl.textContent = `${totalPnl >= 0 ? "+" : ""}${totalPnlPct.toFixed(2)}%`;
  pnlPctEl.style.color = pnlColor;
  document.getElementById("pf-stat-count").textContent = String(holdings.length);

  // ── Holdings table ──
  const holdingsBody = document.getElementById("pf-holdings-body");
  if (holdings.length === 0) {
    holdingsBody.innerHTML = `<tr class="pf-empty-row"><td colspan="10">No holdings yet. Add a stock with quantity &gt; 0 above.</td></tr>`;
  } else {
    holdingsBody.innerHTML = holdings.map(s => {
      const ltp = s.currentPrice || s.buyPrice;
      const invested = s.qty * s.buyPrice;
      const current = s.qty * ltp;
      const pnl = current - invested;
      const pnlPct = invested > 0 ? (pnl / invested) * 100 : 0;
      const dayChg = s.dayChangePct != null ? Number(s.dayChangePct) : null;
      const rowPnlColor = pnl >= 0 ? "#10b981" : "#f43f5e";
      const dayColor = dayChg == null ? "#64748b" : (dayChg >= 0 ? "#10b981" : "#f43f5e");
      return `<tr>
        <td class="pf-instrument">
          <strong>${s.ticker.replace(".NS","")}</strong>
          ${s.name ? `<span class="pf-instrument-name">${s.name}</span>` : ""}
        </td>
        <td class="num">${s.qty}</td>
        <td class="num">₹${Number(s.buyPrice).toFixed(2)}</td>
        <td class="num">₹${Number(ltp).toFixed(2)}</td>
        <td class="num">${fmtInr(invested)}</td>
        <td class="num">${fmtInr(current)}</td>
        <td class="num" style="color:${dayColor};">${dayChg == null ? "—" : (dayChg >= 0 ? "+" : "") + dayChg.toFixed(2) + "%"}</td>
        <td class="num" style="color:${rowPnlColor};font-weight:700;">${pnl >= 0 ? "+" : ""}${fmtInr(pnl)}</td>
        <td class="num" style="color:${rowPnlColor};">${pnl >= 0 ? "+" : ""}${pnlPct.toFixed(2)}%</td>
        <td class="action"><button class="pf-row-delete" data-pf-ticker="${s.ticker}" title="Remove">✕</button></td>
      </tr>`;
    }).join("");
  }

  // ── Watchlist table ──
  const watchlistBody = document.getElementById("pf-watchlist-body");
  if (watchlist.length === 0) {
    watchlistBody.innerHTML = `<tr class="pf-empty-row"><td colspan="5">Your watchlist is empty. Add a ticker with quantity 0 above.</td></tr>`;
  } else {
    watchlistBody.innerHTML = watchlist.map(s => {
      const ltp = s.currentPrice;
      const dayChg = s.dayChangePct != null ? Number(s.dayChangePct) : null;
      const dayColor = dayChg == null ? "#64748b" : (dayChg >= 0 ? "#10b981" : "#f43f5e");
      const highLow = (s.high52 || s.low52) ? `${s.high52 || "—"} / ${s.low52 || "—"}` : "—";
      return `<tr>
        <td class="pf-instrument">
          <strong>${s.ticker.replace(".NS","")}</strong>
          ${s.name ? `<span class="pf-instrument-name">${s.name}</span>` : ""}
        </td>
        <td class="num">${ltp ? "₹" + Number(ltp).toFixed(2) : "Click Refresh"}</td>
        <td class="num" style="color:${dayColor};">${dayChg == null ? "—" : (dayChg >= 0 ? "+" : "") + dayChg.toFixed(2) + "%"}</td>
        <td class="num">${highLow}</td>
        <td class="action"><button class="pf-row-delete" data-pf-ticker="${s.ticker}" title="Remove">✕</button></td>
      </tr>`;
    }).join("");
  }

  // Delete handlers (both tables)
  document.querySelectorAll(".pf-row-delete").forEach(btn => {
    btn.addEventListener("click", () => {
      const ticker = btn.dataset.pfTicker;
      savePortfolio(loadPortfolio().filter(s => s.ticker !== ticker));
      renderPortfolioTables();
    });
  });
}

// ==========================================
// 8. AUTHENTICATION (Login / Register / Session)
// ==========================================
function initAuth() {
  const overlay = document.getElementById("auth-modal-overlay");
  const openBtn = document.getElementById("btn-open-login");
  const closeBtn = document.getElementById("auth-modal-close");
  const logoutBtn = document.getElementById("btn-logout");
  const authTabs = document.querySelectorAll(".auth-tab");
  const authPanels = document.querySelectorAll(".auth-panel");

  if (!overlay || !openBtn) return;

  function openModal() {
    overlay.classList.remove("hidden");
    clearAuthErrors();
  }
  function closeModal() {
    overlay.classList.add("hidden");
    clearAuthErrors();
  }
  function clearAuthErrors() {
    document.getElementById("login-error").classList.add("hidden");
    document.getElementById("register-error").classList.add("hidden");
  }
  function showAuthError(elId, msg) {
    const el = document.getElementById(elId);
    el.textContent = msg;
    el.classList.remove("hidden");
  }

  openBtn.addEventListener("click", openModal);
  closeBtn.addEventListener("click", closeModal);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) closeModal(); });

  authTabs.forEach(tab => {
    tab.addEventListener("click", () => {
      authTabs.forEach(t => t.classList.remove("active"));
      authPanels.forEach(p => p.classList.remove("active"));
      tab.classList.add("active");
      const id = tab.getAttribute("data-auth-tab");
      document.getElementById(`auth-panel-${id}`).classList.add("active");
      clearAuthErrors();
    });
  });

  function setLoggedInUI(name) {
    document.getElementById("auth-guest").classList.add("hidden");
    document.getElementById("auth-user").classList.remove("hidden");
    document.getElementById("auth-user-name").textContent = `👋 ${name}`;
  }
  function setLoggedOutUI() {
    document.getElementById("auth-guest").classList.remove("hidden");
    document.getElementById("auth-user").classList.add("hidden");
  }

  // Check existing session on page load
  (async () => {
    try {
      const r = await fetch(`${API_BASE}/api/auth/session`, { credentials: "include" });
      const data = await r.json();
      if (data.loggedIn) setLoggedInUI(data.name); else setLoggedOutUI();
    } catch (e) {
      console.warn("[Auth] Could not check session (backend offline?)", e.message);
      setLoggedOutUI();
    }
  })();

  // LOGIN submit
  const loginBtn = document.getElementById("btn-login-submit");
  async function doLogin() {
    const username = document.getElementById("login-username").value.trim();
    const password = document.getElementById("login-password").value;
    clearAuthErrors();
    if (!username || !password) { showAuthError("login-error", "Please enter both username and password."); return; }

    loginBtn.disabled = true;
    loginBtn.querySelector(".btn-text").classList.add("hidden");
    loginBtn.querySelector(".spinner").classList.remove("hidden");

    try {
      const r = await fetch(`${API_BASE}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ username, password })
      });
      const data = await r.json();
      if (!r.ok) { showAuthError("login-error", data.error || "Login failed."); }
      else {
        setLoggedInUI(data.name);
        closeModal();
        document.getElementById("login-username").value = "";
        document.getElementById("login-password").value = "";
      }
    } catch (e) {
      showAuthError("login-error", "Could not reach the backend server. Make sure it's running.");
    }

    loginBtn.disabled = false;
    loginBtn.querySelector(".btn-text").classList.remove("hidden");
    loginBtn.querySelector(".spinner").classList.add("hidden");
  }
  loginBtn.addEventListener("click", doLogin);
  document.getElementById("login-password").addEventListener("keypress", e => { if (e.key === "Enter") doLogin(); });

  // REGISTER submit
  const registerBtn = document.getElementById("btn-register-submit");
  async function doRegister() {
    const name = document.getElementById("register-name").value.trim();
    const username = document.getElementById("register-username").value.trim();
    const password = document.getElementById("register-password").value;
    clearAuthErrors();
    if (!username || !password) { showAuthError("register-error", "Username and password are required."); return; }
    if (password.length < 4) { showAuthError("register-error", "Password must be at least 4 characters."); return; }

    registerBtn.disabled = true;
    registerBtn.querySelector(".btn-text").classList.add("hidden");
    registerBtn.querySelector(".spinner").classList.remove("hidden");

    try {
      const r = await fetch(`${API_BASE}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name, username, password })
      });
      const data = await r.json();
      if (!r.ok) { showAuthError("register-error", data.error || "Registration failed."); }
      else {
        setLoggedInUI(data.name);
        closeModal();
        document.getElementById("register-name").value = "";
        document.getElementById("register-username").value = "";
        document.getElementById("register-password").value = "";
      }
    } catch (e) {
      showAuthError("register-error", "Could not reach the backend server. Make sure it's running.");
    }

    registerBtn.disabled = false;
    registerBtn.querySelector(".btn-text").classList.remove("hidden");
    registerBtn.querySelector(".spinner").classList.add("hidden");
  }
  registerBtn.addEventListener("click", doRegister);
  document.getElementById("register-password").addEventListener("keypress", e => { if (e.key === "Enter") doRegister(); });

  // LOGOUT
  if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
      try {
        await fetch(`${API_BASE}/api/auth/logout`, { method: "POST", credentials: "include" });
      } catch (e) { /* ignore */ }
      setLoggedOutUI();
    });
  }
}


