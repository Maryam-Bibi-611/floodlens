import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Cpu,
  Droplets,
  Info,
  MapPin,
  ShieldCheck,
  Waves,
} from 'lucide-react';
import { PAKISTAN_CITIES, formatRelativeTimestamp } from '../../data/demoData';
import {
  computeCityRiskSummary,
  getPrecautionsForTier,
  getRiskTierStyling,
  severityToRiskTier,
} from '../../services/riskAssessment';
import {
  CityId,
  Esp32SensorNode,
  FloodReport,
  FloodRiskTier,
  HazardAlert,
  RiskDetailTarget,
  SensorReadingPoint,
  UserRole,
} from '../../types/floodlens';
import { DemoBanner } from '../common/DemoBanner';
import { ScreenHero } from '../common/ScreenHero';
import {
  AlertLevelIndicator,
  SeverityIndicator,
  StatusIndicator,
} from '../common/SeverityBadge';

interface FloodRiskDetailViewProps {
  target: RiskDetailTarget;
  onChangeTarget: (next: RiskDetailTarget) => void;
  reports: FloodReport[];
  alerts: HazardAlert[];
  sensors: Esp32SensorNode[];
  isLiveDatabase: boolean;
  userRole: UserRole;
  isLoading?: boolean;
  error?: string | null;
  onBack: () => void;
  onLocateReportOnMap: (reportId: string) => void;
  onManageReport?: (reportId: string) => void;
  onOpenMap: () => void;
  onNavigateToReportForm: () => void;
}

const TIER_ANGLE: Record<FloodRiskTier, number> = {
  Safe: -72,
  Low: -36,
  Moderate: 0,
  High: 36,
  Critical: 72,
};

