import { PAKISTAN_CITIES } from '../data/demoData';
import {
  CityId,
  Esp32SensorNode,
  FloodReport,
  FloodRiskTier,
  HazardAlert,
} from '../types/floodlens';

export interface CityRiskSummary {
  cityId: Exclude<CityId, 'all'>;
  cityName: string;
  province: string;
  drainageAuthority: string;
  riskTier: FloodRiskTier;
  riskScore: number; // 0-100 scale derived strictly from active alerts, reports, and available sensor readings
  activeReportsCount: number;
  activeAlertsCount: number;
  emergencyAlertsCount: number;
  sensorsCount: number;
  waterDepthCm: number | null;
  waterDepthSource: string | null;
  rainfallMmHr: number | null;
  rainfallSource: string | null;
  flowRateLMin: number | null;
  flowRateSource: string | null;
  hasSimulatedInputs: boolean;
  explanation: string;
  precautions: string[];
}

const TIER_SCORE: Record<FloodRiskTier, number> = {
  Safe: 12,
  Low: 30,
  Moderate: 54,
  High: 76,
  Critical: 94,
};

function maxRiskTier(a: FloodRiskTier, b: FloodRiskTier): FloodRiskTier {
  const order: FloodRiskTier[] = ['Safe', 'Low', 'Moderate', 'High', 'Critical'];
  return order.indexOf(a) >= order.indexOf(b) ? a : b;
}

export function computeCityRiskSummary(params: {
  cityId: Exclude<CityId, 'all'>;
  reports: FloodReport[];
  alerts: HazardAlert[];
  sensors: Esp32SensorNode[];
}): CityRiskSummary {
  const { cityId, reports, alerts, sensors } = params;
  const cityInfo =
    PAKISTAN_CITIES.find((c) => c.id === cityId) || PAKISTAN_CITIES[0];

  const cityReports = reports.filter((r) => r.cityId === cityId);
  const activeReports = cityReports.filter(
    (r) => r.status !== 'Resolved' && r.status !== 'Rejected'
  );
  const cityAlerts = alerts.filter(
    (a) =>
      a.cityId === cityId &&
      a.status !== 'Resolved' &&
      a.status !== 'Expired'
  );
  const citySensors = sensors.filter((s) => s.cityId === cityId);

  let tier: FloodRiskTier = 'Safe';

  // Evaluate active alerts
  cityAlerts.forEach((alert) => {
    if (alert.level === 'Emergency') tier = maxRiskTier(tier, 'Critical');
    else if (alert.level === 'Warning') tier = maxRiskTier(tier, 'High');
    else if (alert.level === 'Advisory') tier = maxRiskTier(tier, 'Moderate');
  });

  // Evaluate active reports
  activeReports.forEach((report) => {
    if (report.severity === 'Critical') tier = maxRiskTier(tier, 'Critical');
    else if (report.severity === 'High') tier = maxRiskTier(tier, 'High');
    else if (report.severity === 'Moderate') tier = maxRiskTier(tier, 'Moderate');
    else if (report.severity === 'Low') tier = maxRiskTier(tier, 'Low');
  });

  // Evaluate sensors (when available to current role / session)
  citySensors.forEach((sensor) => {
    if (sensor.status === 'Critical') tier = maxRiskTier(tier, 'Critical');
    else if (sensor.status === 'Warning') tier = maxRiskTier(tier, 'High');
    else if (sensor.status === 'Advisory') tier = maxRiskTier(tier, 'Moderate');
    else if (sensor.waterLevelCm > 0) tier = maxRiskTier(tier, 'Low');
  });

  // Pick peak depth from actual sensor or active reports (never fabricate)
  const peakSensor = [...citySensors].sort(
    (a, b) => b.waterLevelCm - a.waterLevelCm
  )[0];
  const peakReport = [...activeReports].sort(
    (a, b) => b.estimatedDepthCm - a.estimatedDepthCm
  )[0];

  let waterDepthCm: number | null = null;
  let waterDepthSource: string | null = null;

  if (peakSensor && (!peakReport || peakSensor.waterLevelCm >= peakReport.estimatedDepthCm)) {
    waterDepthCm = Number(peakSensor.waterLevelCm.toFixed(1));
    waterDepthSource = peakSensor.isSimulated
      ? `${peakSensor.id} (Simulated Demo Telemetry)`
      : `${peakSensor.id} (Live Sensor Reading)`;
  } else if (peakReport) {
    waterDepthCm = peakReport.estimatedDepthCm;
    waterDepthSource = peakReport.isDemoData
      ? `${peakReport.id} (Demo Report Estimate)`
      : `${peakReport.id} (Citizen Report Estimate)`;
  }

  const rainfallMmHr = peakSensor ? Number(peakSensor.rainfallMmHr.toFixed(1)) : null;
  const rainfallSource = peakSensor
    ? peakSensor.isSimulated
      ? `${peakSensor.id} (Simulated Demo)`
      : `${peakSensor.id} (PostgreSQL Reading)`
    : null;

  const flowRateLMin = peakSensor ? Math.round(peakSensor.flowRateLMin) : null;
  const flowRateSource = peakSensor
    ? peakSensor.isSimulated
      ? `${peakSensor.id} (Simulated Demo)`
      : `${peakSensor.id} (PostgreSQL Reading)`
    : null;

  const emergencyAlertsCount = cityAlerts.filter((a) => a.level === 'Emergency').length;
  const hasSimulatedInputs =
    citySensors.some((s) => s.isSimulated) ||
    activeReports.some((r) => r.isDemoData) ||
    cityAlerts.some((a) => a.isDemoData);

  const reasons: string[] = [];
  if (cityAlerts.length > 0) {
    reasons.push(
      `${cityAlerts.length} active hazard alert${cityAlerts.length > 1 ? 's' : ''} (${emergencyAlertsCount} emergency)`
    );
  }
  if (activeReports.length > 0) {
    reasons.push(
      `${activeReports.length} open waterlogging report${activeReports.length > 1 ? 's' : ''}`
    );
  }
  if (peakSensor) {
    reasons.push(
      `${peakSensor.id} reading ${peakSensor.waterLevelCm} cm (${peakSensor.status}${
        peakSensor.isSimulated ? ', simulated' : ''
      })`
    );
  }

  const explanation =
    reasons.length > 0
      ? `Current ${tier} status in ${cityInfo.name} reflects ${reasons.join('; ')}.`
      : `No active flood alerts or open waterlogging incidents are currently logged for ${cityInfo.name}.`;

  const precautions = getPrecautionsForTier(tier);

  return {
    cityId,
    cityName: cityInfo.name,
    province: cityInfo.province,
    drainageAuthority: cityInfo.drainageAuthority,
    riskTier: tier,
    riskScore: TIER_SCORE[tier],
    activeReportsCount: activeReports.length,
    activeAlertsCount: cityAlerts.length,
    emergencyAlertsCount,
    sensorsCount: citySensors.length,
    waterDepthCm,
    waterDepthSource,
    rainfallMmHr,
    rainfallSource,
    flowRateLMin,
    flowRateSource,
    hasSimulatedInputs,
    explanation,
    precautions,
  };
}

