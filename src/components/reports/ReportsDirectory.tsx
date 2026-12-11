import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Loader2,
  MapPin,
  PlusCircle,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { PAKISTAN_CITIES, formatRelativeTimestamp } from '../../data/demoData';
import {
  CityId,
  FloodReport,
  MunicipalResponseInfo,
  ReportStatus,
  SeverityLevel,
  UserProfile,
} from '../../types/floodlens';
import { DemoBanner } from '../common/DemoBanner';
import { ScreenHero } from '../common/ScreenHero';
import { SeverityIndicator, StatusIndicator } from '../common/SeverityBadge';
import { ReportProgressTimeline } from './ReportProgressTimeline';

interface ReportsDirectoryProps {
  user: UserProfile;
  reports: FloodReport[];
  onUpdateReport: (
    reportId: string,
    updates: {
      status?: ReportStatus;
      municipalResponse?: MunicipalResponseInfo;
      timelineNote?: string;
    }
  ) => Promise<void> | void;
  onDeleteReport?: (reportId: string) => Promise<void> | void;
  onRefreshReports?: () => Promise<void> | void;
  onLocateOnMap: (reportId: string) => void;
  onOpenRiskDetail?: (reportId: string) => void;
  initialSelectedReportId?: string | null;
  onClearInitialSelection?: () => void;
  onNavigateToReportForm: () => void;
  isLiveDatabase?: boolean;
  reportsLoading?: boolean;
  reportsError?: string | null;
}

const STATUS_OPTIONS: ReportStatus[] = [
  'Submitted',
  'Under Review',
  'Verified',
  'Dispatched',
  'Resolved',
  'Rejected',
];

function isOwnReport(report: FloodReport, user: UserProfile): boolean {
  if (user.id && report.reporterId) {
    return report.reporterId === user.id;
  }
  const emailMatch =
    Boolean(report.reporterEmail) &&
    report.reporterEmail?.toLowerCase() === user.email.toLowerCase();
  const userEmailMatch =
    Boolean(report.reporterUser?.email) &&
    report.reporterUser?.email.toLowerCase() === user.email.toLowerCase();
  const nameMatch =
    report.reporterName.toLowerCase() === user.name.toLowerCase();
  return emailMatch || userEmailMatch || nameMatch;
}

function canDeleteReport(
  report: FloodReport,
  user: UserProfile,
  isLiveDatabase: boolean
): boolean {
  if (isLiveDatabase && !report.dbId) return false;
  if (user.role === 'Municipal Coordinator') return true;
  return isOwnReport(report, user) && report.status === 'Submitted';
}

