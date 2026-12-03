import type {
  OhlcvCandle,
  PoolData,
  RugCheckSummary,
  SolMarketContext,
  TokenInfo,
  TokenReport,
  TradeItem,
} from '../types/tailcheck';
import { analyzeToken } from './analyzer';

const KEY_STORAGE = 'tailcheck_cg_api_key';
const CACHE_TTL_MS = 90_000;

interface CacheEntry<T> {
  ts: number;
  data: T;
}

const memCache = new Map<string, CacheEntry<unknown>>();

export function getSavedApiKey(): string {
  const envKey = (import.meta.env.VITE_COINGECKO_API_KEY as string | undefined)?.trim();
  if (envKey) return envKey;
  try {
    return localStorage.getItem(KEY_STORAGE)?.trim() || '';
  } catch {
    return '';
  }
}

export function setSavedApiKey(key: string): void {
  try {
    const clean = key.trim();
    if (clean) localStorage.setItem(KEY_STORAGE, clean);
    else localStorage.removeItem(KEY_STORAGE);
    memCache.clear();
  } catch {
    // ignore storage quota errors
  }
}

function getOnchainBase(apiKey: string): string {
  return apiKey
    ? 'https://pro-api.coingecko.com/api/v3/onchain'
    : 'https://api.geckoterminal.com/api/v2';
}

function getMarketBase(apiKey: string): string {
  return apiKey
    ? 'https://pro-api.coingecko.com/api/v3'
    : 'https://api.coingecko.com/api/v3';
}

async function fetchJson<T>(url: string, apiKey = '', retries = 1): Promise<T> {
  const cacheKey = `${apiKey ? 'pro:' : 'pub:'}${url}`;
  const hit = memCache.get(cacheKey);
  if (hit && Date.now() - hit.ts < CACHE_TTL_MS) {
    return hit.data as T;
  }

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (apiKey) {
    headers['x-cg-pro-api-key'] = apiKey;
  }

  const res = await fetch(url, { headers });
  if (res.status === 429 && retries > 0) {
    await new Promise((r) => setTimeout(r, 1400));
    return fetchJson<T>(url, apiKey, retries - 1);
  }
  if (!res.ok) {
    throw new Error(`API ${res.status} (${res.statusText})`);
  }
  const data = (await res.json()) as T;
  memCache.set(cacheKey, { ts: Date.now(), data });
  return data;
}

function parseNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function parseNullableNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function parsePool(raw: any, includedMap: Map<string, any>): PoolData {
  const a = raw.attributes || {};
  const rel = raw.relationships || {};
  const dexId: string = rel.dex?.data?.id || 'solana-dex';
  const baseId: string = rel.base_token?.data?.id || '';
  const baseMint = baseId.replace(/^solana_/, '');
  const baseInc = includedMap.get(baseId)?.attributes;

  const dexName = dexId
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const tx = a.transactions || {};
  const getWin = (k: string) => ({
    buys: parseNum(tx[k]?.buys),
    sells: parseNum(tx[k]?.sells),
    buyers: parseNum(tx[k]?.buyers),
    sellers: parseNum(tx[k]?.sellers),
  });

  const nameStr: string = a.name || 'SOL Pool';
  const baseSym = baseInc?.symbol || nameStr.split('/')[0]?.trim() || 'TOKEN';

  return {
    id: raw.id || a.address,
    address: a.address || '',
    name: nameStr,
    dexName,
    baseTokenAddress: baseMint,
    baseTokenSymbol: baseSym,
    baseTokenImage: baseInc?.image_url || null,
    priceUsd: parseNum(a.base_token_price_usd ?? a.token_price_usd),
    fdvUsd: parseNullableNum(a.fdv_usd),
    marketCapUsd: parseNullableNum(a.market_cap_usd),
    reserveUsd: parseNum(a.reserve_in_usd),
    poolCreatedAt: a.pool_created_at || null,
    priceChangeH1: parseNum(a.price_change_percentage?.h1),
    priceChangeH6: parseNum(a.price_change_percentage?.h6),
    priceChangeH24: parseNum(a.price_change_percentage?.h24),
    volumeH1: parseNum(a.volume_usd?.h1),
    volumeH24: parseNum(a.volume_usd?.h24),
    txM5: getWin('m5'),
    txH1: getWin('h1'),
    txH24: getWin('h24'),
  };
}

