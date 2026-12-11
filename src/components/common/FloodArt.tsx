import { useId } from 'react';
import { FloodRiskTier } from '../../types/floodlens';

export function BrandMark({ className = 'h-9 w-9' }: { className?: string }) {
  const gradientId = useId();
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22d3ee" />
          <stop offset="1" stopColor="#0757c2" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill={`url(#${gradientId})`} />
      <path d="M20 7c5 6 8.500 10 8.500 14.500a8.500 8.500 0 0 1-17 0C11.500 17 15 13 20 7Z" fill="#fff" />
      <path d="M13 22.500c2.300-2 4.700-2 7 0s4.700 2 7 0" stroke="#0a6ae0" strokeWidth="2.400" fill="none" strokeLinecap="round" />
    </svg>
  );
}

const DROPS = [18, 46, 70, 98, 124, 150, 178, 206, 34, 112, 164, 222];

/** Animated rain-and-house scene. `level` (0-4) raises the water and adds rain. */
export function StormScene({ level = 2, className = '' }: { level?: number; className?: string }) {
  const waterY = 128 - level * 7;
  const drops = DROPS.slice(0, level === 0 ? 0 : 3 + level * 2);
  return (
    <svg viewBox="0 0 240 150" className={className} aria-hidden="true">
      {level === 0 && <circle className="fl-float" cx="196" cy="34" r="18" fill="#fde047" />}
      <g className="fl-float">
        <path
          d="M52 52a17 17 0 0 1 3-33 23 23 0 0 1 43-4 19 19 0 0 1 17 37Z"
          fill="#fff"
          opacity={level === 0 ? 0.55 : 0.92}
        />
        {level >= 3 && (
          <path className="fl-bolt" d="M88 48 74 74h11l-7 22 23-32H89l9-16Z" fill="#fde047" />
        )}
      </g>
      <g className="fl-rain" stroke="#bae6fd" strokeWidth="2.400" strokeLinecap="round">
        {drops.map((x, i) => (
          <line
            key={x}
            x1={x}
            y1={52 + (i % 3) * 14}
            x2={x - 4}
            y2={62 + (i % 3) * 14}
            style={{ animationDelay: `${(i * 137) % 900}ms` }}
          />
        ))}
      </g>
      <circle cx="208" cy="88" r="17" fill="#34d399" />
      <circle cx="195" cy="100" r="12" fill="#10b981" />
      <rect x="206" y="98" width="4" height="34" rx="2" fill="#92400e" />
      <path d="M128 90 160 64l32 26v42h-64Z" fill="#fff" />
      <path d="M122 92 160 60l38 32" stroke="#f97316" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="152" y="104" width="17" height="28" rx="3" fill="#0757c2" />
      <rect x="134" y="98" width="12" height="12" rx="2" fill="#7dd3fc" />
      <g transform={`translate(0 ${waterY - 128})`} style={{ transition: 'transform 700ms' }}>
        <path
          className="fl-wave-slow"
          d="M0 128q30-9 60 0t60 0 60 0 60 0 60 0 60 0v50H0Z"
          fill="#7dd3fc"
          opacity="0.65"
        />
        <path
          className="fl-wave"
          d="M0 134q30-8 60 0t60 0 60 0 60 0 60 0 60 0v50H0Z"
          fill="#38bdf8"
          opacity="0.85"
        />
      </g>
    </svg>
  );
}

const TIER_ANGLE: Record<FloodRiskTier, number> = {
  Safe: -72,
  Low: -36,
  Moderate: 0,
  High: 36,
  Critical: 72,
};

export function RiskGauge({ tier }: { tier: FloodRiskTier }) {
  const arc = (from: number, to: number) => {
    const point = (deg: number) => {
      const rad = ((deg - 90) * Math.PI) / 180;
      return `${100 + 78 * Math.sin(rad + Math.PI / 2)} ${100 - 78 * Math.cos(rad + Math.PI / 2)}`;
    };
    return `M${point(from)} A78 78 0 0 1 ${point(to)}`;
  };
  const colors = ['#22c55e', '#84cc16', '#facc15', '#fb923c', '#ef4444'];

  return (
    <svg viewBox="0 0 200 112" className="w-full" role="img" aria-label={`Flood risk gauge: ${tier}`}>
      {colors.map((color, i) => (
        <path
          key={color}
          d={arc(-90 + i * 36 + 4, -90 + (i + 1) * 36 - 4)}
          stroke={color}
          strokeWidth="15"
          strokeLinecap="round"
          fill="none"
        />
      ))}
      <g className="fl-needle" style={{ '--angle': `${TIER_ANGLE[tier]}deg` } as React.CSSProperties}>
        <path d="M96 100 100 38l4 62Z" fill="#0b1a33" />
      </g>
      <circle cx="100" cy="100" r="9" fill="#0b1a33" />
      <circle cx="100" cy="100" r="3.500" fill="#fff" />
    </svg>
  );
}
