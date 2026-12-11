import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bell,
  Camera,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CloudRain,
  Cpu,
  Droplets,
  History,
  Loader2,
  Map as MapIcon,
  MapPin,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { PAKISTAN_CITIES, formatRelativeTimestamp } from '../../data/demoData';
import {
  computeCityRiskSummary,
  getRiskTierStyling,
} from '../../services/riskAssessment';
import {
  AlertHistoryEvent,
  AppView,
  CityId,
  Esp32SensorNode,
  FloodReport,
  HazardAlert,
  RiskDetailTarget,
  UserRole,
} from '../../types/floodlens';
import { DemoBanner } from '../common/DemoBanner';
import { RiskGauge, StormScene } from '../common/FloodArt';
import {
  AlertLevelIndicator,
  SeverityIndicator,
  StatusIndicator,
} from '../common/SeverityBadge';

interface DashboardOverviewProps {
  reports: FloodReport[];
  alerts: HazardAlert[];
  sensors: Esp32SensorNode[];
  selectedLocation: Exclude<CityId, 'all'>;
  onChangeLocation: (cityId: Exclude<CityId, 'all'>) => void;
  onNavigate: (view: AppView) => void;
  onSelectReportForMap: (reportId: string) => void;
  onOpenRiskDetail: (target: RiskDetailTarget) => void;
  isLiveDatabase?: boolean;
  userRole?: UserRole;
  isLoading?: boolean;
  error?: string | null;
  onRefreshData?: () => Promise<void> | void;
}

const TIER_LEVEL = { Safe: 0, Low: 1, Moderate: 2, High: 3, Critical: 4 } as const;

