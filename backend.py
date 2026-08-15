from flask import Flask, jsonify, request, session, send_file
from flask_cors import CORS
from werkzeug.security import generate_password_hash, check_password_hash
import yfinance as yf
import requests
from bs4 import BeautifulSoup
import traceback
import re
import json
import os
from datetime import datetime

app = Flask(__name__)
app.secret_key = os.environ.get("APP_SECRET_KEY", "dev-secret-key-change-in-production-9f3c7a")
CORS(app, supports_credentials=True)

# ══════════════════════════════════════════════
# SIMPLE USER AUTHENTICATION (JSON file storage)
# ══════════════════════════════════════════════
# On Vercel, the filesystem is read-only except /tmp — use /tmp for ephemeral storage
if os.environ.get("VERCEL"):
    USERS_FILE = "/tmp/users.json"
else:
    USERS_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "users.json")


def _load_users():
    if os.path.exists(USERS_FILE):
        try:
            with open(USERS_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return {}
    return {}


def _save_users(users):
    with open(USERS_FILE, "w", encoding="utf-8") as f:
        json.dump(users, f, indent=2)


@app.route('/api/auth/register', methods=['POST'])
def auth_register():
    """Register a new user account. Stores a salted password hash (never plaintext)."""
    try:
        data = request.get_json(force=True) or {}
        username = (data.get("username") or "").strip()
        password = data.get("password") or ""
        name = (data.get("name") or "").strip() or username

        if not username or not password:
            return jsonify({"error": "Username and password are required."}), 400
        if len(password) < 4:
            return jsonify({"error": "Password must be at least 4 characters."}), 400

        users = _load_users()
        key = username.lower()
        if key in users:
            return jsonify({"error": "That username is already taken."}), 409

        users[key] = {
            "username": username,
            "name": name,
            "passwordHash": generate_password_hash(password),
            "createdAt": datetime.now().isoformat()
        }
        _save_users(users)

        session["username"] = username
        session["name"] = name
        return jsonify({"success": True, "username": username, "name": name})

    except Exception as e:
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500


@app.route('/api/auth/login', methods=['POST'])
def auth_login():
    """Authenticate an existing user and start a session."""
    try:
        data = request.get_json(force=True) or {}
        username = (data.get("username") or "").strip()
        password = data.get("password") or ""

        if not username or not password:
            return jsonify({"error": "Username and password are required."}), 400

        users = _load_users()
        user = users.get(username.lower())
        if not user or not check_password_hash(user["passwordHash"], password):
            return jsonify({"error": "Invalid username or password."}), 401

        session["username"] = user["username"]
        session["name"] = user.get("name", user["username"])
        return jsonify({"success": True, "username": user["username"], "name": session["name"]})

    except Exception as e:
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500


@app.route('/api/auth/logout', methods=['POST'])
def auth_logout():
    """Clear the current session."""
    session.clear()
    return jsonify({"success": True})


@app.route('/api/auth/session', methods=['GET'])
def auth_session():
    """Check whether the current request has an active logged-in session."""
    if session.get("username"):
        return jsonify({"loggedIn": True, "username": session["username"], "name": session.get("name", session["username"])})
    return jsonify({"loggedIn": False})


# ══════════════════════════════════════════════
# NEWS CACHE (15-minute TTL)
# ══════════════════════════════════════════════
NEWS_CACHE = {}  # {ticker: {"data": [...], "timestamp": datetime}}
NEWS_CACHE_TTL = 900  # 15 minutes in seconds

# ══════════════════════════════════════════════
# SCREENER.IN SCRAPER MODULE
# ══════════════════════════════════════════════
SCREENER_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
}

# Map common tickers to Screener.in company slugs
TICKER_TO_SCREENER = {
    "HDFCBANK.NS": "HDFCBANK",
    "RELIANCE.NS": "RELIANCE",
    "TCS.NS": "TCS",
    "INFY.NS": "INFY",
    "SBIN.NS": "SBIN",
    "ICICIBANK.NS": "ICICIBANK",
    "HINDUNILVR.NS": "HINDUNILVR",
    "ITC.NS": "ITC",
    "BHARTIARTL.NS": "BHARTIARTL",
    "KOTAKBANK.NS": "KOTAKBANK",
    "LT.NS": "LT",
    "AXISBANK.NS": "AXISBANK",
    "WIPRO.NS": "WIPRO",
    "HCLTECH.NS": "HCLTECH",
    "ADANIENT.NS": "ADANIENT",
    "TATAMOTORS.NS": "TATAMOTORS",
    "TATASTEEL.NS": "TATASTEEL",
    "MARUTI.NS": "MARUTI",
    "SUNPHARMA.NS": "SUNPHARMA",
    "BAJFINANCE.NS": "BAJFINANCE",
}


def get_screener_slug(ticker):
    """Convert yfinance ticker to screener.in slug"""
    if ticker in TICKER_TO_SCREENER:
        return TICKER_TO_SCREENER[ticker]
    # Try stripping .NS or .BO suffix
    slug = ticker.replace(".NS", "").replace(".BO", "")
    return slug


def parse_number(text):
    """Parse Indian number format from screener (e.g. '11,20,109' or '1.78 %')"""
    if not text:
        return None
    text = text.strip().replace(",", "").replace("%", "").replace("₹", "").strip()
    try:
        return float(text)
    except ValueError:
        return None


