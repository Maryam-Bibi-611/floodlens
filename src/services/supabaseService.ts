import { PAKISTAN_CITIES } from '../data/demoData';
import {
  initializeSupabase,
  isSupabaseConfigured,
  supabase,
} from '../lib/supabaseClient';
import {
  buildCandidateAlertFromSensor,
  computeAlertDeduplication,
  DeduplicationOutcome,
  evaluateSensorReading,
  validateSensorThresholds,
} from './alertEngine';
import {
  AiAnalysisResult,
  AlertHistoryEvent,
  AlertLevel,
  AlertStatus,
  CityId,
  Esp32SensorNode,
  FloodReport,
  HazardAlert,
  InAppNotification,
  MunicipalResponseInfo,
  ReportStatus,
  ReportTimelineEvent,
  SensorReadingPoint,
  SeverityLevel,
  UserProfile,
  UserRole,
} from '../types/floodlens';

interface DbProfileRow {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  city: string;
  created_at: string;
}

interface DbAiAnalysisRow {
  id: string;
  report_id: string;
  waterlogging_detected: boolean;
  severity: 'None' | SeverityLevel;
  confidence_percent: number;
  estimated_water_depth: string;
  drainage_blockage_risk: 'Low' | 'Moderate' | 'High';
  surface_indicators: string[];
  recommended_action: string;
  summary: string;
  created_at: string;
}

interface DbFloodReportRow {
  id: string;
  report_code: string;
  reporter_id: string;
  reporter_name: string;
  reporter_email: string;
  title: string;
  description: string;
  city: string;
  city_name: string;
  location_name: string;
  latitude: number;
  longitude: number;
  severity: SeverityLevel;
  estimated_water_depth: number;
  image_url: string | null;
  image_caption: string | null;
  status: ReportStatus;
  assigned_team: string | null;
  verification_date: string | null;
  resolution_date: string | null;
  municipal_remarks: string | null;
  resolution_notes: string | null;
  status_history: ReportTimelineEvent[] | null;
  created_at: string;
  updated_at: string;
  ai_analyses?: DbAiAnalysisRow[] | null;
}

interface DbAlertRow {
  id: string;
  alert_code: string | null;
  title: string;
  description: string;
  city: string;
  city_name: string;
  area: string;
  severity: AlertLevel;
  latitude: number | null;
  longitude: number | null;
  affected_routes: string[] | null;
  source_label: string;
  source_type: 'sensor' | 'report' | 'manual' | null;
  source_ref_id: string | null;
  report_count: number;
  status: string;
  acknowledged_by: string | null;
  acknowledged_at: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  alert_history: AlertHistoryEvent[] | null;
  expires_at: string | null;
  created_at: string;
  updated_at?: string;
}

interface DbSensorRow {
  id: string;
  sensor_name: string;
  hardware_model: string;
  sensor_type: string;
  city: string;
  city_name: string;
  location: string;
  latitude: number;
  longitude: number;
  advisory_threshold_cm: number | null;
  warning_threshold_cm: number;
  critical_threshold_cm: number;
  device_status: 'Nominal' | 'Advisory' | 'Warning' | 'Critical' | 'Standby' | 'Offline';
  created_at: string;
}

interface DbSensorReadingRow {
  id: string;
  sensor_id: string;
  water_level: number;
  rainfall: number;
  flow_rate: number;
  battery_voltage: number | null;
  rssi_dbm: number | null;
  recorded_at: string;
}

interface DbNotificationRow {
  id: string;
  user_id: string;
  alert_id: string | null;
  title: string;
  message: string;
  level: AlertLevel;
  city: string;
  is_read: boolean;
  created_at: string;
}

function normalizeCityId(value: string | undefined): Exclude<CityId, 'all'> {
  const lower = (value || 'lahore').toLowerCase();
  const matched = PAKISTAN_CITIES.find((c) => c.id === lower);
  return matched ? matched.id : 'lahore';
}

function mapProfileRow(row: DbProfileRow): UserProfile {
  return {
    id: row.id,
    name: row.full_name,
    email: row.email,
    city: normalizeCityId(row.city),
    role: row.role === 'Municipal Coordinator' ? 'Municipal Coordinator' : 'Citizen Reporter',
    isDemoSession: false,
    createdAt: row.created_at,
  };
}

function mapReportRow(row: DbFloodReportRow): FloodReport {
  const cityId = normalizeCityId(row.city);
  const cityObj = PAKISTAN_CITIES.find((c) => c.id === cityId) || PAKISTAN_CITIES[0];
  const latestAi = Array.isArray(row.ai_analyses) && row.ai_analyses.length > 0
    ? row.ai_analyses[0]
    : null;

  const fallbackHistory: ReportTimelineEvent[] = [
    {
      status: 'Submitted',
      timestamp: row.created_at,
      actorName: row.reporter_name,
      actorRole: 'Citizen Reporter',
      note: 'Report saved to FloodLens PostgreSQL database.',
    },
  ];

  const statusHistory =
    Array.isArray(row.status_history) && row.status_history.length > 0
      ? row.status_history
      : fallbackHistory;

  const municipalResponse: MunicipalResponseInfo = {
    assignedTeam: row.assigned_team || undefined,
    verificationDate: row.verification_date || undefined,
    resolutionDate: row.resolution_date || undefined,
    municipalRemarks: row.municipal_remarks || undefined,
    resolutionNotes: row.resolution_notes || undefined,
  };

  return {
    id: row.report_code || row.id,
    dbId: row.id,
    reporterId: row.reporter_id,
    title: row.title,
    cityId,
    cityName: row.city_name || cityObj.name,
    neighborhood: row.location_name,
    lat: row.latitude,
    lng: row.longitude,
    severity: row.severity,
    status: row.status,
    estimatedDepthCm: row.estimated_water_depth,
    description: row.description,
    reporterName: row.reporter_name,
    reporterEmail: row.reporter_email,
    reporterUser: {
      name: row.reporter_name,
      email: row.reporter_email,
      city: cityId,
      role: 'Citizen Reporter',
    },
    submittedAt: row.created_at,
    timestamp: row.updated_at || row.created_at,
    statusHistory,
    municipalResponse,
    imageUrl: row.image_url || undefined,
    imageCaption: row.image_caption || undefined,
    isDemoData: false,
    aiSummary: latestAi?.summary,
    aiConfidence: latestAi?.confidence_percent,
  };
}