export function getPrecautionsForTier(tier: FloodRiskTier): string[] {
  switch (tier) {
    case 'Critical':
      return [
        'Avoid submerged underpasses, low-lying service roads, and flooded intersections.',
        'Do not drive compact cars or motorcycles through standing water exceeding 25 cm.',
        'Stay clear of downed power lines, open manhole covers, and fast-flowing nallah embankments.',
        'Follow municipal diversion guidance and coordinate dewatering pump dispatch immediately.',
      ];
    case 'High':
      return [
        'Use elevated arterial flyovers where available and expect slow curb-lane traffic.',
        'Watch for submerged potholes and obscured stormwater grates along road shoulders.',
        'Municipal crews should prioritize inlet grate desilting and mobile suction readiness.',
      ];
    case 'Moderate':
      return [
        'Drive cautiously along curb channels where localized rainwater ponding is reported.',
        'Inspect nearby storm grates for organic debris or solid waste obstructions.',
        'Monitor FloodLens Hazard Alerts for escalation if heavy rainfall continues.',
      ];
    case 'Low':
      return [
        'Minor surface dampness or resolved pooling logged; main arterial lanes remain passable.',
        'Report new curb blockage or standing water promptly with a street photograph.',
      ];
    case 'Safe':
    default:
      return [
        'No active waterlogging hazards reported for the selected area.',
        'Continue routine monitoring during monsoon forecasts and keep storm drains clear.',
      ];
  }
}

export function getRiskTierStyling(tier: FloodRiskTier): {
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  accentColor: string;
  surfaceTint: string;
} {
  switch (tier) {
    case 'Critical':
      return {
        badgeBg: 'bg-red-50',
        badgeText: 'text-red-800',
        badgeBorder: 'border-red-200',
        accentColor: '#dc2626',
        surfaceTint: 'border-red-200 bg-red-50/40',
      };
    case 'High':
      return {
        badgeBg: 'bg-orange-50',
        badgeText: 'text-orange-800',
        badgeBorder: 'border-orange-200',
        accentColor: '#ea580c',
        surfaceTint: 'border-orange-200 bg-orange-50/40',
      };
    case 'Moderate':
      return {
        badgeBg: 'bg-amber-50',
        badgeText: 'text-amber-800',
        badgeBorder: 'border-amber-200',
        accentColor: '#d97706',
        surfaceTint: 'border-amber-200 bg-amber-50/40',
      };
    case 'Low':
      return {
        badgeBg: 'bg-blue-50',
        badgeText: 'text-blue-800',
        badgeBorder: 'border-blue-200',
        accentColor: '#2563eb',
        surfaceTint: 'border-blue-200 bg-blue-50/40',
      };
    case 'Safe':
    default:
      return {
        badgeBg: 'bg-emerald-50',
        badgeText: 'text-emerald-800',
        badgeBorder: 'border-emerald-200',
        accentColor: '#16a34a',
        surfaceTint: 'border-emerald-200 bg-emerald-50/40',
      };
  }
}

export function severityToRiskTier(
  severity: FloodReport['severity'],
  status?: FloodReport['status']
): FloodRiskTier {
  if (status === 'Resolved' || status === 'Rejected') return 'Low';
  switch (severity) {
    case 'Critical':
      return 'Critical';
    case 'High':
      return 'High';
    case 'Moderate':
      return 'Moderate';
    case 'Low':
    default:
      return 'Low';
  }
}