function RiskGauge({
  tier,
  label,
  animKey,
}: {
  tier: FloodRiskTier;
  label: string;
  animKey: string;
}) {
  const styling = getRiskTierStyling(tier);
  const targetAngle = TIER_ANGLE[tier];
  const [needleAngle, setNeedleAngle] = useState<number>(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return targetAngle;
    }
    return -90;
  });

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setNeedleAngle(targetAngle);
      return;
    }
    setNeedleAngle(-90);
    const frame = window.requestAnimationFrame(() => {
      const timer = window.setTimeout(() => {
        setNeedleAngle(targetAngle);
      }, 40);
      return () => window.clearTimeout(timer);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [targetAngle, animKey]);

  const segments: Array<{
    tier: FloodRiskTier;
    color: string;
    startDeg: number;
    endDeg: number;
  }> = [
    { tier: 'Safe', color: '#16a34a', startDeg: -90, endDeg: -54 },
    { tier: 'Low', color: '#2563eb', startDeg: -54, endDeg: -18 },
    { tier: 'Moderate', color: '#eab308', startDeg: -18, endDeg: 18 },
    { tier: 'High', color: '#ea580c', startDeg: 18, endDeg: 54 },
    { tier: 'Critical', color: '#dc2626', startDeg: 54, endDeg: 90 },
  ];

  const cx = 130;
  const cy = 115;
  const radius = 88;

  function polarToCartesian(degFromTop: number) {
    const rad = ((degFromTop - 90) * Math.PI) / 180;
    return {
      x: cx + radius * Math.cos(rad),
      y: cy + radius * Math.sin(rad),
    };
  }

  function describeArc(startDeg: number, endDeg: number) {
    const start = polarToCartesian(startDeg);
    const end = polarToCartesian(endDeg);
    return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 0 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
  }

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox="0 0 260 142"
        className="w-full max-w-[260px]"
        role="img"
        aria-label={`Flood risk gauge indicating ${tier} risk`}
      >
        <path
          d={describeArc(-90, 90)}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth={18}
          strokeLinecap="butt"
        />
        {segments.map((seg) => (
          <path
            key={seg.tier}
            d={describeArc(seg.startDeg + 1.5, seg.endDeg - 1.5)}
            fill="none"
            stroke={seg.color}
            strokeWidth={seg.tier === tier ? 18 : 14}
            strokeOpacity={seg.tier === tier ? 1 : 0.3}
            className="transition-all duration-500"
          />
        ))}

        {/* GPU-composited rotating needle pointing up (0 deg) rotated around (130, 115) */}
        <g
          style={{
            transform: `rotate(${needleAngle}deg)`,
            transformOrigin: `${cx}px ${cy}px`,
            transition: 'transform 680ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <line
            x1={cx}
            y1={cy}
            x2={cx}
            y2={cy - 68}
            stroke="#0f172a"
            strokeWidth={3.5}
            strokeLinecap="round"
          />
          <circle cx={cx} cy={cy - 68} r={2.5} fill="#1d4ed8" />
        </g>

        <circle cx={cx} cy={cy} r={7} fill="#0f172a" />
        <circle cx={cx} cy={cy} r={2.5} fill="#ffffff" />

        <text
          x={28}
          y={134}
          className="fill-slate-400 text-[10px] font-medium"
          textAnchor="middle"
        >
          Safe
        </text>
        <text
          x={130}
          y={16}
          className="fill-slate-400 text-[10px] font-medium"
          textAnchor="middle"
        >
          Moderate
        </text>
        <text
          x={232}
          y={134}
          className="fill-slate-400 text-[10px] font-medium"
          textAnchor="middle"
        >
          Critical
        </text>
      </svg>

      <div className="mt-1 text-center">
        <span
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-bold ${styling.badgeBg} ${styling.badgeText} ${styling.badgeBorder}`}
        >
          {tier} Risk
        </span>
        <p className="mt-1.5 text-xs text-slate-500">{label}</p>
      </div>
    </div>
  );
}

function HistoricalReadingsChart({
  points,
  advisoryCm,
  warningCm,
  criticalCm,
  isSimulated,
}: {
  points: SensorReadingPoint[];
  advisoryCm: number;
  warningCm: number;
  criticalCm: number;
  isSimulated: boolean;
}) {
  const [activeIndex, setActiveIndex] = useState<number>(Math.max(0, points.length - 1));
  const safeIndex = Math.min(activeIndex, Math.max(0, points.length - 1));
  const activePoint = points[safeIndex];

  useEffect(() => {
    setActiveIndex(Math.max(0, points.length - 1));
  }, [points.length]);

  const width = 560;
  const height = 195;
  const padLeft = 38;
  const padRight = 16;
  const padTop = 20;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxDepth = Math.max(
    criticalCm + 8,
    ...points.map((p) => p.waterLevelCm),
    20
  );

  const yFor = (val: number) =>
    padTop + plotH - (Math.min(val, maxDepth) / maxDepth) * plotH;
  const xFor = (idx: number) =>
    padLeft + (idx / Math.max(1, points.length - 1)) * plotW;

  const linePoints = points
    .map((pt, idx) => `${xFor(idx).toFixed(1)},${yFor(pt.waterLevelCm).toFixed(1)}`)
    .join(' ');

  const areaPoints =
    points.length > 0
      ? `${xFor(0).toFixed(1)},${(padTop + plotH).toFixed(1)} ${linePoints} ${xFor(
          points.length - 1
        ).toFixed(1)},${(padTop + plotH).toFixed(1)}`
      : '';

  return (
    <div>
      <div className="mb-3 flex flex-col gap-2 rounded-xl border border-blue-100 bg-blue-50/60 p-3 text-xs sm:flex-row sm:items-center sm:justify-between">
        <span className="font-medium text-blue-950">
          {isSimulated
            ? 'Simulated demo telemetry series (tap any point)'
            : 'Recorded PostgreSQL sensor_readings (tap any point)'}
        </span>
        {activePoint && (
          <div className="flex flex-wrap items-center gap-3 font-mono text-slate-900 tabular-nums">
            <span>
              Depth: <strong>{activePoint.waterLevelCm} cm</strong>
            </span>
            <span>
              Rain: <strong>{activePoint.rainfallMmHr} mm/hr</strong>
            </span>
            <span>
              Flow: <strong>{activePoint.flowRateLMin} L/min</strong>
            </span>
            {activePoint.timestamp && (
              <span className="text-slate-600">
                ({formatRelativeTimestamp(activePoint.timestamp)})
              </span>
            )}
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible select-none"
        role="img"
        aria-label="Historical water depth chart with threshold markers"
      >
        {[0, 0.5, 1].map((fraction) => {
          const val = Math.round(maxDepth * fraction);
          const y = yFor(val);
          return (
            <g key={fraction}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#f1f5f9"
                strokeWidth={1}
              />
              <text
                x={padLeft - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 font-mono text-[10px]"
              >
                {val}
              </text>
            </g>
          );
        })}

        {/* Threshold reference lines */}
        <line
          x1={padLeft}
          y1={yFor(advisoryCm)}
          x2={width - padRight}
          y2={yFor(advisoryCm)}
          stroke="#2563eb"
          strokeDasharray="3 3"
          strokeWidth={1}
        />
        <line
          x1={padLeft}
          y1={yFor(warningCm)}
          x2={width - padRight}
          y2={yFor(warningCm)}
          stroke="#d97706"
          strokeDasharray="4 3"
          strokeWidth={1}
        />
        <line
          x1={padLeft}
          y1={yFor(criticalCm)}
          x2={width - padRight}
          y2={yFor(criticalCm)}
          stroke="#dc2626"
          strokeDasharray="4 3"
          strokeWidth={1}
        />

        {/* Active vertical guide */}
        {activePoint && (
          <line
            x1={xFor(safeIndex)}
            y1={padTop}
            x2={xFor(safeIndex)}
            y2={padTop + plotH}
            stroke="#1d4ed8"
            strokeOpacity={0.35}
            strokeDasharray="3 3"
            strokeWidth={1.5}
          />
        )}

        {areaPoints && (
          <polygon points={areaPoints} fill="#2563eb" fillOpacity={0.1} />
        )}
        {linePoints && (
          <polyline
            fill="none"
            stroke="#1d4ed8"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            points={linePoints}
          />
        )}

        {points.map((pt, idx) => {
          const cx = xFor(idx);
          const cy = yFor(pt.waterLevelCm);
          const isSelected = idx === safeIndex;
          return (
            <g
              key={`${pt.timestamp}-${idx}`}
              className="cursor-pointer"
              onMouseEnter={() => setActiveIndex(idx)}
              onClick={() => setActiveIndex(idx)}
            >
              {/* Generous invisible touch hitbox */}
              <circle cx={cx} cy={cy} r={18} fill="transparent" />
              {isSelected && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={10}
                  fill="#1d4ed8"
                  fillOpacity={0.15}
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={isSelected ? 6 : 4}
                fill={isSelected ? '#1d4ed8' : '#ffffff'}
                stroke="#1d4ed8"
                strokeWidth={2}
              />
            </g>
          );
        })}

        <text
          x={width - padRight}
          y={yFor(criticalCm) - 4}
          textAnchor="end"
          className="fill-red-700 font-mono text-[10px]"
        >
          Crit {criticalCm}cm
        </text>
        <text
          x={width - padRight}
          y={yFor(warningCm) - 4}
          textAnchor="end"
          className="fill-amber-700 font-mono text-[10px]"
        >
          Warn {warningCm}cm
        </text>
      </svg>

      {/* Touch-friendly Point Selector Strip */}
      <div className="mt-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {points.map((pt, idx) => {
          const isSelected = idx === safeIndex;
          return (
            <button
              key={`pill-${pt.timestamp}-${idx}`}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`min-h-[34px] shrink-0 rounded-xl border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors tabular-nums ${
                isSelected
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              #{idx + 1} · {pt.waterLevelCm}cm
            </button>
          );
        })}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span>Tap chart points or reading buttons above to inspect values</span>
        <span className="font-mono">
          Thresholds: Adv {advisoryCm} · Warn {warningCm} · Crit {criticalCm} cm
        </span>
      </div>
    </div>
  );
}