def scrape_screener(ticker):
    """Scrape financial data from screener.in for an Indian stock"""
    slug = get_screener_slug(ticker)
    url = f"https://www.screener.in/company/{slug}/consolidated/"

    try:
        r = requests.get(url, headers=SCREENER_HEADERS, timeout=10)
        if r.status_code == 404:
            # Try standalone (non-consolidated)
            url = f"https://www.screener.in/company/{slug}/"
            r = requests.get(url, headers=SCREENER_HEADERS, timeout=10)

        if r.status_code != 200:
            return None

        soup = BeautifulSoup(r.text, "html.parser")
        data = {"source": "screener.in", "url": url}

        # ── 1. KEY RATIOS (top section) ──
        ratios_div = soup.find("div", class_="company-ratios")
        if ratios_div:
            items = ratios_div.find_all("li")
            ratios = {}
            for li in items:
                name_el = li.find("span", class_="name")
                val_el = li.find("span", class_="number") or li.find("b")
                if name_el and val_el:
                    key = name_el.get_text(strip=True)
                    val = val_el.get_text(strip=True)
                    ratios[key] = val
                else:
                    # Fallback: parse text directly
                    text = li.get_text(" ", strip=True)
                    parts = text.split("₹")
                    if len(parts) == 2:
                        ratios[parts[0].strip()] = "₹" + parts[1].strip()
                    elif "%" in text:
                        match = re.match(r"(.+?)\s+([\d.]+\s*%)", text)
                        if match:
                            ratios[match.group(1).strip()] = match.group(2).strip()
                    else:
                        match = re.match(r"(.+?)\s+([\d,.]+)", text)
                        if match:
                            ratios[match.group(1).strip()] = match.group(2).strip()
            data["keyRatios"] = ratios

        # ── 2. PROFIT & LOSS (annual) ──
        pl_section = soup.find("section", id="profit-loss")
        if pl_section:
            tbl = pl_section.find("table")
            if tbl:
                data["profitLoss"] = parse_table(tbl)

        # ── 3. QUARTERLY RESULTS ──
        q_section = soup.find("section", id="quarters")
        if q_section:
            tbl = q_section.find("table")
            if tbl:
                data["quarterlyResults"] = parse_table(tbl)

        # ── 4. BALANCE SHEET ──
        bs_section = soup.find("section", id="balance-sheet")
        if bs_section:
            tbl = bs_section.find("table")
            if tbl:
                data["balanceSheet"] = parse_table(tbl)

        # ── 5. CASH FLOW ──
        cf_section = soup.find("section", id="cash-flow")
        if cf_section:
            tbl = cf_section.find("table")
            if tbl:
                data["cashFlow"] = parse_table(tbl)

        # ── 6. KEY RATIOS TABLE ──
        ratios_section = soup.find("section", id="ratios")
        if ratios_section:
            tbl = ratios_section.find("table")
            if tbl:
                data["ratiosTable"] = parse_table(tbl)

        # ── 7. SHAREHOLDING PATTERN ──
        sh_section = soup.find("section", id="shareholding")
        if sh_section:
            tbl = sh_section.find("table")
            if tbl:
                data["shareholding"] = parse_table(tbl)

        # ── 8. ANALYSIS / PROS & CONS ──
        analysis_section = soup.find("section", id="analysis")
        if analysis_section:
            pros = []
            cons = []
            for li in analysis_section.find_all("li", class_="pros"):
                pros.append(li.get_text(strip=True))
            for li in analysis_section.find_all("li", class_="cons"):
                cons.append(li.get_text(strip=True))
            # Fallback: find all lists
            if not pros and not cons:
                lists = analysis_section.find_all("ul")
                if len(lists) >= 1:
                    pros = [li.get_text(strip=True) for li in lists[0].find_all("li")]
                if len(lists) >= 2:
                    cons = [li.get_text(strip=True) for li in lists[1].find_all("li")]
            data["analysis"] = {"pros": pros, "cons": cons}

        return data

    except Exception as e:
        print(f"[Screener.in] Error scraping {slug}: {e}")
        return None


def parse_table(table):
    """Parse an HTML table into a list of row dicts"""
    rows = table.find_all("tr")
    if not rows:
        return []

    # Get headers from first row
    headers = [th.get_text(strip=True) for th in rows[0].find_all(["th", "td"])]

    result = []
    for row in rows[1:]:
        cells = [td.get_text(strip=True) for td in row.find_all(["th", "td"])]
        if cells and cells[0]:  # Skip empty rows
            row_dict = {"label": cells[0]}
            for i, val in enumerate(cells[1:], 1):
                if i < len(headers):
                    row_dict[headers[i]] = val
                else:
                    row_dict[f"col_{i}"] = val
            result.append(row_dict)

    return result


