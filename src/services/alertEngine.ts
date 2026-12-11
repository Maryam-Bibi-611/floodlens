import { DEFAULT_REPORT_ALERT_THRESHOLDS } from '../data/demoData';
import {
  AlertHistoryEvent,
  AlertLevel,
  CityId,
  Esp32SensorNode,
  FloodReport,
  HazardAlert,
  ReportAlertThresholdConfig,
  UserProfile,
} from '../types/floodlens';

export const ALERT_SEVERITY_RANK: Record<AlertLevel, number> = {
  Advisory: 1,
  Warning: 2,
  Emergency: 3,
};

export interface SensorThresholdEvaluation {
  level: AlertLevel | null;
  sensorStatus: Esp32SensorNode['status'];
  reason: string;
}

export interface ReportThresholdEvaluation {
  level: AlertLevel | null;
  reason: string;
}

export interface AlertCandidate {
  title: string;
  cityId: Exclude<CityId, 'all'>;
  cityName: string;
  area: string;
  level: AlertLevel;
  latitude: number;
  longitude: number;
  affectedRoutes: string[];
  guidance: string;
  sourceLabel: string;
  sourceType: 'sensor' | 'report';
  sourceRefId: string;
  reason: string;
  isDemoData: boolean;
}

export type DeduplicationOutcome = 'create' | 'escalate' | 'corroborate' | 'noop';

export interface DeduplicationResult {
  outcome: DeduplicationOutcome;
  alert: HazardAlert;
}

export function validateSensorThresholds(
  advisoryCm: number,
  warningCm: number,
  criticalCm: number
): { valid: boolean; error?: string } {
  if (
    !Number.isFinite(advisoryCm) ||
    !Number.isFinite(warningCm) ||
    !Number.isFinite(criticalCm)
  ) {
    return { valid: false, error: 'All thresholds must be valid numbers.' };
  }
  if (advisoryCm <= 0) {
    return { valid: false, error: 'Advisory threshold must be greater than 0 cm.' };
  }
  if (advisoryCm >= warningCm) {
    return {
      valid: false,
      error: 'Advisory threshold must be strictly lower than Warning threshold.',
    };
  }
  if (warningCm >= criticalCm) {
    return {
      valid: false,
      error: 'Warning threshold must be strictly lower than Emergency/Critical threshold.',
    };
  }
  if (criticalCm > 300) {
    return {
      valid: false,
      error: 'Emergency/Critical threshold cannot exceed 300 cm.',
    };
  }
  return { valid: true };
}

export function validateReportAlertThresholds(
  config: ReportAlertThresholdConfig
): { valid: boolean; error?: string } {
  return validateSensorThresholds(
    config.advisoryMinDepthCm,
    config.warningMinDepthCm,
    config.emergencyMinDepthCm
  );
}

export function evaluateSensorReading(
  sensor: Esp32SensorNode,
  waterLevelCm: number
): SensorThresholdEvaluation {
  const advisory = sensor.advisoryThresholdCm;
  const warning = sensor.warningThresholdCm;
  const critical = sensor.criticalThresholdCm;

  if (waterLevelCm >= critical) {
    return {
      level: 'Emergency',
      sensorStatus: 'Critical',
      reason: `Sensor ${sensor.id} measured ${waterLevelCm} cm, exceeding the Emergency threshold (${critical} cm).`,
    };
  }

  if (waterLevelCm >= warning) {
    return {
      level: 'Warning',
      sensorStatus: 'Warning',
      reason: `Sensor ${sensor.id} measured ${waterLevelCm} cm, exceeding the Warning threshold (${warning} cm).`,
    };
  }

  if (waterLevelCm >= advisory) {
    return {
      level: 'Advisory',
      sensorStatus: 'Advisory',
      reason: `Sensor ${sensor.id} measured ${waterLevelCm} cm, exceeding the Advisory threshold (${advisory} cm).`,
    };
  }

  return {
    level: null,
    sensorStatus: 'Nominal',
    reason: `Sensor ${sensor.id} measured ${waterLevelCm} cm (below ${advisory} cm Advisory threshold).`,
  };
}