export async function fetchSolMarketContext(): Promise<SolMarketContext> {
  const apiKey = getSavedApiKey();
  const base = getMarketBase(apiKey);
  const data = await fetchJson<any>(
    `${base}/simple/price?ids=solana,bitcoin&vs_currencies=usd&include_24hr_change=true`,
    apiKey
  );
  return {
    solUsd: parseNum(data?.solana?.usd),
    solChange24h: parseNum(data?.solana?.usd_24h_change),
    btcUsd: parseNum(data?.bitcoin?.usd),
    btcChange24h: parseNum(data?.bitcoin?.usd_24h_change),
  };
}

export async function fetchSolanaPools(kind: 'trending' | 'new'): Promise<PoolData[]> {
  const apiKey = getSavedApiKey();
  const base = getOnchainBase(apiKey);
  const endpoint = kind === 'trending' ? 'trending_pools' : 'new_pools';
  const res = await fetchJson<any>(
    `${base}/networks/solana/${endpoint}?include=base_token&page=1`,
    apiKey
  );
  const incMap = new Map<string, any>();
  for (const item of res?.included || []) {
    if (item?.id) incMap.set(item.id, item);
  }
  return (res?.data || []).slice(0, 12).map((p: any) => parsePool(p, incMap));
}

export async function searchSolanaPools(query: string): Promise<PoolData[]> {
  const apiKey = getSavedApiKey();
  const base = getOnchainBase(apiKey);
  const q = encodeURIComponent(query.trim());
  const res = await fetchJson<any>(
    `${base}/search/pools?query=${q}&network=solana&include=base_token&page=1`,
    apiKey
  );
  const incMap = new Map<string, any>();
  for (const item of res?.included || []) {
    if (item?.id) incMap.set(item.id, item);
  }
  return (res?.data || []).slice(0, 8).map((p: any) => parsePool(p, incMap));
}

async function fetchRugCheck(mint: string): Promise<RugCheckSummary | null> {
  try {
    const res = await fetchJson<any>(
      `https://api.rugcheck.xyz/v1/tokens/${encodeURIComponent(mint)}/report/summary`,
      '',
      0
    );
    return {
      score: parseNullableNum(res?.score),
      scoreNormalised: parseNullableNum(res?.score_normalised),
      lpLockedPct: parseNullableNum(res?.lpLockedPct),
      tokenProgram: res?.tokenProgram || null,
      risks: Array.isArray(res?.risks)
        ? res.risks.map((r: any) => ({
            name: String(r?.name || 'Risk Flag'),
            description: String(r?.description || ''),
            level: String(r?.level || 'warn'),
            value: r?.value ? String(r.value) : undefined,
          }))
        : [],
    };
  } catch {
    return null;
  }
}

