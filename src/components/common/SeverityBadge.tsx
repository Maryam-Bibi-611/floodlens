import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  Send,
  ShieldAlert,
  Truck,
  XCircle,
} from 'lucide-react';
import { AlertLevel, ReportStatus, SeverityLevel } from '../../types/floodlens';

export function SeverityIndicator({
  severity,
}: {
  severity: SeverityLevel | 'None';
}) {
  const styles: Record<
    SeverityLevel | 'None',
    { text: string; icon: typeof AlertTriangle }
  > = {
    Critical: { text: 'text-red-700', icon: AlertOctagon },
    High: { text: 'text-orange-700', icon: AlertTriangle },
    Moderate: { text: 'text-amber-700', icon: ShieldAlert },
    Low: { text: 'text-blue-700', icon: Info },
    None: { text: 'text-emerald-700', icon: CheckCircle2 },
  };

  const { text, icon: Icon } = styles[severity];

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${text}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{severity === 'None' ? 'No Waterlogging' : `${severity} Severity`}</span>
    </span>
  );
}

export function StatusIndicator({ status }: { status: ReportStatus }) {
  const styles: Record<ReportStatus, { text: string; icon: typeof Clock }> = {
    Submitted: { text: 'text-slate-700', icon: Send },
    'Under Review': { text: 'text-indigo-700', icon: Clock },
    Verified: { text: 'text-blue-700', icon: CheckCircle2 },
    Dispatched: { text: 'text-amber-700', icon: Truck },
    Resolved: { text: 'text-emerald-700', icon: CheckCircle2 },
    Rejected: { text: 'text-red-700', icon: XCircle },
  };

  const { text, icon: Icon } = styles[status];

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${text}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

export function AlertLevelIndicator({ level }: { level: AlertLevel }) {
  const styles: Record<AlertLevel, { text: string; bg: string; icon: typeof AlertTriangle }> = {
    Emergency: {
      text: 'text-red-800',
      bg: 'bg-red-50 border-red-200',
      icon: AlertOctagon,
    },
    Warning: {
      text: 'text-amber-800',
      bg: 'bg-amber-50 border-amber-200',
      icon: AlertTriangle,
    },
    Advisory: {
      text: 'text-blue-800',
      bg: 'bg-blue-50 border-blue-200',
      icon: Info,
    },
  };

  const { text, bg, icon: Icon } = styles[level];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold ${bg} ${text}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{level}</span>
    </span>
  );
}
