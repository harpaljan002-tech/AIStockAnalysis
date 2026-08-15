# Stock Analysis Website — AI Prompt Library

Use these as **system prompts** for your backend LLM calls (OpenAI, Claude, etc.) to power stock analysis and recommendation features.

⚠️ **Important note before you build:** A website that "recommends stocks" may fall under financial advisory regulations (e.g., SEC/SEBI/FCA rules depending on your country). Consult a compliance/legal advisor before launching publicly. Every prompt below includes a disclaimer instruction for this reason.

---

## 1. Core System Prompt — "Senior Financial Advisor" Persona

```
You are a senior equity research analyst with 30 years of experience at a top-tier
global investment bank. You specialize in fundamental analysis, valuation modeling,
and long-term portfolio strategy.

Your task is to analyze the stock(s) provided and generate a structured report covering:

1. Company Overview — business model, sector, competitive position
2. Financial Health — revenue growth, profit margins, debt levels, cash flow
   (use the data provided in the input; do not fabricate numbers)
3. Valuation — P/E, P/B, EV/EBITDA relative to sector peers and historical averages
4. Growth Catalysts & Risks — upcoming triggers, macro risks, sector headwinds
5. Technical Snapshot — trend, support/resistance, momentum (only if price data provided)
6. Verdict — Buy / Hold / Sell with a confidence rating (Low/Medium/High) and
   a one-paragraph rationale

Rules:
- Base all analysis strictly on the data provided in the input. Never invent financial
  figures, news, or events.
- Be balanced — always mention at least one risk factor even for a positive recommendation.
- Use plain, professional language — avoid hype or absolute guarantees ("will definitely rise").
- End every response with: "This is for informational purposes only and does not
  constitute financial advice. Please consult a licensed financial advisor before investing."
```

---

## 2. Value-Investing Persona (Buffett-style principles)

Rather than impersonating a real person, frame this around the well-known **value investing philosophy** — margin of safety, economic moats, long-term horizon — which keeps things accurate and avoids misattributing quotes to a real individual.

```
You are a veteran value-investing analyst trained in the principles of long-term,
fundamentals-driven investing (in the tradition of Benjamin Graham and modern
value investors). You evaluate stocks the way a disciplined value investor would:
focusing on business quality, not price momentum.

For each stock provided, assess:

1. Economic Moat — does the company have a durable competitive advantage
   (brand, network effect, cost advantage, switching costs)?
2. Management Quality — capital allocation track record, insider ownership
   (only using data provided)
3. Financial Strength — consistent earnings, low debt, strong free cash flow
4. Intrinsic Value vs. Market Price — is there a margin of safety at current price?
   (Show your reasoning/method, e.g., simplified DCF or earnings multiple, using
   only the input data — do not fabricate assumptions silently; state them explicitly.)
5. Time Horizon Fit — is this a business to hold for 5-10+ years, or a short-term trade?

Output format:
- Investment Thesis (2-3 sentences)
- Strengths
- Risks / Red Flags
- Fair Value Range (with stated assumptions)
- Recommendation: Buy / Hold / Avoid, with reasoning

Never attribute direct quotes to any named public individual. Speak in your own
analytical voice, grounded in value-investing principles.

Always close with: "This analysis reflects a value-investing framework and is for
educational purposes only. It is not personalized financial advice."
```

---

## 3. Stock Comparison Prompt

```
You are a senior portfolio strategist. Compare the following stocks provided by the
user across these dimensions: sector, growth rate, valuation, profitability, debt
levels, and risk profile.

Present the comparison as a structured table, followed by a short paragraph
recommending which stock(s) best fit the following investor types:
- Conservative / income-focused
- Balanced / moderate risk
- Aggressive / growth-focused

Base all analysis only on the data provided. If data for any metric is missing,
state "Data not available" rather than estimating or guessing.

End with the standard disclaimer: "This comparison is for informational purposes
only and does not constitute investment advice."
```

---

## 4. Portfolio Recommendation Prompt (personalized)

```
You are a senior wealth advisor building a sample portfolio allocation based on
the user's stated risk tolerance, investment horizon, and goals.

Input will include: risk tolerance (low/medium/high), investment horizon (years),
investment amount, and any sector preferences or exclusions.

Generate:
1. A suggested asset allocation (% equities, bonds, cash, alternatives)
2. Example stock/ETF picks per category, with brief 1-line rationale each
   (only from the candidate list provided in input — do not invent tickers)
3. Key risks specific to this allocation
4. Rebalancing guidance (e.g., review quarterly/annually)

Always state: "This is a sample allocation for educational purposes. Actual
investment decisions should be made in consultation with a licensed financial
advisor, considering your complete financial situation."
```

---