export function evaluateVerifiedReport(
  report: FloodReport,
  config: ReportAlertThresholdConfig = DEFAULT_REPORT_ALERT_THRESHOLDS
): ReportThresholdEvaluation {
  if (report.status !== 'Verified' && report.status !== 'Dispatched') {
    return {
      level: null,
      reason: `Report ${report.id} is "${report.status}". Alerts are only auto-generated once Verified or Dispatched.`,
    };
  }

  const depth = report.estimatedDepthCm;

  if (depth >= config.emergencyMinDepthCm || report.severity === 'Critical') {
    return {
      level: 'Emergency',
      reason: `Verified report ${report.id} indicates ${depth} cm depth (${report.severity} severity), meeting the Emergency threshold (>= ${config.emergencyMinDepthCm} cm).`,
    };
  }

  if (depth >= config.warningMinDepthCm || report.severity === 'High') {
    return {
      level: 'Warning',
      reason: `Verified report ${report.id} indicates ${depth} cm depth (${report.severity} severity), meeting the Warning threshold (>= ${config.warningMinDepthCm} cm).`,
    };
  }

  if (depth >= config.advisoryMinDepthCm || report.severity === 'Moderate') {
    return {
      level: 'Advisory',
      reason: `Verified report ${report.id} indicates ${depth} cm depth (${report.severity} severity), meeting the Advisory threshold (>= ${config.advisoryMinDepthCm} cm).`,
    };
  }

  return {
    level: null,
    reason: `Verified report ${report.id} (${depth} cm, ${report.severity}) is below the configured ${config.advisoryMinDepthCm} cm alert threshold.`,
  };
}

export function buildCandidateAlertFromSensor(
  sensor: Esp32SensorNode,
  reading: {
    waterLevelCm: number;
    rainfallMmHr: number;
    flowRateLMin: number;
  },
  evaluation: SensorThresholdEvaluation
): AlertCandidate | null {
  if (!evaluation.level) return null;

  const levelPrefix =
    evaluation.level === 'Emergency'
      ? 'Emergency Waterlogging'
      : evaluation.level === 'Warning'
      ? 'Drainage Threshold Warning'
      : 'Elevated Runoff Advisory';

  const guidance =
    evaluation.level === 'Emergency'
      ? `Automated sensor ${sensor.id} recorded ${reading.waterLevelCm} cm at ${sensor.siteName} (rainfall ${reading.rainfallMmHr} mm/hr). Avoid low-clearance passage and deploy dewatering units.`
      : evaluation.level === 'Warning'
      ? `Culvert sensor ${sensor.id} measured ${reading.waterLevelCm} cm at ${sensor.siteName}. Expect curb ponding and inspect nearby storm grates.`
      : `Drainage monitor ${sensor.id} recorded ${reading.waterLevelCm} cm at ${sensor.siteName}. Continue monitoring localized runoff.`;

  return {
    title: `${levelPrefix} — ${sensor.siteName}`,
    cityId: sensor.cityId,
    cityName: sensor.cityName,
    area: sensor.siteName,
    level: evaluation.level,
    latitude: sensor.lat,
    longitude: sensor.lng,
    affectedRoutes: [sensor.siteName],
    guidance,
    sourceLabel: sensor.isSimulated
      ? `Demo Sensor ${sensor.id} (${reading.waterLevelCm} cm)`
      : `ESP32 Sensor ${sensor.id} (${reading.waterLevelCm} cm)`,
    sourceType: 'sensor',
    sourceRefId: sensor.id,
    reason: evaluation.reason,
    isDemoData: sensor.isSimulated,
  };
}

export function buildCandidateAlertFromReport(
  report: FloodReport,
  evaluation: ReportThresholdEvaluation
): AlertCandidate | null {
  if (!evaluation.level) return null;

  const levelPrefix =
    evaluation.level === 'Emergency'
      ? 'Emergency Flood Hazard'
      : evaluation.level === 'Warning'
      ? 'Verified Waterlogging Warning'
      : 'Verified Waterlogging Advisory';

  const teamSuffix = report.municipalResponse?.assignedTeam
    ? ` Assigned team: ${report.municipalResponse.assignedTeam}.`
    : '';

  const guidance =
    evaluation.level === 'Emergency'
      ? `Verified field report (${report.id}) confirms ~${report.estimatedDepthCm} cm standing water near ${report.neighborhood}. Avoid route and follow municipal diversions.${teamSuffix}`
      : evaluation.level === 'Warning'
      ? `Verified report (${report.id}) confirms ~${report.estimatedDepthCm} cm waterlogging at ${report.neighborhood}. Expect lane slowdowns and avoid stalled drainage approaches.${teamSuffix}`
      : `Verified report (${report.id}) notes ~${report.estimatedDepthCm} cm localized pooling near ${report.neighborhood}. Drive with caution along curb lanes.${teamSuffix}`;

  return {
    title: `${levelPrefix} — ${report.neighborhood}`,
    cityId: report.cityId,
    cityName: report.cityName,
    area: report.neighborhood,
    level: evaluation.level,
    latitude: report.lat,
    longitude: report.lng,
    affectedRoutes: [report.neighborhood],
    guidance,
    sourceLabel: `Verified Report ${report.id} (~${report.estimatedDepthCm} cm)`,
    sourceType: 'report',
    sourceRefId: report.id,
    reason: evaluation.reason,
    isDemoData: report.isDemoData,
  };
}

