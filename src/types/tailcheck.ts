export type RiskLevel = 'safe' | 'caution' | 'danger' | 'unknown';

export interface HolderDistribution {
  count: number | null;
  top10: number | null;
  top11To20: number | null;
  top21To40: number | null;
  rest: number | null;
  lastUpdated: string | null;
}

export interface TokenInfo {
  address: string;
  name: string;
  symbol: string;
  decimals: number | null;
  imageUrl: string | null;
  coingeckoCoinId: string | null;
  description: string | null;
  websites: string[];
  twitterHandle: string | null;
  telegramHandle: string | null;
  discordUrl: string | null;
  gtScore: number | null;
  gtScoreDetails: {
    pool?: number;
    transaction?: number;
    creation?: number;
    info?: number;
    holders?: number;
  } | null;
  gtVerified: boolean;
  categories: string[];
  holders: HolderDistribution | null;
  mintAuthority: string | null; // 'no' | 'yes' | null
  freezeAuthority: string | null; // 'no' | 'yes' | null
  isHoneypot: string | null;
  developerHoldingPct: number | null;
}

export interface TxWindow {
  buys: number;
  sells: number;
  buyers: number;
  sellers: number;
}

export interface PoolData {
  id: string;
  address: string;
  name: string;
  dexName: string;
  baseTokenAddress: string;
  baseTokenSymbol: string;
  baseTokenImage?: string | null;
  priceUsd: number;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  reserveUsd: number;
  poolCreatedAt: string | null;
  priceChangeH1: number;
  priceChangeH6: number;
  priceChangeH24: number;
  volumeH1: number;
  volumeH24: number;
  txM5: TxWindow;
  txH1: TxWindow;
  txH24: TxWindow;
}

export interface OhlcvCandle {
  timestamp: number; // unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface TradeItem {
  txHash: string;
  timestamp: string;
  kind: 'buy' | 'sell';
  volumeUsd: number;
  fromAmount: number;
  toAmount: number;
  trader: string;
}

export interface RugCheckSummary {
  score: number | null;
  scoreNormalised: number | null;
  lpLockedPct: number | null;
  tokenProgram: string | null;
  risks: Array<{
    name: string;
    description: string;
    level: string;
    value?: string;
  }>;
}

export interface RiskCheckItem {
  id: string;
  label: string;
  status: RiskLevel;
  headline: string;
  plainEnglish: string;
  metricValue: string;
  source: string;
}

export interface TokenVerdict {
  score: number; // 0 - 100
  level: RiskLevel;
  badgeText: string;
  summary: string;
  checks: RiskCheckItem[];
  sellPressure24hPct: number; // 0 - 100 (% of trades that are sells)
  sellPressure1hPct: number;
  poolAgeDays: number | null;
  totalLiquidityUsd: number;
  fdvToLiquidityRatio: number | null;
}

export interface TokenReport {
  mint: string;
  fetchedAt: string;
  apiMode: 'public' | 'pro';
  info: TokenInfo;
  pools: PoolData[];
  topPool: PoolData | null;
  ohlcv: OhlcvCandle[];
  trades: TradeItem[];
  rugCheck: RugCheckSummary | null;
  verdict: TokenVerdict;
}

export interface SolMarketContext {
  solUsd: number;
  solChange24h: number;
  btcUsd: number;
  btcChange24h: number;
}

export interface SavedWatchItem {
  mint: string;
  symbol: string;
  name: string;
  score: number;
  level: RiskLevel;
  priceUsd: number;
  checkedAt: string;
}