def get_real_news(ticker_obj, ticker_symbol):
    """Fetch real news from yfinance for the given ticker.
    Supports both old format (flat) and new format (nested under 'content' key in yfinance >=1.5)
    """
    news_items = []
    try:
        raw_news = ticker_obj.news
        if raw_news:
            for item in raw_news[:5]:  # Limit to 5 news items
                # yfinance >= 1.5 nests news under 'content' key
                content = item.get("content", item)

                # Extract title
                title = content.get("title", "") or item.get("title", "")

                # Extract publisher/source
                provider = content.get("provider", {})
                if isinstance(provider, dict):
                    source = provider.get("displayName", "Unknown")
                else:
                    source = content.get("publisher", item.get("publisher", "Unknown"))

                # Extract link
                canonical = content.get("canonicalUrl", {})
                if isinstance(canonical, dict):
                    link = canonical.get("url", "")
                else:
                    link = content.get("link", item.get("link", ""))

                # Extract summary
                summary = content.get("summary", "") or content.get("description", "") or title

                # Extract publish time
                pub_date = content.get("pubDate", "") or content.get("displayTime", "")
                published_at = ""
                if pub_date:
                    try:
                        # ISO format: 2026-08-14T02:07:49Z
                        from datetime import timezone
                        dt = datetime.fromisoformat(pub_date.replace("Z", "+00:00"))
                        published_at = dt.strftime("%Y-%m-%d %H:%M")
                    except Exception:
                        published_at = pub_date[:16] if len(pub_date) >= 16 else pub_date
                else:
                    # Old format: providerPublishTime as Unix timestamp
                    pub_time = item.get("providerPublishTime")
                    if pub_time:
                        try:
                            published_at = datetime.fromtimestamp(pub_time).strftime("%Y-%m-%d %H:%M")
                        except Exception:
                            published_at = "Recent"

                # Extract thumbnail
                thumbnail_url = ""
                thumb = content.get("thumbnail", item.get("thumbnail", {}))
                if thumb and isinstance(thumb, dict):
                    resolutions = thumb.get("resolutions", [])
                    if resolutions:
                        thumbnail_url = resolutions[0].get("url", "")
                    elif thumb.get("originalUrl"):
                        thumbnail_url = thumb["originalUrl"]

                if title:  # Only add if we have a title
                    news_entry = {
                        "title": title,
                        "source": source,
                        "link": link,
                        "publishedAt": published_at,
                        "summary": summary[:300] if summary else title,
                    }
                    if thumbnail_url:
                        news_entry["thumbnail"] = thumbnail_url
                    news_items.append(news_entry)
    except Exception as e:
        print(f"[News] Error fetching news for {ticker_symbol}: {e}")
        traceback.print_exc()

    return news_items


def determine_moat(info):
    """Determine economic moat based on financial metrics"""
    moat_score = 0
    moat_factors = []

    # High profit margins indicate pricing power
    profit_margin = info.get('profitMargins')
    if profit_margin and profit_margin > 0.20:
        moat_score += 2
        moat_factors.append(f"High profit margins ({profit_margin*100:.1f}%)")
    elif profit_margin and profit_margin > 0.10:
        moat_score += 1
        moat_factors.append(f"Moderate profit margins ({profit_margin*100:.1f}%)")

    # High ROE indicates efficient capital use
    roe = info.get('returnOnEquity')
    if roe and roe > 0.20:
        moat_score += 2
        moat_factors.append(f"Strong ROE ({roe*100:.1f}%)")
    elif roe and roe > 0.12:
        moat_score += 1
        moat_factors.append(f"Adequate ROE ({roe*100:.1f}%)")

    # Large market cap suggests market dominance
    market_cap = info.get('marketCap', 0)
    if market_cap and market_cap > 500e9:
        moat_score += 2
        moat_factors.append("Mega-cap market leader")
    elif market_cap and market_cap > 50e9:
        moat_score += 1
        moat_factors.append("Large-cap position")

    # Low debt indicates financial fortress
    debt_equity = info.get('debtToEquity')
    if debt_equity is not None and debt_equity < 50:
        moat_score += 1
        moat_factors.append(f"Low leverage (D/E: {debt_equity/100:.2f})")

    # Revenue growth indicates competitive strength
    rev_growth = info.get('revenueGrowth')
    if rev_growth and rev_growth > 0.15:
        moat_score += 1
        moat_factors.append(f"Strong revenue growth ({rev_growth*100:.1f}%)")

    if moat_score >= 6:
        classification = "Wide Moat"
    elif moat_score >= 4:
        classification = "Narrow Moat"
    elif moat_score >= 2:
        classification = "Emerging Moat"
    else:
        classification = "No Clear Moat"

    return {
        "classification": classification,
        "score": moat_score,
        "factors": moat_factors
    }


def assess_management(info):
    """Assess management quality based on available financial metrics"""
    factors = []

    # Insider holdings
    insider_pct = info.get('heldPercentInsiders')
    if insider_pct:
        if insider_pct > 0.05:
            factors.append(f"Significant insider ownership ({insider_pct*100:.1f}%)")
        else:
            factors.append(f"Low insider ownership ({insider_pct*100:.1f}%)")

    # Institutional holdings
    inst_pct = info.get('heldPercentInstitutions')
    if inst_pct:
        if inst_pct > 0.60:
            factors.append(f"Strong institutional backing ({inst_pct*100:.1f}%)")
        else:
            factors.append(f"Institutional ownership at {inst_pct*100:.1f}%")

    # Payout ratio (discipline)
    payout = info.get('payoutRatio')
    if payout:
        if 0.2 < payout < 0.6:
            factors.append(f"Balanced payout ratio ({payout*100:.1f}%) - disciplined capital allocation")
        elif payout > 0.8:
            factors.append(f"High payout ratio ({payout*100:.1f}%) - limited reinvestment")

    # Return on assets
    roa = info.get('returnOnAssets')
    if roa and roa > 0.10:
        factors.append(f"Efficient asset utilization (ROA: {roa*100:.1f}%)")

    if not factors:
        factors.append("Limited management data available from public sources")

    return factors