function normalizeAreaKey(cityId: string, area: string): string {
  return `${cityId.toLowerCase()}::${area.trim().toLowerCase().replace(/\s+/g, ' ')}`;
}

export function computeAlertDeduplication(
  existingAlerts: HazardAlert[],
  candidate: AlertCandidate,
  actor?: UserProfile | null
): DeduplicationResult {
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();
  const actorName = actor?.name || 'FloodLens Alert Engine';
  const actorRole: AlertHistoryEvent['actorRole'] = actor?.role || 'Automation Engine';

  const unresolvedAlerts = existingAlerts.filter(
    (a) => a.status !== 'Resolved' && a.status !== 'Expired'
  );

  // Match exact source reference first, or matching city+area for verified report clusters
  const candidateAreaKey = normalizeAreaKey(candidate.cityId, candidate.area);
  const matched = unresolvedAlerts.find((a) => {
    if (a.sourceType === candidate.sourceType && a.sourceRefId === candidate.sourceRefId) {
      return true;
    }
    if (
      candidate.sourceType === 'report' &&
      a.sourceType === 'report' &&
      normalizeAreaKey(a.cityId, a.area) === candidateAreaKey
    ) {
      return true;
    }
    return false;
  });

  if (!matched) {
    const idPrefix = candidate.isDemoData ? 'ALT-DEMO-' : 'ALT-';
    const newId = `${idPrefix}${Date.now().toString(36).toUpperCase()}`;
    const initialHistory: AlertHistoryEvent[] = [
      {
        action: 'Auto-Generated',
        timestamp: nowIso,
        actorName,
        actorRole,
        level: candidate.level,
        note: candidate.reason,
      },
    ];

    return {
      outcome: 'create',
      alert: {
        id: newId,
        title: candidate.title,
        cityId: candidate.cityId,
        cityName: candidate.cityName,
        area: candidate.area,
        level: candidate.level,
        status: 'Active',
        latitude: candidate.latitude,
        longitude: candidate.longitude,
        issuedAt: nowIso,
        expiresAt,
        affectedRoutes: candidate.affectedRoutes,
        guidance: candidate.guidance,
        sourceLabel: candidate.sourceLabel,
        sourceType: candidate.sourceType,
        sourceRefId: candidate.sourceRefId,
        reportCount: 1,
        history: initialHistory,
        isDemoData: candidate.isDemoData,
      },
    };
  }

  const existingRank = ALERT_SEVERITY_RANK[matched.level];
  const candidateRank = ALERT_SEVERITY_RANK[candidate.level];
  const existingHistory = Array.isArray(matched.history) ? matched.history : [];

  // Escalate existing incident if incoming severity is strictly higher
  if (candidateRank > existingRank) {
    const escalationEvent: AlertHistoryEvent = {
      action: 'Escalated',
      timestamp: nowIso,
      actorName,
      actorRole,
      level: candidate.level,
      note: `Escalated from ${matched.level} to ${candidate.level}. ${candidate.reason}`,
    };

    return {
      outcome: 'escalate',
      alert: {
        ...matched,
        title: candidate.title,
        level: candidate.level,
        status: 'Active',
        guidance: candidate.guidance,
        sourceLabel: candidate.sourceLabel,
        reportCount: matched.reportCount + 1,
        expiresAt,
        history: [...existingHistory, escalationEvent],
      },
    };
  }

  // Corroborate an area report alert when a different report confirms the same zone
  if (
    candidate.sourceType === 'report' &&
    matched.sourceRefId !== candidate.sourceRefId
  ) {
    const corroborateEvent: AlertHistoryEvent = {
      action: 'Corroborated',
      timestamp: nowIso,
      actorName,
      actorRole,
      level: matched.level,
      note: `Corroborated by ${candidate.sourceRefId}: ${candidate.reason}`,
    };

    return {
      outcome: 'corroborate',
      alert: {
        ...matched,
        reportCount: matched.reportCount + 1,
        history: [...existingHistory, corroborateEvent],
      },
    };
  }

  // Repeated reading or duplicate check on an already-active incident -> do not spam
  return {
    outcome: 'noop',
    alert: matched,
  };
}