async function requireClient(): Promise<NonNullable<typeof supabase>> {
  const initState = await initializeSupabase();
  if (!initState.configured || !supabase) {
    throw new Error(
      initState.error ||
        'Supabase connection is unavailable. Verify server configuration and try again.'
    );
  }
  return supabase;
}

function formatSupabaseError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const msg = String((error as { message: unknown }).message);
    if (msg.toLowerCase().includes('row-level security')) {
      return 'Permission denied by database Row Level Security (RLS) policy.';
    }
    return msg;
  }
  return fallback;
}

export async function getCurrentUserProfile(): Promise<UserProfile | null> {
  const initState = await initializeSupabase();
  if (!initState.configured || !supabase) return null;

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return null;
  }

  const { data: existingProfile, error: profileError } = await supabase
    .from('profiles')
    .select('id, full_name, email, role, city, created_at')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    throw new Error(formatSupabaseError(profileError, 'Unable to load user profile.'));
  }

  if (existingProfile) {
    return mapProfileRow(existingProfile as DbProfileRow);
  }

  // Fallback provisioning if signup trigger has not created the row yet;
  // role is strictly enforced as 'Citizen Reporter' by RLS.
  const meta = (user.user_metadata || {}) as { full_name?: string; city?: string };
  const fallbackName =
    meta.full_name?.trim() || user.email?.split('@')[0] || 'FloodLens User';
  const fallbackCity = normalizeCityId(meta.city);

  const { data: inserted, error: insertError } = await supabase
    .from('profiles')
    .insert({
      id: user.id,
      full_name: fallbackName,
      email: user.email || '',
      role: 'Citizen Reporter',
      city: fallbackCity,
    })
    .select('id, full_name, email, role, city, created_at')
    .single();

  if (insertError) {
    throw new Error(formatSupabaseError(insertError, 'Unable to initialize user profile.'));
  }

  return mapProfileRow(inserted as DbProfileRow);
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<UserProfile> {
  const client = await requireClient();
  const { error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error) {
    throw new Error(formatSupabaseError(error, 'Sign-in failed. Check your credentials.'));
  }

  const profile = await getCurrentUserProfile();
  if (!profile) {
    throw new Error('Signed in, but could not load your database profile.');
  }
  return profile;
}

export async function signUpWithProfile(input: {
  fullName: string;
  email: string;
  password: string;
  city: Exclude<CityId, 'all'>;
}): Promise<{ profile: UserProfile | null; needsEmailConfirmation: boolean }> {
  const client = await requireClient();
  const emailRedirectTo =
    typeof window !== 'undefined' ? window.location.origin : undefined;

  const { data, error } = await client.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: {
      emailRedirectTo,
      data: {
        full_name: input.fullName.trim(),
        city: input.city,
      },
    },
  });

  if (error) {
    throw new Error(formatSupabaseError(error, 'Account creation failed.'));
  }

  if (!data.session) {
    return { profile: null, needsEmailConfirmation: true };
  }

  const profile = await getCurrentUserProfile();
  return { profile, needsEmailConfirmation: false };
}

export async function getAccessToken(): Promise<string | null> {
  const initState = await initializeSupabase();
  if (!initState.configured || !supabase) return null;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.access_token || null;
}

export async function sendPasswordResetEmail(email: string): Promise<void> {
  const client = await requireClient();
  const redirectTo =
    typeof window !== 'undefined' ? window.location.origin : undefined;
  const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
    redirectTo,
  });
  if (error) {
    throw new Error(
      formatSupabaseError(error, 'Failed to send password reset email.')
    );
  }
}

export async function updateUserPassword(newPassword: string): Promise<void> {
  const client = await requireClient();
  if (newPassword.length < 6) {
    throw new Error('New password must be at least 6 characters.');
  }
  const { error } = await client.auth.updateUser({ password: newPassword });
  if (error) {
    throw new Error(
      formatSupabaseError(error, 'Unable to update password.')
    );
  }
}

export async function updateUserProfile(input: {
  fullName: string;
  city: Exclude<CityId, 'all'>;
}): Promise<UserProfile> {
  const client = await requireClient();
  const trimmedName = input.fullName.trim();
  if (trimmedName.length < 2) {
    throw new Error('Full name must be at least 2 characters.');
  }

  const {
    data: { user },
    error: authError,
  } = await client.auth.getUser();

  if (authError || !user) {
    throw new Error('You must be signed in to update your profile.');
  }

  const { data, error } = await client
    .from('profiles')
    .update({
      full_name: trimmedName,
      city: input.city,
    })
    .eq('id', user.id)
    .select('id, full_name, email, role, city, created_at')
    .single();

  if (error) {
    throw new Error(
      formatSupabaseError(error, 'Failed to update profile in PostgreSQL.')
    );
  }

  // Keep Supabase Auth user metadata aligned without touching role
  try {
    await client.auth.updateUser({
      data: { full_name: trimmedName, city: input.city },
    });
  } catch {
    // PostgreSQL profile row is already updated
  }

  return mapProfileRow(data as DbProfileRow);
}