# ══════════════════════════════════════════════
# DETERMINISTIC TECHNICAL RECOMMENDATION (Buy/Hold/Sell)
# ══════════════════════════════════════════════
def _calc_ema(data, period):
    """EMA over a list of floats. Returns a list with None for indices before `period`."""
    result = [None] * len(data)
    if len(data) < period:
        return result
    k = 2 / (period + 1)
    s = sum(data[:period]) / period
    result[period - 1] = s
    for i in range(period, len(data)):
        result[i] = data[i] * k + result[i - 1] * (1 - k)
    return result


def _calc_rsi(data, period=14):
    """RSI over a list of floats. Returns a list with None for indices before `period`."""
    result = [None] * len(data)
    if len(data) < period + 1:
        return result
    gains = losses = 0.0
    for i in range(1, period + 1):
        d = data[i] - data[i - 1]
        if d > 0:
            gains += d
        else:
            losses -= d
    avg_gain = gains / period
    avg_loss = losses / period
    result[period] = 100 - 100 / (1 + (avg_gain / (avg_loss or 0.001)))
    for i in range(period + 1, len(data)):
        d = data[i] - data[i - 1]
        avg_gain = (avg_gain * (period - 1) + max(d, 0)) / period
        avg_loss = (avg_loss * (period - 1) + max(-d, 0)) / period
        result[i] = 100 - 100 / (1 + (avg_gain / (avg_loss or 0.001)))
    return result


def compute_recommendation(closes):
    """Deterministic BUY/HOLD/SELL signal from EMA(9/21) crossover, RSI(14), and 50-day SMA trend.
    `closes` must be ordered oldest -> newest. All math is computed here in Python (not by an
    LLM), consistent with this app's data-grounded, zero-hallucination architecture.
    """
    if not closes or len(closes) < 25:
        return {
            "action": "HOLD",
            "confidence": "Low",
            "score": 0,
            "reasons": ["Insufficient historical data (need 25+ sessions) for a reliable technical signal."]
        }

    ema9 = _calc_ema(closes, 9)
    ema21 = _calc_ema(closes, 21)
    rsi14 = _calc_rsi(closes, 14)

    last = len(closes) - 1
    score = 0
    reasons = []

    if ema9[last] is not None and ema21[last] is not None:
        if ema9[last] > ema21[last]:
            score += 1
            reasons.append(f"Short-term trend bullish: EMA(9) ₹{ema9[last]:.2f} is above EMA(21) ₹{ema21[last]:.2f}")
        else:
            score -= 1
            reasons.append(f"Short-term trend bearish: EMA(9) ₹{ema9[last]:.2f} is below EMA(21) ₹{ema21[last]:.2f}")

    if rsi14[last] is not None:
        r = rsi14[last]
        if r < 30:
            score += 1
            reasons.append(f"RSI(14) at {r:.1f} — oversold, historically a reversal-upward zone")
        elif r > 70:
            score -= 1
            reasons.append(f"RSI(14) at {r:.1f} — overbought, historically a pullback-risk zone")
        else:
            reasons.append(f"RSI(14) at {r:.1f} — neutral momentum, no extreme reading")

    if len(closes) >= 50:
        sma50 = sum(closes[-50:]) / 50
        if closes[-1] > sma50:
            score += 1
            reasons.append(f"Price ₹{closes[-1]:.2f} is above its 50-day average (₹{sma50:.2f}) — longer-term uptrend")
        else:
            score -= 1
            reasons.append(f"Price ₹{closes[-1]:.2f} is below its 50-day average (₹{sma50:.2f}) — longer-term downtrend")

    if score >= 2:
        action, confidence = "BUY", ("High" if score >= 3 else "Medium")
    elif score <= -2:
        action, confidence = "SELL", ("High" if score <= -3 else "Medium")
    else:
        action, confidence = "HOLD", "Low"

    return {"action": action, "confidence": confidence, "score": score, "reasons": reasons}


# ══════════════════════════════════════════════
# NSE BLOCK/BULK DEALS SCRAPER
# ══════════════════════════════════════════════
def fetch_nse_block_deals(symbol):
    """Fetch recent block and bulk deals from NSE India for a given stock symbol"""
    deals = []
    NSE_HEADERS = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Accept": "application/json",
        "Referer": "https://www.nseindia.com/"
    }

    try:
        # NSE API for block deals
        session_obj = requests.Session()
        # First hit main page to get cookies
        session_obj.get("https://www.nseindia.com", headers=NSE_HEADERS, timeout=5)

        # Block deals API
        for deal_type in ["block-deal", "bulk-deal"]:
            try:
                url = f"https://www.nseindia.com/api/{deal_type}"
                r = session_obj.get(url, headers=NSE_HEADERS, timeout=10)
                if r.status_code == 200:
                    data = r.json()
                    deal_list = data.get("data", []) if isinstance(data, dict) else data
                    for deal in deal_list:
                        deal_symbol = deal.get("symbol", "")
                        if deal_symbol.upper() == symbol.upper():
                            deals.append({
                                "type": "Block Deal" if "block" in deal_type else "Bulk Deal",
                                "date": deal.get("date", deal.get("BD_DT_DATE", "")),
                                "client": deal.get("clientName", deal.get("BD_CLIENT_NAME", "N/A")),
                                "action": deal.get("buySell", deal.get("BD_BUY_SELL", "N/A")),
                                "quantity": deal.get("quantity", deal.get("BD_QTY_TRD", "N/A")),
                                "price": deal.get("tradedPrice", deal.get("BD_TP_WATP", "N/A")),
                            })
            except Exception as e:
                print(f"[NSE {deal_type}] Error: {e}")
                continue
    except Exception as e:
        print(f"[NSE Deals] Session error for {symbol}: {e}")

    return deals


