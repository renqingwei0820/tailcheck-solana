import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bookmark,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Flame,
  KeyRound,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { OhlcvChart } from './components/OhlcvChart';
import { buildPlainTextShare } from './lib/analyzer';
import { downloadSafetyCardPng } from './lib/cardExport';
import {
  fetchSolMarketContext,
  fetchSolanaPools,
  fetchTokenReport,
  getSavedApiKey,
  searchSolanaPools,
  setSavedApiKey,
} from './lib/coingecko';
import {
  formatAge,
  formatCount,
  formatPct,
  formatUsd,
  isLikelySolanaAddress,
  shortAddr,
  timeAgo,
} from './lib/format';
import {
  connectSolanaWallet,
  disconnectSolanaWallet,
  jupiterSwapUrl,
  solscanTokenUrl,
  solscanTxUrl,
  type ConnectedSolanaWallet,
} from './lib/solanaWallet';
import type {
  PoolData,
  SavedWatchItem,
  SolMarketContext,
  TokenReport,
} from './types/tailcheck';

const QUICK_TOKENS = [
  { label: 'JUP', name: 'Jupiter', mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN' },
  { label: 'BONK', name: 'Bonk', mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
  { label: 'WIF', name: 'dogwifhat', mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm' },
  { label: 'RAY', name: 'Raydium', mint: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R' },
  { label: 'PYTH', name: 'Pyth Network', mint: 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3' },
  { label: 'FARTCOIN', name: 'Fartcoin', mint: '9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump' },
  { label: 'POPCAT', name: 'Popcat', mint: '7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr' },
];

const WATCHLIST_KEY = 'tailcheck_watchlist_v1';

function loadWatchlist(): SavedWatchItem[] {
  try {
    const raw = localStorage.getItem(WATCHLIST_KEY);
    return raw ? (JSON.parse(raw) as SavedWatchItem[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PoolData[]>([]);
  const [searching, setSearching] = useState(false);

  const [activeMint, setActiveMint] = useState(QUICK_TOKENS[0].mint);
  const [report, setReport] = useState<TokenReport | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [market, setMarket] = useState<SolMarketContext | null>(null);
  const [radarTab, setRadarTab] = useState<'trending' | 'new' | 'saved'>('trending');
  const [trendingPools, setTrendingPools] = useState<PoolData[]>([]);
  const [newPools, setNewPools] = useState<PoolData[]>([]);
  const [loadingRadar, setLoadingRadar] = useState(false);
  const [watchlist, setWatchlist] = useState<SavedWatchItem[]>(() => loadWatchlist());

  const [wallet, setWallet] = useState<ConnectedSolanaWallet | null>(null);
  const [walletNote, setWalletNote] = useState<string | null>(null);

  const [copiedVerdict, setCopiedVerdict] = useState(false);
  const [copiedMint, setCopiedMint] = useState(false);
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [apiKeyDraft, setApiKeyDraft] = useState(() => getSavedApiKey());
  const [hasProKey, setHasProKey] = useState(() => Boolean(getSavedApiKey()));
  const [showRiskGate, setShowRiskGate] = useState(false);

  const runCheck = useCallback(async (mint: string) => {
    const clean = mint.trim();
    if (!clean) return;
    setActiveMint(clean);
    setSearchResults([]);
    setLoadingReport(true);
    setErrorMsg(null);
    try {
      const rep = await fetchTokenReport(clean);
      setReport(rep);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Could not fetch live CoinGecko data for ${shortAddr(clean, 6, 6)}: ${err.message}. Wait a moment or add a CoinGecko Analyst API key in Settings.`
          : 'Failed to load token safety data.'
      );
    } finally {
      setLoadingReport(false);
    }
  }, []);

  // Load initial market ticker, default JUP check, and live trending Solana pools
  useEffect(() => {
    // Support ?mint=<solana_address> deep linking for shareable links
    const params = new URLSearchParams(window.location.search);
    const urlMint = params.get('mint');
    const initialMint = urlMint && isLikelySolanaAddress(urlMint) ? urlMint : QUICK_TOKENS[0].mint;

    runCheck(initialMint);
    fetchSolMarketContext().then(setMarket).catch(() => {});

    setLoadingRadar(true);
    fetchSolanaPools('trending')
      .then(setTrendingPools)
      .catch(() => {})
      .finally(() => setLoadingRadar(false));
  }, [runCheck]);

  // Lazy load newly launched pools when user clicks the "Just Launched" tab
  useEffect(() => {
    if (radarTab === 'new' && newPools.length === 0) {
      setLoadingRadar(true);
      fetchSolanaPools('new')
        .then(setNewPools)
        .catch(() => {})
        .finally(() => setLoadingRadar(false));
    }
  }, [radarTab, newPools.length]);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    if (isLikelySolanaAddress(q)) {
      runCheck(q);
      return;
    }
    setSearching(true);
    setErrorMsg(null);
    try {
      const results = await searchSolanaPools(q);
      if (results.length === 0) {
        setErrorMsg(`No Solana pools found matching "${q}". Try pasting the exact Solana mint address.`);
      } else {
        setSearchResults(results);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleWalletToggle = async () => {
    setWalletNote(null);
    if (wallet) {
      await disconnectSolanaWallet();
      setWallet(null);
      return;
    }
    try {
      const w = await connectSolanaWallet();
      setWallet(w);
    } catch (err) {
      setWalletNote(err instanceof Error ? err.message : 'Wallet connection canceled.');
    }
  };

  const handleCopyVerdict = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(buildPlainTextShare(report));
      setCopiedVerdict(true);
      setTimeout(() => setCopiedVerdict(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSaveWatch = () => {
    if (!report) return;
    const item: SavedWatchItem = {
      mint: report.info.address,
      symbol: report.info.symbol,
      name: report.info.name,
      score: report.verdict.score,
      level: report.verdict.level,
      priceUsd: report.topPool?.priceUsd ?? 0,
      checkedAt: new Date().toISOString(),
    };
    const next = [item, ...watchlist.filter((w) => w.mint !== item.mint)].slice(0, 20);
    setWatchlist(next);
    try {
      localStorage.setItem(WATCHLIST_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleSaveApiKey = () => {
    setSavedApiKey(apiKeyDraft);
    setHasProKey(Boolean(apiKeyDraft.trim()));
    setShowKeyModal(false);
    runCheck(activeMint);
  };

  const isSaved = Boolean(report && watchlist.some((w) => w.mint === report.info.address));

  const scoreAccent =
    report?.verdict.level === 'safe'
      ? '#14F195'
      : report?.verdict.level === 'caution'
      ? '#F59E0B'
      : '#F43F5E';

  const ringCircumference = 2 * Math.PI * 52;
  const ringOffset = report
    ? ringCircumference * (1 - report.verdict.score / 100)
    : ringCircumference;

  return (
    <div className="app-shell">
      {/* Top Bar */}
      <header className="topbar">
        <div className="brand-group">
          <div className="brand-logo">
            <ShieldCheck size={22} />
          </div>
          <div>
            <div className="brand-name">
              TailCheck <span className="brand-tag">Solana</span>
            </div>
            <div className="brand-sub">Plain-English Pre-Swap Safety Shield</div>
          </div>
        </div>

        <div className="topbar-right">
          {market && (
            <div className="ticker-pill mono">
              <span>SOL {formatUsd(market.solUsd, false)}</span>
              <span className={market.solChange24h >= 0 ? 'up' : 'down'}>
                {formatPct(market.solChange24h)}
              </span>
            </div>
          )}

          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noreferrer"
            className="cg-badge"
            title="Live market & Solana onchain data powered by CoinGecko API"
          >
            <Sparkles size={13} />
            Powered by CoinGecko API
          </a>

          <button className="btn" onClick={() => setShowKeyModal(true)} title="Configure CoinGecko Pro/Analyst API key">
            <KeyRound size={14} />
            {hasProKey ? 'Analyst API Active' : 'API Mode: Public'}
          </button>

          <button className="btn btn-wallet" onClick={handleWalletToggle}>
            <Wallet size={14} />
            {wallet ? `${wallet.providerName}: ${shortAddr(wallet.publicKey)}` : 'Connect Solana Wallet'}
          </button>
        </div>
      </header>

      {walletNote && (
        <div className="banner-error" style={{ marginTop: 12 }}>
          <AlertTriangle size={16} />
          <span>{walletNote}</span>
        </div>
      )}

      {/* Hero Pre-Swap Search */}
      <section className="hero">
        <h1>
          Check Any Solana Token <span>Before You Swap.</span>
        </h1>
        <p>
          Paste a Solana mint address or search by symbol. Get an instant plain-English verdict on
          mint &amp; freeze authorities, liquidity depth, pool age, holder concentration, and real-time sell pressure.
        </p>

        <div className="search-box-wrap">
          <form className="search-form" onSubmit={handleSearchSubmit}>
            <Search size={18} color="#94A3B8" />
            <input
              className="search-input"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (!e.target.value.trim()) setSearchResults([]);
              }}
              placeholder="Paste Solana mint address (e.g. JUPyiwr...vCN) or search symbol (BONK, WIF, FARTCOIN)..."
            />
            {query && (
              <button
                type="button"
                className="btn"
                style={{ padding: '6px 8px', border: 'none', background: 'transparent' }}
                onClick={() => {
                  setQuery('');
                  setSearchResults([]);
                }}
              >
                <X size={15} />
              </button>
            )}
            <button type="submit" className="btn btn-primary" disabled={searching || loadingReport}>
              {searching ? 'Searching...' : 'Run Check'}
            </button>
          </form>

          {searchResults.length > 0 && (
            <div className="search-dropdown">
              {searchResults.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="search-item"
                  onClick={() => {
                    setQuery(p.baseTokenAddress);
                    runCheck(p.baseTokenAddress);
                  }}
                >
                  <div>
                    <strong>{p.baseTokenSymbol}</strong>{' '}
                    <span className="muted">· {p.name} ({p.dexName})</span>
                    <div className="mono muted" style={{ fontSize: 11.5 }}>
                      {p.baseTokenAddress}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }} className="mono">
                    <div>{formatUsd(p.priceUsd, false)}</div>
                    <div className="muted" style={{ fontSize: 11.5 }}>
                      Liq {formatUsd(p.reserveUsd)}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="quick-chips">
          {QUICK_TOKENS.map((t) => (
            <button
              key={t.mint}
              type="button"
              className={`chip ${activeMint === t.mint ? 'active' : ''}`}
              onClick={() => {
                setQuery('');
                runCheck(t.mint);
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      {errorMsg && (
        <div className="banner-error">
          <ShieldAlert size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Main Report View */}
      {loadingReport && !report && (
        <div className="loading-box">
          <RefreshCw size={24} style={{ marginBottom: 10 }} />
          <div>Querying CoinGecko Onchain API &amp; Solana DEX pools...</div>
        </div>
      )}

      {report && (
        <>
          {/* Verdict Hero Card */}
          <section className={`card verdict-card ${report.verdict.level}`}>
            <div>
              <div className="token-head">
                {report.info.imageUrl && (
                  <img
                    src={report.info.imageUrl}
                    alt={report.info.symbol}
                    className="token-avatar"
                  />
                )}
                <div>
                  <div className="token-title">
                    <span>{report.info.name}</span>
                    <span className="symbol-pill">{report.info.symbol}</span>
                    <span className={`verdict-pill ${report.verdict.level}`}>
                      {report.verdict.level === 'safe' ? (
                        <CheckCircle2 size={13} />
                      ) : (
                        <AlertTriangle size={13} />
                      )}
                      {report.verdict.badgeText}
                    </span>
                  </div>
                  <div className="mint-row">
                    <span className="mono">{shortAddr(report.info.address, 8, 8)}</span>
                    <button
                      className="btn"
                      style={{ padding: '2px 8px', fontSize: 11.5 }}
                      onClick={() => {
                        navigator.clipboard.writeText(report.info.address);
                        setCopiedMint(true);
                        setTimeout(() => setCopiedMint(false), 1500);
                      }}
                    >
                      {copiedMint ? <Check size={12} /> : <Copy size={12} />}
                      {copiedMint ? 'Copied' : 'Copy Mint'}
                    </button>
                    <a
                      href={solscanTokenUrl(report.info.address)}
                      target="_blank"
                      rel="noreferrer"
                      className="muted"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    >
                      Solscan <ExternalLink size={12} />
                    </a>
                    {report.info.gtVerified && (
                      <span style={{ color: '#14F195', fontWeight: 600 }}>✓ CoinGecko Verified</span>
                    )}
                    {loadingReport && <span style={{ color: '#06B6D4' }}>Refreshing…</span>}
                  </div>
                </div>
              </div>

              <div className="verdict-summary">{report.verdict.summary}</div>

              <div className="price-strip">
                <div className="stat-mini">
                  <span className="lbl">Live Price</span>
                  <span className="val mono">
                    {formatUsd(report.topPool?.priceUsd, false)}{' '}
                    <span
                      style={{ fontSize: 13 }}
                      className={(report.topPool?.priceChangeH24 ?? 0) >= 0 ? 'up' : 'down'}
                    >
                      {formatPct(report.topPool?.priceChangeH24)}
                    </span>
                  </span>
                </div>
                <div className="stat-mini">
                  <span className="lbl">Top Pools Liquidity</span>
                  <span className="val mono">{formatUsd(report.verdict.totalLiquidityUsd)}</span>
                </div>
                <div className="stat-mini">
                  <span className="lbl">24h DEX Volume</span>
                  <span className="val mono">{formatUsd(report.topPool?.volumeH24)}</span>
                </div>
                <div className="stat-mini">
                  <span className="lbl">FDV</span>
                  <span className="val mono">{formatUsd(report.topPool?.fdvUsd)}</span>
                </div>
                <div className="stat-mini">
                  <span className="lbl">Holders</span>
                  <span className="val mono">{formatCount(report.info.holders?.count)}</span>
                </div>
              </div>

              <div className="action-row">
                {report.verdict.level === 'danger' ? (
                  <button className="btn btn-danger" onClick={() => setShowRiskGate(true)}>
                    <ShieldAlert size={15} />
                    Swap on Jupiter (High Risk Warning)
                  </button>
                ) : (
                  <a
                    href={jupiterSwapUrl(report.info.address)}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-primary"
                  >
                    Open in Jupiter Swap
                    <ArrowUpRight size={15} />
                  </a>
                )}

                <button className="btn" onClick={handleCopyVerdict}>
                  {copiedVerdict ? <Check size={14} /> : <Copy size={14} />}
                  {copiedVerdict ? 'Verdict Copied!' : 'Copy Plain-English Verdict'}
                </button>

                <button className="btn" onClick={() => downloadSafetyCardPng(report)}>
                  <Download size={14} />
                  Download PNG Card
                </button>

                <button className="btn" onClick={handleSaveWatch}>
                  <Bookmark size={14} />
                  {isSaved ? 'Saved' : 'Save Check'}
                </button>

                <button className="btn" onClick={() => runCheck(report.info.address)} disabled={loadingReport}>
                  <RefreshCw size={14} />
                  Refresh
                </button>
              </div>
            </div>

            {/* Right Score Ring */}
            <div className="score-box">
              <div className="score-ring-wrap">
                <svg width="124" height="124" viewBox="0 0 124 124">
                  <circle
                    cx="62"
                    cy="62"
                    r="52"
                    fill="none"
                    stroke="rgba(148,163,184,0.15)"
                    strokeWidth="10"
                  />
                  <circle
                    cx="62"
                    cy="62"
                    r="52"
                    fill="none"
                    stroke={scoreAccent}
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    transform="rotate(-90 62 62)"
                  />
                </svg>
                <div className="score-ring-text">
                  <span className="score-num mono" style={{ color: scoreAccent }}>
                    {report.verdict.score}
                  </span>
                  <span className="score-of">/ 100</span>
                </div>
              </div>
              <div className="gt-meta">
                {report.info.gtScore !== null && (
                  <div>
                    CoinGecko GT Score: <strong className="mono">{report.info.gtScore.toFixed(1)}</strong>
                  </div>
                )}
                {report.rugCheck?.lpLockedPct !== null && report.rugCheck?.lpLockedPct !== undefined && (
                  <div>
                    LP Locked: <strong className="mono">{report.rugCheck.lpLockedPct.toFixed(1)}%</strong>
                  </div>
                )}
                <div style={{ marginTop: 4, fontSize: 11 }}>
                  Mode: {report.apiMode === 'pro' ? 'CoinGecko Analyst/Pro' : 'CoinGecko Onchain Public'}
                </div>
              </div>
            </div>
          </section>

          {/* 6 Plain-English Pre-Swap Checks */}
          <div className="section-title">
            <span>6 Pre-Swap Safety Checks (Traceable to Live Data)</span>
            <span className="muted" style={{ fontSize: 12, fontWeight: 500 }}>
              Updated {timeAgo(report.fetchedAt)}
            </span>
          </div>

          <section className="checks-grid">
            {report.verdict.checks.map((c) => (
              <div key={c.id} className={`check-card ${c.status}`}>
                <div className="check-top">
                  <span className="check-label">{c.label}</span>
                  <span className={`verdict-pill ${c.status}`}>{c.metricValue}</span>
                </div>
                <div className="check-headline">{c.headline}</div>
                <div className="check-desc">{c.plainEnglish}</div>
                <div className="check-src">Source: {c.source}</div>
              </div>
            ))}
          </section>

          {/* Chart + Order Flow & Holder Concentration */}
          <section className="two-col">
            <div className="card">
              <OhlcvChart candles={report.ohlcv} symbol={report.info.symbol} />
            </div>

            <div className="card">
              <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 14 }}>
                Order Flow &amp; Supply Distribution
              </div>

              {/* 24h Buy vs Sell bar */}
              <div className="bar-group">
                <div className="bar-label-row">
                  <span className="up strong">
                    24h Buys: {Math.round(100 - report.verdict.sellPressure24hPct)}% (
                    {report.topPool?.txH24.buys.toLocaleString() ?? 0})
                  </span>
                  <span className="down strong">
                    Sells: {Math.round(report.verdict.sellPressure24hPct)}% (
                    {report.topPool?.txH24.sells.toLocaleString() ?? 0})
                  </span>
                </div>
                <div className="split-bar">
                  <div
                    className="bar-buy"
                    style={{ width: `${100 - report.verdict.sellPressure24hPct}%` }}
                  />
                  <div
                    className="bar-sell"
                    style={{ width: `${report.verdict.sellPressure24hPct}%` }}
                  />
                </div>
              </div>

              {/* 1h Buy vs Sell bar */}
              <div className="bar-group">
                <div className="bar-label-row">
                  <span className="muted">
                    1h Buys: {Math.round(100 - report.verdict.sellPressure1hPct)}% (
                    {report.topPool?.txH1.buys ?? 0})
                  </span>
                  <span className="muted">
                    1h Sells: {Math.round(report.verdict.sellPressure1hPct)}% (
                    {report.topPool?.txH1.sells ?? 0})
                  </span>
                </div>
                <div className="split-bar">
                  <div
                    className="bar-buy"
                    style={{ width: `${100 - report.verdict.sellPressure1hPct}%` }}
                  />
                  <div
                    className="bar-sell"
                    style={{ width: `${report.verdict.sellPressure1hPct}%` }}
                  />
                </div>
              </div>

              {/* Holder distribution */}
              {report.info.holders && report.info.holders.top10 !== null && (
                <div className="bar-group">
                  <div className="bar-label-row">
                    <span className="strong">Holder Concentration</span>
                    <span className="muted mono">{formatCount(report.info.holders.count)} wallets</span>
                  </div>
                  <div className="split-bar">
                    <div className="bar-top10" style={{ width: `${report.info.holders.top10}%` }} />
                    <div
                      className="bar-mid"
                      style={{
                        width: `${(report.info.holders.top11To20 ?? 0) + (report.info.holders.top21To40 ?? 0)}%`,
                      }}
                    />
                    <div className="bar-rest" style={{ width: `${report.info.holders.rest ?? 0}%` }} />
                  </div>
                  <div className="bar-label-row" style={{ marginTop: 6, fontSize: 11.5 }}>
                    <span style={{ color: '#F59E0B' }}>
                      Top 10: {report.info.holders.top10.toFixed(1)}%
                    </span>
                    <span style={{ color: '#06B6D4' }}>
                      #11–40:{' '}
                      {((report.info.holders.top11To20 ?? 0) + (report.info.holders.top21To40 ?? 0)).toFixed(1)}%
                    </span>
                    <span style={{ color: '#14F195' }}>
                      Rest: {(report.info.holders.rest ?? 0).toFixed(1)}%
                    </span>
                  </div>
                </div>
              )}

              {/* RugCheck SPL Alerts */}
              {report.rugCheck && report.rugCheck.risks.length > 0 && (
                <div className="rug-list">
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#94A3B8' }}>
                    Solana SPL Onchain Risk Flags (RugCheck)
                  </div>
                  {report.rugCheck.risks.slice(0, 3).map((rk, i) => (
                    <div key={i} className={`rug-item ${rk.level === 'danger' ? 'danger' : ''}`}>
                      <strong>{rk.name}</strong>
                      {rk.description ? ` — ${rk.description}` : ''}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Top Solana Pools + Live Recent Swaps */}
          <section className="two-col">
            <div className="card">
              <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>
                Top Solana Liquidity Pools ({report.pools.length})
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Pool / DEX</th>
                      <th>Liquidity</th>
                      <th>24h Vol</th>
                      <th>Age</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.pools.slice(0, 6).map((p) => {
                      const d = p.poolCreatedAt
                        ? Math.max(0, (Date.now() - Date.parse(p.poolCreatedAt)) / 86_400_000)
                        : null;
                      return (
                        <tr key={p.id}>
                          <td>
                            <div className="strong">{p.name}</div>
                            <div className="muted" style={{ fontSize: 11.5 }}>
                              {p.dexName} · {shortAddr(p.address)}
                            </div>
                          </td>
                          <td className="mono strong">{formatUsd(p.reserveUsd)}</td>
                          <td className="mono">{formatUsd(p.volumeH24)}</td>
                          <td className="muted">{formatAge(d)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card">
              <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>
                Recent Onchain Swaps (Top Pool)
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Side</th>
                      <th>Size (USD)</th>
                      <th>Trader</th>
                      <th>Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.trades.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="muted">
                          No recent trades returned for this pool.
                        </td>
                      </tr>
                    ) : (
                      report.trades.slice(0, 8).map((tr, idx) => (
                        <tr key={`${tr.txHash}-${idx}`}>
                          <td>
                            <span className={tr.kind === 'buy' ? 'up strong' : 'down strong'}>
                              {tr.kind.toUpperCase()}
                            </span>
                          </td>
                          <td className="mono">{formatUsd(tr.volumeUsd, false)}</td>
                          <td className="mono muted">
                            <a
                              href={solscanTxUrl(tr.txHash)}
                              target="_blank"
                              rel="noreferrer"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            >
                              {shortAddr(tr.trader)} <ExternalLink size={11} />
                            </a>
                          </td>
                          <td className="muted">{timeAgo(tr.timestamp)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </>
      )}

      {/* Live Solana Long-Tail Radar */}
      <div className="section-title" style={{ marginTop: 32 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <Flame size={18} color="#14F195" />
          Live Solana Long-Tail Radar (Click Any Token to Run Pre-Swap Check)
        </span>
        <div className="tabs">
          <button
            className={`tab-btn ${radarTab === 'trending' ? 'active' : ''}`}
            onClick={() => setRadarTab('trending')}
          >
            🔥 Trending Pools
          </button>
          <button
            className={`tab-btn ${radarTab === 'new' ? 'active' : ''}`}
            onClick={() => setRadarTab('new')}
          >
            🆕 Just Launched
          </button>
          <button
            className={`tab-btn ${radarTab === 'saved' ? 'active' : ''}`}
            onClick={() => setRadarTab('saved')}
          >
            ⭐ Saved ({watchlist.length})
          </button>
        </div>
      </div>

      <section className="card">
        {radarTab === 'saved' ? (
          watchlist.length === 0 ? (
            <div className="muted" style={{ padding: '20px 0', textAlign: 'center' }}>
              No saved token checks yet. Click “Save Check” on any token verdict above.
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Token</th>
                    <th>Score</th>
                    <th>Price at Check</th>
                    <th>Checked</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {watchlist.map((w) => (
                    <tr
                      key={w.mint}
                      className="clickable-row"
                      onClick={() => {
                        runCheck(w.mint);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                    >
                      <td>
                        <div className="strong">
                          {w.name} ({w.symbol})
                        </div>
                        <div className="mono muted" style={{ fontSize: 11.5 }}>
                          {shortAddr(w.mint, 6, 6)}
                        </div>
                      </td>
                      <td>
                        <span className={`verdict-pill ${w.level}`}>{w.score}/100</span>
                      </td>
                      <td className="mono">{formatUsd(w.priceUsd, false)}</td>
                      <td className="muted">{timeAgo(w.checkedAt)}</td>
                      <td>
                        <span style={{ color: '#14F195', fontWeight: 700 }}>Re-check →</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : loadingRadar ? (
          <div className="muted" style={{ padding: '24px 0', textAlign: 'center' }}>
            Loading live Solana pools from CoinGecko Onchain API...
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Token / Pool</th>
                  <th>Price</th>
                  <th>24h</th>
                  <th>Liquidity</th>
                  <th>24h Vol</th>
                  <th>24h Flow</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {(radarTab === 'trending' ? trendingPools : newPools).map((p) => {
                  const tot = p.txH24.buys + p.txH24.sells;
                  const buyPct = tot > 0 ? Math.round((p.txH24.buys / tot) * 100) : 50;
                  return (
                    <tr
                      key={p.id}
                      className="clickable-row"
                      onClick={() => {
                        if (p.baseTokenAddress) {
                          runCheck(p.baseTokenAddress);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }
                      }}
                    >
                      <td>
                        <div className="strong">
                          {p.baseTokenSymbol}{' '}
                          <span className="muted" style={{ fontWeight: 500 }}>
                            · {p.dexName}
                          </span>
                        </div>
                        <div className="mono muted" style={{ fontSize: 11.5 }}>
                          {p.name} · {shortAddr(p.baseTokenAddress)}
                        </div>
                      </td>
                      <td className="mono strong">{formatUsd(p.priceUsd, false)}</td>
                      <td className={`mono ${p.priceChangeH24 >= 0 ? 'up' : 'down'}`}>
                        {formatPct(p.priceChangeH24)}
                      </td>
                      <td className="mono">{formatUsd(p.reserveUsd)}</td>
                      <td className="mono">{formatUsd(p.volumeH24)}</td>
                      <td className="mono">
                        <span className={buyPct >= 50 ? 'up' : 'down'}>{buyPct}% buys</span>
                      </td>
                      <td>
                        <span style={{ color: '#14F195', fontWeight: 700 }}>Check →</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Footer with Mandatory CoinGecko API Attribution */}
      <footer className="footer">
        <div>
          Market &amp; Solana onchain data powered by{' '}
          <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">
            CoinGecko API
          </a>{' '}
          · Supplementary SPL flags by RugCheck. Informational safety checks only — never financial advice.
        </div>
        <div>Built for the CoinGecko API × Superteam Solana Long Tail Hackathon</div>
      </footer>

      {/* CoinGecko API Key Settings Modal */}
      {showKeyModal && (
        <div className="modal-backdrop" onClick={() => setShowKeyModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3>CoinGecko API Mode</h3>
            <p>
              TailCheck works out-of-the-box with CoinGecko’s public onchain endpoints. If you have a{' '}
              <strong>CoinGecko Analyst / Pro API key</strong> (500 RPM), paste it below to route requests through{' '}
              <code>pro-api.coingecko.com/api/v3/onchain</code>. Stored strictly in your browser’s{' '}
              <code>localStorage</code>.
            </p>
            <input
              type="password"
              className="field-input mono"
              value={apiKeyDraft}
              onChange={(e) => setApiKeyDraft(e.target.value)}
              placeholder="CG-xxxxxxxxxxxxxxxxxxxxxxxx (leave empty for public mode)"
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button className="btn" onClick={() => setShowKeyModal(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={handleSaveApiKey}>
                Save &amp; Refresh
              </button>
            </div>
          </div>
        </div>
      )}

      {/* High-Risk Jupiter Preflight Warning Modal */}
      {showRiskGate && report && (
        <div className="modal-backdrop" onClick={() => setShowRiskGate(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ color: '#FDA4AF', display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldAlert size={20} /> High-Risk Token Warning
            </h3>
            <p>
              <strong>
                {report.info.name} ({report.info.symbol})
              </strong>{' '}
              scored <strong>{report.verdict.score}/100</strong> with critical safety warnings:
            </p>
            <div className="rug-list" style={{ marginBottom: 18 }}>
              {report.verdict.checks
                .filter((c) => c.status === 'danger')
                .map((c) => (
                  <div key={c.id} className="rug-item danger">
                    <strong>{c.label}:</strong> {c.plainEnglish}
                  </div>
                ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button className="btn" onClick={() => setShowRiskGate(false)}>
                Stay Safe (Cancel)
              </button>
              <a
                href={jupiterSwapUrl(report.info.address)}
                target="_blank"
                rel="noreferrer"
                className="btn btn-danger"
                onClick={() => setShowRiskGate(false)}
              >
                I Understand — Open Jupiter
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