export function DashboardOverview({
  reports,
  alerts,
  sensors,
  selectedLocation,
  onChangeLocation,
  onNavigate,
  onSelectReportForMap,
  onOpenRiskDetail,
  isLiveDatabase = false,
  userRole = 'Citizen Reporter',
  isLoading = false,
  error = null,
  onRefreshData,
}: DashboardOverviewProps) {
  const isCoordinator = userRole === 'Municipal Coordinator';
  const [expandedAlertId, setExpandedAlertId] = useState<string | null>(null);

  const locationSummary = useMemo(
    () =>
      computeCityRiskSummary({
        cityId: selectedLocation,
        reports,
        alerts,
        sensors,
      }),
    [selectedLocation, reports, alerts, sensors]
  );

  const riskStyling = getRiskTierStyling(locationSummary.riskTier);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const heroTone =
    locationSummary.riskTier === 'Critical' || locationSummary.riskTier === 'High'
      ? 'from-rose-500 via-red-600 to-red-800'
      : locationSummary.riskTier === 'Moderate'
      ? 'from-blue-500 via-blue-700 to-indigo-900'
      : 'from-sky-400 via-blue-600 to-blue-800';

  const activeReports = reports.filter(
    (r) => r.status !== 'Resolved' && r.status !== 'Rejected'
  );
  const resolvedCount = reports.filter((r) => r.status === 'Resolved').length;
  const severeCount = activeReports.filter(
    (r) => r.severity === 'Critical' || r.severity === 'High'
  ).length;
  const sensorsElevated = sensors.filter(
    (s) =>
      s.status === 'Advisory' || s.status === 'Warning' || s.status === 'Critical'
  ).length;

  const activeAlertsCount = alerts.filter(
    (a) => (a.status || 'Active') === 'Active'
  ).length;
  const emergencyAlertsCount = alerts.filter(
    (a) => a.level === 'Emergency' && a.status !== 'Resolved' && a.status !== 'Expired'
  ).length;
  const acknowledgedAlertsCount = alerts.filter(
    (a) => a.status === 'Acknowledged'
  ).length;
  const resolvedAlertsCount = alerts.filter(
    (a) => a.status === 'Resolved'
  ).length;

  const prioritizedAlerts = useMemo(() => {
    const activeOnly = alerts.filter(
      (a) => a.status !== 'Resolved' && a.status !== 'Expired'
    );
    const localFirst = [
      ...activeOnly.filter((a) => a.cityId === selectedLocation),
      ...activeOnly.filter((a) => a.cityId !== selectedLocation),
    ];
    return localFirst.length > 0 ? localFirst : alerts;
  }, [alerts, selectedLocation]);

  const recentAlertHistory: Array<
    AlertHistoryEvent & { alertId: string; alertTitle: string; cityName: string }
  > = alerts
    .flatMap((alert) => {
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
      return events.map((ev) => ({
        ...ev,
        alertId: alert.id,
        alertTitle: alert.title,
        cityName: alert.cityName,
      }));
    })
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 5);

  const cityCounts = PAKISTAN_CITIES.map((city) => {
    const cityReports = reports.filter((r) => r.cityId === city.id);
    const highOrCritical = cityReports.filter(
      (r) => r.severity === 'High' || r.severity === 'Critical'
    ).length;
    return {
      ...city,
      total: cityReports.length,
      highOrCritical,
    };
  });

  const maxCityCount = Math.max(1, ...cityCounts.map((c) => c.total));

  return (
    <div className="space-y-5 sm:space-y-6">
      <DemoBanner isLiveDatabase={isLiveDatabase} />

      {isLiveDatabase && !isCoordinator && (
        <p className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
          Rainfall and drainage-sensor readings are limited to Municipal Coordinators. Your own reports and city hazard alerts still update this summary.
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-900 shadow-xs"
        >
          <span className="flex items-center gap-2 font-medium">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
            <span>{error}</span>
          </span>
          {onRefreshData && (
            <button
              type="button"
              onClick={() => void onRefreshData()}
              className="min-h-[38px] rounded-xl border border-red-300 bg-white px-3.5 py-1.5 font-semibold text-red-800 hover:bg-red-100"
            >
              Retry Sync
            </button>
          )}
        </div>
      )}

      {/* Selected Location Flood-Risk Summary Card (Interactive Home Anchor) */}
      <section
        aria-label="Current location flood risk summary"
        className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-6"
      >
        {/* Interactive City Chip Bar for fast mobile switching */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {PAKISTAN_CITIES.map((city) => {
              const isSelected = city.id === selectedLocation;
              return (
                <button
                  key={city.id}
                  type="button"
                  onClick={() => onChangeLocation(city.id)}
                  className={`min-h-[38px] shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all active:scale-[0.97] whitespace-nowrap ${
                    isSelected
                      ? 'bg-blue-700 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                  }`}
                >
                  {city.name}
                </button>
              );
            })}
          </div>

          {onRefreshData && isLiveDatabase && (
            <button
              type="button"
              onClick={() => void onRefreshData()}
              disabled={isLoading}
              aria-label="Refresh flood monitoring data"
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">{isLoading ? 'Syncing...' : 'Refresh'}</span>
            </button>
          )}
        </div>

        {/* Animated Risk Status Hero keyed by selectedLocation */}
        <div
          key={selectedLocation}
          className={`floodlens-card-enter relative mt-4 overflow-hidden rounded-3xl bg-gradient-to-br p-5 text-white sm:p-7 ${heroTone}`}
        >
          <div className="grid items-center gap-5 sm:grid-cols-2 xl:grid-cols-[1fr_220px_220px]">
            <div className="relative min-w-0 sm:col-span-2 xl:col-span-1">
              <p className="text-sm font-medium text-white/85">{greeting}!</p>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-white/75">
                <span>{locationSummary.province}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {isLiveDatabase && !locationSummary.hasSimulatedInputs
                    ? 'Live PostgreSQL'
                    : isLiveDatabase
                    ? 'Live DB + Unseeded Sensors'
                    : 'Demonstration Telemetry'}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <h2 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
                  {locationSummary.cityName} Flood Status
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${riskStyling.badgeBg} ${riskStyling.badgeText} ${riskStyling.badgeBorder}`}
                >
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{locationSummary.riskTier} Risk</span>
                </span>
              </div>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/90">
                {locationSummary.explanation}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-2 text-xs font-medium text-white">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <select
                    aria-label="Selected monitoring city"
                    value={selectedLocation}
                    onChange={(e) =>
                      onChangeLocation(e.target.value as Exclude<CityId, 'all'>)
                    }
                    className="min-h-[40px] rounded-xl border border-white/30 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900"
                  >
                    {PAKISTAN_CITIES.map((city) => (
                      <option key={city.id} value={city.id}>
                        {city.name} ({city.province})
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => onOpenRiskDetail({ kind: 'city', cityId: selectedLocation })}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/30 bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur hover:bg-white/25 whitespace-nowrap"
                >
                  <span>Full Risk Breakdown</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <StormScene level={TIER_LEVEL[locationSummary.riskTier]} className="mx-auto w-full max-w-[240px]" />

            <div className="mx-auto w-full max-w-[230px] rounded-3xl bg-white p-4 text-center text-slate-900 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">Flood potential</p>
              <RiskGauge tier={locationSummary.riskTier} />
              <p className="font-display text-lg font-extrabold">{locationSummary.riskTier}</p>
            </div>
          </div>
        </div>

        {/* Clickable Location Telemetry & Summary Cards */}
        <div
          key={`metrics-${selectedLocation}`}
          className="floodlens-card-enter mt-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
        >
          <button
            type="button"
            onClick={() => onOpenRiskDetail({ kind: 'city', cityId: selectedLocation })}
            className="group rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-left transition-all hover:border-blue-300 hover:bg-blue-50/40 active:scale-[0.985]"
          >
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span className="truncate">Water Level</span>
              <Droplets className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
            </div>
            <p className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums sm:text-2xl">
              {locationSummary.waterDepthCm !== null
                ? `${locationSummary.waterDepthCm} cm`
                : 'No reading'}
            </p>
            <div className="mt-1.5 flex items-center justify-between gap-1 text-[11px] text-slate-500">
              <span className="truncate">
                {locationSummary.waterDepthSource || 'Tap for risk detail'}
              </span>
              <ChevronRight
                className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-700"
                aria-hidden="true"
              />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenRiskDetail({ kind: 'city', cityId: selectedLocation })}
            className="group rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-left transition-all hover:border-blue-300 hover:bg-blue-50/40 active:scale-[0.985]"
          >
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span className="truncate">Rainfall Intensity</span>
              <CloudRain className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
            </div>
            <p className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums sm:text-2xl">
              {locationSummary.rainfallMmHr !== null
                ? `${locationSummary.rainfallMmHr} mm/hr`
                : 'Unavailable'}
            </p>
            <div className="mt-1.5 flex items-center justify-between gap-1 text-[11px] text-slate-500">
              <span className="truncate">
                {locationSummary.rainfallSource ||
                  (isLiveDatabase && !isCoordinator
                    ? 'Coordinator sensor access only'
                    : 'No active city rain gauge')}
              </span>
              <ChevronRight
                className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-700"
                aria-hidden="true"
              />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('alerts')}
            className="group rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-left transition-all hover:border-blue-300 hover:bg-blue-50/40 active:scale-[0.985]"
          >
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span className="truncate">City Alerts &amp; Open</span>
              <Bell className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            </div>
            <p className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums sm:text-2xl">
              {locationSummary.activeAlertsCount}{' '}
              <span className="text-xs font-normal text-slate-500">alerts</span> ·{' '}
              {locationSummary.activeReportsCount}{' '}
              <span className="text-xs font-normal text-slate-500">open</span>
            </p>
            <div className="mt-1.5 flex items-center justify-between gap-1 text-[11px] text-slate-500">
              <span className="truncate">
                {locationSummary.emergencyAlertsCount > 0
                  ? `${locationSummary.emergencyAlertsCount} emergency alert`
                  : 'Open Alerts Center'}
              </span>
              <ChevronRight
                className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-700"
                aria-hidden="true"
              />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenRiskDetail({ kind: 'city', cityId: selectedLocation })}
            className="group flex flex-col justify-between rounded-2xl border border-blue-200 bg-blue-50/60 p-4 text-left transition-all hover:border-blue-400 hover:bg-blue-50 active:scale-[0.985]"
          >
            <div>
              <p className="text-xs font-semibold text-blue-900">Hydrology &amp; Gauge</p>
              <p className="mt-1 text-xs text-blue-800/80">
                View animated gauge, historical depth chart &amp; precautions
              </p>
            </div>
            <span className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
              <span>Inspect Risk Detail</span>
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </span>
          </button>
        </div>

        {/* Primary Quick Action Shortcuts */}
        <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-4 sm:flex sm:flex-wrap sm:items-center">
          <button
            type="button"
            onClick={() => onNavigate('report')}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-all hover:bg-blue-800 active:scale-[0.98] whitespace-nowrap"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            <span>Report Flooding</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('map')}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-all hover:border-blue-300 hover:bg-blue-50/40 active:scale-[0.98] whitespace-nowrap"
          >
            <MapIcon className="h-4 w-4 text-blue-700" aria-hidden="true" />
            <span>View Flood Map</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('alerts')}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-all hover:border-blue-300 hover:bg-blue-50/40 active:scale-[0.98] whitespace-nowrap"
          >
            <Bell className="h-4 w-4 text-amber-600" aria-hidden="true" />
            <span>View Alerts ({activeAlertsCount})</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('ai-analysis')}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-all hover:border-blue-300 hover:bg-blue-50/40 active:scale-[0.98] whitespace-nowrap"
          >
            <Camera className="h-4 w-4 text-blue-700" aria-hidden="true" />
            <span>AI Photo Check</span>
          </button>
        </div>
      </section>

      {/* Clickable 4-Card KPI Strip */}
      <section aria-label="Waterlogging summary statistics">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="group floodlens-card-enter rounded-2xl border border-slate-200/90 bg-white p-4 text-left shadow-xs transition-all hover:border-blue-300 hover:shadow-sm active:scale-[0.985] sm:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-500">
                {isLiveDatabase ? 'Active Reports' : 'Active Reports (Demo)'}
              </p>
              <ChevronRight
                className="h-4 w-4 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-700"
                aria-hidden="true"
              />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums sm:text-3xl">
              {activeReports.length}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {reports.length} total logged across 6 cities
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('map')}
            className="group floodlens-card-enter rounded-2xl border border-slate-200/90 bg-white p-4 text-left shadow-xs transition-all hover:border-blue-300 hover:shadow-sm active:scale-[0.985] sm:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-500">High / Critical Zones</p>
              <ChevronRight
                className="h-4 w-4 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-700"
                aria-hidden="true"
              />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-red-700 tabular-nums sm:text-3xl">
              {severeCount}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Depth &ge; 25 cm or underpass pooling
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('alerts')}
            className="group floodlens-card-enter rounded-2xl border border-slate-200/90 bg-white p-4 text-left shadow-xs transition-all hover:border-blue-300 hover:shadow-sm active:scale-[0.985] sm:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-500">Active / Emergency Alerts</p>
              <ChevronRight
                className="h-4 w-4 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-700"
                aria-hidden="true"
              />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums sm:text-3xl">
              {activeAlertsCount}
              <span className="ml-2 text-sm font-semibold text-red-700">
                ({emergencyAlertsCount} emerg.)
              </span>
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {acknowledgedAlertsCount} acknowledged · {resolvedAlertsCount} resolved
            </p>
          </button>

          {isCoordinator ? (
            <button
              type="button"
              onClick={() => onNavigate('sensors')}
              className="group floodlens-card-enter rounded-2xl border border-slate-200/90 bg-white p-4 text-left shadow-xs transition-all hover:border-blue-300 hover:shadow-sm active:scale-[0.985] sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">ESP32 Nodes Elevated</p>
                <ChevronRight
                  className="h-4 w-4 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-700"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-blue-700 tabular-nums sm:text-3xl">
                {sensorsElevated}/{sensors.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {isLiveDatabase
                  ? 'Live PostgreSQL drain telemetry'
                  : 'Simulated ultrasonic drain nodes'}
              </p>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="group floodlens-card-enter rounded-2xl border border-slate-200/90 bg-white p-4 text-left shadow-xs transition-all hover:border-blue-300 hover:shadow-sm active:scale-[0.985] sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">Resolved Reports</p>
                <ChevronRight
                  className="h-4 w-4 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-700"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-emerald-700 tabular-nums sm:text-3xl">
                {resolvedCount}
              </p>
              <p className="mt-1 text-xs text-slate-500">Verified drainage clearance</p>
            </button>
          )}
        </div>
      </section>

      {/* Main 2-Column Workspace Grid */}
      <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-12">
        {/* Left Column: City Breakdown + Clickable Recent Flood Reports */}
        <div className="space-y-5 sm:space-y-6 lg:col-span-7">
          {/* City Statistics Card */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Waterlogging Distribution by City
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {isLiveDatabase
                    ? 'Tap any city row to inspect risk gauge & hydrological breakdown'
                    : 'Tap any city row to inspect demonstration flood-risk detail'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('map')}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 whitespace-nowrap"
              >
                <span>Open Flood Map</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {cityCounts.map((city) => {
                const widthPercent = Math.round((city.total / maxCityCount) * 100);
                const isSelected = city.id === selectedLocation;
                return (
                  <button
                    key={city.id}
                    type="button"
                    onClick={() => onOpenRiskDetail({ kind: 'city', cityId: city.id })}
                    className={`w-full rounded-xl p-2.5 text-left transition-all active:scale-[0.99] ${
                      isSelected
                        ? 'bg-blue-50/60 ring-1 ring-blue-200'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">
                        {city.name}{' '}
                        <span className="font-normal text-slate-400">· {city.province}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-mono text-slate-600 tabular-nums">
                        <span>
                          {city.total} {city.total === 1 ? 'report' : 'reports'}
                          {city.highOrCritical > 0 ? ` (${city.highOrCritical} high)` : ''}
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="fl-grow h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-600 transition-all duration-500 ease-out"
                        style={{ width: `${Math.max(widthPercent, city.total > 0 ? 8 : 0)}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Clickable Recent Flood Reports */}
          <section className="rounded-2xl border border-slate-200/90 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Recent Flood Reports
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {isLiveDatabase
                    ? 'Tap any report to open risk details or locate on map'
                    : 'Tap any demonstration entry to inspect details'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 whitespace-nowrap"
              >
                <span>View All</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {isLoading && reports.length === 0 ? (
              <div className="flex items-center justify-center gap-2 p-10 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-blue-700" aria-hidden="true" />
                <span>Loading flood reports from PostgreSQL...</span>
              </div>
            ) : reports.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-semibold text-slate-800">
                  No flood reports logged yet
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Submit a new waterlogging report to track local conditions and trigger coordinator review.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('report')}
                  className="mt-3 min-h-[40px] rounded-xl bg-blue-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Report Flooding
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {reports.slice(0, 4).map((report) => (
                  <div
                    key={report.id}
                    className="flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-blue-50/30 sm:flex-row sm:items-center sm:justify-between sm:px-6"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onOpenRiskDetail({ kind: 'report', reportId: report.id })
                      }
                      className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-lg"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-blue-800">
                          {report.id}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {report.cityName}, {report.neighborhood}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {formatRelativeTimestamp(report.timestamp)}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm font-semibold text-slate-900">
                        {report.title}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-3 sm:gap-4">
                        <SeverityIndicator severity={report.severity} />
                        <StatusIndicator status={report.status} />
                        <span className="font-mono text-xs text-slate-500 tabular-nums">
                          Est. {report.estimatedDepthCm} cm
                        </span>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenRiskDetail({ kind: 'report', reportId: report.id })
                        }
                        className="min-h-[38px] flex-1 sm:flex-initial rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        Risk Detail
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectReportForMap(report.id)}
                        className="min-h-[38px] flex-1 sm:flex-initial rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 whitespace-nowrap"
                      >
                        Locate on Map
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Expandable Hazard Alerts + History + Shortcuts */}
        <div className="space-y-5 sm:space-y-6 lg:col-span-5">
          {/* Expandable Hazard Alerts */}
          <section className="rounded-2xl border border-slate-200/90 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Community Hazard Alerts
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {isLiveDatabase
                    ? 'Tap any alert card to expand guidance & actions'
                    : 'Tap any demonstration alert to expand corridor details'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('alerts')}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 whitespace-nowrap"
              >
                <span>Alerts Center</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {prioritizedAlerts.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No hazard alerts currently logged in the database.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {prioritizedAlerts.slice(0, 4).map((alert) => {
                  const isExpanded = expandedAlertId === alert.id;
                  return (
                    <div key={alert.id} className="px-4 py-3.5 sm:px-6">
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() =>
                          setExpandedAlertId((prev) =>
                            prev === alert.id ? null : alert.id
                          )
                        }
                        className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-lg"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <AlertLevelIndicator level={alert.level} />
                            <span className="text-xs font-medium text-slate-600">
                              · {alert.status || 'Active'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-slate-400">
                            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                              {formatRelativeTimestamp(alert.issuedAt)}
                            </span>
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4 text-blue-700" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="h-4 w-4" aria-hidden="true" />
                            )}
                          </div>
                        </div>

                        <h3 className="mt-2 text-sm font-semibold text-slate-900">
                          {alert.title}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-600">
                          {alert.cityName} · {alert.area}
                        </p>
                      </button>

                      {isExpanded && (
                        <div className="floodlens-card-enter mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs">
                          <p className="leading-relaxed text-slate-700">{alert.guidance}</p>
                          <div className="border-t border-slate-200/80 pt-2.5 text-slate-600">
                            <p className="font-semibold text-slate-800">Affected Corridors</p>
                            <p className="mt-0.5">{alert.affectedRoutes.join(' · ')}</p>
                            <p className="mt-1.5 text-[11px] text-slate-500">
                              Source: {alert.sourceLabel} · Corroborations: {alert.reportCount}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => onNavigate('map')}
                              className="min-h-[36px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              View on Flood Map
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenRiskDetail({ kind: 'city', cityId: alert.cityId })
                              }
                              className="min-h-[36px] rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 font-semibold text-blue-800 hover:bg-blue-100"
                            >
                              {alert.cityName} Risk Detail
                            </button>
                            <button
                              type="button"
                              onClick={() => onNavigate('alerts')}
                              className="min-h-[36px] rounded-xl bg-blue-700 px-3 py-1.5 font-semibold text-white hover:bg-blue-800"
                            >
                              Alerts Center
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Recent Alert History */}
          <section className="rounded-2xl border border-slate-200/90 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-blue-700" aria-hidden="true" />
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Recent Alert History
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('alerts')}
                className="text-xs font-semibold text-blue-700 hover:text-blue-800"
              >
                Full Log
              </button>
            </div>
            {recentAlertHistory.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-500">
                No alert history events recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentAlertHistory.map((ev, idx) => (
                  <button
                    key={`${ev.alertId}-${idx}`}
                    type="button"
                    onClick={() => onNavigate('alerts')}
                    className="block w-full px-5 py-3 text-left transition-colors hover:bg-slate-50 sm:px-6"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900">
                        {ev.action} · {ev.level}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {formatRelativeTimestamp(ev.timestamp)}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-700">
                      {ev.cityName} — {ev.alertTitle}
                    </p>
                    <p className="text-[11px] text-slate-500">{ev.actorName}</p>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Operational Shortcuts */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Field &amp; Monitoring Tools
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {isCoordinator
                ? 'Open the Coordinator Map Console, triage reports, or evaluate ESP32 thresholds.'
                : 'Jump directly to incident reporting, risk analysis, or live flood map.'}
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
              <button
                type="button"
                onClick={() => onNavigate('map')}
                className="flex min-h-[46px] items-center justify-between rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-left text-sm font-semibold text-blue-900 transition-all hover:bg-blue-100/70 active:scale-[0.99]"
              >
                <span className="flex items-center gap-2.5">
                  <MapIcon className="h-4 w-4 text-blue-700" aria-hidden="true" />
                  <span>
                    {isCoordinator ? 'Coordinator Monitoring Map' : 'Interactive Flood Map'}
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 text-blue-700" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="flex min-h-[46px] items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-left text-sm font-medium text-slate-800 transition-all hover:bg-slate-50 active:scale-[0.99]"
              >
                <span className="flex items-center gap-2.5">
                  <PlusCircle className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <span>
                    {isCoordinator ? 'Report Triage Directory' : 'My Submitted Reports'}
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
              </button>

              {isCoordinator && (
                <button
                  type="button"
                  onClick={() => onNavigate('sensors')}
                  className="flex min-h-[46px] items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-left text-sm font-medium text-slate-800 transition-all hover:bg-slate-50 active:scale-[0.99]"
                >
                  <span className="flex items-center gap-2.5">
                    <Cpu className="h-4 w-4 text-slate-500" aria-hidden="true" />
                    <span>ESP32 Sensor Monitoring</span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                </button>
              )}
            </div>
            {severeCount > 0 && (
              <div className="mt-4 flex items-center gap-2 text-xs text-slate-600">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                <span>
                  {severeCount} {isLiveDatabase ? 'reported' : 'demonstration'} zone
                  {severeCount > 1 ? 's' : ''} currently marked High or Critical.
                </span>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