# ══════════════════════════════════════════════
# FLASK ROUTES
# ══════════════════════════════════════════════

@app.route('/', methods=['GET'])
def index():
    return jsonify({
        "status": "ok",
        "message": "Stock Analysis backend is running.",
        "usage": "GET /api/stock/<ticker>  e.g. /api/stock/AAPL or /api/stock/RELIANCE.NS",
        "endpoints": [
            "/api/stock/<ticker> - Full stock data (yfinance + screener.in for Indian stocks)",
            "/api/screener/<ticker> - Screener.in financials only (Indian stocks)",
            "/api/ticker-band - Live ticker band data for key indices and stocks",
            "/api/auth/register, /api/auth/login, /api/auth/logout, /api/auth/session - User authentication"
        ]
    })


@app.route('/api/ticker-band', methods=['GET'])
def get_ticker_band():
    """Return live ticker data for the scrolling ticker band"""
    tickers_config = [
        {"symbol": "^NSEI", "name": "NIFTY 50"},
        {"symbol": "^BSESN", "name": "SENSEX"},
        {"symbol": "^NSEBANK", "name": "BANKNIFTY"},
        {"symbol": "RELIANCE.NS", "name": "RELIANCE"},
        {"symbol": "TCS.NS", "name": "TCS"},
        {"symbol": "INFY.NS", "name": "INFY"},
        {"symbol": "HDFCBANK.NS", "name": "HDFCBANK"},
        {"symbol": "SBIN.NS", "name": "SBIN"},
    ]

    results = []
    for item in tickers_config:
        try:
            ticker_obj = yf.Ticker(item["symbol"])
            hist = ticker_obj.history(period="2d").dropna(subset=["Close"])
            if not hist.empty:
                last_close = float(hist['Close'].iloc[-1])
                if len(hist) > 1:
                    prev_close = float(hist['Close'].iloc[-2])
                    change_pct = ((last_close - prev_close) / prev_close) * 100
                else:
                    change_pct = 0.0

                is_indian = ".NS" in item["symbol"] or ".BO" in item["symbol"] or "^NS" in item["symbol"] or "^BSE" in item["symbol"]
                currency = "₹" if is_indian else "$"

                results.append({
                    "name": item["name"],
                    "price": f"{currency}{last_close:,.2f}",
                    "changePct": round(change_pct, 2),
                    "direction": "up" if change_pct >= 0 else "down"
                })
        except Exception as e:
            print(f"[Ticker Band] Error for {item['symbol']}: {e}")
            continue

    return jsonify({"tickers": results, "fetchedAt": datetime.now().strftime("%Y-%m-%d %H:%M:%S")})


@app.route('/api/screener/<ticker>', methods=['GET'])
def get_screener_data(ticker):
    """Dedicated endpoint for Screener.in financial data"""
    try:
        # Ensure Indian ticker format
        if not ticker.endswith(".NS") and not ticker.endswith(".BO"):
            ticker = ticker + ".NS"

        data = scrape_screener(ticker)
        if not data:
            return jsonify({"error": f"Could not fetch Screener.in data for {ticker}"}), 404

        data["ticker"] = ticker
        return jsonify(data)

    except Exception as e:
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500


