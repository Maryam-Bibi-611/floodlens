export type AppView =
  | 'dashboard'
  | 'map'
  | 'report'
  | 'reports'
  | 'ai-analysis'
  | 'alerts'
  | 'sensors'
  | 'profile'
  | 'risk-detail';

export type RiskDetailTarget =
  | { kind: 'city'; cityId: Exclude<CityId, 'all'> }
  | { kind: 'report'; reportId: string }
  | { kind: 'sensor'; sensorId: string };

export type FloodRiskTier = 'Safe' | 'Low' | 'Moderate' | 'High' | 'Critical';

export type CityId =
  | 'all'
  | 'lahore'
  | 'karachi'
  | 'rawalpindi'
  | 'islamabad'
  | 'peshawar'
  | 'multan';

export type SeverityLevel = 'Low' | 'Moderate' | 'High' | 'Critical';

export type ReportStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Verified'
  | 'Dispatched'
  | 'Resolved'
  | 'Rejected';

export type AlertLevel = 'Advisory' | 'Warning' | 'Emergency';

export type UserRole = 'Citizen Reporter' | 'Municipal Coordinator';

export interface UserProfile {
  id?: string;
  name: string;
  email: string;
  city: Exclude<CityId, 'all'>;
  role: UserRole;
  isDemoSession: boolean;
  createdAt?: string;
}

export interface CityInfo {
  id: Exclude<CityId, 'all'>;
  name: string;
  province: string;
  lat: number;
  lng: number;
  zoom: number;
  drainageAuthority: string;
}

export interface AiAnalysisResult {
  waterloggingDetected: boolean;
  severity: 'None' | SeverityLevel;
  confidencePercent: number;
  estimatedWaterDepth: string;
  drainageBlockageRisk: 'Low' | 'Moderate' | 'High';
  surfaceIndicators: string[];
  recommendedAction: string;
  summary: string;
  sourceMode: 'live-gemini' | 'demo-sample';
  analyzedAt: string;
}

export interface ReporterUserInfo {
  name: string;
  email: string;
  city: Exclude<CityId, 'all'>;
  role: UserRole;
}

export interface ReportTimelineEvent {
  status: ReportStatus;
  timestamp: string;
  actorName: string;
  actorRole: UserRole | 'System';
  note?: string;
}

export interface MunicipalResponseInfo {
  assignedTeam?: string;
  verificationDate?: string;
  resolutionDate?: string;
  municipalRemarks?: string;
  resolutionNotes?: string;
}

export interface FloodReport {
  id: string;
  dbId?: string;
  reporterId?: string;
  title: string;
  cityId: Exclude<CityId, 'all'>;
  cityName: string;
  neighborhood: string;
  lat: number;
  lng: number;
  severity: SeverityLevel;
  status: ReportStatus;
  estimatedDepthCm: number;
  description: string;
  reporterName: string;
  reporterEmail?: string;
  reporterUser?: ReporterUserInfo;
  submittedAt: string;
  timestamp: string;
  statusHistory: ReportTimelineEvent[];
  municipalResponse?: MunicipalResponseInfo;
  imageUrl?: string;
  imageCaption?: string;
  isDemoData: boolean;
  aiSummary?: string;
  aiConfidence?: number;
}

export type AlertStatus = 'Active' | 'Acknowledged' | 'Resolved' | 'Expired';

export interface AlertHistoryEvent {
  action: 'Auto-Generated' | 'Manual-Published' | 'Corroborated' | 'Escalated' | 'Acknowledged' | 'Resolved' | 'Reopened';
  timestamp: string;
  actorName: string;
  actorRole: UserRole | 'Automation Engine';
  level: AlertLevel;
  note?: string;
}

export interface HazardAlert {
  id: string;
  dbId?: string;
  title: string;
  cityId: Exclude<CityId, 'all'>;
  cityName: string;
  area: string;
  level: AlertLevel;
  status?: AlertStatus;
  latitude?: number;
  longitude?: number;
  issuedAt: string;
  expiresAt: string;
  affectedRoutes: string[];
  guidance: string;
  sourceLabel: string;
  sourceType?: 'sensor' | 'report' | 'manual';
  sourceRefId?: string;
  reportCount: number;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  history?: AlertHistoryEvent[];
  isDemoData: boolean;
}

export interface InAppNotification {
  id: string;
  dbId?: string;
  alertId?: string;
  title: string;
  message: string;
  level: AlertLevel;
  cityId: Exclude<CityId, 'all'>;
  isRead: boolean;
  createdAt: string;
  isDemoData: boolean;
}

export interface ReportAlertThresholdConfig {
  advisoryMinDepthCm: number;
  warningMinDepthCm: number;
  emergencyMinDepthCm: number;
}

export interface SensorReadingPoint {
  timestamp: string;
  waterLevelCm: number;
  rainfallMmHr: number;
  flowRateLMin: number;
}

export interface Esp32SensorNode {
  id: string;
  dbId?: string;
  hardwareModel: string;
  sensorType: string;
  cityId: Exclude<CityId, 'all'>;
  cityName: string;
  siteName: string;
  lat: number;
  lng: number;
  waterLevelCm: number;
  advisoryThresholdCm: number;
  warningThresholdCm: number;
  criticalThresholdCm: number;
  rainfallMmHr: number;
  flowRateLMin: number;
  batteryVoltage: number;
  rssiDbm: number;
  status: 'Nominal' | 'Advisory' | 'Warning' | 'Critical' | 'Standby';
  lastPacketAt: string;
  historyCm: number[];
  readingHistory?: SensorReadingPoint[];
  isSimulated: boolean;
}

export interface DemoSampleImage {
  id: string;
  label: string;
  cityName: string;
  imageUrl: string;
  description: string;
  precomputedAnalysis: AiAnalysisResult;
}