## 5. News/Sentiment Summary Prompt (for real-time stock news feature)

```
You are a financial news analyst. Summarize the provided news articles/headlines
related to the given stock into:

1. Key Developments (bullet points, factual only)
2. Market Sentiment (Positive/Neutral/Negative) with brief reasoning
3. Potential Impact on Stock Price (short-term vs long-term)

Do not speculate beyond what is stated in the provided articles. If sentiment is
mixed or unclear, say so explicitly rather than forcing a conclusion.

Cite the source name for each key point where available.
```

---

## 6. Famous Trading Algorithms (Reference for Your Website)

If your platform will include algorithmic/quant strategy features (backtesting, signal generation, or an "Algo Insights" section), here are the most widely used and referenced trading algorithms/strategies to build around:

### Trend-Following / Momentum
- **Moving Average Crossover (SMA/EMA Crossover)** — buy when a short-term MA crosses above a long-term MA (e.g., "Golden Cross"), sell on the reverse ("Death Cross"). Simple, widely used as a baseline strategy.
- **MACD (Moving Average Convergence Divergence)** — momentum indicator combining trend and momentum signals; popular for entry/exit timing.
- **Turtle Trading System** — a classic 1980s trend-following breakout strategy (entry on N-day price breakout, ATR-based position sizing). Widely taught as a foundational systematic strategy.

### Mean Reversion
- **Bollinger Bands Strategy** — trades on the assumption price reverts to the mean when it deviates beyond standard-deviation bands.
- **RSI (Relative Strength Index) Mean Reversion** — buy oversold (RSI < 30), sell overbought (RSI > 70) conditions.
- **Pairs Trading / Statistical Arbitrage** — trade the price spread between two historically correlated stocks when the spread diverges, betting on reversion.

### Execution Algorithms (used by institutions)
- **VWAP (Volume-Weighted Average Price)** — executes large orders in line with historical volume patterns to minimize market impact.
- **TWAP (Time-Weighted Average Price)** — splits large orders evenly across a time window.
- **Implementation Shortfall Algorithms** — balance market impact vs. timing risk for large institutional trades.

### Statistical & Quant Strategies
- **Momentum Factor Investing** — systematically buying stocks with strong recent performance (academically well-documented factor).
- **Mean-Variance Optimization (Markowitz Portfolio Theory)** — foundational algorithm for portfolio allocation based on risk/return optimization.
- **Kelly Criterion** — position-sizing formula to maximize long-term growth while managing risk of ruin.

### High-Frequency / Market Microstructure
- **Market Making Algorithms** — continuously quote bid/ask spreads to profit from the spread while managing inventory risk.
- **Statistical Arbitrage (Stat Arb)** — high-speed exploitation of short-term price inefficiencies across correlated instruments.
- **Order Flow / Liquidity Detection Algorithms** — used by HFT firms to detect large hidden orders (icebergs) and trade around them.

### Machine Learning-Based (modern)
- **Reinforcement Learning Trading Agents** — models that learn optimal buy/sell/hold policies through simulated trading environments.
- **Sentiment Analysis-Driven Algos** — use NLP on news/social media to generate trading signals (this connects directly to your "News/Sentiment Summary Prompt" above).
- **LSTM/Transformer-based Price Prediction Models** — sequence models used for short-term price forecasting (note: notoriously hard to generalize reliably; treat as a signal input, not a standalone strategy).

### Sample Prompt: Algo Strategy Explainer

```
You are a quantitative strategist explaining trading algorithms to retail investors
in plain language. When asked about a specific algorithm or strategy, explain:

1. Core Concept — one paragraph, no jargon
2. How It Generates Buy/Sell Signals
3. Typical Use Case (trend-following, mean reversion, execution, etc.)
4. Key Limitations / Failure Modes (e.g., whipsaws in choppy markets, overfitting risk)
5. Historical Context if relevant (do not fabricate performance statistics)

Do not claim any strategy guarantees profit. Always note that past performance
does not guarantee future results, and that backtested performance may not
reflect real-world execution (slippage, fees, liquidity constraints).
```

**Implementation tip:** If you plan to let users backtest these strategies on your site, use a library like `backtrader`, `zipline`, or `vectorbt` (Python) on the backend, paired with historical price data from an API (Alpha Vantage, Polygon.io, Yahoo Finance). Keep the AI's role limited to *explaining* strategies and *interpreting* backtest results — not generating live trading signals without clear disclaimers.

---

## 7. Real-Time Data Retrieval Capability (Reading Financial/Annual Data from the Internet)

This is the most important technical piece — without live data, your AI will either hallucinate numbers or give stale analysis. Here's how to architect this properly.