export async function signOutSession(): Promise<void> {
  const initState = await initializeSupabase();
  if (!initState.configured || !supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(formatSupabaseError(error, 'Failed to sign out cleanly.'));
  }
}

export function subscribeToAuthChanges(
  onAuthChange: (event: string, hasSession: boolean) => void
): () => void {
  if (!isSupabaseConfigured || !supabase) return () => {};
  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((event, session) => {
    onAuthChange(event, Boolean(session));
  });
  return () => {
    subscription.unsubscribe();
  };
}

export async function fetchReports(): Promise<FloodReport[]> {
  const client = await requireClient();
  const { data, error } = await client
    .from('flood_reports')
    .select(
      `
      id,
      report_code,
      reporter_id,
      reporter_name,
      reporter_email,
      title,
      description,
      city,
      city_name,
      location_name,
      latitude,
      longitude,
      severity,
      estimated_water_depth,
      image_url,
      image_caption,
      status,
      assigned_team,
      verification_date,
      resolution_date,
      municipal_remarks,
      resolution_notes,
      status_history,
      created_at,
      updated_at,
      ai_analyses (
        id,
        report_id,
        waterlogging_detected,
        severity,
        confidence_percent,
        estimated_water_depth,
        drainage_blockage_risk,
        surface_indicators,
        recommended_action,
        summary,
        created_at
      )
    `
    )
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(formatSupabaseError(error, 'Failed to load flood reports from Supabase.'));
  }

  return ((data || []) as unknown as DbFloodReportRow[]).map(mapReportRow);
}

export async function createReport(
  report: FloodReport,
  aiAnalysis?: AiAnalysisResult | null
): Promise<FloodReport> {
  const client = await requireClient();
  const {
    data: { user },
  } = await client.auth.getUser();

  if (!user) {
    throw new Error('You must be signed in to submit a report to the database.');
  }

  const { data: insertedReport, error: reportError } = await client
    .from('flood_reports')
    .insert({
      report_code: report.id,
      reporter_id: user.id,
      reporter_name: report.reporterName,
      reporter_email: report.reporterEmail || user.email || '',
      title: report.title,
      description: report.description,
      city: report.cityId,
      city_name: report.cityName,
      location_name: report.neighborhood,
      latitude: report.lat,
      longitude: report.lng,
      severity: report.severity,
      estimated_water_depth: report.estimatedDepthCm,
      image_url: report.imageUrl || null,
      image_caption: report.imageCaption || null,
      status: 'Submitted',
      status_history: report.statusHistory,
    })
    .select(
      `
      id,
      report_code,
      reporter_id,
      reporter_name,
      reporter_email,
      title,
      description,
      city,
      city_name,
      location_name,
      latitude,
      longitude,
      severity,
      estimated_water_depth,
      image_url,
      image_caption,
      status,
      assigned_team,
      verification_date,
      resolution_date,
      municipal_remarks,
      resolution_notes,
      status_history,
      created_at,
      updated_at
    `
    )
    .single();

  if (reportError) {
    throw new Error(formatSupabaseError(reportError, 'Failed to save report to Supabase.'));
  }

  const createdRow = insertedReport as DbFloodReportRow;

  if (aiAnalysis) {
    const { error: aiError } = await client.from('ai_analyses').insert({
      report_id: createdRow.id,
      waterlogging_detected: aiAnalysis.waterloggingDetected,
      severity: aiAnalysis.severity,
      confidence_percent: aiAnalysis.confidencePercent,
      estimated_water_depth: aiAnalysis.estimatedWaterDepth,
      drainage_blockage_risk: aiAnalysis.drainageBlockageRisk,
      surface_indicators: aiAnalysis.surfaceIndicators,
      recommended_action: aiAnalysis.recommendedAction,
      summary: aiAnalysis.summary,
    });

    if (aiError) {
      // Non-fatal: the report itself succeeded; log concisely for diagnostics.
      console.warn('Report saved, but failed to persist AI analysis record:', aiError.message);
    } else {
      createdRow.ai_analyses = [
        {
          id: 'pending',
          report_id: createdRow.id,
          waterlogging_detected: aiAnalysis.waterloggingDetected,
          severity: aiAnalysis.severity,
          confidence_percent: aiAnalysis.confidencePercent,
          estimated_water_depth: aiAnalysis.estimatedWaterDepth,
          drainage_blockage_risk: aiAnalysis.drainageBlockageRisk,
          surface_indicators: aiAnalysis.surfaceIndicators,
          recommended_action: aiAnalysis.recommendedAction,
          summary: aiAnalysis.summary,
          created_at: new Date().toISOString(),
        },
      ];
    }
  }

  return mapReportRow(createdRow);
}