@app.route('/api/stock/<ticker>', methods=['GET'])
def get_stock_data(ticker):
    try:
        ticker_obj = yf.Ticker(ticker)
        info = ticker_obj.info

        # Historical prices (last 30 days). Drop rows with NaN Close — Yahoo often
        # returns an incomplete "today" row (all NaN) before the session closes,
        # which previously broke JSON serialization and silently failed requests
        # for stocks like ICICIBANK.NS.
        history = ticker_obj.history(period="1mo").dropna(subset=["Close"])

        # If no data found, try appending .NS (Indian stock exchange)
        if history.empty:
            if not ticker.endswith(".NS") and not ticker.endswith(".BO"):
                ticker = ticker + ".NS"
                ticker_obj = yf.Ticker(ticker)
                info = ticker_obj.info
                history = ticker_obj.history(period="1mo").dropna(subset=["Close"])

        if history.empty:
            return jsonify({"error": f"No data found for symbol {ticker}"}), 404

        # Calculate percentage change
        last_close = history['Close'].iloc[-1]
        if len(history) > 1:
            prev_close = history['Close'].iloc[-2]
            change_pct = ((last_close - prev_close) / prev_close) * 100
        else:
            change_pct = 0.0

        change_sign = "+" if change_pct >= 0 else ""

        # Format the historical array (rounded to 2 decimal places)
        historical_prices = []
        for date, row in history.iterrows():
            historical_prices.append({
                "date": date.strftime("%Y-%m-%d"),
                "close": round(float(row['Close']), 2)
            })

        # ── FULL HISTORY SINCE LISTING (for the "since listed" chart) ──
        # yfinance's "max" period returns all available daily data back to the
        # stock's listing date. Drop NaN rows here too for the same reason as above.
        full_history_prices = []
        try:
            full_history = ticker_obj.history(period="max").dropna(subset=["Close"])
            if not full_history.empty:
                for date, row in full_history.iterrows():
                    full_history_prices.append({
                        "date": date.strftime("%Y-%m-%d"),
                        "close": round(float(row['Close']), 2)
                    })
        except Exception as e:
            print(f"[Full History] Error fetching max period for {ticker}: {e}")

        # Downsample to keep payload size reasonable for long trading histories
        # (keep ~500 evenly-spaced points, always including the very first & last day)
        if len(full_history_prices) > 500:
            step = len(full_history_prices) / 500
            sampled = [full_history_prices[int(i * step)] for i in range(500)]
            if sampled[-1] != full_history_prices[-1]:
                sampled.append(full_history_prices[-1])
            full_history_prices = sampled

        # Compute a deterministic technical BUY/HOLD/SELL recommendation.
        # Use the last ~60 sessions from the FULL history (not just the 1-month
        # window, which only has ~22 trading days) so EMA(21)/RSI(14)/SMA(50)
        # all have enough data points. All math is pure Python — not an LLM.
        if full_history_prices:
            closes_for_rec = [p["close"] for p in full_history_prices[-60:]]
        else:
            closes_for_rec = [p["close"] for p in historical_prices]
        recommendation = compute_recommendation(closes_for_rec)

        # Currency symbol
        currency_sym = "₹" if ".NS" in ticker or ".BO" in ticker else "$"

        def format_large_number(num):
            if num is None: return "N/A"
            if num >= 1e12: return f"{currency_sym}{num/1e12:.2f}T"
            if num >= 1e9: return f"{currency_sym}{num/1e9:.2f}B"
            if num >= 1e6: return f"{currency_sym}{num/1e6:.2f}M"
            return f"{currency_sym}{num:,.2f}"

        # Fix: dividendYield from yfinance is already a decimal (0.0178 = 1.78%)
        dividend_yield = info.get('dividendYield')
        # Sanity check: flag anomalous dividend yields (>20% is suspicious)
        div_anomaly = False
        if dividend_yield and dividend_yield > 0.20:
            div_anomaly = True
            div_str = f"{(dividend_yield * 100):.2f}% ⚠️ (anomalous — verify independently)"
        else:
            div_str = f"{(dividend_yield * 100):.2f}%" if dividend_yield else "0.00%"

        # Get REAL news from yfinance (with 15-minute cache)
        now = datetime.now()
        if ticker in NEWS_CACHE and (now - NEWS_CACHE[ticker]["timestamp"]).total_seconds() < NEWS_CACHE_TTL:
            real_news = NEWS_CACHE[ticker]["data"]
            print(f"[News Cache] HIT for {ticker} (cached {int((now - NEWS_CACHE[ticker]['timestamp']).total_seconds())}s ago)")
        else:
            real_news = get_real_news(ticker_obj, ticker)
            NEWS_CACHE[ticker] = {"data": real_news, "timestamp": now}
            print(f"[News Cache] MISS for {ticker} — fetched fresh & cached")

        # Get REAL moat assessment
        moat_data = determine_moat(info)

        # Get REAL management assessment
        management_factors = assess_management(info)

        payload = {
            "name": info.get('longName', ticker),
            "ticker": ticker,
            "sector": info.get('sector', 'N/A'),
            "industry": info.get('industry', 'N/A'),
            "moat": moat_data["classification"],
            "moatDetails": moat_data,
            "management": "; ".join(management_factors),
            "managementDetails": management_factors,
            "asOf": datetime.now().strftime("%Y-%m-%d %H:%M IST"),
            "recommendation": recommendation,
            "financials": {
                "price": f"{currency_sym}{last_close:,.2f}",
                "priceRaw": float(last_close),
                "change": f"{change_sign}{change_pct:.2f}%",
                "changePct": float(change_pct),
                "marketCap": format_large_number(info.get('marketCap')),
                "marketCapRaw": info.get('marketCap'),
                "pe": str(round(info.get('trailingPE', 0), 2)) if info.get('trailingPE') else "N/A",
                "forwardPE": str(round(info.get('forwardPE', 0), 2)) if info.get('forwardPE') else "N/A",
                "pb": str(round(info.get('priceToBook', 0), 2)) if info.get('priceToBook') else "N/A",
                "evEbitda": str(round(info.get('enterpriseToEbitda', 0), 2)) if info.get('enterpriseToEbitda') else "N/A",
                "revenueGrowth": f"{info.get('revenueGrowth', 0) * 100:.1f}% YoY" if info.get('revenueGrowth') else "N/A",
                "revenueGrowthRaw": info.get('revenueGrowth'),
                "netProfitMargin": f"{info.get('profitMargins', 0) * 100:.1f}%" if info.get('profitMargins') else "N/A",
                "netProfitMarginRaw": info.get('profitMargins'),
                "debtToEquity": str(round(info.get('debtToEquity', 0) / 100, 2)) if info.get('debtToEquity') else "N/A",
                "debtToEquityRaw": info.get('debtToEquity'),
                "freeCashFlow": format_large_number(info.get('freeCashflow')),
                "freeCashFlowRaw": info.get('freeCashflow'),
                "dividendYield": div_str,
                "dividendYieldRaw": dividend_yield,
                "returnOnEquity": f"{info.get('returnOnEquity', 0) * 100:.1f}%" if info.get('returnOnEquity') else "N/A",
                "returnOnEquityRaw": info.get('returnOnEquity'),
                "beta": round(info.get('beta', 0), 2) if info.get('beta') else "N/A",
                "52weekHigh": f"{currency_sym}{info.get('fiftyTwoWeekHigh', 0):,.2f}" if info.get('fiftyTwoWeekHigh') else "N/A",
                "52weekLow": f"{currency_sym}{info.get('fiftyTwoWeekLow', 0):,.2f}" if info.get('fiftyTwoWeekLow') else "N/A",
                "avgVolume": f"{info.get('averageVolume', 0):,}" if info.get('averageVolume') else "N/A"
            },
            "historicalPrices": historical_prices[-30:],
            "historicalPricesFull": full_history_prices,
            "news": real_news,
            "companyDescription": info.get('longBusinessSummary', 'No description available.')
        }

        # ── ENRICH WITH SCREENER.IN DATA (Indian stocks only) ──
        if ".NS" in ticker or ".BO" in ticker:
            screener_data = scrape_screener(ticker)
            if screener_data:
                payload["screener"] = screener_data

                # Override/enrich financials with Screener.in key ratios
                key_ratios = screener_data.get("keyRatios", {})

                if "Stock P/E" in key_ratios:
                    payload["financials"]["pe"] = key_ratios["Stock P/E"]
                if "Book Value" in key_ratios:
                    bv = parse_number(key_ratios.get("Book Value", ""))
                    if bv and bv > 0:
                        payload["financials"]["pb"] = str(round(last_close / bv, 2))
                if "ROCE" in key_ratios:
                    payload["financials"]["roce"] = key_ratios["ROCE"]
                if "ROE" in key_ratios:
                    payload["financials"]["roe"] = key_ratios["ROE"]
                if "Dividend Yield" in key_ratios:
                    payload["financials"]["dividendYield"] = key_ratios["Dividend Yield"]
                if "High / Low" in key_ratios:
                    payload["financials"]["52wHighLow"] = key_ratios["High / Low"]

                # Add quarterly results summary
                quarters = screener_data.get("quarterlyResults", [])
                if quarters:
                    rev_row = next((r for r in quarters if "Revenue" in r.get("label", "") or "Sales" in r.get("label", "")), None)
                    profit_row = next((r for r in quarters if "Net Profit" in r.get("label", "") or "Profit after" in r.get("label", "")), None)
                    payload["quarterlyHighlights"] = {
                        "latestRevenue": rev_row if rev_row else "N/A",
                        "latestProfit": profit_row if profit_row else "N/A"
                    }

                # Add shareholding pattern
                shareholding = screener_data.get("shareholding", [])
                if shareholding:
                    payload["shareholding"] = shareholding

                # Add pros/cons from analysis
                analysis = screener_data.get("analysis", {})
                if analysis.get("pros") or analysis.get("cons"):
                    payload["analysis"] = analysis

            # Fetch block/bulk deals from NSE
            block_deals = fetch_nse_block_deals(get_screener_slug(ticker))
            if block_deals:
                payload["blockDeals"] = block_deals

        return jsonify(payload)

    except Exception as e:
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500