export async function fetchTokenReport(mintInput: string): Promise<TokenReport> {
  const mint = mintInput.trim();
  const apiKey = getSavedApiKey();
  const base = getOnchainBase(apiKey);

  // Batch 1: Token Info (optional for brand-new unindexed pools) + Top Pools + RugCheck
  const [infoSettled, poolsSettled, rugCheck] = await Promise.all([
    fetchJson<any>(`${base}/networks/solana/tokens/${encodeURIComponent(mint)}/info`, apiKey)
      .then((v) => ({ ok: true as const, value: v }))
      .catch(() => ({ ok: false as const, value: null })),
    fetchJson<any>(`${base}/networks/solana/tokens/${encodeURIComponent(mint)}/pools?include=base_token&page=1`, apiKey)
      .then((v) => ({ ok: true as const, value: v }))
      .catch((e) => ({ ok: false as const, error: e })),
    fetchRugCheck(mint),
  ]);

  if (!infoSettled.ok && !poolsSettled.ok) {
    throw (poolsSettled as { ok: false; error: unknown }).error instanceof Error
      ? (poolsSettled as { ok: false; error: Error }).error
      : new Error('Token not found on Solana DEX pools');
  }

  const infoRes = infoSettled.ok ? infoSettled.value : null;
  const poolsRes = poolsSettled.ok ? poolsSettled.value : null;

  const incMap = new Map<string, any>();
  for (const item of poolsRes?.included || []) {
    if (item?.id) incMap.set(item.id, item);
  }
  const pools: PoolData[] = (poolsRes?.data || [])
    .slice(0, 8)
    .map((p: any) => parsePool(p, incMap))
    .sort((x: PoolData, y: PoolData) => y.reserveUsd - x.reserveUsd);

  const topPool = pools[0] || null;
  const fallbackBase = incMap.get(`solana_${mint}`)?.attributes || {};

  const a = infoRes?.data?.attributes || {};
  const holdersRaw = a.holders;
  const dist = holdersRaw?.distribution_percentage || {};

  const info: TokenInfo = {
    address: a.address || mint,
    name: a.name || fallbackBase.name || topPool?.baseTokenSymbol || 'Long-Tail Solana Token',
    symbol: a.symbol || fallbackBase.symbol || topPool?.baseTokenSymbol || 'TOKEN',
    decimals: parseNullableNum(a.decimals ?? fallbackBase.decimals),
    imageUrl: a.image_url || a.image?.large || fallbackBase.image_url || null,
    coingeckoCoinId: a.coingecko_coin_id || fallbackBase.coingecko_coin_id || null,
    description: a.description ? String(a.description).trim() : null,
    websites: Array.isArray(a.websites) ? a.websites : [],
    twitterHandle: a.twitter_handle || null,
    telegramHandle: a.telegram_handle || null,
    discordUrl: a.discord_url || null,
    gtScore: parseNullableNum(a.gt_score),
    gtScoreDetails: a.gt_score_details || null,
    gtVerified: Boolean(a.gt_verified),
    categories: Array.isArray(a.categories) ? a.categories : [],
    holders: holdersRaw
      ? {
          count: parseNullableNum(holdersRaw.count),
          top10: parseNullableNum(dist.top_10),
          top11To20: parseNullableNum(dist['11_20']),
          top21To40: parseNullableNum(dist['21_40']),
          rest: parseNullableNum(dist.rest),
          lastUpdated: holdersRaw.last_updated || null,
        }
      : null,
    mintAuthority: a.mint_authority ?? null,
    freezeAuthority: a.freeze_authority ?? null,
    isHoneypot: a.is_honeypot ?? null,
    developerHoldingPct: parseNullableNum(a.developer_holding_percentage),
  };

  // Batch 2 (staggered gently for public rate limits): OHLCV + Recent Trades for the top pool
  let ohlcv: OhlcvCandle[] = [];
  let trades: TradeItem[] = [];

  if (topPool) {
    if (!apiKey) {
      await new Promise((r) => setTimeout(r, 250));
    }
    const [ohlcvRes, tradesRes] = await Promise.allSettled([
      fetchJson<any>(
        `${base}/networks/solana/pools/${encodeURIComponent(topPool.address)}/ohlcv/hour?aggregate=1&limit=48`,
        apiKey
      ),
      fetchJson<any>(
        `${base}/networks/solana/pools/${encodeURIComponent(topPool.address)}/trades`,
        apiKey
      ),
    ]);

    if (ohlcvRes.status === 'fulfilled') {
      const list = ohlcvRes.value?.data?.attributes?.ohlcv_list || [];
      ohlcv = list
        .map((c: number[]) => ({
          timestamp: c[0],
          open: parseNum(c[1]),
          high: parseNum(c[2]),
          low: parseNum(c[3]),
          close: parseNum(c[4]),
          volume: parseNum(c[5]),
        }))
        .sort((x: OhlcvCandle, y: OhlcvCandle) => x.timestamp - y.timestamp);
    }

    if (tradesRes.status === 'fulfilled') {
      trades = (tradesRes.value?.data || []).slice(0, 18).map((t: any) => {
        const ta = t.attributes || {};
        return {
          txHash: ta.tx_hash || '',
          timestamp: ta.block_timestamp || '',
          kind: ta.kind === 'sell' ? 'sell' : 'buy',
          volumeUsd: parseNum(ta.volume_in_usd),
          fromAmount: parseNum(ta.from_token_amount),
          toAmount: parseNum(ta.to_token_amount),
          trader: ta.tx_from_address || '',
        };
      });
    }
  }

  const verdict = analyzeToken(info, pools, topPool, rugCheck);

  return {
    mint: info.address,
    fetchedAt: new Date().toISOString(),
    apiMode: apiKey ? 'pro' : 'public',
    info,
    pools,
    topPool,
    ohlcv,
    trades,
    rugCheck,
    verdict,
  };
}
