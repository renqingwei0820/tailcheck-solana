import type {
  PoolData,
  RiskCheckItem,
  RiskLevel,
  RugCheckSummary,
  TokenInfo,
  TokenReport,
  TokenVerdict,
} from '../types/tailcheck';
import { formatAge, formatCount, formatUsd } from './format';

export function analyzeToken(
  info: TokenInfo,
  pools: PoolData[],
  topPool: PoolData | null,
  rugCheck: RugCheckSummary | null
): TokenVerdict {
  const checks: RiskCheckItem[] = [];
  let score = 100;

  // 1. Mint Authority Check
  const mintAuth = (info.mintAuthority || '').toLowerCase();
  if (mintAuth === 'no') {
    checks.push({
      id: 'mint',
      label: 'Mint Authority',
      status: 'safe',
      headline: 'Revoked — Fixed Supply',
      plainEnglish: 'Nobody can mint extra tokens out of thin air to dilute your holdings.',
      metricValue: 'Revoked',
      source: 'CoinGecko Onchain Token Info',
    });
  } else if (mintAuth === 'yes') {
    score -= 28;
    checks.push({
      id: 'mint',
      label: 'Mint Authority',
      status: 'danger',
      headline: 'Active — Supply Can Expand',
      plainEnglish: 'An authority key can still mint new tokens at any time. High dilution risk unless backed by a trusted issuer (e.g. stablecoin/wrapped asset).',
      metricValue: 'Active (!)',
      source: 'CoinGecko Onchain Token Info',
    });
  } else {
    score -= 6;
    checks.push({
      id: 'mint',
      label: 'Mint Authority',
      status: 'unknown',
      headline: 'Unverified Onchain Flag',
      plainEnglish: 'Mint authority status was not reported for this token. Verify on Solscan before sizing up.',
      metricValue: 'Unknown',
      source: 'CoinGecko Onchain Token Info',
    });
  }

  // 2. Freeze Authority Check
  const freezeAuth = (info.freezeAuthority || '').toLowerCase();
  if (freezeAuth === 'no') {
    checks.push({
      id: 'freeze',
      label: 'Freeze Authority',
      status: 'safe',
      headline: 'Revoked — Cannot Lock Wallets',
      plainEnglish: 'No admin can freeze your wallet balance or stop you from selling this token later.',
      metricValue: 'Revoked',
      source: 'CoinGecko Onchain Token Info',
    });
  } else if (freezeAuth === 'yes') {
    score -= 28;
    checks.push({
      id: 'freeze',
      label: 'Freeze Authority',
      status: 'danger',
      headline: 'Active — Transfer Freeze Possible',
      plainEnglish: 'An authority address can freeze token accounts (common on regulated stablecoins, but a major honeypot risk on memecoins).',
      metricValue: 'Active (!)',
      source: 'CoinGecko Onchain Token Info',
    });
  } else {
    score -= 6;
    checks.push({
      id: 'freeze',
      label: 'Freeze Authority',
      status: 'unknown',
      headline: 'Unverified Freeze Flag',
      plainEnglish: 'Freeze authority was not reported. Double-check on Solscan before swapping.',
      metricValue: 'Unknown',
      source: 'CoinGecko Onchain Token Info',
    });
  }

  // 3. Liquidity Depth & FDV/Liquidity Ratio
  const totalLiquidityUsd = pools.reduce((acc, p) => acc + p.reserveUsd, 0);
  const topLiq = topPool?.reserveUsd ?? 0;
  const fdv = topPool?.fdvUsd ?? topPool?.marketCapUsd ?? null;
  const fdvToLiq = fdv && totalLiquidityUsd > 0 ? fdv / totalLiquidityUsd : null;

  let liqStatus: RiskLevel = 'safe';
  let liqHeadline = 'Deep DEX Liquidity';
  let liqPlain = `Combined top Solana pools hold ${formatUsd(totalLiquidityUsd)} (${formatUsd(topLiq)} in the deepest pool), supporting clean entry and exit with low slippage.`;
  if (totalLiquidityUsd < 25_000) {
    score -= 26;
    liqStatus = 'danger';
    liqHeadline = 'Very Thin Liquidity';
    liqPlain = `Only ${formatUsd(totalLiquidityUsd)} sits across top pools. Even a small sell order can cause severe price impact or trap exits.`;
  } else if (totalLiquidityUsd < 150_000) {
    score -= 12;
    liqStatus = 'caution';
    liqHeadline = 'Moderate Long-Tail Liquidity';
    liqPlain = `Top pools hold ${formatUsd(totalLiquidityUsd)}. Suitable for small swaps, but keep trade sizes tight to avoid slippage.`;
  } else if (fdvToLiq && fdvToLiq > 250) {
    score -= 8;
    liqStatus = 'caution';
    liqHeadline = 'High FDV vs. Liquidity';
    liqPlain = `Pools hold ${formatUsd(totalLiquidityUsd)}, which is thin relative to its ${formatUsd(fdv)} FDV (${Math.round(fdvToLiq)}× ratio).`;
  }

  checks.push({
    id: 'liquidity',
    label: 'Pool Liquidity',
    status: liqStatus,
    headline: liqHeadline,
    plainEnglish: liqPlain,
    metricValue: formatUsd(totalLiquidityUsd),
    source: 'CoinGecko Onchain Pools',
  });

  // 4. Pool Age
  const createdMs = topPool?.poolCreatedAt ? Date.parse(topPool.poolCreatedAt) : NaN;
  const poolAgeDays = Number.isFinite(createdMs)
    ? Math.max(0, (Date.now() - createdMs) / 86_400_000)
    : null;

  let ageStatus: RiskLevel = 'safe';
  let ageHeadline = 'Battle-Tested Pool';
  let agePlain = `The primary Solana pool has been trading for ${formatAge(poolAgeDays)}, giving a meaningful onchain track record.`;
  if (poolAgeDays === null) {
    score -= 4;
    ageStatus = 'unknown';
    ageHeadline = 'Age Unavailable';
    agePlain = 'Pool creation timestamp was not returned for the primary pool.';
  } else if (poolAgeDays < 2) {
    score -= 20;
    ageStatus = 'danger';
    ageHeadline = 'Brand-New Pool (< 48h)';
    agePlain = `Launched only ${formatAge(poolAgeDays)}. Early Solana pools experience the highest rug-pull and volatility rates.`;
  } else if (poolAgeDays < 14) {
    score -= 10;
    ageStatus = 'caution';
    ageHeadline = 'Young Pool (< 14 days)';
    agePlain = `Trading for ${formatAge(poolAgeDays)}. Still early in its lifecycle — watch liquidity stability closely.`;
  }

  checks.push({
    id: 'age',
    label: 'Primary Pool Age',
    status: ageStatus,
    headline: ageHeadline,
    plainEnglish: agePlain,
    metricValue: formatAge(poolAgeDays),
    source: 'CoinGecko Onchain Pools',
  });

  // 5. Holder Concentration & Developer Share
  const top10 = info.holders?.top10 ?? null;
  const holderCount = info.holders?.count ?? null;
  const devPct = info.developerHoldingPct;

  let holdStatus: RiskLevel = 'safe';
  let holdHeadline = 'Broad Holder Distribution';
  let holdPlain =
    top10 !== null
      ? `${formatCount(holderCount)} holders; top 10 wallets hold ${top10.toFixed(1)}% of supply.`
      : 'Holder distribution metrics are unavailable for this token.';

  if (top10 === null) {
    score -= 5;
    holdStatus = 'unknown';
    holdHeadline = 'Holder Data Pending';
  } else if (top10 >= 75 && !info.gtVerified) {
    score -= 20;
    holdStatus = 'danger';
    holdHeadline = 'Heavy Whale Concentration';
    holdPlain = `Top 10 wallets control ${top10.toFixed(1)}% across ${formatCount(holderCount)} holders. A single large seller can crash the pool.`;
  } else if (top10 >= 50) {
    score -= info.gtVerified ? 4 : 11;
    holdStatus = 'caution';
    holdHeadline = info.gtVerified ? 'Concentrated (Includes Vaults/CEX)' : 'Elevated Top-10 Share';
    holdPlain = `Top 10 addresses hold ${top10.toFixed(1)}% across ${formatCount(holderCount)} holders${
      info.gtVerified ? ' — note that verified tokens often include protocol treasuries or CEX hot wallets in top 10.' : '. Verify whether top holders are locked treasuries or insiders.'
    }`;
  }

  if (devPct !== null && devPct > 10) {
    score -= 10;
    holdStatus = 'danger';
    holdPlain += ` Developer wallet holds ${devPct.toFixed(1)}%.`;
  }

  checks.push({
    id: 'holders',
    label: 'Holder Concentration',
    status: holdStatus,
    headline: holdHeadline,
    plainEnglish: holdPlain,
    metricValue: top10 !== null ? `Top 10: ${top10.toFixed(1)}%` : 'N/A',
    source: 'CoinGecko Holder Analytics',
  });

  // 6. Recent Sell Pressure (24h & 1h Buy/Sell Ratio)
  const buys24 = topPool?.txH24.buys ?? 0;
  const sells24 = topPool?.txH24.sells ?? 0;
  const tot24 = buys24 + sells24;
  const sellPressure24hPct = tot24 > 0 ? (sells24 / tot24) * 100 : 50;

  const buys1 = topPool?.txH1.buys ?? 0;
  const sells1 = topPool?.txH1.sells ?? 0;
  const tot1 = buys1 + sells1;
  const sellPressure1hPct = tot1 > 0 ? (sells1 / tot1) * 100 : 50;

  let flowStatus: RiskLevel = 'safe';
  let flowHeadline = 'Balanced Order Flow';
  let flowPlain =
    tot24 > 0
      ? `Over 24h, ${buys24.toLocaleString()} buys vs ${sells24.toLocaleString()} sells (${sellPressure24hPct.toFixed(0)}% sells) on the top pool.`
      : 'Very low trade count on the primary pool over the last 24h.';

  if (tot24 < 5) {
    score -= 12;
    flowStatus = 'caution';
    flowHeadline = 'Low Trading Activity';
  } else if (sellPressure1hPct >= 72 && tot1 >= 10) {
    score -= 14;
    flowStatus = 'danger';
    flowHeadline = 'Heavy Recent Sell Pressure';
    flowPlain = `In the last hour, ${sellPressure1hPct.toFixed(0)}% of swaps were sells (${sells1} sells vs ${buys1} buys). Momentum is actively selling off.`;
  } else if (sellPressure24hPct >= 62) {
    score -= 7;
    flowStatus = 'caution';
    flowHeadline = 'Sellers Outpacing Buyers';
    flowPlain = `${sellPressure24hPct.toFixed(0)}% of 24h swaps were sells (${sells24.toLocaleString()} sells vs ${buys24.toLocaleString()} buys).`;
  } else if (sellPressure24hPct <= 45) {
    flowHeadline = 'Net Buying Pressure';
    flowPlain = `Buyers outpaced sellers over 24h (${buys24.toLocaleString()} buys vs ${sells24.toLocaleString()} sells — ${(100 - sellPressure24hPct).toFixed(0)}% buys).`;
  }

  checks.push({
    id: 'pressure',
    label: 'Recent Order Flow',
    status: flowStatus,
    headline: flowHeadline,
    plainEnglish: flowPlain,
    metricValue: tot24 > 0 ? `${Math.round(100 - sellPressure24hPct)}% Buys` : 'Low Vol',
    source: 'CoinGecko Onchain Txns',
  });

  // Optional gentle adjustment from RugCheck danger flags
  if (rugCheck) {
    const dangerFlags = rugCheck.risks.filter((r) => r.level === 'danger');
    if (dangerFlags.length > 0) {
      score -= Math.min(18, dangerFlags.length * 9);
    }
  }

  // Blend lightly with CoinGecko GT Score when available for stability
  if (info.gtScore !== null) {
    score = Math.round(score * 0.8 + info.gtScore * 0.2);
  }
  score = Math.max(0, Math.min(100, Math.round(score)));

  let level: RiskLevel = 'safe';
  let badgeText = 'CLEAR TO EXPLORE';
  if (score < 50 || checks.filter((c) => c.status === 'danger').length >= 2) {
    level = 'danger';
    badgeText = 'HIGH RISK — VERIFY CAREFULLY';
  } else if (score < 76 || checks.some((c) => c.status === 'danger')) {
    level = 'caution';
    badgeText = 'PROCEED WITH CAUTION';
  }

  const dangerLabels = checks.filter((c) => c.status === 'danger').map((c) => c.label);
  const cautionLabels = checks.filter((c) => c.status === 'caution').map((c) => c.label);

  const authSentence =
    mintAuth === 'no' && freezeAuth === 'no'
      ? 'both mint and freeze authorities are revoked'
      : `mint authority is ${mintAuth || 'unknown'} and freeze authority is ${freezeAuth || 'unknown'}`;

  let riskNote = 'No critical red flags were detected across core onchain checks.';
  if (dangerLabels.length > 0) {
    riskNote = `Watch out for critical flag(s): ${dangerLabels.join(', ')}.`;
  } else if (cautionLabels.length > 0) {
    riskNote = `Keep an eye on: ${cautionLabels.join(', ')}.`;
  }

  const summary = `${info.name} (${info.symbol}) scores ${score}/100 (${badgeText.toLowerCase()}). Across its top Solana pools it holds ${formatUsd(totalLiquidityUsd)} in liquidity (${formatAge(poolAgeDays)}), and ${authSentence}. ${riskNote}`;

  return {
    score,
    level,
    badgeText,
    summary,
    checks,
    sellPressure24hPct,
    sellPressure1hPct,
    poolAgeDays,
    totalLiquidityUsd,
    fdvToLiquidityRatio: fdvToLiq,
  };
}

