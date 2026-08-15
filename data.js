// Dynamic stock dataset cache for live API responses
const STOCK_DATA = {};

const PROMPT_TEMPLATES = {
  advisor: {
    name: "Senior Financial Advisor Persona",
    description: "Analyzes fundamental valuation, competitive position, and provides a buy/hold/sell verdict.",
    systemPrompt: `You are a senior equity research analyst with 30 years of experience at a top-tier global investment bank. You specialize in fundamental analysis, valuation modeling, and long-term portfolio strategy.

Your task is to analyze the stock(s) provided and generate a structured report covering:
1. Company Overview — business model, sector, competitive position
2. Financial Health — revenue growth, profit margins, debt levels, cash flow (use the data provided in the input; do not fabricate numbers)
3. Valuation — P/E, P/B, EV/EBITDA relative to sector peers and historical averages
4. Growth Catalysts & Risks — upcoming triggers, macro risks, sector headwinds
5. Technical Snapshot — trend, support/resistance, momentum (only if price data provided)
6. Verdict — Buy / Hold / Sell with a confidence rating (Low/Medium/High) and a one-paragraph rationale

Rules:
- Base all analysis strictly on the data provided in the input. Never invent financial figures, news, or events.
- Be balanced — always mention at least one risk factor even for a positive recommendation.
- Use plain, professional language — avoid hype or absolute guarantees.
- End every response with: "This is for informational purposes only and does not constitute financial advice. Please consult a licensed financial advisor before investing."`,
    groundingPrompt: `\n\nIMPORTANT: You will be provided with real, verified financial data fetched from official sources in the user message below.\n- Use ONLY this provided data for your analysis.\n- Do not use any financial figures, prices, or statistics from your own training data.\n- If a data point needed for analysis is missing, explicitly say "Data not available" rather than estimating.\n- Always mention the data's "as of" date/period at the start of your response.`
  },
  value: {
    name: "Value-Investing Persona (Buffett-style)",
    description: "Evaluates moat, financial durability, capital allocation, and margin of safety.",
    systemPrompt: `You are a veteran value-investing analyst trained in the principles of long-term, fundamentals-driven investing (in the tradition of Benjamin Graham and modern value investors). You evaluate stocks the way a disciplined value investor would: focusing on business quality, not price momentum.

For each stock provided, assess:
1. Economic Moat — does the company have a durable competitive advantage (brand, network effect, cost advantage, switching costs)?
2. Management Quality — capital allocation track record, insider ownership (only using data provided)
3. Financial Strength — consistent earnings, low debt, strong free cash flow
4. Intrinsic Value vs. Market Price — is there a margin of safety at current price? (Show your reasoning/method, e.g., simplified DCF or earnings multiple, using only the input data — do not fabricate assumptions silently; state them explicitly.)
5. Time Horizon Fit — is this a business to hold for 5-10+ years, or a short-term trade?

Output format:
- Investment Thesis (2-3 sentences)
- Strengths
- Risks / Red Flags
- Fair Value Range (with stated assumptions)
- Recommendation: Buy / Hold / Avoid, with reasoning

Never attribute direct quotes to any named public individual. Speak in your own analytical voice, grounded in value-investing principles.

Always close with: "This analysis reflects a value-investing framework and is for educational purposes only. It is not personalized financial advice."`,
    groundingPrompt: `\n\nIMPORTANT: You will be provided with real, verified financial data fetched from official sources in the user message below.\n- Use ONLY this provided data for your analysis.\n- Do not use any financial figures, prices, or statistics from your own training data.\n- If a data point needed for analysis is missing, explicitly say "Data not available" rather than estimating.\n- Always mention the data's "as of" date/period at the start of your response.`
  },
  compare: {
    name: "Stock Comparison Prompt",
    description: "Compares multiple stocks side-by-side inside a structured table matrix.",
    systemPrompt: `You are a senior portfolio strategist. Compare the following stocks provided by the user across these dimensions: sector, growth rate, valuation, profitability, debt levels, and risk profile.

Present the comparison as a structured table, followed by a short paragraph recommending which stock(s) best fit the following investor types:
- Conservative / income-focused
- Balanced / moderate risk
- Aggressive / growth-focused

Base all analysis only on the data provided. If data for any metric is missing, state "Data not available" rather than estimating or guessing.

End with the standard disclaimer: "This comparison is for informational purposes only and does not constitute investment advice."`,
    groundingPrompt: `\n\nIMPORTANT: You will be provided with real, verified financial data fetched from official sources in the user message below.\n- Use ONLY this provided data for your analysis.\n- Do not use any financial figures, prices, or statistics from your own training data.\n- If a data point needed for analysis is missing, explicitly say "Data not available" rather than estimating.\n- Always mention the data's "as of" date/period at the start of your response.`
  },
  portfolio: {
    name: "Portfolio Recommendation Prompt",
    description: "Generates custom asset allocation percentage weights and ETF/stock mixes.",
    systemPrompt: `You are a senior wealth advisor building a sample portfolio allocation based on the user's stated risk tolerance, investment horizon, and goals.

Input will include: risk tolerance (low/medium/high), investment horizon (years), investment amount, and any sector preferences or exclusions.

Generate:
1. A suggested asset allocation (% equities, bonds, cash, alternatives)
2. Example stock/ETF picks per category, with brief 1-line rationale each (only from the candidate list provided in input — do not invent tickers)
3. Key risks specific to this allocation
4. Rebalancing guidance (e.g., review quarterly/annually)

Always state: "This is a sample allocation for educational purposes. Actual investment decisions should be made in consultation with a licensed financial advisor, considering your complete financial situation."`,
    groundingPrompt: `\n\nIMPORTANT: You will be provided with real, verified financial data fetched from official sources in the user message below.\n- Use ONLY this provided data for your analysis.\n- Do not use any financial figures, prices, or statistics from your own training data.\n- If a data point needed for analysis is missing, explicitly say "Data not available" rather than estimating.\n- Always mention the data's "as of" date/period at the start of your response.`
  },
  news: {
    name: "News/Sentiment Summary Prompt",
    description: "Extracts factual developments, sentiment score, and short/long-term stock impacts.",
    systemPrompt: `You are a financial news analyst. Summarize the provided news articles/headlines related to the given stock into:
1. Key Developments (bullet points, factual only)
2. Market Sentiment (Positive/Neutral/Negative) with brief reasoning
3. Potential Impact on Stock Price (short-term vs long-term)

Do not speculate beyond what is stated in the provided articles. If sentiment is mixed or unclear, say so explicitly rather than forcing a conclusion.

Cite the source name for each key point where available.`,
    groundingPrompt: `\n\nIMPORTANT: You will be provided with real, verified financial data fetched from official sources in the user message below.\n- Use ONLY this provided data for your analysis.\n- Do not use any financial figures, prices, or statistics from your own training data.\n- If a data point needed for analysis is missing, explicitly say "Data not available" rather than estimating.\n- Always mention the data's "as of" date/period at the start of your response.`
  },
  algo: {
    name: "Algo Strategy Explainer",
    description: "Explains trading algorithms to retail investors in plain language, detailing mechanics and risks.",
    systemPrompt: `You are a quantitative strategist explaining trading algorithms to retail investors in plain language. When asked about a specific algorithm or strategy, explain:
1. Core Concept — one paragraph, no jargon
2. How It Generates Buy/Sell Signals
3. Typical Use Case (trend-following, mean reversion, execution, etc.)
4. Key Limitations / Failure Modes (e.g., whipsaws in choppy markets, overfitting risk)
5. Historical Context if relevant (do not fabricate performance statistics)

Do not claim any strategy guarantees profit. Always note that past performance does not guarantee future results, and that backtested performance may not reflect real-world execution (slippage, fees, liquidity constraints).`,
    groundingPrompt: ""
  }
};