export function FloodRiskDetailView({
  target,
  onChangeTarget,
  reports,
  alerts,
  sensors,
  isLiveDatabase,
  userRole,
  isLoading = false,
  error = null,
  onBack,
  onLocateReportOnMap,
  onManageReport,
  onOpenMap,
  onNavigateToReportForm,
}: FloodRiskDetailViewProps) {
  const isCoordinator = userRole === 'Municipal Coordinator';

  const [expandedMetric, setExpandedMetric] = useState<'depth' | 'rain' | 'flow' | null>(null);
  const [precautionsExpanded, setPrecautionsExpanded] = useState(true);
  const [alertsExpanded, setAlertsExpanded] = useState(true);
  const [expandedReportId, setExpandedReportId] = useState<string | null>(null);

  const focusedReport = useMemo(
    () =>
      target.kind === 'report'
        ? reports.find((r) => r.id === target.reportId) || null
        : null,
    [target, reports]
  );

  const focusedSensor = useMemo(
    () =>
      target.kind === 'sensor'
        ? sensors.find((s) => s.id === target.sensorId) || null
        : null,
    [target, sensors]
  );

  const resolvedCityId: Exclude<CityId, 'all'> = focusedReport
    ? focusedReport.cityId
    : focusedSensor
    ? focusedSensor.cityId
    : target.kind === 'city'
    ? target.cityId
    : 'lahore';

  const citySummary = useMemo(
    () =>
      computeCityRiskSummary({
        cityId: resolvedCityId,
        reports,
        alerts,
        sensors,
      }),
    [resolvedCityId, reports, alerts, sensors]
  );

  const cityReports = useMemo(
    () => reports.filter((r) => r.cityId === resolvedCityId),
    [reports, resolvedCityId]
  );

  const cityAlerts = useMemo(
    () =>
      alerts.filter(
        (a) =>
          a.cityId === resolvedCityId &&
          a.status !== 'Resolved' &&
          a.status !== 'Expired'
      ),
    [alerts, resolvedCityId]
  );

  const citySensors = useMemo(
    () => sensors.filter((s) => s.cityId === resolvedCityId),
    [sensors, resolvedCityId]
  );

  const matchedSensor = useMemo(() => {
    if (focusedSensor) return focusedSensor;
    if (citySensors.length === 0) return null;
    if (focusedReport) {
      return [...citySensors].sort((a, b) => {
        const distA = Math.hypot(a.lat - focusedReport.lat, a.lng - focusedReport.lng);
        const distB = Math.hypot(b.lat - focusedReport.lat, b.lng - focusedReport.lng);
        return distA - distB;
      })[0];
    }
    return [...citySensors].sort((a, b) => b.waterLevelCm - a.waterLevelCm)[0];
  }, [focusedSensor, focusedReport, citySensors]);

  const historicalPoints: SensorReadingPoint[] = useMemo(() => {
    if (!matchedSensor) return [];
    if (
      Array.isArray(matchedSensor.readingHistory) &&
      matchedSensor.readingHistory.length > 0
    ) {
      return matchedSensor.readingHistory;
    }
    return matchedSensor.historyCm.map((cm) => ({
      timestamp: '',
      waterLevelCm: cm,
      rainfallMmHr: matchedSensor.rainfallMmHr,
      flowRateLMin: matchedSensor.flowRateLMin,
    }));
  }, [matchedSensor]);

  const activeTier: FloodRiskTier = focusedReport
    ? severityToRiskTier(focusedReport.severity, focusedReport.status)
    : focusedSensor
    ? focusedSensor.status === 'Critical'
      ? 'Critical'
      : focusedSensor.status === 'Warning'
      ? 'High'
      : focusedSensor.status === 'Advisory'
      ? 'Moderate'
      : 'Safe'
    : citySummary.riskTier;

  const displayTitle = focusedReport
    ? focusedReport.title
    : focusedSensor
    ? `${focusedSensor.siteName} (${focusedSensor.id})`
    : `${citySummary.cityName} Urban Flood Risk Assessment`;

  const displaySubtitle = focusedReport
    ? `${focusedReport.id} · ${focusedReport.cityName}, ${focusedReport.neighborhood} · Status: ${focusedReport.status}`
    : focusedSensor
    ? `${focusedSensor.cityName} · ${focusedSensor.hardwareModel} · ${
        focusedSensor.isSimulated ? 'Simulated Demo Node' : 'Live PostgreSQL Sensor'
      }`
    : `${citySummary.province} · ${citySummary.drainageAuthority}`;

  const waterDepthValue = focusedReport
    ? focusedReport.estimatedDepthCm
    : focusedSensor
    ? focusedSensor.waterLevelCm
    : citySummary.waterDepthCm;

  const waterDepthMeta = focusedReport
    ? focusedReport.isDemoData
      ? 'Reported depth estimate (Demo)'
      : 'Citizen report estimate'
    : focusedSensor
    ? focusedSensor.isSimulated
      ? 'Simulated ultrasonic sensor depth'
      : 'Live PostgreSQL sensor reading'
    : citySummary.waterDepthSource || 'No active depth readings available';

  const rainfallValue = matchedSensor ? matchedSensor.rainfallMmHr : null;
  const rainfallMeta = matchedSensor
    ? matchedSensor.isSimulated
      ? `${matchedSensor.id} (Simulated demo gauge)`
      : `${matchedSensor.id} (PostgreSQL reading)`
    : isLiveDatabase && !isCoordinator
    ? 'Unavailable — sensor telemetry requires Coordinator access'
    : 'Unavailable — no rain sensor linked to this location';

  const flowValue = matchedSensor ? matchedSensor.flowRateLMin : null;
  const flowMeta = matchedSensor
    ? matchedSensor.isSimulated
      ? `${matchedSensor.id} (Simulated demo flow)`
      : `${matchedSensor.id} (PostgreSQL reading)`
    : isLiveDatabase && !isCoordinator
    ? 'Unavailable — sensor telemetry requires Coordinator access'
    : 'Unavailable — no flow sensor linked to this location';

  const explanationText = focusedReport
    ? `Incident ${focusedReport.id} is logged as ${focusedReport.severity} severity (${focusedReport.status}) with an estimated standing water depth of ~${focusedReport.estimatedDepthCm} cm in ${focusedReport.neighborhood}. ${
        focusedReport.aiSummary ? `AI note: ${focusedReport.aiSummary}` : focusedReport.description
      }`
    : focusedSensor
    ? `${focusedSensor.id} is reporting ${focusedSensor.waterLevelCm} cm culvert water depth (${focusedSensor.status} status) against Advisory ${focusedSensor.advisoryThresholdCm} cm, Warning ${focusedSensor.warningThresholdCm} cm, and Emergency ${focusedSensor.criticalThresholdCm} cm thresholds.`
    : citySummary.explanation;

  const precautions = getPrecautionsForTier(activeTier);
  const animKey = `${target.kind}-${focusedReport?.id || focusedSensor?.id || resolvedCityId}-${activeTier}`;

  return (
    <div className="space-y-5">
      <ScreenHero
        tone={activeTier === 'High' || activeTier === 'Critical' ? 'alarm' : activeTier === 'Moderate' ? 'deep' : 'azure'}
        eyebrow={`${activeTier} risk`}
        title={displayTitle}
        text={displaySubtitle}
        level={{ Safe: 0, Low: 1, Moderate: 2, High: 3, Critical: 4 }[activeTier]}
      />
      <DemoBanner compact isLiveDatabase={isLiveDatabase} />

      {/* Top Navigation & Target Selector Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 active:scale-[0.98] whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back</span>
          </button>

          {(focusedReport || focusedSensor) && (
            <button
              type="button"
              onClick={() => onChangeTarget({ kind: 'city', cityId: resolvedCityId })}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap"
            >
              <span>{citySummary.cityName} Overview</span>
            </button>
          )}

          <div className="min-w-0">
            <p className="text-[11px] text-slate-500">Flood Risk Detail</p>
            <p className="truncate font-display text-sm font-semibold text-slate-900">
              {citySummary.cityName}
              {focusedReport ? ` · ${focusedReport.id}` : ''}
              {focusedSensor ? ` · ${focusedSensor.id}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <span>City:</span>
            <select
              aria-label="Select city for flood risk details"
              value={resolvedCityId}
              onChange={(e) =>
                onChangeTarget({
                  kind: 'city',
                  cityId: e.target.value as Exclude<CityId, 'all'>,
                })
              }
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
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
            onClick={onOpenMap}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <MapPin className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
            <span>View Flood Map</span>
          </button>

          {focusedReport && onManageReport && (
            <button
              type="button"
              onClick={() => onManageReport(focusedReport.id)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <span>{isCoordinator ? 'Manage Incident' : 'View Full Report'}</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-900"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {isLoading && reports.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          Loading latest flood reports and sensor measurements...
        </div>
      ) : (
        <>
          {/* Hero Animated Risk Gauge + Expandable Hydrological Metric Cards */}
          <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6 lg:col-span-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Visual Flood-Risk Gauge
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Calculated from active alerts, incident depth, and available sensors
                </p>
              </div>
              <div className="my-4">
                <RiskGauge
                  tier={activeTier}
                  animKey={animKey}
                  label={
                    focusedReport
                      ? `Incident Severity: ${focusedReport.severity}`
                      : focusedSensor
                      ? `Sensor State: ${focusedSensor.status}`
                      : `${citySummary.activeAlertsCount} active alert(s) · ${citySummary.activeReportsCount} open report(s)`
                  }
                />
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span>Data Source</span>
                <span className="font-medium text-slate-700">
                  {isLiveDatabase && !matchedSensor?.isSimulated && !focusedReport?.isDemoData
                    ? 'Live PostgreSQL'
                    : 'Simulated / Demo Evaluation'}
                </span>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6 lg:col-span-8">
              <div>
                <p className="text-xs font-semibold text-blue-700">
                  Location &amp; Incident Summary
                </p>
                <p className="mt-1 text-xs text-slate-600">Tap a measure to see what is behind it.</p>
              </div>

              {/* Expandable Hydrological Metric Cards */}
              <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                {/* Water Depth */}
                <button
                  type="button"
                  aria-expanded={expandedMetric === 'depth'}
                  onClick={() =>
                    setExpandedMetric((prev) => (prev === 'depth' ? null : 'depth'))
                  }
                  className={`rounded-2xl border p-4 text-left transition-all active:scale-[0.99] ${
                    expandedMetric === 'depth'
                      ? 'border-blue-300 bg-blue-50/50 shadow-xs'
                      : 'border-slate-200 bg-slate-50/70 hover:border-blue-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <Droplets className="h-4 w-4 text-blue-700" aria-hidden="true" />
                      <span>Water Depth</span>
                    </span>
                    {expandedMetric === 'depth' ? (
                      <ChevronUp className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    )}
                  </div>
                  <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {waterDepthValue !== null ? `${waterDepthValue} cm` : 'Unavailable'}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">{waterDepthMeta}</p>

                  {expandedMetric === 'depth' && (
                    <div className="floodlens-card-enter mt-3 border-t border-slate-200/80 pt-2.5 text-[11px] leading-relaxed text-slate-700">
                      {matchedSensor ? (
                        <p>
                          Sensor thresholds: Advisory {matchedSensor.advisoryThresholdCm} cm ·
                          Warning {matchedSensor.warningThresholdCm} cm · Critical{' '}
                          {matchedSensor.criticalThresholdCm} cm.
                        </p>
                      ) : (
                        <p>
                          Standing depth benchmarks: &ge;15 cm impedes cars, &ge;35 cm halts
                          sedans/motorcycles and triggers Warning/Emergency response.
                        </p>
                      )}
                    </div>
                  )}
                </button>

                {/* Current Rainfall */}
                <button
                  type="button"
                  aria-expanded={expandedMetric === 'rain'}
                  onClick={() =>
                    setExpandedMetric((prev) => (prev === 'rain' ? null : 'rain'))
                  }
                  className={`rounded-2xl border p-4 text-left transition-all active:scale-[0.99] ${
                    expandedMetric === 'rain'
                      ? 'border-blue-300 bg-blue-50/50 shadow-xs'
                      : 'border-slate-200 bg-slate-50/70 hover:border-blue-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <CloudRain className="h-4 w-4 text-blue-700" aria-hidden="true" />
                      <span>Current Rainfall</span>
                    </span>
                    {expandedMetric === 'rain' ? (
                      <ChevronUp className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    )}
                  </div>
                  <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {rainfallValue !== null ? `${rainfallValue} mm/hr` : 'Unavailable'}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">{rainfallMeta}</p>

                  {expandedMetric === 'rain' && (
                    <div className="floodlens-card-enter mt-3 border-t border-slate-200/80 pt-2.5 text-[11px] leading-relaxed text-slate-700">
                      {matchedSensor ? (
                        <p>
                          Last packet:{' '}
                          {formatRelativeTimestamp(matchedSensor.lastPacketAt)}. Rainfall above
                          25 mm/hr typically overwhelms urban storm grates.
                        </p>
                      ) : (
                        <p>
                          No rainfall value is fabricated when sensor telemetry is absent or
                          restricted by database Row Level Security.
                        </p>
                      )}
                    </div>
                  )}
                </button>

                {/* Water Flow Speed */}
                <button
                  type="button"
                  aria-expanded={expandedMetric === 'flow'}
                  onClick={() =>
                    setExpandedMetric((prev) => (prev === 'flow' ? null : 'flow'))
                  }
                  className={`rounded-2xl border p-4 text-left transition-all active:scale-[0.99] ${
                    expandedMetric === 'flow'
                      ? 'border-blue-300 bg-blue-50/50 shadow-xs'
                      : 'border-slate-200 bg-slate-50/70 hover:border-blue-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <Waves className="h-4 w-4 text-blue-700" aria-hidden="true" />
                      <span>Water Flow Speed</span>
                    </span>
                    {expandedMetric === 'flow' ? (
                      <ChevronUp className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    )}
                  </div>
                  <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {flowValue !== null ? `${flowValue} L/min` : 'Unavailable'}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">{flowMeta}</p>

                  {expandedMetric === 'flow' && (
                    <div className="floodlens-card-enter mt-3 border-t border-slate-200/80 pt-2.5 text-[11px] leading-relaxed text-slate-700">
                      {matchedSensor ? (
                        <p>
                          Culvert discharge measured at {matchedSensor.siteName}. Low flow with
                          rising depth indicates a blocked drainage grate.
                        </p>
                      ) : (
                        <p>
                          Flow speed is displayed only when real or labeled demo ESP32 node
                          telemetry is accessible for your role.
                        </p>
                      )}
                    </div>
                  )}
                </button>
              </div>

              {focusedReport && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <div className="flex flex-wrap items-center gap-4">
                    <SeverityIndicator severity={focusedReport.severity} />
                    <StatusIndicator status={focusedReport.status} />
                  </div>
                  <button
                    type="button"
                    onClick={() => onLocateReportOnMap(focusedReport.id)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <MapPin className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                    <span>Locate Report on Map</span>
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Historical Readings Chart + Expandable Risk Explanation & Precautions */}
          <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-blue-700" aria-hidden="true" />
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Historical Water-Level Readings
                  </h2>
                </div>
                {matchedSensor && (
                  <span className="font-mono text-xs text-slate-500">
                    {matchedSensor.id} · {matchedSensor.siteName}
                  </span>
                )}
              </div>

              <div className="mt-4">
                {matchedSensor && historicalPoints.length > 0 ? (
                  <HistoricalReadingsChart
                    points={historicalPoints}
                    advisoryCm={matchedSensor.advisoryThresholdCm}
                    warningCm={matchedSensor.warningThresholdCm}
                    criticalCm={matchedSensor.criticalThresholdCm}
                    isSimulated={matchedSensor.isSimulated}
                  />
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-6 text-center">
                    <Info className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
                    <p className="mt-2 text-sm font-semibold text-slate-800">
                      Historical Sensor Readings Unavailable
                    </p>
                    <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                      {isLiveDatabase && !isCoordinator
                        ? 'ESP32 culvert sensor telemetry is restricted to authorized Municipal Coordinators under Supabase Row Level Security.'
                        : `No historical sensor_readings are recorded for ${citySummary.cityName} yet. Register a sensor and record readings in the Coordinator Sensor Console to view time-series history.`}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6 lg:col-span-5">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <ShieldCheck className="h-4 w-4 text-blue-700" aria-hidden="true" />
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Risk Explanation &amp; Precautions
                </h2>
              </div>

              <p className="text-sm leading-relaxed text-slate-700">{explanationText}</p>

              {/* Expandable Recommended Precautions Accordion */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70">
                <button
                  type="button"
                  aria-expanded={precautionsExpanded}
                  onClick={() => setPrecautionsExpanded((prev) => !prev)}
                  className="flex min-h-[44px] w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-slate-900"
                >
                  <span>Recommended Precautions ({precautions.length})</span>
                  {precautionsExpanded ? (
                    <ChevronUp className="h-4 w-4 text-blue-700" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  )}
                </button>
                {precautionsExpanded && (
                  <ul className="floodlens-card-enter space-y-2 border-t border-slate-200/80 px-4 py-3 text-xs text-slate-700">
                    {precautions.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Expandable Active Alerts in City */}
              {cityAlerts.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-white">
                  <button
                    type="button"
                    aria-expanded={alertsExpanded}
                    onClick={() => setAlertsExpanded((prev) => !prev)}
                    className="flex min-h-[44px] w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-slate-900"
                  >
                    <span>
                      Active Alerts in {citySummary.cityName} ({cityAlerts.length})
                    </span>
                    {alertsExpanded ? (
                      <ChevronUp className="h-4 w-4 text-blue-700" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-500" aria-hidden="true" />
                    )}
                  </button>
                  {alertsExpanded && (
                    <div className="floodlens-card-enter space-y-2 border-t border-slate-100 p-3">
                      {cityAlerts.slice(0, 3).map((alert) => (
                        <div
                          key={alert.id}
                          className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <AlertLevelIndicator level={alert.level} />
                            <span className="font-mono text-[11px] text-slate-500">
                              {alert.status || 'Active'}
                            </span>
                          </div>
                          <p className="mt-1.5 font-semibold text-slate-900">{alert.title}</p>
                          <p className="mt-0.5 text-slate-600">{alert.guidance}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Expandable Related Flood Reports & Sensor Information */}
          <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-200/90 bg-white shadow-xs lg:col-span-7">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Related Flood Reports in {citySummary.cityName}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Tap any report row to expand its summary and risk actions
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onNavigateToReportForm}
                  className="text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
                >
                  Report Flooding
                </button>
              </div>

              {cityReports.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No flood reports currently logged for {citySummary.cityName}.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {cityReports.slice(0, 5).map((rep) => {
                    const isFocused = focusedReport?.id === rep.id;
                    const isExpanded = expandedReportId === rep.id;
                    return (
                      <div
                        key={rep.id}
                        className={`px-5 py-3.5 transition-colors ${
                          isFocused ? 'bg-blue-50/40' : ''
                        }`}
                      >
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() =>
                            setExpandedReportId((prev) =>
                              prev === rep.id ? null : rep.id
                            )
                          }
                          className="flex w-full items-start justify-between gap-3 text-left"
                        >
                          <div className="min-w-0">
                            <p className="font-mono text-[11px] text-slate-500">
                              {rep.id} · {rep.neighborhood} · ~{rep.estimatedDepthCm} cm
                            </p>
                            <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">
                              {rep.title}
                            </p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-3">
                              <SeverityIndicator severity={rep.severity} />
                              <StatusIndicator status={rep.status} />
                            </div>
                          </div>
                          {isExpanded ? (
                            <ChevronUp className="mt-1 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                          )}
                        </button>

                        {isExpanded && (
                          <div className="floodlens-card-enter mt-3 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs">
                            <p className="leading-relaxed text-slate-700">{rep.description}</p>
                            {rep.aiSummary && (
                              <p className="text-blue-900">
                                <strong>AI Note:</strong> {rep.aiSummary}
                              </p>
                            )}
                            <div className="flex flex-wrap gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() =>
                                  onChangeTarget({ kind: 'report', reportId: rep.id })
                                }
                                className="min-h-[36px] rounded-xl border border-slate-200 bg-white px-3 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                Focus Risk Gauge
                              </button>
                              <button
                                type="button"
                                onClick={() => onLocateReportOnMap(rep.id)}
                                className="min-h-[36px] rounded-xl border border-blue-200 bg-blue-50 px-3 py-1 font-semibold text-blue-800 hover:bg-blue-100"
                              >
                                Locate on Map
                              </button>
                              {onManageReport && (
                                <button
                                  type="button"
                                  onClick={() => onManageReport(rep.id)}
                                  className="min-h-[36px] rounded-xl bg-blue-700 px-3 py-1 font-semibold text-white hover:bg-blue-800"
                                >
                                  Full Report
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white shadow-xs lg:col-span-5">
              <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
                <Cpu className="h-4 w-4 text-blue-700" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Sensor Information ({citySummary.cityName})
                  </h2>
                  <p className="text-xs text-slate-500">
                    {citySensors.some((s) => s.isSimulated)
                      ? 'Simulated ESP32 reference telemetry'
                      : 'Registered drainage sensors'}
                  </p>
                </div>
              </div>

              {citySensors.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  {isLiveDatabase && !isCoordinator
                    ? 'Sensor telemetry is visible to Municipal Coordinators only under database RLS.'
                    : `No ESP32 sensors assigned to ${citySummary.cityName}.`}
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {citySensors.map((sensor) => (
                    <div key={sensor.id} className="px-5 py-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-blue-700">
                          {sensor.id} · {sensor.isSimulated ? 'Simulated Demo' : 'Live Sensor'}
                        </span>
                        <span className="text-xs font-semibold text-slate-800">
                          {sensor.status}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {sensor.siteName}
                      </p>
                      <dl className="mt-2 grid grid-cols-3 gap-2 font-mono text-xs text-slate-600 tabular-nums">
                        <div>
                          <dt className="text-[11px] text-slate-400">Depth</dt>
                          <dd className="font-semibold text-slate-900">
                            {sensor.waterLevelCm} cm
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] text-slate-400">Rain</dt>
                          <dd className="font-semibold text-slate-900">
                            {sensor.rainfallMmHr} mm/h
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] text-slate-400">Flow</dt>
                          <dd className="font-semibold text-slate-900">
                            {sensor.flowRateLMin} L/m
                          </dd>
                        </div>
                      </dl>
                      <div className="mt-3 flex justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            onChangeTarget({ kind: 'sensor', sensorId: sensor.id })
                          }
                          className="min-h-[36px] rounded-xl border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Focus Sensor History
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