export function ReportsDirectory({
  user,
  reports,
  onUpdateReport,
  onDeleteReport,
  onRefreshReports,
  onLocateOnMap,
  onOpenRiskDetail,
  initialSelectedReportId,
  onClearInitialSelection,
  onNavigateToReportForm,
  isLiveDatabase = false,
  reportsLoading = false,
  reportsError = null,
}: ReportsDirectoryProps) {
  const isCoordinator = user.role === 'Municipal Coordinator';

  const [scopeTab, setScopeTab] = useState<'my-reports' | 'all-reports'>(
    isCoordinator ? 'all-reports' : 'my-reports'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [cityFilter, setCityFilter] = useState<CityId>('all');
  const [statusFilter, setStatusFilter] = useState<'All' | ReportStatus>('All');
  const [severityFilter, setSeverityFilter] = useState<'All' | SeverityLevel>('All');

  const ownReports = useMemo(
    () => reports.filter((r) => isOwnReport(r, user)),
    [reports, user]
  );

  const scopedReports = useMemo(() => {
    if (isCoordinator) {
      return scopeTab === 'my-reports' ? ownReports : reports;
    }
    return scopeTab === 'my-reports' ? ownReports : reports;
  }, [isCoordinator, scopeTab, ownReports, reports]);

  const [inspectedReportId, setInspectedReportId] = useState<string | null>(
    () =>
      initialSelectedReportId ||
      (isCoordinator ? reports[0]?.id : ownReports[0]?.id) ||
      null
  );
  const [mobileDetailOpen, setMobileDetailOpen] = useState<boolean>(
    Boolean(initialSelectedReportId)
  );

  useEffect(() => {
    setScopeTab(isCoordinator ? 'all-reports' : 'my-reports');
  }, [isCoordinator]);

  useEffect(() => {
    if (!initialSelectedReportId) return;
    const match = reports.find((r) => r.id === initialSelectedReportId);
    if (match) {
      if (isCoordinator) {
        setScopeTab('all-reports');
      }
      setInspectedReportId(match.id);
      setMobileDetailOpen(true);
      onClearInitialSelection?.();
    }
  }, [initialSelectedReportId, reports, isCoordinator, onClearInitialSelection]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedReports.filter((r) => {
      if (cityFilter !== 'all' && r.cityId !== cityFilter) return false;
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (severityFilter !== 'All' && r.severity !== severityFilter) return false;
      if (
        q &&
        !r.title.toLowerCase().includes(q) &&
        !r.neighborhood.toLowerCase().includes(q) &&
        !r.cityName.toLowerCase().includes(q) &&
        !r.id.toLowerCase().includes(q) &&
        !r.reporterName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [scopedReports, searchQuery, cityFilter, statusFilter, severityFilter]);

  const inspectedReport = useMemo(
    () => scopedReports.find((r) => r.id === inspectedReportId) || null,
    [scopedReports, inspectedReportId]
  );

  // Coordinator form & deletion state synced to inspected report
  const [draftStatus, setDraftStatus] = useState<ReportStatus>('Submitted');
  const [assignedTeam, setAssignedTeam] = useState('');
  const [municipalRemarks, setMunicipalRemarks] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [coordinatorSaving, setCoordinatorSaving] = useState(false);
  const [coordinatorFeedback, setCoordinatorFeedback] = useState<string | null>(null);
  const [coordinatorError, setCoordinatorError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingReport, setDeletingReport] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const inspectedReportUniqueId = inspectedReport?.id;

  useEffect(() => {
    if (!inspectedReport) return;
    setDraftStatus(inspectedReport.status);
    setAssignedTeam(inspectedReport.municipalResponse?.assignedTeam || '');
    setMunicipalRemarks(inspectedReport.municipalResponse?.municipalRemarks || '');
    setResolutionNotes(inspectedReport.municipalResponse?.resolutionNotes || '');
    setCoordinatorFeedback(null);
    setCoordinatorError(null);
    setConfirmDeleteId(null);
    setDeleteError(null);
    // Intentionally depend only on inspectedReportUniqueId so saving or Realtime updates
    // do not clear coordinatorFeedback/coordinatorError or overwrite unsaved draft remarks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inspectedReportUniqueId]);

  const handleSaveCoordinatorUpdate = async (targetStatus?: ReportStatus) => {
    if (!inspectedReport || !isCoordinator) return;

    const nextStatus = targetStatus ?? draftStatus;
    if (nextStatus === 'Rejected' && !municipalRemarks.trim()) {
      setCoordinatorError(
        'Please enter municipal remarks explaining why this report is rejected.'
      );
      return;
    }
    if (nextStatus === 'Dispatched' && !assignedTeam.trim()) {
      setCoordinatorError(
        'Please enter an assigned response team before dispatching.'
      );
      return;
    }

    setCoordinatorError(null);
    setCoordinatorFeedback(null);
    const nowIso = new Date().toISOString();
    const prevResp = inspectedReport.municipalResponse || {};

    const nextResponse: MunicipalResponseInfo = {
      assignedTeam: assignedTeam.trim() || undefined,
      municipalRemarks: municipalRemarks.trim() || undefined,
      resolutionNotes: resolutionNotes.trim() || undefined,
      verificationDate:
        nextStatus === 'Verified'
          ? prevResp.verificationDate || nowIso
          : prevResp.verificationDate,
      resolutionDate:
        nextStatus === 'Resolved'
          ? prevResp.resolutionDate || nowIso
          : prevResp.resolutionDate,
    };

    const statusChanged = nextStatus !== inspectedReport.status;
    const timelineNote = statusChanged
      ? municipalRemarks.trim() ||
        (nextStatus === 'Dispatched' && assignedTeam.trim()
          ? `Dispatched to ${assignedTeam.trim()}`
          : nextStatus === 'Resolved' && resolutionNotes.trim()
          ? resolutionNotes.trim()
          : `Status updated to ${nextStatus}`)
      : undefined;

    setCoordinatorSaving(true);
    try {
      await onUpdateReport(inspectedReport.id, {
        status: nextStatus,
        municipalResponse: nextResponse,
        timelineNote,
      });
      setDraftStatus(nextStatus);
      setCoordinatorFeedback(
        statusChanged
          ? `Updated ${inspectedReport.id} to ${nextStatus}.`
          : `Saved municipal response notes for ${inspectedReport.id}.`
      );
    } catch (err: unknown) {
      setCoordinatorError(
        err instanceof Error
          ? err.message
          : 'Failed to update report in database.'
      );
    } finally {
      setCoordinatorSaving(false);
    }
  };

  const handleConfirmDelete = async (reportId: string) => {
    if (!onDeleteReport) return;
    setDeletingReport(true);
    setDeleteError(null);
    try {
      await onDeleteReport(reportId);
      setConfirmDeleteId(null);
      setInspectedReportId(null);
    } catch (err: unknown) {
      setDeleteError(
        err instanceof Error ? err.message : 'Unable to delete report.'
      );
    } finally {
      setDeletingReport(false);
    }
  };

  // Summary counts for citizen tracking or coordinator overview
  const trackingStats = useMemo(() => {
    const source = isCoordinator ? reports : ownReports;
    return {
      total: source.length,
      awaitingReview: source.filter(
        (r) => r.status === 'Submitted' || r.status === 'Under Review'
      ).length,
      activeAction: source.filter(
        (r) => r.status === 'Verified' || r.status === 'Dispatched'
      ).length,
      closed: source.filter(
        (r) => r.status === 'Resolved' || r.status === 'Rejected'
      ).length,
    };
  }, [isCoordinator, reports, ownReports]);

  return (
    <div className="space-y-5">
      <ScreenHero
        tone="azure"
        eyebrow={isCoordinator ? 'Triage desk' : 'Your reports'}
        title="From street to solution"
        text="Follow every report from submission to resolution."
        level={trackingStats.activeAction + trackingStats.awaitingReview > 0 ? 2 : 0}
        chips={[
          { label: 'Awaiting review', value: trackingStats.awaitingReview },
          { label: 'In action', value: trackingStats.activeAction },
        ]}
        ring={{ value: trackingStats.closed, total: trackingStats.total, label: 'Reports closed' }}
      />
      <DemoBanner compact isLiveDatabase={isLiveDatabase} />

      {reportsError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900"
        >
          <span className="flex items-center gap-2 font-medium">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
            <span>{reportsError}</span>
          </span>
          {onRefreshReports && (
            <button
              type="button"
              onClick={() => void onRefreshReports()}
              className="min-h-[32px] rounded-md border border-red-300 bg-white px-3 py-1 font-semibold text-red-800 hover:bg-red-100"
            >
              Retry Sync
            </button>
          )}
        </div>
      )}

      {/* Role & Report Tracking Header */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5 font-semibold text-blue-800">
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{user.role}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>{user.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{user.email}</span>
            </div>
            <h2 className="mt-1 font-display text-base font-semibold text-slate-900">
              {isCoordinator
                ? 'Municipal Report Triage & Response Directory'
                : 'Citizen Report Progress Tracking'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              {isCoordinator
                ? 'Authorized coordinators can verify, reject, dispatch field teams, and record resolution notes across all reports.'
                : isLiveDatabase
                ? 'Database Row Level Security limits your feed to reports submitted under your authenticated account.'
                : 'Track the status timeline and municipal response details for reports you have submitted.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(!isLiveDatabase || isCoordinator) && (
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setScopeTab('my-reports');
                    setInspectedReportId(ownReports[0]?.id || null);
                  }}
                  className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    scopeTab === 'my-reports'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  My Reports ({ownReports.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScopeTab('all-reports');
                    setInspectedReportId(reports[0]?.id || null);
                  }}
                  className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    scopeTab === 'all-reports'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {isCoordinator
                    ? `All Reports (${reports.length})`
                    : `Community Demo Feed (${reports.length})`}
                </button>
              </div>
            )}

            {onRefreshReports && isLiveDatabase && (
              <button
                type="button"
                onClick={() => void onRefreshReports()}
                disabled={reportsLoading}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${reportsLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{reportsLoading ? 'Syncing...' : 'Refresh'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onNavigateToReportForm}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Report</span>
            </button>
          </div>
        </div>

        {/* Interactive Tracking Summary Metrics */}
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => setStatusFilter('All')}
            className="rounded-xl p-2 text-left transition-colors hover:bg-slate-50"
          >
            <p className="text-[11px] font-medium text-slate-500">
              {isCoordinator ? 'Total System Reports' : 'My Submitted Reports'}
            </p>
            <p className="mt-0.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
              {trackingStats.total}
            </p>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('Submitted')}
            className="rounded-xl p-2 text-left transition-colors hover:bg-indigo-50/50"
          >
            <p className="text-[11px] font-medium text-slate-500">Submitted / Under Review</p>
            <p className="mt-0.5 font-mono text-lg font-bold text-indigo-700 tabular-nums">
              {trackingStats.awaitingReview}
            </p>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('Verified')}
            className="rounded-xl p-2 text-left transition-colors hover:bg-blue-50/50"
          >
            <p className="text-[11px] font-medium text-slate-500">Verified / Dispatched</p>
            <p className="mt-0.5 font-mono text-lg font-bold text-blue-700 tabular-nums">
              {trackingStats.activeAction}
            </p>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('Resolved')}
            className="rounded-xl p-2 text-left transition-colors hover:bg-emerald-50/50"
          >
            <p className="text-[11px] font-medium text-slate-500">Resolved / Closed</p>
            <p className="mt-0.5 font-mono text-lg font-bold text-emerald-700 tabular-nums">
              {trackingStats.closed}
            </p>
          </button>
        </div>
      </section>

      {/* Search & Filter Toolbar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search ID, neighborhood, or reporter..."
            aria-label="Search flood reports"
            className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <select
          aria-label="Filter by city"
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value as CityId)}
          className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
        >
          <option value="all">All Cities</option>
          {PAKISTAN_CITIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'All' | ReportStatus)}
          className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
        >
          <option value="All">All Statuses</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by severity"
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value as 'All' | SeverityLevel)}
          className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
        >
          <option value="All">All Severities</option>
          <option value="Critical">Critical</option>
          <option value="High">High</option>
          <option value="Moderate">Moderate</option>
          <option value="Low">Low</option>
        </select>
      </div>

      {/* Main List + Detail & Timeline Panel */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className={inspectedReport ? 'lg:col-span-7' : 'lg:col-span-12'}>
          {reportsLoading && filteredReports.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
              <Loader2
                className="mx-auto h-7 w-7 animate-spin text-blue-700"
                aria-hidden="true"
              />
              <p className="mt-3 text-sm font-semibold text-slate-900">
                Loading reports from Supabase PostgreSQL...
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Applying authenticated Row Level Security policies for {user.role}.
              </p>
            </div>
          ) : filteredReports.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
              <ClipboardCheck className="mx-auto h-7 w-7 text-slate-300" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-slate-900">
                {scopeTab === 'my-reports' && ownReports.length === 0
                  ? 'You have not submitted any reports under this user profile yet'
                  : 'No matching reports found'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {scopeTab === 'my-reports' && ownReports.length === 0
                  ? 'Submit a waterlogging report to generate a unique tracking ID and follow its progress timeline.'
                  : 'Try clearing one of the active filters or searching a different neighborhood.'}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {scopeTab === 'my-reports' && ownReports.length === 0 ? (
                  <button
                    type="button"
                    onClick={onNavigateToReportForm}
                    className="min-h-[38px] rounded-lg bg-blue-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    Submit First Report
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setCityFilter('all');
                      setStatusFilter('All');
                      setSeverityFilter('All');
                    }}
                    className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                      <th className="px-4 py-3">Report &amp; Reporter</th>
                      <th className="px-4 py-3">City &amp; Area</th>
                      <th className="px-4 py-3">Severity</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Submitted</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredReports.map((report) => {
                      const isSelected = inspectedReportId === report.id;
                      return (
                        <tr
                          key={report.id}
                          onClick={() => {
                            setInspectedReportId(report.id);
                            setMobileDetailOpen(true);
                          }}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="px-4 py-3.5">
                            <p className="font-mono text-[11px] text-slate-500">
                              {report.id} · {report.reporterName}
                            </p>
                            <p className="mt-0.5 font-medium text-slate-900 line-clamp-1">
                              {report.title}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-700">
                            <p className="font-medium text-slate-900">{report.cityName}</p>
                            <p className="text-slate-500">{report.neighborhood}</p>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <SeverityIndicator severity={report.severity} />
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <StatusIndicator status={report.status} />
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                            {formatRelativeTimestamp(report.submittedAt || report.timestamp)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card List (Tap opens full report detail screen) */}
              <div className="space-y-3 md:hidden">
                {filteredReports.map((report) => (
                  <button
                    key={report.id}
                    type="button"
                    onClick={() => {
                      setInspectedReportId(report.id);
                      setMobileDetailOpen(true);
                    }}
                    className={`w-full rounded-2xl border bg-white p-4 text-left shadow-xs transition-all active:scale-[0.985] ${
                      inspectedReportId === report.id
                        ? 'border-blue-600 bg-blue-50/30'
                        : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-blue-800">{report.id}</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <span>{formatRelativeTimestamp(report.submittedAt || report.timestamp)}</span>
                        <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-slate-900">
                      {report.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {report.cityName} · {report.neighborhood}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <SeverityIndicator severity={report.severity} />
                      <StatusIndicator status={report.status} />
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Desktop & Tablet Side Inspection Panel (Hidden on mobile when drawer handles details) */}
        {inspectedReport && (
          <aside className="hidden lg:block lg:col-span-5">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 space-y-5 shadow-xs">
              {/* Header */}
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs text-slate-500">
                    {inspectedReport.id} ·{' '}
                    {inspectedReport.isDemoData
                      ? 'Demonstration Record'
                      : 'PostgreSQL Record'}
                  </p>
                  <h3 className="mt-1 font-display text-base font-semibold text-slate-900">
                    {inspectedReport.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {inspectedReport.cityName} · {inspectedReport.neighborhood}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close report details"
                  onClick={() => {
                    setInspectedReportId(null);
                    setMobileDetailOpen(false);
                  }}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-y border-slate-100 py-3">
                <div className="flex flex-wrap items-center gap-4">
                  <SeverityIndicator severity={inspectedReport.severity} />
                  <StatusIndicator status={inspectedReport.status} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onOpenRiskDetail && (
                    <button
                      type="button"
                      onClick={() => onOpenRiskDetail(inspectedReport.id)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap"
                    >
                      <span>Risk Detail</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onLocateOnMap(inspectedReport.id)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <MapPin className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                    <span>Locate on Map</span>
                  </button>
                  {onDeleteReport &&
                    canDeleteReport(inspectedReport, user, isLiveDatabase) &&
                    confirmDeleteId !== inspectedReport.id && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(inspectedReport.id)}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    )}
                </div>
              </div>

              {confirmDeleteId === inspectedReport.id && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                  <p className="font-semibold">Confirm report deletion?</p>
                  <p className="mt-0.5 text-red-800">
                    This permanently removes {inspectedReport.id}
                    {isLiveDatabase ? ' from PostgreSQL' : ' from your demo session'}.
                  </p>
                  {deleteError && (
                    <p role="alert" className="mt-1.5 font-medium text-red-700">
                      {deleteError}
                    </p>
                  )}
                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={deletingReport}
                      onClick={() => void handleConfirmDelete(inspectedReport.id)}
                      className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md bg-red-700 px-3 py-1 font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                    >
                      {deletingReport && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      )}
                      <span>{deletingReport ? 'Deleting...' : 'Confirm Delete'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={deletingReport}
                      onClick={() => setConfirmDeleteId(null)}
                      className="min-h-[32px] rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {inspectedReport.imageUrl && (
                <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                  <img
                    src={inspectedReport.imageUrl}
                    alt={inspectedReport.imageCaption || inspectedReport.title}
                    referrerPolicy="no-referrer"
                    className="h-44 w-full object-cover"
                  />
                </div>
              )}

              <p className="text-sm leading-relaxed text-slate-700">
                {inspectedReport.description}
              </p>

              {inspectedReport.aiSummary && (
                <div className="rounded-lg border border-blue-100 bg-blue-50/70 p-3 text-xs text-slate-700">
                  <p className="font-semibold text-blue-900">AI Visual Note</p>
                  <p className="mt-1">{inspectedReport.aiSummary}</p>
                </div>
              )}

              {/* Reporter & Submission Metadata */}
              <dl className="space-y-2 border-t border-slate-100 pt-3 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Reporter</dt>
                  <dd className="text-right font-medium text-slate-900">
                    {inspectedReport.reporterName}
                    {inspectedReport.reporterEmail ? ` (${inspectedReport.reporterEmail})` : ''}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Submitted At</dt>
                  <dd className="font-mono text-slate-700 tabular-nums">
                    {formatRelativeTimestamp(
                      inspectedReport.submittedAt || inspectedReport.timestamp
                    )}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Coordinates / Depth</dt>
                  <dd className="font-mono text-slate-700 tabular-nums">
                    {inspectedReport.lat.toFixed(4)}, {inspectedReport.lng.toFixed(4)} · ~
                    {inspectedReport.estimatedDepthCm} cm
                  </dd>
                </div>
              </dl>

              {/* Visual Progress Timeline */}
              <div className="border-t border-slate-100 pt-4">
                <ReportProgressTimeline report={inspectedReport} />
              </div>

              {/* Municipal Response Details */}
              <div className="border-t border-slate-100 pt-4">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-blue-700" aria-hidden="true" />
                  <h4 className="text-xs font-semibold text-slate-900">
                    Municipal Response Details
                  </h4>
                </div>

                {!isCoordinator ? (
                  <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Assigned Team</span>
                      <span className="font-medium text-slate-900 text-right">
                        {inspectedReport.municipalResponse?.assignedTeam || 'Not yet assigned'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Verification Date</span>
                      <span className="font-mono text-slate-700 tabular-nums">
                        {inspectedReport.municipalResponse?.verificationDate
                          ? formatRelativeTimestamp(
                              inspectedReport.municipalResponse.verificationDate
                            )
                          : 'Pending'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Resolution Date</span>
                      <span className="font-mono text-slate-700 tabular-nums">
                        {inspectedReport.municipalResponse?.resolutionDate
                          ? formatRelativeTimestamp(
                              inspectedReport.municipalResponse.resolutionDate
                            )
                          : 'Pending'}
                      </span>
                    </div>
                    {inspectedReport.municipalResponse?.municipalRemarks && (
                      <div className="border-t border-slate-200 pt-2">
                        <span className="font-medium text-slate-600">Municipal Remarks:</span>
                        <p className="mt-0.5 text-slate-800 leading-relaxed">
                          {inspectedReport.municipalResponse.municipalRemarks}
                        </p>
                      </div>
                    )}
                    {inspectedReport.municipalResponse?.resolutionNotes && (
                      <div className="border-t border-slate-200 pt-2">
                        <span className="font-medium text-slate-600">Resolution Notes:</span>
                        <p className="mt-0.5 text-slate-800 leading-relaxed">
                          {inspectedReport.municipalResponse.resolutionNotes}
                        </p>
                      </div>
                    )}

                    <div className="flex items-start gap-2 border-t border-slate-200 pt-2.5 text-[11px] text-slate-500">
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      <span>
                        {isLiveDatabase
                          ? 'Only authenticated Municipal Coordinators can verify, reject, dispatch, or resolve reports (enforced by Supabase PostgreSQL Row Level Security).'
                          : 'Only Municipal Coordinators can verify, reject, dispatch, or resolve reports. (Offline demonstration mode; connect Supabase for database RLS enforcement.)'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                    <div>
                      <label
                        htmlFor="coord-status"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Workflow Status
                      </label>
                      <select
                        id="coord-status"
                        value={draftStatus}
                        onChange={(e) => setDraftStatus(e.target.value as ReportStatus)}
                        className="mt-1 w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                      >
                        {STATUS_OPTIONS.map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="coord-team"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Assigned Response Team
                      </label>
                      <input
                        id="coord-team"
                        type="text"
                        value={assignedTeam}
                        onChange={(e) => setAssignedTeam(e.target.value)}
                        placeholder="e.g., WASA Lahore Drain Unit 03"
                        className="mt-1 w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                      <div>
                        <span className="block text-slate-500">Verification Date</span>
                        <span className="font-mono tabular-nums text-slate-800">
                          {inspectedReport.municipalResponse?.verificationDate
                            ? formatRelativeTimestamp(
                                inspectedReport.municipalResponse.verificationDate
                              )
                            : 'Auto-set on Verify'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-slate-500">Resolution Date</span>
                        <span className="font-mono tabular-nums text-slate-800">
                          {inspectedReport.municipalResponse?.resolutionDate
                            ? formatRelativeTimestamp(
                                inspectedReport.municipalResponse.resolutionDate
                              )
                            : 'Auto-set on Resolve'}
                        </span>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="coord-remarks"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Municipal Remarks
                      </label>
                      <textarea
                        id="coord-remarks"
                        rows={2}
                        value={municipalRemarks}
                        onChange={(e) => setMunicipalRemarks(e.target.value)}
                        placeholder="Inspection notes, diversion advice, or rejection reason..."
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="coord-resolution"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Resolution Notes
                      </label>
                      <textarea
                        id="coord-resolution"
                        rows={2}
                        value={resolutionNotes}
                        onChange={(e) => setResolutionNotes(e.target.value)}
                        placeholder="Drainage clearance summary and post-work verification..."
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>

                    {coordinatorError && (
                      <p role="alert" className="text-xs font-medium text-red-700">
                        {coordinatorError}
                      </p>
                    )}

                    {coordinatorFeedback && (
                      <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{coordinatorFeedback}</span>
                      </p>
                    )}

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        disabled={coordinatorSaving}
                        onClick={() => void handleSaveCoordinatorUpdate('Under Review')}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-60"
                      >
                        {coordinatorSaving && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
                        <span>Under Review</span>
                      </button>
                      <button
                        type="button"
                        disabled={coordinatorSaving}
                        onClick={() => void handleSaveCoordinatorUpdate('Verified')}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-60"
                      >
                        {coordinatorSaving && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
                        <span>Verify</span>
                      </button>
                      <button
                        type="button"
                        disabled={coordinatorSaving}
                        onClick={() => void handleSaveCoordinatorUpdate('Dispatched')}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60"
                      >
                        {coordinatorSaving && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
                        <span>Dispatch</span>
                      </button>
                      <button
                        type="button"
                        disabled={coordinatorSaving}
                        onClick={() => void handleSaveCoordinatorUpdate('Resolved')}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
                      >
                        {coordinatorSaving && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
                        <span>Resolve</span>
                      </button>
                      <button
                        type="button"
                        disabled={coordinatorSaving}
                        onClick={() => void handleSaveCoordinatorUpdate('Rejected')}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-800 hover:bg-red-100 disabled:opacity-60"
                      >
                        {coordinatorSaving && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
                        <span>Reject</span>
                      </button>
                      <button
                        type="button"
                        disabled={coordinatorSaving}
                        onClick={() => void handleSaveCoordinatorUpdate()}
                        className="ml-auto inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                      >
                        {coordinatorSaving && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        )}
                        <span>{coordinatorSaving ? 'Saving...' : 'Save Response'}</span>
                      </button>
                    </div>

                    <p className="text-[11px] leading-relaxed text-slate-500">
                      {isLiveDatabase
                        ? 'Authorized via authenticated PostgreSQL profile role and Supabase Row Level Security.'
                        : 'Offline demonstration mode: role preview is local only. Connect Supabase to enforce database RLS policies.'}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Mobile & Tablet Detailed Report Screen Drawer (< lg) */}
      {inspectedReport && mobileDetailOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-slate-50 lg:hidden floodlens-view-enter"
          role="dialog"
          aria-modal="true"
          aria-label={`Detailed report ${inspectedReport.id}`}
        >
          {/* Mobile Detail Top Bar */}
          <div className="sticky top-0 z-10 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4">
            <button
              type="button"
              onClick={() => setMobileDetailOpen(false)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Reports</span>
            </button>
            <span className="truncate font-mono text-xs font-semibold text-blue-800">
              {inspectedReport.id}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-5 px-4 py-5 pb-[max(3rem,env(safe-area-inset-bottom))]">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
              <div>
                <p className="font-mono text-xs text-slate-500">
                  {inspectedReport.id} ·{' '}
                  {inspectedReport.isDemoData ? 'Demonstration Record' : 'PostgreSQL Record'}
                </p>
                <h3 className="mt-1 font-display text-base font-bold text-slate-900">
                  {inspectedReport.title}
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  {inspectedReport.cityName} · {inspectedReport.neighborhood}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 border-y border-slate-100 py-3">
                <SeverityIndicator severity={inspectedReport.severity} />
                <StatusIndicator status={inspectedReport.status} />
              </div>

              <div className="flex flex-wrap gap-2">
                {onOpenRiskDetail && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileDetailOpen(false);
                      onOpenRiskDetail(inspectedReport.id);
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800"
                  >
                    <span>Risk Detail</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileDetailOpen(false);
                    onLocateOnMap(inspectedReport.id);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                >
                  <MapPin className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                  <span>Locate on Map</span>
                </button>
                {onDeleteReport &&
                  canDeleteReport(inspectedReport, user, isLiveDatabase) &&
                  confirmDeleteId !== inspectedReport.id && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(inspectedReport.id)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  )}
              </div>

              {confirmDeleteId === inspectedReport.id && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                  <p className="font-semibold">Confirm report deletion?</p>
                  {deleteError && (
                    <p role="alert" className="mt-1 font-medium text-red-700">
                      {deleteError}
                    </p>
                  )}
                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={deletingReport}
                      onClick={() => void handleConfirmDelete(inspectedReport.id)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-red-700 px-3 py-1 font-semibold text-white disabled:opacity-60"
                    >
                      {deletingReport && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                      <span>{deletingReport ? 'Deleting...' : 'Confirm Delete'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={deletingReport}
                      onClick={() => setConfirmDeleteId(null)}
                      className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {inspectedReport.imageUrl && (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                  <img
                    src={inspectedReport.imageUrl}
                    alt={inspectedReport.imageCaption || inspectedReport.title}
                    referrerPolicy="no-referrer"
                    className="h-44 w-full object-cover"
                  />
                </div>
              )}

              <p className="text-sm leading-relaxed text-slate-700">
                {inspectedReport.description}
              </p>

              {inspectedReport.aiSummary && (
                <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-xs text-slate-700">
                  <p className="font-semibold text-blue-900">AI Visual Note</p>
                  <p className="mt-1">{inspectedReport.aiSummary}</p>
                </div>
              )}

              <dl className="space-y-2 border-t border-slate-100 pt-3 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Reporter</dt>
                  <dd className="text-right font-medium text-slate-900">
                    {inspectedReport.reporterName}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Submitted</dt>
                  <dd className="font-mono text-slate-700 tabular-nums">
                    {formatRelativeTimestamp(
                      inspectedReport.submittedAt || inspectedReport.timestamp
                    )}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Depth / Coordinates</dt>
                  <dd className="font-mono text-slate-700 tabular-nums">
                    ~{inspectedReport.estimatedDepthCm} cm · {inspectedReport.lat.toFixed(4)},{' '}
                    {inspectedReport.lng.toFixed(4)}
                  </dd>
                </div>
              </dl>

              <div className="border-t border-slate-100 pt-4">
                <ReportProgressTimeline report={inspectedReport} />
              </div>

              <div className="border-t border-slate-100 pt-4">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-blue-700" aria-hidden="true" />
                  <h4 className="text-xs font-semibold text-slate-900">
                    Municipal Response Details
                  </h4>
                </div>

                {!isCoordinator ? (
                  <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Assigned Team</span>
                      <span className="font-medium text-slate-900">
                        {inspectedReport.municipalResponse?.assignedTeam || 'Not yet assigned'}
                      </span>
                    </div>
                    {inspectedReport.municipalResponse?.municipalRemarks && (
                      <div className="border-t border-slate-200 pt-2">
                        <span className="font-medium text-slate-600">Municipal Remarks:</span>
                        <p className="mt-0.5 text-slate-800">
                          {inspectedReport.municipalResponse.municipalRemarks}
                        </p>
                      </div>
                    )}
                    {inspectedReport.municipalResponse?.resolutionNotes && (
                      <div className="border-t border-slate-200 pt-2">
                        <span className="font-medium text-slate-600">Resolution Notes:</span>
                        <p className="mt-0.5 text-slate-800">
                          {inspectedReport.municipalResponse.resolutionNotes}
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <div>
                      <label htmlFor="m-coord-status" className="block text-xs font-medium text-slate-700">
                        Workflow Status
                      </label>
                      <select
                        id="m-coord-status"
                        value={draftStatus}
                        onChange={(e) => setDraftStatus(e.target.value as ReportStatus)}
                        className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900"
                      >
                        {STATUS_OPTIONS.map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="m-coord-team" className="block text-xs font-medium text-slate-700">
                        Assigned Response Team
                      </label>
                      <input
                        id="m-coord-team"
                        type="text"
                        value={assignedTeam}
                        onChange={(e) => setAssignedTeam(e.target.value)}
                        placeholder="e.g., WASA Lahore Drain Unit 03"
                        className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                      />
                    </div>

                    <div>
                      <label htmlFor="m-coord-remarks" className="block text-xs font-medium text-slate-700">
                        Municipal Remarks
                      </label>
                      <textarea
                        id="m-coord-remarks"
                        rows={2}
                        value={municipalRemarks}
                        onChange={(e) => setMunicipalRemarks(e.target.value)}
                        placeholder="Inspection notes, diversion advice, or rejection reason..."
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                      />
                    </div>

                    <div>
                      <label htmlFor="m-coord-resolution" className="block text-xs font-medium text-slate-700">
                        Resolution Notes
                      </label>
                      <textarea
                        id="m-coord-resolution"
                        rows={2}
                        value={resolutionNotes}
                        onChange={(e) => setResolutionNotes(e.target.value)}
                        placeholder="Drainage clearance summary..."
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                      />
                    </div>

                    {coordinatorError && (
                      <p role="alert" className="text-xs font-medium text-red-700">
                        {coordinatorError}
                      </p>
                    )}

                    {coordinatorFeedback && (
                      <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{coordinatorFeedback}</span>
                      </p>
                    )}

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        disabled={coordinatorSaving}
                        onClick={() => void handleSaveCoordinatorUpdate('Under Review')}
                        className="min-h-[40px] rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 disabled:opacity-60"
                      >
                        Under Review
                      </button>
                      <button
                        type="button"
                        disabled={coordinatorSaving}
                        onClick={() => void handleSaveCoordinatorUpdate('Verified')}
                        className="min-h-[40px] rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 disabled:opacity-60"
                      >
                        Verify
                      </button>
                      <button
                        type="button"
                        disabled={coordinatorSaving}
                        onClick={() => void handleSaveCoordinatorUpdate('Dispatched')}
                        className="min-h-[40px] rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 disabled:opacity-60"
                      >
                        Dispatch
                      </button>
                      <button
                        type="button"
                        disabled={coordinatorSaving}
                        onClick={() => void handleSaveCoordinatorUpdate('Resolved')}
                        className="min-h-[40px] rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 disabled:opacity-60"
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        disabled={coordinatorSaving}
                        onClick={() => void handleSaveCoordinatorUpdate('Rejected')}
                        className="min-h-[40px] rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 disabled:opacity-60"
                      >
                        Reject
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={coordinatorSaving}
                      onClick={() => void handleSaveCoordinatorUpdate()}
                      className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                    >
                      {coordinatorSaving && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      )}
                      <span>{coordinatorSaving ? 'Saving...' : 'Save Municipal Response'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