export async function updateReport(
  report: FloodReport,
  updates: {
    status?: ReportStatus;
    municipalResponse?: MunicipalResponseInfo;
    timelineNote?: string;
  },
  actor: UserProfile
): Promise<FloodReport> {
  const client = await requireClient();
  const targetDbId = report.dbId;
  if (!targetDbId) {
    throw new Error('This demonstration record is not persisted in PostgreSQL.');
  }

  const nowIso = new Date().toISOString();
  const nextStatus = updates.status ?? report.status;
  const statusChanged = nextStatus !== report.status;
  const nextHistory: ReportTimelineEvent[] = statusChanged
    ? [
        ...report.statusHistory,
        {
          status: nextStatus,
          timestamp: nowIso,
          actorName: actor.name,
          actorRole: actor.role,
          note: updates.timelineNote,
        },
      ]
    : report.statusHistory;

  const mergedResponse: MunicipalResponseInfo = {
    ...report.municipalResponse,
    ...updates.municipalResponse,
  };

  const { data, error } = await client
    .from('flood_reports')
    .update({
      status: nextStatus,
      assigned_team: mergedResponse.assignedTeam || null,
      verification_date: mergedResponse.verificationDate || null,
      resolution_date: mergedResponse.resolutionDate || null,
      municipal_remarks: mergedResponse.municipalRemarks || null,
      resolution_notes: mergedResponse.resolutionNotes || null,
      status_history: nextHistory,
    })
    .eq('id', targetDbId)
    .select(
      `
      id,
      report_code,
      reporter_id,
      reporter_name,
      reporter_email,
      title,
      description,
      city,
      city_name,
      location_name,
      latitude,
      longitude,
      severity,
      estimated_water_depth,
      image_url,
      image_caption,
      status,
      assigned_team,
      verification_date,
      resolution_date,
      municipal_remarks,
      resolution_notes,
      status_history,
      created_at,
      updated_at
    `
    )
    .single();

  if (error) {
    throw new Error(
      formatSupabaseError(
        error,
        'Unable to update report. Only authorized Municipal Coordinators can triage reports.'
      )
    );
  }

  return mapReportRow({
    ...(data as DbFloodReportRow),
    ai_analyses: report.aiSummary
      ? [
          {
            id: 'preserved',
            report_id: targetDbId,
            waterlogging_detected: true,
            severity: report.severity,
            confidence_percent: report.aiConfidence ?? 0,
            estimated_water_depth: `${report.estimatedDepthCm} cm`,
            drainage_blockage_risk: 'Moderate',
            surface_indicators: [],
            recommended_action: '',
            summary: report.aiSummary,
            created_at: report.submittedAt,
          },
        ]
      : undefined,
  });
}

export async function deleteReport(report: FloodReport): Promise<void> {
  const client = await requireClient();
  if (!report.dbId) {
    throw new Error('This demonstration record is not persisted in PostgreSQL.');
  }

  const { error } = await client
    .from('flood_reports')
    .delete()
    .eq('id', report.dbId);

  if (error) {
    throw new Error(
      formatSupabaseError(
        error,
        'Unable to delete report. Citizens can only delete their own Submitted reports.'
      )
    );
  }
}

export function subscribeToReports(onChange: () => void): () => void {
  if (!isSupabaseConfigured || !supabase) return () => {};

  const channel = supabase
    .channel('floodlens-reports-sync')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'flood_reports' },
      () => {
        onChange();
      }
    )
    .subscribe();

  return () => {
    void supabase?.removeChannel(channel);
  };
}

const ALERT_SELECT_COLUMNS =
  'id, alert_code, title, description, city, city_name, area, severity, latitude, longitude, affected_routes, source_label, source_type, source_ref_id, report_count, status, acknowledged_by, acknowledged_at, resolved_by, resolved_at, alert_history, expires_at, created_at, updated_at';

function mapAlertRow(row: DbAlertRow): HazardAlert {
  const validStatuses: AlertStatus[] = ['Active', 'Acknowledged', 'Resolved', 'Expired'];
  const status: AlertStatus = validStatuses.includes(row.status as AlertStatus)
    ? (row.status as AlertStatus)
    : 'Active';

  const history: AlertHistoryEvent[] =
    Array.isArray(row.alert_history) && row.alert_history.length > 0
      ? row.alert_history
      : [
          {
            action: row.source_type === 'manual' ? 'Manual-Published' : 'Auto-Generated',
            timestamp: row.created_at,
            actorName: row.source_label || 'FloodLens System',
            actorRole: row.source_type === 'manual' ? 'Municipal Coordinator' : 'Automation Engine',
            level: row.severity,
            note: row.description,
          },
        ];

  return {
    id: row.alert_code || row.id,
    dbId: row.id,
    title: row.title,
    cityId: normalizeCityId(row.city),
    cityName: row.city_name,
    area: row.area,
    level: row.severity,
    status,
    latitude: row.latitude ?? undefined,
    longitude: row.longitude ?? undefined,
    issuedAt: row.created_at,
    expiresAt: row.expires_at || row.created_at,
    affectedRoutes: Array.isArray(row.affected_routes) ? row.affected_routes : [],
    guidance: row.description,
    sourceLabel: row.source_label,
    sourceType: row.source_type || 'manual',
    sourceRefId: row.source_ref_id || undefined,
    reportCount: row.report_count,
    acknowledgedBy: row.acknowledged_by || undefined,
    acknowledgedAt: row.acknowledged_at || undefined,
    resolvedBy: row.resolved_by || undefined,
    resolvedAt: row.resolved_at || undefined,
    history,
    isDemoData: false,
  };
}

export async function fetchAlerts(): Promise<HazardAlert[]> {
  const client = await requireClient();
  const { data, error } = await client
    .from('alerts')
    .select(ALERT_SELECT_COLUMNS)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(formatSupabaseError(error, 'Failed to fetch alerts from Supabase.'));
  }

  return ((data || []) as DbAlertRow[]).map(mapAlertRow);
}

