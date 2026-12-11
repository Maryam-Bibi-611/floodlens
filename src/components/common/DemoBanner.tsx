import { Database, Info } from 'lucide-react';

interface DemoBannerProps {
  compact?: boolean;
  isLiveDatabase?: boolean;
}

export function DemoBanner({
  compact = false,
  isLiveDatabase = false,
}: DemoBannerProps) {
  if (isLiveDatabase) {
    return (
      <div
        role="status"
        className={`flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 text-slate-700 ${
          compact ? 'px-3.5 py-2.5 text-xs' : 'px-4 py-3 text-xs sm:text-sm'
        }`}
      >
        <Database
          className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
          aria-hidden="true"
        />
        <p className="leading-relaxed">
          <span className="font-semibold text-slate-900">
            Supabase PostgreSQL Connected:
          </span>{' '}
          Flood reports, hazard alerts, notifications, and sensor telemetry are persisted in
          PostgreSQL, synchronized across sessions, and protected by database Row Level Security
          (RLS).
        </p>
      </div>
    );
  }

  return (
    <div
      role="status"
      className={`flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/80 text-slate-700 ${
        compact ? 'px-3.5 py-2.5 text-xs' : 'px-4 py-3 text-xs sm:text-sm'
      }`}
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
      <p className="leading-relaxed">
        <span className="font-semibold text-slate-900">
          Demonstration Mode (Offline Fallback):
        </span>{' '}
        Pre-loaded urban waterlogging reports, hazard alerts, and ESP32 sensor readings are
        sample data for evaluation in Pakistan. Configure{' '}
        <code className="font-mono text-[11px]">SUPABASE_URL</code> and{' '}
        <code className="font-mono text-[11px]">SUPABASE_ANON_KEY</code> (or{' '}
        <code className="font-mono text-[11px]">VITE_SUPABASE_URL</code> and{' '}
        <code className="font-mono text-[11px]">VITE_SUPABASE_ANON_KEY</code>) to connect to a
        live Supabase PostgreSQL database.
      </p>
    </div>
  );
}