# ══════════════════════════════════════════════
# MULTIBAGGER SCREENER
# ══════════════════════════════════════════════
MULTIBAGGER_STOCKS = [
    "RELIANCE.NS", "TCS.NS", "INFY.NS", "HDFCBANK.NS", "SBIN.NS",
    "ICICIBANK.NS", "HINDUNILVR.NS", "ITC.NS", "BHARTIARTL.NS",
    "KOTAKBANK.NS", "LT.NS", "AXISBANK.NS", "WIPRO.NS", "HCLTECH.NS",
    "ADANIENT.NS", "TATAMOTORS.NS", "TATASTEEL.NS", "MARUTI.NS",
    "SUNPHARMA.NS", "BAJFINANCE.NS", "TITAN.NS", "NESTLEIND.NS",
    "ULTRACEMCO.NS", "TECHM.NS", "POWERGRID.NS", "NTPC.NS",
    "COALINDIA.NS", "ONGC.NS", "JSWSTEEL.NS", "TATAPOWER.NS",
]


@app.route('/api/multibagger-scan', methods=['GET'])
def multibagger_scan():
    """Screen stocks for multibagger potential based on fundamental criteria"""
    results = []

    for symbol in MULTIBAGGER_STOCKS:
        try:
            t = yf.Ticker(symbol)
            info = t.info

            name = info.get('longName', symbol)
            sector = info.get('sector', 'N/A')
            market_cap = info.get('marketCap', 0) or 0
            rev_growth = info.get('revenueGrowth', 0) or 0
            profit_margin = info.get('profitMargins', 0) or 0
            roe = info.get('returnOnEquity', 0) or 0
            pe = info.get('trailingPE', 0) or 0
            pb = info.get('priceToBook', 0) or 0
            debt_eq = info.get('debtToEquity', 0) or 0
            price = info.get('currentPrice', 0) or info.get('regularMarketPrice', 0) or 0

            # Multibagger scoring (0-100)
            score = 0
            reasons = []

            # Revenue growth > 15% (max 25 pts)
            if rev_growth > 0.25:
                score += 25; reasons.append(f"🚀 Exceptional revenue growth ({rev_growth*100:.1f}%)")
            elif rev_growth > 0.15:
                score += 15; reasons.append(f"📈 Strong revenue growth ({rev_growth*100:.1f}%)")
            elif rev_growth > 0.10:
                score += 8; reasons.append(f"📊 Moderate revenue growth ({rev_growth*100:.1f}%)")

            # High profit margin (max 20 pts)
            if profit_margin > 0.20:
                score += 20; reasons.append(f"💰 High profit margin ({profit_margin*100:.1f}%)")
            elif profit_margin > 0.12:
                score += 12; reasons.append(f"💵 Good profit margin ({profit_margin*100:.1f}%)")

            # Strong ROE (max 20 pts)
            if roe > 0.20:
                score += 20; reasons.append(f"⚡ Excellent ROE ({roe*100:.1f}%)")
            elif roe > 0.15:
                score += 12; reasons.append(f"✅ Good ROE ({roe*100:.1f}%)")

            # Low debt (max 15 pts)
            if debt_eq < 30:
                score += 15; reasons.append(f"🛡️ Very low debt (D/E: {debt_eq/100:.2f})")
            elif debt_eq < 80:
                score += 8; reasons.append(f"📉 Manageable debt (D/E: {debt_eq/100:.2f})")

            # Reasonable valuation (max 10 pts)
            if 0 < pe < 25:
                score += 10; reasons.append(f"🎯 Attractive P/E ({pe:.1f})")
            elif 0 < pe < 40:
                score += 5; reasons.append(f"📐 Moderate P/E ({pe:.1f})")

            # Small/mid-cap bonus (max 10 pts)
            if 0 < market_cap < 50e9:
                score += 10; reasons.append("🌱 Small/Mid-cap — higher growth potential")
            elif market_cap < 200e9:
                score += 5; reasons.append("📦 Mid-cap position")

            if score >= 20:  # Only include stocks scoring 20+
                results.append({
                    "symbol": symbol,
                    "name": name,
                    "sector": sector,
                    "price": round(price, 2),
                    "marketCap": market_cap,
                    "marketCapStr": f"₹{market_cap/1e9:.0f}B" if market_cap >= 1e9 else f"₹{market_cap/1e6:.0f}M",
                    "score": score,
                    "revGrowth": f"{rev_growth*100:.1f}%",
                    "profitMargin": f"{profit_margin*100:.1f}%",
                    "roe": f"{roe*100:.1f}%",
                    "pe": round(pe, 1) if pe else "N/A",
                    "debtEquity": round(debt_eq/100, 2) if debt_eq else "N/A",
                    "reasons": reasons
                })
        except Exception as e:
            print(f"[Multibagger] Error scanning {symbol}: {e}")
            continue

    # Sort by score descending
    results.sort(key=lambda x: x["score"], reverse=True)

    return jsonify({
        "stocks": results,
        "scannedAt": datetime.now().strftime("%Y-%m-%d %H:%M IST"),
        "totalScanned": len(MULTIBAGGER_STOCKS),
        "qualified": len(results)
    })