export async function createAlert(
  input: {
    title: string;
    cityId: Exclude<CityId, 'all'>;
    area: string;
    level: AlertLevel;
    guidance: string;
    affectedRoutes: string[];
  },
  actor?: UserProfile | null
): Promise<HazardAlert> {
  const client = await requireClient();
  const cityObj = PAKISTAN_CITIES.find((c) => c.id === input.cityId) || PAKISTAN_CITIES[0];
  const code = `ALT-${Date.now().toString(36).toUpperCase()}`;
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();

  const initialHistory: AlertHistoryEvent[] = [
    {
      action: 'Manual-Published',
      timestamp: nowIso,
      actorName: actor?.name || 'Municipal Coordinator',
      actorRole: actor?.role || 'Municipal Coordinator',
      level: input.level,
      note: input.guidance.trim(),
    },
  ];

  const { data, error } = await client
    .from('alerts')
    .insert({
      alert_code: code,
      title: input.title.trim(),
      description: input.guidance.trim(),
      city: cityObj.id,
      city_name: cityObj.name,
      area: input.area.trim(),
      severity: input.level,
      latitude: cityObj.lat,
      longitude: cityObj.lng,
      affected_routes: input.affectedRoutes,
      source_label: 'Municipal Coordinator Advisory',
      source_type: 'manual',
      source_ref_id: null,
      report_count: 1,
      status: 'Active',
      alert_history: initialHistory,
      expires_at: expiresAt,
    })
    .select(ALERT_SELECT_COLUMNS)
    .single();

  if (error) {
    throw new Error(
      formatSupabaseError(
        error,
        'Unable to publish alert. Only Municipal Coordinators can create alerts.'
      )
    );
  }

  const created = mapAlertRow(data as DbAlertRow);
  await createNotificationsForAlert(created).catch(() => {});
  return created;
}

export async function upsertAlertFromEngine(
  outcome: Exclude<DeduplicationOutcome, 'noop'>,
  alert: HazardAlert
): Promise<HazardAlert> {
  const client = await requireClient();

  if (outcome === 'create' || !alert.dbId) {
    const code = alert.id.startsWith('ALT-')
      ? alert.id
      : `ALT-${Date.now().toString(36).toUpperCase()}`;

    const { data, error } = await client
      .from('alerts')
      .insert({
        alert_code: code,
        title: alert.title,
        description: alert.guidance,
        city: alert.cityId,
        city_name: alert.cityName,
        area: alert.area,
        severity: alert.level,
        latitude: alert.latitude ?? null,
        longitude: alert.longitude ?? null,
        affected_routes: alert.affectedRoutes,
        source_label: alert.sourceLabel,
        source_type: alert.sourceType || 'manual',
        source_ref_id: alert.sourceRefId || null,
        report_count: alert.reportCount || 1,
        status: alert.status || 'Active',
        alert_history: alert.history || [],
        expires_at: alert.expiresAt,
      })
      .select(ALERT_SELECT_COLUMNS)
      .single();

    if (error) {
      // Handle race on partial unique deduplication index gracefully
      if (error.code === '23505' && alert.sourceType && alert.sourceRefId) {
        const { data: existingRow } = await client
          .from('alerts')
          .select(ALERT_SELECT_COLUMNS)
          .eq('source_type', alert.sourceType)
          .eq('source_ref_id', alert.sourceRefId)
          .in('status', ['Active', 'Acknowledged'])
          .maybeSingle();
        if (existingRow) {
          return mapAlertRow(existingRow as DbAlertRow);
        }
      }
      throw new Error(
        formatSupabaseError(error, 'Failed to store automatically generated alert.')
      );
    }

    const saved = mapAlertRow(data as DbAlertRow);
    await createNotificationsForAlert(saved).catch(() => {});
    return saved;
  }

  const { data, error } = await client
    .from('alerts')
    .update({
      title: alert.title,
      description: alert.guidance,
      severity: alert.level,
      status: alert.status || 'Active',
      source_label: alert.sourceLabel,
      report_count: alert.reportCount,
      alert_history: alert.history || [],
      expires_at: alert.expiresAt,
    })
    .eq('id', alert.dbId)
    .select(ALERT_SELECT_COLUMNS)
    .single();

  if (error) {
    throw new Error(
      formatSupabaseError(error, 'Failed to update existing active alert.')
    );
  }

  const updated = mapAlertRow(data as DbAlertRow);
  if (outcome === 'escalate') {
    await createNotificationsForAlert(updated).catch(() => {});
  }
  return updated;
}

export async function acknowledgeAlertInDb(
  alert: HazardAlert,
  actor: UserProfile,
  note?: string
): Promise<HazardAlert> {
  const client = await requireClient();
  if (!alert.dbId) {
    throw new Error('Demonstration alerts cannot be acknowledged in PostgreSQL.');
  }
  const nowIso = new Date().toISOString();
  const nextHistory: AlertHistoryEvent[] = [
    ...(alert.history || []),
    {
      action: 'Acknowledged',
      timestamp: nowIso,
      actorName: actor.name,
      actorRole: actor.role,
      level: alert.level,
      note: note?.trim() || 'Alert acknowledged by Municipal Coordinator.',
    },
  ];

  const { data, error } = await client
    .from('alerts')
    .update({
      status: 'Acknowledged',
      acknowledged_by: actor.name,
      acknowledged_at: nowIso,
      alert_history: nextHistory,
    })
    .eq('id', alert.dbId)
    .select(ALERT_SELECT_COLUMNS)
    .single();

  if (error) {
    throw new Error(
      formatSupabaseError(
        error,
        'Unable to acknowledge alert. Coordinator permission required.'
      )
    );
  }

  return mapAlertRow(data as DbAlertRow);
}

export async function resolveAlertInDb(
  alert: HazardAlert,
  actor: UserProfile,
  note?: string
): Promise<HazardAlert> {
  const client = await requireClient();
  if (!alert.dbId) {
    throw new Error('Demonstration alerts cannot be resolved in PostgreSQL.');
  }
  const nowIso = new Date().toISOString();
  const nextHistory: AlertHistoryEvent[] = [
    ...(alert.history || []),
    {
      action: 'Resolved',
      timestamp: nowIso,
      actorName: actor.name,
      actorRole: actor.role,
      level: alert.level,
      note: note?.trim() || 'Hazard resolved and cleared by Municipal Coordinator.',
    },
  ];

  const { data, error } = await client
    .from('alerts')
    .update({
      status: 'Resolved',
      resolved_by: actor.name,
      resolved_at: nowIso,
      alert_history: nextHistory,
    })
    .eq('id', alert.dbId)
    .select(ALERT_SELECT_COLUMNS)
    .single();

  if (error) {
    throw new Error(
      formatSupabaseError(
        error,
        'Unable to resolve alert. Coordinator permission required.'
      )
    );
  }

  return mapAlertRow(data as DbAlertRow);
}

