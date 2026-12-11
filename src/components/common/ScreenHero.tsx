import React from 'react';
import { FloodRiskTier } from '../../types/floodlens';
import { RiskGauge, StormScene } from './FloodArt';

const TONES = {
  azure: 'from-sky-400 via-blue-600 to-blue-800',
  deep: 'from-blue-500 via-blue-700 to-indigo-900',
  alarm: 'from-rose-500 via-red-600 to-red-800',
  teal: 'from-teal-400 via-cyan-700 to-blue-900',
  violet: 'from-blue-500 via-indigo-600 to-violet-900',
} as const;

interface ScreenHeroProps {
  tone: keyof typeof TONES;
  eyebrow: string;
  title: string;
  text: string;
  /** 0 (clear) to 4 (flooding): drives rain and water level in the scene */
  level: number;
  chips?: Array<{ label: string; value: React.ReactNode }>;
  /** White side card: either a flood gauge or a progress ring */
  gauge?: { tier: FloodRiskTier; label: string; caption: string };
  ring?: { value: number; total: number; label: string };
  children?: React.ReactNode;
}

const CARD =
  'flex w-full items-center justify-between gap-3 rounded-3xl bg-white p-3 text-slate-900 shadow-sm sm:mx-auto sm:block sm:max-w-[220px] sm:p-4 sm:text-center';

export function ScreenHero({ tone, eyebrow, title, text, level, chips, gauge, ring, children }: ScreenHeroProps) {
  const ratio = ring && ring.total > 0 ? ring.value / ring.total : 0;
  const hasCard = Boolean(gauge || ring);

  return (
    <section
      className={`relative overflow-hidden rounded-3xl bg-gradient-to-br p-5 text-white shadow-sm sm:p-7 ${TONES[tone]}`}
    >
      <div
        className={`grid items-center gap-5 sm:grid-cols-2 ${
          hasCard ? 'xl:grid-cols-[1fr_220px_220px]' : 'sm:grid-cols-[1fr_220px]'
        }`}
      >
        <div className={`min-w-0 ${hasCard ? 'sm:col-span-2 xl:col-span-1' : 'sm:col-span-1'}`}>
          <p className="text-sm font-medium text-white/80">{eyebrow}</p>
          <h2 className="mt-1.5 font-display text-2xl font-extrabold text-white sm:text-3xl">{title}</h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/90">{text}</p>
          {chips && (
            <dl className="mt-4 flex flex-wrap gap-2">
              {chips.map((chip) => (
                <div key={chip.label} className="rounded-2xl border border-white/25 bg-white/15 px-3.5 py-2 backdrop-blur">
                  <dt className="text-[11px] text-white/75">{chip.label}</dt>
                  <dd className="font-display text-lg font-extrabold leading-tight tabular-nums">{chip.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {children}
        </div>

        <StormScene
          level={level}
          className={`mx-auto w-full ${hasCard ? 'hidden max-w-[220px] sm:block' : 'max-w-[150px] sm:max-w-[220px]'}`}
        />

        {gauge && (
          <div className={CARD}>
            <p className="text-xs font-semibold text-slate-500">{gauge.label}</p>
            <div className="w-28 shrink-0 sm:w-full">
              <RiskGauge tier={gauge.tier} />
            </div>
            <p className="font-display text-sm font-extrabold sm:text-lg">{gauge.caption}</p>
          </div>
        )}

        {ring && (
          <div className={CARD}>
            <p className="text-xs font-semibold text-slate-500">{ring.label}</p>
            <div className="relative h-20 w-20 shrink-0 sm:mx-auto sm:mt-2 sm:h-28 sm:w-28">
              <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
                <circle cx="60" cy="60" r="50" fill="none" stroke="#ebf1f8" strokeWidth="13" />
                <circle
                  className="fl-ring"
                  cx="60"
                  cy="60"
                  r="50"
                  fill="none"
                  stroke="#0a6ae0"
                  strokeWidth="13"
                  strokeLinecap="round"
                  strokeDasharray="314.16"
                  strokeDashoffset={314.16 * (1 - ratio)}
                  opacity={ratio > 0 ? 1 : 0}
                />
              </svg>
              <p className="absolute inset-0 flex items-center justify-center font-display text-xl font-extrabold tabular-nums">
                {ring.value}
                <span className="text-sm font-semibold text-slate-400">/{ring.total}</span>
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
