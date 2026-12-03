# TailCheck — Plain-English Pre-Swap Safety Shield for Solana

> **Built for the CoinGecko API × Superteam Solana Long Tail Hackathon (Consumer Apps Track)**  
> **Live Demo:** https://renqingwei0820.github.io/tailcheck-solana/

Paste any Solana token mint address (or search by symbol / pick a live trending or newly launched pool) and get an instant **0–100 plain-English pre-swap safety verdict** — zero jargon, zero ten-tab dashboards, and every single figure traceable to live onchain data.

![TailCheck Pre-Swap Verdict](docs/screenshots/01_verdict_hero.png)

---

## Why TailCheck?

Swapping long-tail tokens on Solana is fast, but checking whether a token is safe before clicking swap is still painful: users bounce across block explorers, DEX charts, and holder lists trying to decode raw flags.

**TailCheck** turns live **CoinGecko API** market & Solana onchain data into a single plain-English pre-swap check anyone can read in 5 seconds:
- **6 Traceable Safety Checks:** Mint Authority, Freeze Authority, Pool Liquidity & FDV Ratio, Primary Pool Age, Holder Concentration (Top 10 / #11–40 / Rest + Dev Share), and 1h/24h Buy vs. Sell Order Flow.
- **Plain-English Verdict Summary:** Auto-generated, human-readable summary citing exact live numbers (never fabricated).
- **Interactive 48h OHLCV Chart & Live Swaps:** Hoverable price/volume chart, top Solana DEX pools (Meteora, Orca, Raydium, PumpSwap), and recent onchain swaps linked directly to Solscan.
- **Live Solana Long-Tail Radar:** Switch between **Trending Pools**, **Just Launched Pools**, and your **Saved Watchlist** — click any token to run an immediate pre-swap check.
- **High-Risk Swap Guard & Shareable Cards:** Direct **Jupiter Swap** preflight link (with an explicit confirmation gate on High-Risk verdicts), 1-click **Copy Plain-English Verdict**, and **Download PNG Safety Card** for X/Telegram/Discord.

---

## Screenshots

### 1. Instant Plain-English Verdict & 6 Pre-Swap Checks
![Verdict Hero](docs/screenshots/01_verdict_hero.png)

### 2. Interactive 48h OHLCV Chart, Order Flow, Holder Distribution & Live Swaps
![Chart Pools Trades](docs/screenshots/02_chart_pools_trades.png)

### 3. Live Solana Long-Tail Radar (Trending & Just-Launched Pools)
![Live Solana Radar](docs/screenshots/03_live_radar_new_pools.png)

### 4. Long-Tail Memecoin Check (FARTCOIN)
![Long-Tail Verdict](docs/screenshots/04_longtail_risk_verdict.png)

---

## How CoinGecko API Is Used

CoinGecko API drives every core screen and safety calculation in TailCheck (see [`src/lib/coingecko.ts`](src/lib/coingecko.ts) and [`src/lib/analyzer.ts`](src/lib/analyzer.ts)):

| Feature | CoinGecko API Endpoint |
|---|---|
| Live SOL/USD & BTC/USD macro ticker | `/simple/price?ids=solana,bitcoin&vs_currencies=usd&include_24hr_change=true` |
| Token security & holder distribution (`mint_authority`, `freeze_authority`, `gt_score`, `holders`, `developer_holding_percentage`) | `/networks/solana/tokens/{address}/info` |
| Top Solana DEX pools (liquidity USD, FDV, pool age, 1h & 24h buy/sell transactions) | `/networks/solana/tokens/{address}/pools?include=base_token` |
| Interactive 48h hourly price & volume chart | `/networks/solana/pools/{pool_address}/ohlcv/hour?aggregate=1&limit=48` |
| Live recent onchain swaps feed | `/networks/solana/pools/{pool_address}/trades` |
| Live Solana Long-Tail Radar (Trending & Just Launched) | `/networks/solana/trending_pools` & `/networks/solana/new_pools` |
| Symbol & name search across Solana pools | `/search/pools?query={q}&network=solana` |

### Dual-Mode Support (Zero-Setup Public + Analyst/Pro 500 RPM)
- **Out-of-the-box Public Mode:** Judges and users can test the live deployment immediately with zero API key required (backed by a 90s in-memory TTL cache and graceful fallback for newly launched unindexed tokens).
- **CoinGecko Analyst / Pro Mode:** Click **"API Mode"** in the top bar (or set `VITE_COINGECKO_API_KEY` in `.env.local`) to route all requests through `https://pro-api.coingecko.com/api/v3/onchain/...` with the `x-cg-pro-api-key` header. Keys are stored only in browser `localStorage` and **never committed to Git**.

> **Data Attribution:** Market and Solana onchain data powered by [CoinGecko API](https://www.coingecko.com/en/api). Supplementary SPL token risk flags (LP lock % and metadata mutability) are fetched from RugCheck.

---

## How Solana Is Used

- **Solana Onchain Token & Pool Verification:** Evaluates native Solana SPL token mints (`solana` network ID), mint/freeze authorities, pool creation ages across Meteora, Orca, Raydium, and Pump.fun, and live Solscan transaction/token links (`https://solscan.io/token/...` and `https://solscan.io/tx/...`).
- **Solana Browser Wallet Integration:** Native connection for **Phantom**, **Solflare**, and **Backpack** (`src/lib/solanaWallet.ts`) directly from the header.
- **Jupiter Preflight Integration:** Generates direct `SOL → Token` Jupiter swap links (`https://jup.ag/swap/SOL-{mint}`) protected by an explicit high-risk confirmation modal whenever critical red flags are triggered.
- **Deep-Linkable Pre-Swap Checks:** Supports `?mint=<SOLANA_MINT_ADDRESS>` URL parameters for instant sharing.

---

## Local Setup

### Prerequisites
- Node.js 20+ and npm 10+

### Run Locally
```bash
git clone https://github.com/renqingwei0820/tailcheck-solana.git
cd tailcheck-solana
cp .env.example .env.local   # Optional: add your CoinGecko Analyst/Pro API key
npm install
npm run dev
```

### Build for Production
```bash
npm run build
npm run preview
```

---

## Disclaimer

TailCheck provides informational onchain safety summaries only and is not financial advice. Always verify smart contracts and pool liquidity before trading.