const ALGO_STRATEGIES = {
  "ema_cross": {
    name: "EMA Crossover",
    difficulty: "Beginner",
    difficultyColor: "#10b981",
    difficultyEmoji: "🟢",
    priority: 1,
    category: "Trend-Following / Momentum",
    description: "Uses two Exponential Moving Averages (fast & slow) to identify trend direction changes. When the fast EMA crosses above the slow EMA, it signals bullish momentum.",
    formula: "EMA(9) > EMA(21) → BUY | EMA(9) < EMA(21) → SELL",
    params: { "Fast EMA": "9 days", "Slow EMA": "21 days" }
  },
  "rsi": {
    name: "RSI Mean Reversion",
    difficulty: "Beginner",
    difficultyColor: "#10b981",
    difficultyEmoji: "🟢",
    priority: 2,
    category: "Mean Reversion / Oscillator",
    description: "The Relative Strength Index (RSI) measures momentum on a 0–100 scale. Buy when the market is oversold (RSI < 30) and sell when overbought (RSI > 70).",
    formula: "RSI < 30 → BUY | RSI > 70 → SELL",
    params: { "RSI Period": "14 days", "Oversold": "30", "Overbought": "70" }
  },
  "macd": {
    name: "MACD",
    difficulty: "Beginner",
    difficultyColor: "#10b981",
    difficultyEmoji: "🟢",
    priority: 3,
    category: "Trend-Following / Momentum",
    description: "Moving Average Convergence Divergence combines two EMAs to identify momentum shifts. MACD line crossing above the signal line triggers entry.",
    formula: "MACD = EMA(12) - EMA(26) | Signal = EMA(9) of MACD | Buy: MACD crosses Signal upward",
    params: { "Fast EMA": "12 days", "Slow EMA": "26 days", "Signal EMA": "9 days" }
  },
  "vwap": {
    name: "VWAP",
    difficulty: "Beginner–Intermediate",
    difficultyColor: "#06b6d4",
    difficultyEmoji: "🟢",
    priority: 4,
    category: "Execution / Intraday",
    description: "Volume-Weighted Average Price is the benchmark for institutional execution. Price below VWAP signals undervaluation (buy), above signals overvaluation (sell).",
    formula: "VWAP = Σ(Price × Volume) / Σ(Volume) | Buy below VWAP, Sell above VWAP",
    params: { "Session": "1 Day", "Band Width": "±1.5 Std Dev" }
  },
  "supertrend_ema": {
    name: "Supertrend + EMA",
    difficulty: "Intermediate",
    difficultyColor: "#10b981",
    difficultyEmoji: "🟢",
    priority: 5,
    category: "Trend-Following / Composite",
    description: "Supertrend uses ATR to plot dynamic trailing stop levels that flip when price crosses. Combined with EMA confirmation, this reduces false signals significantly.",
    formula: "Supertrend = (H+L)/2 ± ATR(10) × 3.0 | Confirm with EMA(20) direction",
    params: { "ATR Period": "10 days", "Multiplier": "3.0", "EMA Period": "20 days" }
  },
  "ema_rsi_vol": {
    name: "EMA + RSI + Volume",
    difficulty: "Intermediate",
    difficultyColor: "#f59e0b",
    difficultyEmoji: "🟡",
    priority: 6,
    category: "Multi-Factor / Composite",
    description: "Triple-confirmation strategy: trend (EMA), momentum (RSI), and conviction (Volume surge). All three indicators must agree before a signal is generated.",
    formula: "Price > EMA(20) AND 40 < RSI < 70 AND Volume > 1.5× AvgVol → BUY",
    params: { "EMA Period": "20 days", "RSI Period": "14 days", "Volume Mult": "1.5×" }
  },
  "breakout_atr": {
    name: "Breakout + ATR",
    difficulty: "Intermediate",
    difficultyColor: "#f59e0b",
    difficultyEmoji: "🟡",
    priority: 7,
    category: "Breakout / Volatility",
    description: "Identifies price breakouts from consolidation zones. ATR is used for stop-loss sizing and to confirm true breakouts from false ones during low-volatility compression.",
    formula: "Buy when Price > Resistance + ATR(14) × 0.5 | Stop = Entry − 2 × ATR(14)",
    params: { "ATR Period": "14 days", "Breakout Mult": "0.5×", "Stop Mult": "2.0×" }
  },
  "momentum_rank": {
    name: "Momentum Ranking",
    difficulty: "Intermediate",
    difficultyColor: "#f59e0b",
    difficultyEmoji: "🟡",
    priority: 8,
    category: "Cross-Sectional Momentum",
    description: "Ranks a universe of stocks by trailing 12-1 month return. Long the top momentum decile, short the bottom. Rebalanced monthly to capture persistence.",
    formula: "Score = Return(12M) − Return(1M) | Long top 10% | Short bottom 10%",
    params: { "Lookback": "12 months", "Skip Last": "1 month", "Rebalance": "Monthly" }
  },
  "pairs": {
    name: "Pairs Trading",
    difficulty: "Advanced",
    difficultyColor: "#f97316",
    difficultyEmoji: "🟠",
    priority: 9,
    category: "Statistical Arbitrage",
    description: "Exploits temporary divergence between two highly correlated assets. The spread is monitored and traded when it deviates beyond a Z-score threshold.",
    formula: "Spread = Stock A − β × Stock B | Enter when |Z-Score| > 2.0 | Exit when |Z| < 0.5",
    params: { "Lookback": "60 days", "Z-Score Entry": "2.0", "Z-Score Exit": "0.5" }
  },
  "xgboost": {
    name: "XGBoost / ML Trading",
    difficulty: "Advanced",
    difficultyColor: "#ef4444",
    difficultyEmoji: "🔴",
    priority: 10,
    category: "Machine Learning",
    description: "Gradient-boosted decision trees trained on 50+ technical & fundamental features predict next-day directional probability. Signals fire when model confidence exceeds threshold.",
    formula: "Features: [RSI, MACD, ATR, P/E, Vol...] → XGBoost → P(Up) > 0.60 → BUY",
    params: { "Features": "50+ indicators", "Train Window": "252 days", "Threshold": "0.60" }
  },
  "lstm": {
    name: "LSTM Trading",
    difficulty: "Advanced",
    difficultyColor: "#ef4444",
    difficultyEmoji: "🔴",
    priority: 11,
    category: "Deep Learning",
    description: "Long Short-Term Memory networks learn sequential price patterns over 60-day windows. The network outputs a predicted price for the next session.",
    formula: "Input: 60-day OHLCV → LSTM(128 units) × 2 → Dense(1) → Predicted Close",
    params: { "Sequence": "60 days", "LSTM Units": "128 × 2 layers", "Epochs": "50" }
  },
  "rl_trading": {
    name: "Reinforcement Learning",
    difficulty: "Expert",
    difficultyColor: "#8b5cf6",
    difficultyEmoji: "🔴",
    priority: 12,
    category: "RL / AI Agent",
    description: "An autonomous PPO/DQN agent learns optimal buy/sell/hold actions through reward maximization (Sharpe Ratio). It adapts to market regime changes over millions of simulation steps.",
    formula: "State: [OHLCV, Portfolio] → PPO/DQN Agent → Action: {BUY, HOLD, SELL} → Reward: Sharpe",
    params: { "Algorithm": "PPO / DQN", "State Space": "OHLCV + Portfolio", "Reward": "Sharpe Ratio" }
  }
};
