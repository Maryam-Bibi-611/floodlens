import { CheckCircle2, Circle, Clock, XCircle } from 'lucide-react';
import { formatRelativeTimestamp } from '../../data/demoData';
import {
  FloodReport,
  ReportStatus,
  ReportTimelineEvent,
} from '../../types/floodlens';

interface ReportProgressTimelineProps {
  report: FloodReport;
  compact?: boolean;
}

const STANDARD_WORKFLOW: ReportStatus[] = [
  'Submitted',
  'Under Review',
  'Verified',
  'Dispatched',
  'Resolved',
];

export function ReportProgressTimeline({
  report,
  compact = false,
}: ReportProgressTimelineProps) {
  const historyByStatus = new Map<ReportStatus, ReportTimelineEvent>();
  for (const event of report.statusHistory || []) {
    historyByStatus.set(event.status, event);
  }

  const isRejected = report.status === 'Rejected';
  const steps: ReportStatus[] = isRejected
    ? ['Submitted', 'Under Review', 'Rejected']
    : STANDARD_WORKFLOW;

  const currentIdx = steps.indexOf(report.status);

  return (
    <div className={compact ? 'space-y-2' : 'space-y-3'}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-800">
          Report Progress Timeline
        </p>
        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
          Current: {report.status}
        </span>
      </div>

      <ol className="space-y-2.5" aria-label={`Progress timeline for ${report.id}`}>
        {steps.map((step, idx) => {
          const event = historyByStatus.get(step);
          const isStepRejected = step === 'Rejected';
          const isCompleted =
            !isStepRejected &&
            (Boolean(event) || (currentIdx !== -1 && idx < currentIdx));
          const isCurrent = step === report.status;

          let iconEl = (
            <Circle className="h-4 w-4 text-slate-300" aria-hidden="true" />
          );
          let labelClass = 'text-slate-400';

          if (isStepRejected) {
            iconEl = (
              <XCircle className="h-4 w-4 text-red-700" aria-hidden="true" />
            );
            labelClass = 'text-red-800 font-semibold';
          } else if (isCurrent) {
            iconEl =
              step === 'Resolved' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              ) : (
                <Clock className="h-4 w-4 text-blue-700" aria-hidden="true" />
              );
            labelClass =
              step === 'Resolved'
                ? 'text-emerald-800 font-semibold'
                : 'text-blue-800 font-semibold';
          } else if (isCompleted) {
            iconEl = (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            );
            labelClass = 'text-slate-800 font-medium';
          }

          return (
            <li key={step} className="flex items-start gap-2.5">
              <div className="mt-0.5 flex flex-col items-center">
                {iconEl}
                {idx < steps.length - 1 && (
                  <span
                    aria-hidden="true"
                    className={`mt-1 h-4 w-px ${
                      isCompleted ? 'bg-emerald-300' : 'bg-slate-200'
                    }`}
                  />
                )}
              </div>

              <div className="min-w-0 flex-1 pb-0.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`text-xs ${labelClass}`}>{step}</span>
                  {event?.timestamp ? (
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {formatRelativeTimestamp(event.timestamp)}
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400">Pending</span>
                  )}
                </div>

                {event && !compact && (
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                    {event.note ? `${event.note} · ` : ''}
                    <span className="text-slate-500">
                      {event.actorName} ({event.actorRole})
                    </span>
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