export async function reopenAlertInDb(
  alert: HazardAlert,
  actor: UserProfile
): Promise<HazardAlert> {
  const client = await requireClient();
  if (!alert.dbId) {
    throw new Error('Demonstration alerts cannot be reopened in PostgreSQL.');
  }
  const nowIso = new Date().toISOString();
  const nextHistory: AlertHistoryEvent[] = [
    ...(alert.history || []),
    {
      action: 'Reopened',
      timestamp: nowIso,
      actorName: actor.name,
      actorRole: actor.role,
      level: alert.level,
      note: 'Alert reopened by Municipal Coordinator.',
    },
  ];

  const { data, error } = await client
    .from('alerts')
    .update({
      status: 'Active',
      resolved_by: null,
      resolved_at: null,
      alert_history: nextHistory,
    })
    .eq('id', alert.dbId)
    .select(ALERT_SELECT_COLUMNS)
    .single();

  if (error) {
    throw new Error(
      formatSupabaseError(
        error,
        'Unable to reopen alert. Coordinator permission required.'
      )
    );
  }

  return mapAlertRow(data as DbAlertRow);
}

export async function updateAlertStatus(
  alert: HazardAlert,
  status: AlertStatus,
  actor?: UserProfile
): Promise<HazardAlert> {
  if (status === 'Acknowledged' && actor) {
    return acknowledgeAlertInDb(alert, actor);
  }
  if (status === 'Resolved' && actor) {
    return resolveAlertInDb(alert, actor);
  }
  if (status === 'Active' && actor) {
    return reopenAlertInDb(alert, actor);
  }

  const client = await requireClient();
  if (!alert.dbId) {
    throw new Error('Demonstration alerts cannot be modified in PostgreSQL.');
  }

  const { data, error } = await client
    .from('alerts')
    .update({ status })
    .eq('id', alert.dbId)
    .select(ALERT_SELECT_COLUMNS)
    .single();

  if (error) {
    throw new Error(
      formatSupabaseError(
        error,
        'Unable to update alert status. Coordinator permission required.'
      )
    );
  }

  return mapAlertRow(data as DbAlertRow);
}

export async function deleteAlert(alert: HazardAlert): Promise<void> {
  const client = await requireClient();
  if (!alert.dbId) {
    throw new Error('Demonstration alerts cannot be deleted from PostgreSQL.');
  }

  const { error } = await client.from('alerts').delete().eq('id', alert.dbId);
  if (error) {
    throw new Error(
      formatSupabaseError(
        error,
        'Unable to delete alert. Coordinator permission required.'
      )
    );
  }
}

export function subscribeToAlerts(onChange: () => void): () => void {
  if (!isSupabaseConfigured || !supabase) return () => {};

  const channel = supabase
    .channel('floodlens-alerts-sync')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'alerts' },
      () => {
        onChange();
      }
    )
    .subscribe();

  return () => {
    void supabase?.removeChannel(channel);
  };
}

export async function fetchSensorsWithReadings(): Promise<Esp32SensorNode[]> {
  const client = await requireClient();

  const { data: sensorsData, error: sensorsError } = await client
    .from('sensors')
    .select(
      'id, sensor_name, hardware_model, sensor_type, city, city_name, location, latitude, longitude, advisory_threshold_cm, warning_threshold_cm, critical_threshold_cm, device_status, created_at'
    )
    .order('sensor_name', { ascending: true });

  if (sensorsError) {
    throw new Error(formatSupabaseError(sensorsError, 'Failed to fetch ESP32 sensors.'));
  }

  const sensors = (sensorsData || []) as DbSensorRow[];
  if (sensors.length === 0) return [];

  const { data: readingsData, error: readingsError } = await client
    .from('sensor_readings')
    .select('id, sensor_id, water_level, rainfall, flow_rate, battery_voltage, rssi_dbm, recorded_at')
    .order('recorded_at', { ascending: false })
    .limit(150);

  if (readingsError) {
    throw new Error(formatSupabaseError(readingsError, 'Failed to fetch sensor readings.'));
  }

  const readings = (readingsData || []) as DbSensorReadingRow[];

  return sensors.map((sensor) => {
    const nodeReadings = readings.filter((r) => r.sensor_id === sensor.id);
    const latest = nodeReadings[0];
    const chronologicalReadings = nodeReadings.slice(0, 12).reverse();
    const historyCm =
      chronologicalReadings.length > 0
        ? chronologicalReadings.slice(-7).map((r) => r.water_level)
        : [0];
    const readingHistory: SensorReadingPoint[] = chronologicalReadings.map((r) => ({
      timestamp: r.recorded_at,
      waterLevelCm: r.water_level,
      rainfallMmHr: r.rainfall,
      flowRateLMin: r.flow_rate,
    }));

    const status: Esp32SensorNode['status'] =
      sensor.device_status === 'Offline' ? 'Standby' : sensor.device_status;

    return {
      id: sensor.sensor_name,
      dbId: sensor.id,
      hardwareModel: sensor.hardware_model,
      sensorType: sensor.sensor_type,
      cityId: normalizeCityId(sensor.city),
      cityName: sensor.city_name,
      siteName: sensor.location,
      lat: sensor.latitude,
      lng: sensor.longitude,
      waterLevelCm: latest?.water_level ?? 0,
      advisoryThresholdCm: sensor.advisory_threshold_cm ?? 12,
      warningThresholdCm: sensor.warning_threshold_cm,
      criticalThresholdCm: sensor.critical_threshold_cm,
      rainfallMmHr: latest?.rainfall ?? 0,
      flowRateLMin: latest?.flow_rate ?? 0,
      batteryVoltage: latest?.battery_voltage ?? 4.0,
      rssiDbm: latest?.rssi_dbm ?? -70,
      status,
      lastPacketAt: latest?.recorded_at || sensor.created_at,
      historyCm,
      readingHistory,
      isSimulated: false,
    };
  });
}