# ══════════════════════════════════════════════
# SERVE FRONTEND STATIC FILES
# ══════════════════════════════════════════════

@app.route('/app', methods=['GET'])
def serve_frontend():
    """Serve the main index.html"""
    return app.send_static_file('index.html')


@app.route('/static/<path:filename>')
def serve_static(filename):
    """Serve static files (JS, CSS)"""
    base_dir = os.path.dirname(os.path.abspath(__file__))
    filepath = os.path.join(base_dir, filename)
    if os.path.isfile(filepath):
        return send_file(filepath)
    return jsonify({"error": "Not found"}), 404


# Serve frontend files from the same directory
@app.route('/<path:filename>')
def serve_file(filename):
    """Serve frontend files like app.js, data.js, style.css, index.html"""
    base_dir = os.path.dirname(os.path.abspath(__file__))
    filepath = os.path.join(base_dir, filename)
    if os.path.isfile(filepath):
        return send_file(filepath)
    return jsonify({"error": "Not found"}), 404


@app.route('/ui', methods=['GET'])
def serve_ui():
    """Serve the dashboard UI"""
    base_dir = os.path.dirname(os.path.abspath(__file__))
    return send_file(os.path.join(base_dir, 'index.html'))


if __name__ == '__main__':
    print("\n" + "="*50)
    print("  Stock Analysis Backend Starting...")
    print("  Local:   http://localhost:5000/ui")
    print("  Network: http://<YOUR_IP>:5000/ui")
    print("="*50 + "\n")
    app.run(host='0.0.0.0', port=5000, debug=True)