export function buildPlainTextShare(report: TokenReport): string {
  const { info, topPool, verdict } = report;
  const icon = verdict.level === 'safe' ? '🟢' : verdict.level === 'caution' ? '🟡' : '🔴';
  const lines = [
    `${icon} TailCheck Pre-Swap Verdict: ${info.name} (${info.symbol}) — ${verdict.score}/100 [${verdict.badgeText}]`,
    `• Price: ${formatUsd(topPool?.priceUsd ?? null, false)} | Liquidity: ${formatUsd(verdict.totalLiquidityUsd)} | Pool Age: ${formatAge(verdict.poolAgeDays)}`,
    `• Mint Auth: ${info.mintAuthority === 'no' ? 'Revoked ✅' : info.mintAuthority || 'Unknown'} | Freeze Auth: ${info.freezeAuthority === 'no' ? 'Revoked ✅' : info.freezeAuthority || 'Unknown'}`,
    `• Holders: ${formatCount(info.holders?.count)} (Top 10: ${info.holders?.top10?.toFixed(1) ?? 'N/A'}%) | 24h Buy Ratio: ${Math.round(100 - verdict.sellPressure24hPct)}%`,
    `• Mint: ${info.address}`,
    `Powered by CoinGecko API • Checked via TailCheck`,
  ];
  return lines.join('\n');
}
