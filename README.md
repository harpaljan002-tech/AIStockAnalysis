# AI Stock Analysis & Portfolio Dashboard

A full-stack stock research and portfolio-tracking web app that combines **live market data**, **deterministic technical analysis**, and a **data-grounded LLM architecture** for educational stock research — not personalized financial advice.

## ✨ Features

- 🔍 **Stock Research** — Live fundamentals, valuation ratios, and company overview for any global or Indian ticker (via [yfinance](https://pypi.org/project/yfinance/)).
- 📊 **Screener.in Integration** — Scrapes key ratios, quarterly results, balance sheet, cash flow, shareholding pattern, and pros/cons for Indian stocks (NSE/BSE).
- 📈 **Technical Chart & Indicators** — EMA(9/21) crossover, RSI(14), and 50-day SMA based **BUY / HOLD / SELL** recommendation — computed deterministically in Python (not by an LLM).
- 📰 **News & Sentiment** — Real news headlines fetched live per ticker with a 15-minute cache.
- 🆚 **Compare Stocks** — Side-by-side comparison of multiple tickers.
- 💡 **Asset Ideas** — Diversification suggestions based on risk profile and investment horizon.
- 🚀 **Multibagger Screener** — Scans a curated list of Indian stocks and scores them for multibagger potential using revenue growth, ROE, profit margins, debt levels, and valuation.
- 💼 **Portfolio & Watchlist** — Broker-style holdings/watchlist tracker with live P&L, saved locally in the browser.
- 🔐 **User Authentication** — Simple username/password registration & login (salted password hashes stored in a local JSON file) for demo purposes.
- 🏛️ **Data-Grounded Architecture Reference** — A dedicated page documenting the Zero-Trust AI design, anti-hallucination boundaries, and compliance safeguards used in this project.

## 🛠️ Tech Stack

| Layer      | Technology |
|------------|------------|
| Backend    | Python, Flask, Flask-CORS |
| Data       | yfinance, BeautifulSoup4 (Screener.in scraping), NSE India APIs |
| Frontend   | HTML5, CSS3, Vanilla JavaScript, Chart.js-style canvas rendering |
| Auth       | Werkzeug password hashing, Flask sessions |
| Storage    | JSON file (`users.json`) for demo user accounts |

## 📁 Project Structure

```
.
├── backend.py          # Flask API server (stock data, screener scraping, auth, multibagger scan)
├── requirements.txt    # Python dependencies
├── index.html          # Main frontend markup
├── style.css           # Frontend styling
├── app.js              # Frontend application logic
├── data.js             # Static/reference data used by the frontend
├── users.json          # Local user store (demo auth) — created at runtime
└── prompts/            # AI prompt design & documentation references
```

## 🚀 Getting Started

### Prerequisites
- Python 3.9+
- pip

### 1. Clone the repository
```bash
git clone <your-repo-url>
cd Project_17_Real_RSTS
```

### 2. Install backend dependencies
```bash
pip install -r requirements.txt
```

### 3. Run the backend server
```bash
python backend.py
```
The Flask API will start (default: `http://127.0.0.1:5000`).

### 4. Open the frontend
Simply open `index.html` in your browser, or serve it with any static file server. Make sure the backend is running so the frontend can fetch live data from the API endpoints.

## 🔌 API Endpoints

| Endpoint | Method | Description |
|----------|--------|--------------|
| `/` | GET | Health check / API info |
| `/api/stock/<ticker>` | GET | Full stock data (fundamentals, technicals, news, screener enrichment) |
| `/api/screener/<ticker>` | GET | Screener.in financials only (Indian stocks) |
| `/api/ticker-band` | GET | Live ticker data for the scrolling ticker band |
| `/api/multibagger-scan` | GET | Screens a curated list of Indian stocks for multibagger potential |
| `/api/auth/register` | POST | Register a new user |
| `/api/auth/login` | POST | Login with username/password |
| `/api/auth/logout` | POST | Clear the current session |
| `/api/auth/session` | GET | Check current session status |

## ⚠️ Disclaimer

This platform is a **technology demonstration** built for educational purposes. It is **not** a source of personalized financial or investment advice. All figures are sourced live from third-party market data providers and may be delayed, incomplete, or inaccurate. Always consult a licensed financial advisor before making investment decisions.

## 📄 License

This project is provided as-is for educational and demonstration purposes.