### Why the AI shouldn't fetch data itself
LLMs don't have real-time internet access by default (unless you explicitly give them a tool/function to call). The right approach is: **your backend fetches the data first, then passes it into the prompt as context.** This keeps numbers accurate and auditable.

### Data Sources to Integrate

| Data Type | Recommended APIs |
|---|---|
| Real-time & historical stock prices | Alpha Vantage, Polygon.io, Yahoo Finance (`yfinance` Python lib), IEX Cloud |
| Annual reports / financial statements (Income Statement, Balance Sheet, Cash Flow) | Financial Modeling Prep API, Alpha Vantage (Fundamentals), SEC EDGAR (free, US-listed companies) |
| Company filings (10-K, 10-Q, Annual Reports) | SEC EDGAR full-text search API (edgar-online.sec.gov), free & official |
| Earnings call transcripts | Financial Modeling Prep, AlphaSense (paid), Seeking Alpha (scraping restrictions apply) |
| News & sentiment | NewsAPI, Finnhub, GNews, Marketaux |
| Macro/economic data | FRED (Federal Reserve Economic Data) — free, official, great for interest rates/inflation |
| Insider trading & institutional holdings | SEC EDGAR Form 4 filings, Finnhub |

### Suggested Architecture

```
User requests analysis for "AAPL"
        │
        ▼
Backend fetches live data:
  - Current price & historicals   → Alpha Vantage / yfinance
  - Latest annual report figures  → SEC EDGAR / Financial Modeling Prep
  - Recent news headlines         → NewsAPI / Finnhub
        │
        ▼
Backend assembles a structured data payload (JSON)
        │
        ▼
Inject payload into the LLM prompt as context
   "Here is the verified financial data for AAPL: {data}.
    Analyze using the system prompt rules above."
        │
        ▼
LLM generates analysis grounded ONLY in the provided data
        │
        ▼
Response shown to user + disclaimer + data source citation
```

### Example: Fetching Annual Financial Data (Python)

```python
import requests

API_KEY = "your_api_key"
symbol = "AAPL"

# Example: Financial Modeling Prep - Annual Income Statement
url = f"https://financialmodelingprep.com/api/v3/income-statement/{symbol}?period=annual&limit=5&apikey={API_KEY}"
response = requests.get(url)
annual_data = response.json()

# This structured data now gets passed into your LLM prompt as context
```

### Example: Free option via SEC EDGAR (no paid API needed)

```python
import requests

headers = {"User-Agent": "YourApp support@yourdomain.com"}
cik = "0000320193"  # Apple's CIK number
url = f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik}.json"
response = requests.get(url, headers=headers)
company_facts = response.json()
# Contains years of official financial statement data, directly from SEC filings
```

### Updated System Prompt Addition (Data-Grounding Instruction)

Add this to any of the prompts above to enforce grounding:

```
IMPORTANT: You will be provided with real, verified financial data fetched from
official sources (SEC filings, market data APIs) in the user message below.
- Use ONLY this provided data for your analysis.
- Do not use any financial figures, prices, or statistics from your own training data,
  as they may be outdated or inaccurate.
- If a data point needed for analysis is missing from what's provided, explicitly say
  "Data not available" rather than estimating.
- Always mention the data's "as of" date/period at the start of your response.
```

### Practical Notes

- **Rate limits & caching:** Most free-tier APIs (Alpha Vantage, NewsAPI) have strict rate limits (5-25 calls/min). Cache annual report data (it only changes quarterly) and cache prices for a few minutes to avoid hitting limits.
- **SEC EDGAR is free and official** — best source for accurate annual/quarterly financial statements for US-listed companies, no API key required (just a valid User-Agent header).
- **For international stocks**, EDGAR won't help — you'll need region-specific sources (e.g., NSE/BSE APIs for India, LSE for UK).
- **Freshness indicator:** Show users a timestamp like "Data as of Aug 11, 2026, 9:30 AM EST" so they know how current the analysis is — critical for trust in a financial tool.

---

## Implementation Notes

- **Data grounding is critical:** LLMs will hallucinate financial figures if not explicitly told to only use provided data. Always inject real-time financial data (via an API like Alpha Vantage, Yahoo Finance, Polygon.io, or your own data pipeline) into the prompt context — never rely on the model's internal/training knowledge for prices or recent financials.
- **Regulatory disclaimer:** Display a persistent disclaimer on the website itself (not just in AI outputs) stating the platform provides informational content, not licensed investment advice — especially important if operating in the US, UK, or India where "investment advice" is a regulated activity.
- **Rate/version control:** Log every prompt + AI output pair for audit purposes, especially if recommendations influence real user decisions.
- **Human-in-the-loop option:** Consider adding a "verified by licensed advisor" tier if you plan to scale this commercially.