export async function createSensorNode(input: {
  sensorName: string;
  cityId: Exclude<CityId, 'all'>;
  location: string;
  latitude: number;
  longitude: number;
  advisoryThresholdCm: number;
  warningThresholdCm: number;
  criticalThresholdCm: number;
}): Promise<Esp32SensorNode> {
  const client = await requireClient();
  const validation = validateSensorThresholds(
    input.advisoryThresholdCm,
    input.warningThresholdCm,
    input.criticalThresholdCm
  );
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid threshold configuration.');
  }

  const cityObj = PAKISTAN_CITIES.find((c) => c.id === input.cityId) || PAKISTAN_CITIES[0];
  const { data, error } = await client
    .from('sensors')
    .insert({
      sensor_name: input.sensorName.trim().toUpperCase(),
      city: cityObj.id,
      city_name: cityObj.name,
      location: input.location.trim(),
      latitude: input.latitude,
      longitude: input.longitude,
      advisory_threshold_cm: input.advisoryThresholdCm,
      warning_threshold_cm: input.warningThresholdCm,
      critical_threshold_cm: input.criticalThresholdCm,
      device_status: 'Nominal',
    })
    .select(
      'id, sensor_name, hardware_model, sensor_type, city, city_name, location, latitude, longitude, advisory_threshold_cm, warning_threshold_cm, critical_threshold_cm, device_status, created_at'
    )
    .single();

  if (error) {
    throw new Error(formatSupabaseError(error, 'Failed to register ESP32 sensor in database.'));
  }

  const row = data as DbSensorRow;
  return {
    id: row.sensor_name,
    dbId: row.id,
    hardwareModel: row.hardware_model,
    sensorType: row.sensor_type,
    cityId: normalizeCityId(row.city),
    cityName: row.city_name,
    siteName: row.location,
    lat: row.latitude,
    lng: row.longitude,
    waterLevelCm: 0,
    advisoryThresholdCm: row.advisory_threshold_cm ?? input.advisoryThresholdCm,
    warningThresholdCm: row.warning_threshold_cm,
    criticalThresholdCm: row.critical_threshold_cm,
    rainfallMmHr: 0,
    flowRateLMin: 0,
    batteryVoltage: 4.1,
    rssiDbm: -65,
    status: 'Nominal',
    lastPacketAt: row.created_at,
    historyCm: [0],
    isSimulated: false,
  };
}

export async function updateSensorThresholds(
  sensor: Esp32SensorNode,
  thresholds: {
    advisoryThresholdCm: number;
    warningThresholdCm: number;
    criticalThresholdCm: number;
  }
): Promise<Esp32SensorNode> {
  const validation = validateSensorThresholds(
    thresholds.advisoryThresholdCm,
    thresholds.warningThresholdCm,
    thresholds.criticalThresholdCm
  );
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid threshold ordering.');
  }

  const client = await requireClient();
  if (!sensor.dbId) {
    throw new Error('Sensor is not persisted in PostgreSQL.');
  }

  const updatedSensorPreview: Esp32SensorNode = {
    ...sensor,
    ...thresholds,
  };
  const evalResult = evaluateSensorReading(updatedSensorPreview, sensor.waterLevelCm);

  const { error } = await client
    .from('sensors')
    .update({
      advisory_threshold_cm: thresholds.advisoryThresholdCm,
      warning_threshold_cm: thresholds.warningThresholdCm,
      critical_threshold_cm: thresholds.criticalThresholdCm,
      device_status: evalResult.sensorStatus,
    })
    .eq('id', sensor.dbId);

  if (error) {
    throw new Error(
      formatSupabaseError(error, 'Unable to update sensor thresholds. Coordinator permission required.')
    );
  }

  return {
    ...updatedSensorPreview,
    status: evalResult.sensorStatus,
  };
}

