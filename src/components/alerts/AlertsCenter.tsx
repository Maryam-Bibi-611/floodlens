import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  History,
  Loader2,
  Mail,
  MapPin,
  PlusCircle,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_REPORT_ALERT_THRESHOLDS,
  PAKISTAN_CITIES,
  formatRelativeTimestamp,
} from '../../data/demoData';
import { validateReportAlertThresholds } from '../../services/alertEngine';
import {
  AlertHistoryEvent,
  AlertLevel,
  AlertStatus,
  CityId,
  HazardAlert,
  ReportAlertThresholdConfig,
  UserRole,
} from '../../types/floodlens';
import { DemoBanner } from '../common/DemoBanner';
import { ScreenHero } from '../common/ScreenHero';
import { AlertLevelIndicator } from '../common/SeverityBadge';

interface AlertsCenterProps {
  alerts: HazardAlert[];
  acknowledgedIds: string[];
  onToggleAcknowledge: (alertId: string) => void;
  onOpenMap: () => void;
  onOpenAlertOnMap?: (alertId: string) => void;
  focusedAlertId?: string | null;
  onFocusedAlertHandled?: () => void;
  isLiveDatabase?: boolean;
  userRole: UserRole;
  onCreateAlert?: (input: {
    title: string;
    cityId: Exclude<CityId, 'all'>;
    area: string;
    level: AlertLevel;
    guidance: string;
    affectedRoutes: string[];
  }) => Promise<void> | void;
  onUpdateAlertStatus?: (
    alert: HazardAlert,
    status: AlertStatus
  ) => Promise<void> | void;
  onCoordinatorAcknowledge?: (alert: HazardAlert) => Promise<void> | void;
  onResolveAlert?: (alert: HazardAlert) => Promise<void> | void;
  onReopenAlert?: (alert: HazardAlert) => Promise<void> | void;
  onDeleteAlert?: (alert: HazardAlert) => Promise<void> | void;
  reportThresholds?: ReportAlertThresholdConfig;
  onUpdateReportThresholds?: (next: ReportAlertThresholdConfig) => void;
  emailDispatchStatus?: string | null;
  emailNotificationsEnabled?: boolean;
  onSendEmailNotification?: (alert: HazardAlert) => Promise<void> | void;
}

function getAlertStatusBadgeClass(status: AlertStatus): string {
  switch (status) {
    case 'Resolved':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'Acknowledged':
      return 'border-blue-200 bg-blue-50 text-blue-800';
    case 'Expired':
      return 'border-slate-200 bg-slate-100 text-slate-600';
    case 'Active':
    default:
      return 'border-amber-200 bg-amber-50 text-amber-800';
  }
}

