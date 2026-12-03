import type { TokenReport } from '../types/tailcheck';
import { formatAge, formatCount, formatPct, formatUsd, shortAddr } from './format';

export function downloadSafetyCardPng(report: TokenReport): void {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background
  const bg = ctx.createLinearGradient(0, 0, 1200, 630);
  bg.addColorStop(0, '#090D16');
  bg.addColorStop(1, '#111827');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1200, 630);

  // Subtle grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 1200; x += 48) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 630); ctx.stroke();
  }
  for (let y = 0; y <= 630; y += 48) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1200, y); ctx.stroke();
  }

  const accent =
    report.verdict.level === 'safe'
      ? '#14F195'
      : report.verdict.level === 'caution'
      ? '#F59E0B'
      : '#F43F5E';

  // Top accent bar
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 1200, 6);

  // Header brand
  ctx.fillStyle = '#14F195';
  ctx.font = 'bold 22px "Segoe UI", sans-serif';
  ctx.fillText('TAILCHECK • SOLANA PRE-SWAP SAFETY REPORT', 54, 62);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '16px "Segoe UI", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('Powered by CoinGecko API', 1146, 62);
  ctx.textAlign = 'left';

  // Token Name & Mint
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 46px "Segoe UI", sans-serif';
  ctx.fillText(`${report.info.name} (${report.info.symbol})`, 54, 134);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '18px Consolas, monospace';
  ctx.fillText(`Solana Mint: ${report.info.address}`, 54, 168);

  // Big Score Box on right
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(870, 88, 276, 130, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.font = 'bold 58px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${report.verdict.score}/100`, 1008, 162);
  ctx.font = 'bold 16px "Segoe UI", sans-serif';
  ctx.fillText(report.verdict.badgeText, 1008, 196);
  ctx.textAlign = 'left';

  // 6 Metric Cards (3x2 grid)
  const cards = [
    { k: 'PRICE (24H)', v: `${formatUsd(report.topPool?.priceUsd, false)} (${formatPct(report.topPool?.priceChangeH24)})` },
    { k: 'POOL LIQUIDITY', v: formatUsd(report.verdict.totalLiquidityUsd) },
    { k: 'PRIMARY POOL AGE', v: formatAge(report.verdict.poolAgeDays) },
    { k: 'MINT / FREEZE AUTH', v: `${report.info.mintAuthority === 'no' ? 'Revoked' : report.info.mintAuthority || '?'} / ${report.info.freezeAuthority === 'no' ? 'Revoked' : report.info.freezeAuthority || '?'}` },
    { k: 'HOLDERS (TOP 10)', v: `${formatCount(report.info.holders?.count)} (${report.info.holders?.top10?.toFixed(1) ?? 'N/A'}%)` },
    { k: '24H BUY PRESSURE', v: `${Math.round(100 - report.verdict.sellPressure24hPct)}% Buys` },
  ];

  cards.forEach((c, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const x = 54 + col * 372;
    const y = 250 + row * 124;
    ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(x, y, 348, 102, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 13px "Segoe UI", sans-serif';
    ctx.fillText(c.k, x + 20, y + 34);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 24px "Segoe UI", sans-serif';
    ctx.fillText(c.v.slice(0, 24), x + 20, y + 74);
  });

  // Footer summary
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '18px "Segoe UI", sans-serif';
  const summaryLine = report.verdict.summary.length > 118 ? report.verdict.summary.slice(0, 115) + '...' : report.verdict.summary;
  ctx.fillText(summaryLine, 54, 544);

  ctx.fillStyle = '#64748B';
  ctx.font = '14px "Segoe UI", sans-serif';
  ctx.fillText(`Snapshot: ${new Date(report.fetchedAt).toUTCString()} • ${shortAddr(report.info.address, 6, 6)} • Informational only, not financial advice.`, 54, 588);

  const link = document.createElement('a');
  link.download = `tailcheck-${report.info.symbol.toLowerCase()}-${report.verdict.score}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
