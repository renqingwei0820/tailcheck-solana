import { useState } from 'react';
import type { OhlcvCandle } from '../types/tailcheck';
import { formatUsd } from '../lib/format';

interface Props {
  candles: OhlcvCandle[];
  symbol: string;
}

export function OhlcvChart({ candles, symbol }: Props) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!candles || candles.length < 2) {
    return (
      <div className="chart-empty">
        Hourly OHLCV candles not available for this pool yet.
      </div>
    );
  }

  const width = 680;
  const height = 210;
  const padX = 12;
  const padTop = 16;
  const padBottom = 38;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const closes = candles.map((c) => c.close);
  const minPrice = Math.min(...candles.map((c) => c.low));
  const maxPrice = Math.max(...candles.map((c) => c.high));
  const range = maxPrice - minPrice || maxPrice * 0.01 || 1;
  const maxVol = Math.max(...candles.map((c) => c.volume), 1);

  const isUp = closes[closes.length - 1] >= closes[0];
  const strokeColor = isUp ? '#14F195' : '#F43F5E';

  const getX = (i: number) => padX + (i / (candles.length - 1)) * plotW;
  const getY = (price: number) => padTop + (1 - (price - minPrice) / range) * plotH;

  const linePoints = candles.map((c, i) => `${getX(i).toFixed(1)},${getY(c.close).toFixed(1)}`).join(' ');
  const areaPath = `M ${getX(0).toFixed(1)},${(padTop + plotH).toFixed(1)} L ${linePoints.replace(/ /g, ' L ')} L ${getX(candles.length - 1).toFixed(1)},${(padTop + plotH).toFixed(1)} Z`;

  const active = hoverIdx !== null ? candles[hoverIdx] : candles[candles.length - 1];
  const activeTime = new Date(active.timestamp * 1000).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className="chart-wrap">
      <div className="chart-header">
        <div>
          <span className="chart-title">{symbol} · 48h Hourly Price & Volume</span>
          <span className="chart-sub">Top Solana Pool OHLCV (CoinGecko Onchain API)</span>
        </div>
        <div className="chart-readout">
          <span className="mono strong">{formatUsd(active.close, false)}</span>
          <span className="muted">H: {formatUsd(active.high, false)}</span>
          <span className="muted">L: {formatUsd(active.low, false)}</span>
          <span className="muted">Vol: {formatUsd(active.volume)}</span>
          <span className="muted">{activeTime}</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="chart-svg"
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / rect.width) * width;
          const idx = Math.round(((relX - padX) / plotW) * (candles.length - 1));
          setHoverIdx(Math.max(0, Math.min(candles.length - 1, idx)));
        }}
      >
        <defs>
          <linearGradient id="cgAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.26" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Horizontal grid lines */}
        {[0, 0.5, 1].map((t) => {
          const y = padTop + t * plotH;
          return (
            <line
              key={t}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="rgba(148,163,184,0.12)"
              strokeDasharray="4 4"
            />
          );
        })}

        {/* Volume bars */}
        {candles.map((c, i) => {
          const barH = (c.volume / maxVol) * 28;
          const barW = Math.max(2, plotW / candles.length - 2);
          const x = getX(i) - barW / 2;
          const y = height - 8 - barH;
          return (
            <rect
              key={c.timestamp}
              x={x}
              y={y}
              width={barW}
              height={barH}
              rx={1}
              fill={c.close >= c.open ? 'rgba(20, 241, 149, 0.25)' : 'rgba(244, 63, 94, 0.25)'}
            />
          );
        })}

        {/* Area & Line */}
        <path d={areaPath} fill="url(#cgAreaGrad)" />
        <polyline
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.4"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={linePoints}
        />

        {/* Hover crosshair */}
        {hoverIdx !== null && (
          <>
            <line
              x1={getX(hoverIdx)}
              x2={getX(hoverIdx)}
              y1={padTop}
              y2={padTop + plotH}
              stroke="rgba(226,232,240,0.35)"
              strokeDasharray="3 3"
            />
            <circle
              cx={getX(hoverIdx)}
              cy={getY(candles[hoverIdx].close)}
              r="4.5"
              fill={strokeColor}
              stroke="#090D16"
              strokeWidth="2"
            />
          </>
        )}
      </svg>
    </div>
  );
}