export function AlertsCenter({
  alerts,
  acknowledgedIds,
  onToggleAcknowledge,
  onOpenMap,
  onOpenAlertOnMap,
  focusedAlertId = null,
  onFocusedAlertHandled,
  isLiveDatabase = false,
  userRole,
  onCreateAlert,
  onUpdateAlertStatus,
  onCoordinatorAcknowledge,
  onResolveAlert,
  onReopenAlert,
  onDeleteAlert,
  reportThresholds = DEFAULT_REPORT_ALERT_THRESHOLDS,
  onUpdateReportThresholds,
  emailDispatchStatus,
  emailNotificationsEnabled = false,
  onSendEmailNotification,
}: AlertsCenterProps) {
  const isCoordinator = userRole === 'Municipal Coordinator';

  const [cityFilter, setCityFilter] = useState<CityId>('all');
  const [levelFilter, setLevelFilter] = useState<'All' | AlertLevel>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | AlertStatus>('All');
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [inspectedAlertId, setInspectedAlertId] = useState<string | null>(null);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showThresholdPanel, setShowThresholdPanel] = useState(false);
  const [title, setTitle] = useState('');
  const [cityId, setCityId] = useState<Exclude<CityId, 'all'>>('lahore');
  const [area, setArea] = useState('');
  const [level, setLevel] = useState<AlertLevel>('Warning');
  const [routesInput, setRoutesInput] = useState('');
  const [guidance, setGuidance] = useState('');
  const [creating, setCreating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [busyAlertId, setBusyAlertId] = useState<string | null>(null);

  const [advDepth, setAdvDepth] = useState(String(reportThresholds.advisoryMinDepthCm));
  const [warnDepth, setWarnDepth] = useState(String(reportThresholds.warningMinDepthCm));
  const [emergDepth, setEmergDepth] = useState(String(reportThresholds.emergencyMinDepthCm));

  const activeAlertsCount = alerts.filter(
    (a) => (a.status || 'Active') === 'Active'
  ).length;
  const emergencyAlertsCount = alerts.filter(
    (a) => a.level === 'Emergency' && a.status !== 'Resolved' && a.status !== 'Expired'
  ).length;
  const acknowledgedAlertsCount = alerts.filter(
    (a) => a.status === 'Acknowledged'
  ).length;
  const resolvedAlertsCount = alerts.filter((a) => a.status === 'Resolved').length;

  const filteredAlerts = useMemo(() => {
    return alerts.filter((a) => {
      const normalizedStatus = a.status || 'Active';
      if (cityFilter !== 'all' && a.cityId !== cityFilter) return false;
      if (levelFilter !== 'All' && a.level !== levelFilter) return false;
      if (statusFilter !== 'All' && normalizedStatus !== statusFilter) return false;
      return true;
    });
  }, [alerts, cityFilter, levelFilter, statusFilter]);

  const inspectedAlert = useMemo(
    () => alerts.find((a) => a.id === inspectedAlertId) || null,
    [alerts, inspectedAlertId]
  );

  const recentHistoryFeed = useMemo(() => {
    const entries: Array<
      AlertHistoryEvent & { alertId: string; alertTitle: string; cityName: string }
    > = [];
    alerts.forEach((alert) => {
      const events =
        Array.isArray(alert.history) && alert.history.length > 0
          ? alert.history
          : [
              {
                action: (alert.sourceType === 'manual'
                  ? 'Manual-Published'
                  : 'Auto-Generated') as AlertHistoryEvent['action'],
                timestamp: alert.issuedAt,
                actorName: alert.sourceLabel,
                actorRole: 'Automation Engine' as const,
                level: alert.level,
                note: alert.guidance,
              },
            ];
      events.forEach((ev) => {
        entries.push({
          ...ev,
          alertId: alert.id,
          alertTitle: alert.title,
          cityName: alert.cityName,
        });
      });
    });

    return entries
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 12);
  }, [alerts]);

  const handlePublishAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCoordinator || !onCreateAlert) return;
    setActionError(null);
    setActionMessage(null);

    if (title.trim().length < 5 || area.trim().length < 3 || guidance.trim().length < 10) {
      setActionError(
        'Please provide a title (5+ chars), area (3+ chars), and guidance message (10+ chars).'
      );
      return;
    }

    const affectedRoutes = routesInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setCreating(true);
    try {
      await onCreateAlert({
        title: title.trim(),
        cityId,
        area: area.trim(),
        level,
        guidance: guidance.trim(),
        affectedRoutes: affectedRoutes.length > 0 ? affectedRoutes : [area.trim()],
      });
      setTitle('');
      setArea('');
      setRoutesInput('');
      setGuidance('');
      setShowCreateForm(false);
      setActionMessage('Hazard alert published and in-app notifications generated.');
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to publish alert.'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleSaveReportThresholds = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCoordinator || !onUpdateReportThresholds) return;
    setActionError(null);
    setActionMessage(null);

    const next: ReportAlertThresholdConfig = {
      advisoryMinDepthCm: Number(advDepth),
      warningMinDepthCm: Number(warnDepth),
      emergencyMinDepthCm: Number(emergDepth),
    };
    const check = validateReportAlertThresholds(next);
    if (!check.valid) {
      setActionError(check.error || 'Invalid report alert threshold values.');
      return;
    }

    onUpdateReportThresholds(next);
    setShowThresholdPanel(false);
    setActionMessage(
      `Report thresholds saved on this device: Advisory >= ${next.advisoryMinDepthCm} cm, Warning >= ${next.warningMinDepthCm} cm, Emergency >= ${next.emergencyMinDepthCm} cm.`
    );
  };

  const handleCoordinatorAck = async (alert: HazardAlert) => {
    if (!isCoordinator) return;
    setActionError(null);
    setActionMessage(null);
    setBusyAlertId(alert.id);
    try {
      if (onCoordinatorAcknowledge) {
        await onCoordinatorAcknowledge(alert);
      } else if (onUpdateAlertStatus) {
        await onUpdateAlertStatus(alert, 'Acknowledged');
      }
      setActionMessage(`Alert ${alert.id} marked as Acknowledged.`);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to acknowledge alert.'
      );
    } finally {
      setBusyAlertId(null);
    }
  };

  const handleCoordinatorResolve = async (alert: HazardAlert) => {
    if (!isCoordinator) return;
    setActionError(null);
    setActionMessage(null);
    setBusyAlertId(alert.id);
    try {
      if (onResolveAlert) {
        await onResolveAlert(alert);
      } else if (onUpdateAlertStatus) {
        await onUpdateAlertStatus(alert, 'Resolved');
      }
      setActionMessage(`Alert ${alert.id} resolved.`);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to resolve alert.'
      );
    } finally {
      setBusyAlertId(null);
    }
  };

  const handleCoordinatorReopen = async (alert: HazardAlert) => {
    if (!isCoordinator) return;
    setActionError(null);
    setActionMessage(null);
    setBusyAlertId(alert.id);
    try {
      if (onReopenAlert) {
        await onReopenAlert(alert);
      } else if (onUpdateAlertStatus) {
        await onUpdateAlertStatus(alert, 'Active');
      }
      setActionMessage(`Alert ${alert.id} reopened as Active.`);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to reopen alert.'
      );
    } finally {
      setBusyAlertId(null);
    }
  };

  const handleEmailDispatch = async (alert: HazardAlert) => {
    if (!isCoordinator || !onSendEmailNotification) return;
    setActionError(null);
    setActionMessage(null);
    setBusyAlertId(alert.id);
    try {
      await onSendEmailNotification(alert);
      setActionMessage(`Email notification request processed for ${alert.id}.`);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to dispatch email notification.'
      );
    } finally {
      setBusyAlertId(null);
    }
  };

  const handleDelete = async (alert: HazardAlert) => {
    if (!isCoordinator || !onDeleteAlert) return;
    setActionError(null);
    setActionMessage(null);
    setBusyAlertId(alert.id);
    try {
      await onDeleteAlert(alert);
      if (inspectedAlertId === alert.id) {
        setInspectedAlertId(null);
      }
      setActionMessage(`Alert ${alert.id} deleted.`);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to delete alert.'
      );
    } finally {
      setBusyAlertId(null);
    }
  };

  const handleCitizenAckToggle = (alert: HazardAlert) => {
    const wasAck = acknowledgedIds.includes(alert.id);
    onToggleAcknowledge(alert.id);
    setActionMessage(
      wasAck
        ? `Cleared the personal read mark for ${alert.id}. Municipal status is unchanged.`
        : `Marked ${alert.id} as read on this device. Municipal alert status is unchanged.`
    );
  };

  const openAlertOnMap = (alertId: string) => {
    if (onOpenAlertOnMap) {
      onOpenAlertOnMap(alertId);
      return;
    }
    onOpenMap();
  };

  useEffect(() => {
    if (!focusedAlertId) return;
    const match = alerts.find((alert) => alert.id === focusedAlertId);
    if (!match) return;
    setCityFilter('all');
    setLevelFilter('All');
    setStatusFilter('All');
    setInspectedAlertId(match.id);
    onFocusedAlertHandled?.();
  }, [focusedAlertId, alerts, onFocusedAlertHandled]);

  return (
    <div className="space-y-5">
      <ScreenHero
        tone={emergencyAlertsCount > 0 ? 'alarm' : activeAlertsCount > 0 ? 'deep' : 'azure'}
        eyebrow={emergencyAlertsCount > 0 ? 'Emergency in effect' : 'Hazard watch'}
        title="Stay one step ahead of the water"
        text="Advisories, warnings and emergencies for the roads you use."
        level={emergencyAlertsCount > 0 ? 4 : activeAlertsCount > 0 ? 2 : 0}
        chips={[
          { label: 'Emergency', value: emergencyAlertsCount },
          { label: 'Acknowledged', value: acknowledgedAlertsCount },
          { label: 'Resolved', value: resolvedAlertsCount },
        ]}
        ring={{ value: activeAlertsCount, total: alerts.length, label: 'Alerts active now' }}
      />
      <DemoBanner compact isLiveDatabase={isLiveDatabase} />

      {/* Interactive Alert Status Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <button
          type="button"
          onClick={() => {
            setStatusFilter('Active');
            setLevelFilter('All');
          }}
          data-edge="blue"
          className={`fl-edge rounded-2xl border bg-white p-4 text-left shadow-xs transition-all hover:border-blue-300 active:scale-[0.985] ${
            statusFilter === 'Active' ? 'border-blue-600 ring-1 ring-blue-200' : 'border-slate-200/90'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Active Alerts</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {activeAlertsCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setLevelFilter('Emergency');
            setStatusFilter('All');
          }}
          data-edge="red"
          className={`fl-edge rounded-2xl border bg-white p-4 text-left shadow-xs transition-all hover:border-red-300 active:scale-[0.985] ${
            levelFilter === 'Emergency' ? 'border-red-600 ring-1 ring-red-200' : 'border-slate-200/90'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Emergency Alerts</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-red-700 tabular-nums">
            {emergencyAlertsCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter('Acknowledged');
            setLevelFilter('All');
          }}
          data-edge="blue"
          className={`fl-edge rounded-2xl border bg-white p-4 text-left shadow-xs transition-all hover:border-blue-300 active:scale-[0.985] ${
            statusFilter === 'Acknowledged' ? 'border-blue-600 ring-1 ring-blue-200' : 'border-slate-200/90'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Acknowledged</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-blue-700 tabular-nums">
            {acknowledgedAlertsCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter('Resolved');
            setLevelFilter('All');
          }}
          data-edge="green"
          className={`fl-edge rounded-2xl border bg-white p-4 text-left shadow-xs transition-all hover:border-emerald-300 active:scale-[0.985] ${
            statusFilter === 'Resolved' ? 'border-emerald-600 ring-1 ring-emerald-200' : 'border-slate-200/90'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Resolved Alerts</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-emerald-700 tabular-nums">
            {resolvedAlertsCount}
          </p>
        </button>
      </div>

      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {(actionMessage || emailDispatchStatus) && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-2xl border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-950"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
          <span>{actionMessage || emailDispatchStatus}</span>
        </div>
      )}

      {/* Filter Bar + Coordinator Tools */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['All', 'Emergency', 'Warning', 'Advisory'] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setLevelFilter(lvl)}
              className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                levelFilter === lvl
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {lvl === 'All' ? 'All Levels' : lvl}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter alerts by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'All' | AlertStatus)}
            className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900"
          >
            <option value="All">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Acknowledged">Acknowledged</option>
            <option value="Resolved">Resolved</option>
          </select>

          <select
            aria-label="Filter alerts by city"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value as CityId)}
            className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900"
          >
            <option value="all">All Cities in Pakistan</option>
            {PAKISTAN_CITIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          {isCoordinator && onUpdateReportThresholds && (
            <button
              type="button"
              onClick={() => setShowThresholdPanel((prev) => !prev)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Report Thresholds</span>
            </button>
          )}

          {isCoordinator && onCreateAlert && (
            <button
              type="button"
              onClick={() => setShowCreateForm((prev) => !prev)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showCreateForm ? 'Close Alert Form' : 'Publish Alert'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Configurable Verified Report Alert Thresholds */}
      {isCoordinator && showThresholdPanel && onUpdateReportThresholds && (
        <form
          onSubmit={handleSaveReportThresholds}
          className="floodlens-card-enter rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-xs"
        >
          <div className="border-b border-slate-100 pb-3">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Verified Flood Report Alert Thresholds
            </h2>
            <p className="text-xs text-slate-500">
              Configure water depth thresholds (cm) used when Municipal Coordinators verify or
              dispatch citizen reports to automatically generate or escalate alerts. These values
              stay on this device and are not written to the database.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="rep-adv" className="block text-xs font-medium text-blue-800">
                Advisory Depth Minimum (cm)
              </label>
              <input
                id="rep-adv"
                type="number"
                min="1"
                max="298"
                value={advDepth}
                onChange={(e) => setAdvDepth(e.target.value)}
                className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-300 px-3 py-1.5 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="rep-warn" className="block text-xs font-medium text-amber-800">
                Warning Depth Minimum (cm)
              </label>
              <input
                id="rep-warn"
                type="number"
                min="2"
                max="299"
                value={warnDepth}
                onChange={(e) => setWarnDepth(e.target.value)}
                className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-300 px-3 py-1.5 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="rep-emerg" className="block text-xs font-medium text-red-800">
                Emergency Depth Minimum (cm)
              </label>
              <input
                id="rep-emerg"
                type="number"
                min="3"
                max="300"
                value={emergDepth}
                onChange={(e) => setEmergDepth(e.target.value)}
                className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-300 px-3 py-1.5 font-mono text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowThresholdPanel(false)}
              className="min-h-[38px] rounded-xl border border-slate-300 px-4 py-1.5 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[38px] rounded-xl bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Apply Report Thresholds
            </button>
          </div>
        </form>
      )}

      {/* Coordinator Manual Alert Form */}
      {isCoordinator && showCreateForm && onCreateAlert && (
        <form
          onSubmit={handlePublishAlert}
          className="floodlens-card-enter rounded-2xl border border-blue-200 bg-white p-5 space-y-4 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Publish Municipal Hazard Alert
              </h2>
              <p className="text-xs text-slate-500">
                Restricted to Municipal Coordinators · Enforced by PostgreSQL RLS in live mode
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="alert-city" className="block text-xs font-medium text-slate-700">
                City
              </label>
              <select
                id="alert-city"
                value={cityId}
                onChange={(e) => setCityId(e.target.value as Exclude<CityId, 'all'>)}
                className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
              >
                {PAKISTAN_CITIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="alert-level" className="block text-xs font-medium text-slate-700">
                Alert Level
              </label>
              <select
                id="alert-level"
                value={level}
                onChange={(e) => setLevel(e.target.value as AlertLevel)}
                className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
              >
                <option value="Advisory">Advisory</option>
                <option value="Warning">Warning</option>
                <option value="Emergency">Emergency</option>
              </select>
            </div>

            <div>
              <label htmlFor="alert-area" className="block text-xs font-medium text-slate-700">
                Affected Area
              </label>
              <input
                id="alert-area"
                type="text"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="e.g., Kalma Underpass / Gulberg III"
                className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="alert-title" className="block text-xs font-medium text-slate-700">
                Alert Headline
              </label>
              <input
                id="alert-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Underpass Pumping Active — Use Alternate Route"
                className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="alert-routes" className="block text-xs font-medium text-slate-700">
                Affected Corridors (comma-separated)
              </label>
              <input
                id="alert-routes"
                type="text"
                value={routesInput}
                onChange={(e) => setRoutesInput(e.target.value)}
                placeholder="e.g., Ferozepur Road, Kalma Chowk Underpass"
                className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
              />
            </div>
          </div>

          <div>
            <label htmlFor="alert-guidance" className="block text-xs font-medium text-slate-700">
              Public Safety Guidance
            </label>
            <textarea
              id="alert-guidance"
              rows={2}
              value={guidance}
              onChange={(e) => setGuidance(e.target.value)}
              placeholder="Provide detour instructions, clearance cautions, and municipal unit status..."
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-blue-700 px-5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>{creating ? 'Publishing...' : 'Publish Hazard Alert'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Alerts Feed */}
      {filteredAlerts.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
          <Bell className="mx-auto h-7 w-7 text-slate-300" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-slate-900">
            {isLiveDatabase && alerts.length === 0
              ? 'No live hazard alerts recorded in PostgreSQL yet'
              : 'No hazard alerts match the selected filters'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {isLiveDatabase && alerts.length === 0
              ? 'Alerts are generated automatically when verified flood reports or valid ESP32 sensor readings cross configured thresholds.'
              : 'Select “All Levels”, “All Statuses”, or “All Cities” to inspect alerts.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filteredAlerts.map((alert) => {
            const currentStatus = alert.status || 'Active';
            const isCitizenAck = acknowledgedIds.includes(alert.id);
            const isResolved = currentStatus === 'Resolved';
            const isCoordinatorAck = currentStatus === 'Acknowledged';
            const isBusy = busyAlertId === alert.id;
            const canManageDbAlert =
              isCoordinator && (!isLiveDatabase || Boolean(alert.dbId));
            const historyList = Array.isArray(alert.history) ? alert.history : [];
            const historyExpanded = expandedHistoryId === alert.id;

            return (
              <article
                key={alert.id}
                data-edge={isResolved ? 'green' : alert.level === 'Emergency' ? 'red' : alert.level === 'Warning' ? 'amber' : 'blue'}
                className={`fl-edge flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs transition-all hover:border-blue-300 ${
                  isResolved ? 'border-slate-200 opacity-85' : 'border-slate-200/90'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <AlertLevelIndicator level={alert.level} />
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${getAlertStatusBadgeClass(
                          currentStatus
                        )}`}
                      >
                        {currentStatus}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {alert.id} · {formatRelativeTimestamp(alert.issuedAt)}
                    </span>
                  </div>

                  {/* Clickable Alert Card Body opens Full Alert Details */}
                  <button
                    type="button"
                    onClick={() => setInspectedAlertId(alert.id)}
                    className="group mt-3 block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-lg"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-display text-base font-semibold text-slate-900 group-hover:text-blue-800">
                        {alert.title}
                      </h2>
                      <ChevronRight
                        className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-700"
                        aria-hidden="true"
                      />
                    </div>

                    <p className="mt-1 text-xs font-medium text-slate-600">
                      {alert.cityName} · {alert.area}
                    </p>

                    <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-slate-700">
                      {alert.guidance}
                    </p>
                  </button>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <p className="text-slate-600 truncate max-w-full">
                      <strong className="text-slate-700">Corridors:</strong>{' '}
                      {alert.affectedRoutes.join(' · ')}
                    </p>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                      Corroborations: {alert.reportCount}
                    </span>
                  </div>

                  {historyList.length > 0 && (
                    <div className="mt-3 border-t border-slate-100 pt-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedHistoryId(historyExpanded ? null : alert.id)
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-blue-700"
                      >
                        <History className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Alert History ({historyList.length})</span>
                        {historyExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>

                      {historyExpanded && (
                        <ol className="floodlens-card-enter mt-2.5 space-y-2 border-l-2 border-slate-200 pl-3 text-xs">
                          {historyList.map((ev, idx) => (
                            <li key={`${alert.id}-hist-${idx}`} className="text-slate-600">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold text-slate-900">
                                  {ev.action} ({ev.level})
                                </span>
                                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                                  {formatRelativeTimestamp(ev.timestamp)}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500">
                                {ev.actorName} · {ev.actorRole}
                              </p>
                              {ev.note && <p className="mt-0.5 text-slate-700">{ev.note}</p>}
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
                  <button
                    type="button"
                    onClick={() => setInspectedAlertId(alert.id)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                  >
                    <span>Full Alert Details</span>
                  </button>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openAlertOnMap(alert.id)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <MapPin className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                      <span>Map</span>
                    </button>

                    {!isCoordinator && (
                      <button
                        type="button"
                        onClick={() => handleCitizenAckToggle(alert)}
                        title="Personal read mark saved on this device. It does not change the municipal alert status."
                        className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isCitizenAck
                            ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'bg-blue-700 text-white hover:bg-blue-800'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isCitizenAck ? 'Read on this device' : 'Mark as read'}</span>
                      </button>
                    )}

                    {canManageDbAlert && !isResolved && !isCoordinatorAck && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleCoordinatorAck(alert)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>Acknowledge alert</span>
                      </button>
                    )}

                    {canManageDbAlert && !isResolved && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleCoordinatorResolve(alert)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
                      >
                        {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                        <span>Resolve</span>
                      </button>
                    )}

                    {canManageDbAlert && isResolved && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleCoordinatorReopen(alert)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                      >
                        {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                        <span>Reopen</span>
                      </button>
                    )}

                    {canManageDbAlert && isLiveDatabase && onSendEmailNotification && !isResolved && (
                      <button
                        type="button"
                        disabled={isBusy || !emailNotificationsEnabled}
                        title={
                          emailNotificationsEnabled
                            ? 'Send optional email alert notification'
                            : 'Email notifications are disabled until provider credentials are configured'
                        }
                        onClick={() => void handleEmailDispatch(alert)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{emailNotificationsEnabled ? 'Notify' : 'Email Off'}</span>
                      </button>
                    )}

                    {canManageDbAlert && onDeleteAlert && (
                      <button
                        type="button"
                        disabled={isBusy}
                        aria-label={`Delete alert ${alert.id}`}
                        onClick={() => void handleDelete(alert)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Recent Alert History Log */}
      <section className="rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-blue-700" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Recent Alert History
              </h2>
              <p className="text-xs text-slate-500">
                Tap any history entry to view full alert details
              </p>
            </div>
          </div>
        </div>

        {recentHistoryFeed.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No alert history events recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentHistoryFeed.map((ev, index) => (
              <button
                key={`${ev.alertId}-${ev.timestamp}-${index}`}
                type="button"
                onClick={() => setInspectedAlertId(ev.alertId)}
                className="flex w-full flex-col gap-1 px-5 py-3.5 text-left transition-colors hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <AlertLevelIndicator level={ev.level} />
                    <span className="font-semibold text-slate-900">{ev.action}</span>
                    <span className="font-mono text-slate-500">{ev.alertId}</span>
                    <span className="text-slate-600">· {ev.cityName}</span>
                  </div>
                  <p className="mt-1 truncate text-xs font-medium text-slate-800">
                    {ev.alertTitle}
                  </p>
                  {ev.note && <p className="mt-0.5 text-xs text-slate-500">{ev.note}</p>}
                </div>
                <div className="shrink-0 text-left sm:text-right">
                  <p className="text-xs font-medium text-slate-700">{ev.actorName}</p>
                  <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {formatRelativeTimestamp(ev.timestamp)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Full Alert Detail Modal (Desktop) / Bottom Sheet (Mobile) */}
      {inspectedAlert && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center lg:items-center lg:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Full details for alert ${inspectedAlert.id}`}
        >
          <button
            type="button"
            aria-label="Close full alert details"
            onClick={() => setInspectedAlertId(null)}
            className="absolute inset-0 bg-slate-900/45 backdrop-blur-[1px]"
          />

          <div className="floodlens-sheet-enter relative z-10 flex max-h-[86vh] w-full flex-col rounded-t-3xl border border-slate-200 bg-white shadow-2xl lg:max-w-2xl lg:rounded-2xl">
            <div className="flex flex-col items-center border-b border-slate-100 px-5 pb-3 pt-2.5 lg:pt-4">
              <span
                aria-hidden="true"
                className="mb-2 h-1.5 w-10 rounded-full bg-slate-300 lg:hidden"
              />
              <div className="flex w-full items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <AlertLevelIndicator level={inspectedAlert.level} />
                  <span
                    className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${getAlertStatusBadgeClass(
                      inspectedAlert.status || 'Active'
                    )}`}
                  >
                    {inspectedAlert.status || 'Active'}
                  </span>
                  <span className="font-mono text-xs text-slate-500">
                    {inspectedAlert.id}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedAlertId(null)}
                  aria-label="Close full alert modal"
                  className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto px-5 py-5 space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {inspectedAlert.title}
                </h2>
                <p className="mt-1 text-xs font-medium text-slate-600">
                  {inspectedAlert.cityName} · {inspectedAlert.area}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm leading-relaxed text-slate-700">
                {inspectedAlert.guidance}
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700">Affected Corridors</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {inspectedAlert.affectedRoutes.map((route) => (
                    <span
                      key={route}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800"
                    >
                      {route}
                    </span>
                  ))}
                </div>
              </div>

              <dl className="space-y-2 border-t border-slate-100 pt-3 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Source</dt>
                  <dd className="text-right font-medium text-slate-900">
                    {inspectedAlert.sourceLabel}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Issued At</dt>
                  <dd className="font-mono text-slate-700 tabular-nums">
                    {formatRelativeTimestamp(inspectedAlert.issuedAt)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Corroborations</dt>
                  <dd className="font-mono text-slate-700 tabular-nums">
                    {inspectedAlert.reportCount}
                  </dd>
                </div>
                {inspectedAlert.acknowledgedBy && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Acknowledged By</dt>
                    <dd className="text-right font-medium text-slate-800">
                      {inspectedAlert.acknowledgedBy}
                      {inspectedAlert.acknowledgedAt
                        ? ` (${formatRelativeTimestamp(inspectedAlert.acknowledgedAt)})`
                        : ''}
                    </dd>
                  </div>
                )}
                {inspectedAlert.resolvedBy && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Resolved By</dt>
                    <dd className="text-right font-medium text-slate-800">
                      {inspectedAlert.resolvedBy}
                      {inspectedAlert.resolvedAt
                        ? ` (${formatRelativeTimestamp(inspectedAlert.resolvedAt)})`
                        : ''}
                    </dd>
                  </div>
                )}
              </dl>

              {Array.isArray(inspectedAlert.history) && inspectedAlert.history.length > 0 && (
                <div className="border-t border-slate-100 pt-3">
                  <p className="text-xs font-semibold text-slate-800">
                    Audit &amp; Escalation Timeline
                  </p>
                  <ol className="mt-2.5 space-y-2.5 border-l-2 border-blue-200 pl-3 text-xs">
                    {inspectedAlert.history.map((ev, idx) => (
                      <li key={`modal-hist-${idx}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            {ev.action} ({ev.level})
                          </span>
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {formatRelativeTimestamp(ev.timestamp)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {ev.actorName} · {ev.actorRole}
                        </p>
                        {ev.note && <p className="mt-0.5 text-slate-700">{ev.note}</p>}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <ShieldAlert className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>{inspectedAlert.sourceType === 'manual' ? 'Manual Municipal Alert' : 'Automated Threshold Alert'}</span>
              </span>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setInspectedAlertId(null);
                    openAlertOnMap(inspectedAlert.id);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <MapPin className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                  <span>Open Flood Map</span>
                </button>

                {!isCoordinator && (
                  <button
                    type="button"
                    onClick={() => handleCitizenAckToggle(inspectedAlert)}
                    title="Personal read mark saved on this device. It does not change the municipal alert status."
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
                      acknowledgedIds.includes(inspectedAlert.id)
                        ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'bg-blue-700 text-white hover:bg-blue-800'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {acknowledgedIds.includes(inspectedAlert.id)
                        ? 'Read on this device'
                        : 'Mark as read'}
                    </span>
                  </button>
                )}

                {isCoordinator &&
                  (!isLiveDatabase || Boolean(inspectedAlert.dbId)) &&
                  (inspectedAlert.status || 'Active') === 'Active' && (
                    <button
                      type="button"
                      disabled={busyAlertId === inspectedAlert.id}
                      onClick={() => void handleCoordinatorAck(inspectedAlert)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                    >
                      {busyAlertId === inspectedAlert.id && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      )}
                      <span>Acknowledge alert</span>
                    </button>
                  )}

                {isCoordinator &&
                  (!isLiveDatabase || Boolean(inspectedAlert.dbId)) &&
                  (inspectedAlert.status || 'Active') !== 'Resolved' && (
                    <button
                      type="button"
                      disabled={busyAlertId === inspectedAlert.id}
                      onClick={() => void handleCoordinatorResolve(inspectedAlert)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
                    >
                      {busyAlertId === inspectedAlert.id && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      )}
                      <span>Resolve</span>
                    </button>
                  )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