export async function submitSensorReadingAndSyncAlert(
  sensor: Esp32SensorNode,
  reading: {
    waterLevelCm: number;
    rainfallMmHr: number;
    flowRateLMin: number;
    batteryVoltage?: number;
    rssiDbm?: number;
  },
  actor: UserProfile,
  existingAlerts: HazardAlert[]
): Promise<{
  sensor: Esp32SensorNode;
  alertResult: { outcome: DeduplicationOutcome; alert: HazardAlert } | null;
}> {
  const client = await requireClient();
  if (!sensor.dbId) {
    throw new Error('Cannot record live telemetry for a non-persisted sensor.');
  }

  const nowIso = new Date().toISOString();
  const { error: readingError } = await client.from('sensor_readings').insert({
    sensor_id: sensor.dbId,
    water_level: reading.waterLevelCm,
    rainfall: reading.rainfallMmHr,
    flow_rate: reading.flowRateLMin,
    battery_voltage: reading.batteryVoltage ?? sensor.batteryVoltage,
    rssi_dbm: reading.rssiDbm ?? sensor.rssiDbm,
    recorded_at: nowIso,
  });

  if (readingError) {
    throw new Error(formatSupabaseError(readingError, 'Failed to persist sensor reading.'));
  }

  const evaluation = evaluateSensorReading(sensor, reading.waterLevelCm);

  const { error: statusError } = await client
    .from('sensors')
    .update({ device_status: evaluation.sensorStatus })
    .eq('id', sensor.dbId);

  if (statusError) {
    throw new Error(formatSupabaseError(statusError, 'Failed to update sensor status.'));
  }

  const nextPoint: SensorReadingPoint = {
    timestamp: nowIso,
    waterLevelCm: reading.waterLevelCm,
    rainfallMmHr: reading.rainfallMmHr,
    flowRateLMin: reading.flowRateLMin,
  };

  const updatedSensor: Esp32SensorNode = {
    ...sensor,
    waterLevelCm: reading.waterLevelCm,
    rainfallMmHr: reading.rainfallMmHr,
    flowRateLMin: reading.flowRateLMin,
    batteryVoltage: reading.batteryVoltage ?? sensor.batteryVoltage,
    rssiDbm: reading.rssiDbm ?? sensor.rssiDbm,
    status: evaluation.sensorStatus,
    lastPacketAt: nowIso,
    historyCm: [...sensor.historyCm.slice(-6), reading.waterLevelCm],
    readingHistory: [...(sensor.readingHistory || []).slice(-11), nextPoint],
  };

  const candidate = buildCandidateAlertFromSensor(updatedSensor, reading, evaluation);
  if (!candidate) {
    return { sensor: updatedSensor, alertResult: null };
  }

  const dedup = computeAlertDeduplication(existingAlerts, candidate, actor);
  if (dedup.outcome === 'noop') {
    return { sensor: updatedSensor, alertResult: dedup };
  }

  const persistedAlert = await upsertAlertFromEngine(dedup.outcome, dedup.alert);
  return {
    sensor: updatedSensor,
    alertResult: {
      outcome: dedup.outcome,
      alert: persistedAlert,
    },
  };
}

function mapNotificationRow(row: DbNotificationRow): InAppNotification {
  return {
    id: row.id,
    dbId: row.id,
    alertId: row.alert_id || undefined,
    title: row.title,
    message: row.message,
    level: row.level,
    cityId: normalizeCityId(row.city),
    isRead: row.is_read,
    createdAt: row.created_at,
    isDemoData: false,
  };
}

export async function fetchNotifications(): Promise<InAppNotification[]> {
  const client = await requireClient();
  const { data, error } = await client
    .from('notifications')
    .select('id, user_id, alert_id, title, message, level, city, is_read, created_at')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    throw new Error(formatSupabaseError(error, 'Failed to fetch notifications.'));
  }

  return ((data || []) as DbNotificationRow[]).map(mapNotificationRow);
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const client = await requireClient();
  const { error } = await client
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId);

  if (error) {
    throw new Error(formatSupabaseError(error, 'Failed to mark notification as read.'));
  }
}

export async function markAllNotificationsRead(): Promise<void> {
  const client = await requireClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return;

  const { error } = await client
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', user.id)
    .eq('is_read', false);

  if (error) {
    throw new Error(formatSupabaseError(error, 'Failed to mark notifications as read.'));
  }
}

export async function createNotificationsForAlert(alert: HazardAlert): Promise<void> {
  const initState = await initializeSupabase();
  if (!initState.configured || !supabase || alert.isDemoData || !alert.dbId) return;

  const { data: profiles, error: profilesError } = await supabase
    .from('profiles')
    .select('id, city, role');

  if (profilesError || !profiles) return;

  const targetUserIds = Array.from(
    new Set(
      profiles
        .filter(
          (p) =>
            p.role === 'Municipal Coordinator' ||
            normalizeCityId(p.city) === alert.cityId
        )
        .map((p) => p.id as string)
    )
  );

  if (targetUserIds.length === 0) return;

  const rows = targetUserIds.map((userId) => ({
    user_id: userId,
    alert_id: alert.dbId,
    title: `${alert.level}: ${alert.title}`,
    message: `${alert.cityName} (${alert.area}) — ${alert.guidance}`,
    level: alert.level,
    city: alert.cityId,
    is_read: false,
  }));

  await supabase.from('notifications').insert(rows);
}

export function subscribeToNotifications(onChange: () => void): () => void {
  if (!isSupabaseConfigured || !supabase) return () => {};

  const channel = supabase
    .channel('floodlens-notifications-sync')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'notifications' },
      () => {
        onChange();
      }
    )
    .subscribe();

  return () => {
    void supabase?.removeChannel(channel);
  };
}

export interface EmailDispatchResponse {
  sent: boolean;
  emailConfigured: boolean;
  recipientCount: number;
  message: string;
}

export async function triggerOptionalEmailNotification(
  alert: HazardAlert
): Promise<EmailDispatchResponse> {
  if (alert.isDemoData) {
    return {
      sent: false,
      emailConfigured: false,
      recipientCount: 0,
      message: 'Email dispatch is disabled for simulated or demonstration alerts.',
    };
  }

  const token = await getAccessToken();
  if (!token) {
    return {
      sent: false,
      emailConfigured: false,
      recipientCount: 0,
      message: 'Authentication token unavailable for email notification dispatch.',
    };
  }

  const response = await fetch('/api/alerts/notify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      alertId: alert.id,
      title: alert.title,
      cityId: alert.cityId,
      cityName: alert.cityName,
      area: alert.area,
      level: alert.level,
      guidance: alert.guidance,
      sourceLabel: alert.sourceLabel,
    }),
  });

  const payload = (await response.json()) as Partial<EmailDispatchResponse> & {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(payload.error || 'Failed to invoke email notification endpoint.');
  }

  return {
    sent: Boolean(payload.sent),
    emailConfigured: Boolean(payload.emailConfigured),
    recipientCount: Number(payload.recipientCount || 0),
    message:
      payload.message ||
      'Optional email dispatch checked on server.',
  };
}
