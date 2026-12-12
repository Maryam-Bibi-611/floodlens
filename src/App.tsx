import { useCallback, useEffect, useState } from 'react';
import { Loader2, ShieldAlert } from 'lucide-react';
import { WelcomeLoginPage } from './components/auth/WelcomeLoginPage';
import { AppShell } from './components/layout/AppShell';
import { DashboardOverview } from './components/dashboard/DashboardOverview';
import { InteractiveFloodMap } from './components/map/InteractiveFloodMap';
import { ReportWaterloggingForm } from './components/report/ReportWaterloggingForm';
import { ReportsDirectory } from './components/reports/ReportsDirectory';
import { AiWaterloggingAnalyzer } from './components/ai/AiWaterloggingAnalyzer';
import { AiAssistant } from './components/ai/AiAssistant';
import { computeCityRiskSummary } from './services/riskAssessment';
import { AlertsCenter } from './components/alerts/AlertsCenter';
import { Esp32SensorDashboard } from './components/sensors/Esp32SensorDashboard';
import { ProfileView } from './components/profile/ProfileView';
import { FloodRiskDetailView } from './components/risk/FloodRiskDetailView';
import {
  DEFAULT_REPORT_ALERT_THRESHOLDS,
  INITIAL_DEMO_ALERTS,
  INITIAL_DEMO_REPORTS,
  INITIAL_ESP32_SENSORS,
  PAKISTAN_CITIES,
} from './data/demoData';
import {
  initializeSupabase,
  isSupabaseConfigured,
  supabaseInitError,
} from './lib/supabaseClient';
import {
  buildCandidateAlertFromReport,
  buildCandidateAlertFromSensor,
  computeAlertDeduplication,
  evaluateSensorReading,
  evaluateVerifiedReport,
} from './services/alertEngine';
import {
  acknowledgeAlertInDb,
  createAlert,
  createReport,
  createSensorNode,
  deleteAlert,
  deleteReport,
  fetchAlerts,
  fetchNotifications,
  fetchReports,
  fetchSensorsWithReadings,
  getCurrentUserProfile,
  markAllNotificationsRead,
  markNotificationRead,
  reopenAlertInDb,
  resolveAlertInDb,
  signOutSession,
  submitSensorReadingAndSyncAlert,
  subscribeToAlerts,
  subscribeToAuthChanges,
  subscribeToNotifications,
  subscribeToReports,
  triggerOptionalEmailNotification,
  updateAlertStatus,
  updateReport,
  updateSensorThresholds,
  upsertAlertFromEngine,
} from './services/supabaseService';
import {
  AiAnalysisResult,
  AlertHistoryEvent,
  AlertLevel,
  AlertStatus,
  AppView,
  CityId,
  Esp32SensorNode,
  FloodReport,
  HazardAlert,
  InAppNotification,
  MunicipalResponseInfo,
  ReportAlertThresholdConfig,
  ReportStatus,
  RiskDetailTarget,
  UserProfile,
} from './types/floodlens';

const STORAGE_ACK_KEY = 'floodlens_demo_ack_alerts_v1';
const STORAGE_REPORT_THRESHOLDS_KEY = 'floodlens_report_alert_thresholds_v1';

function buildInitialDemoNotifications(alerts: HazardAlert[]): InAppNotification[] {
  return alerts
    .filter((a) => a.status !== 'Resolved')
    .slice(0, 4)
    .map((a) => ({
      id: `notif-demo-${a.id}`,
      alertId: a.id,
      title: `${a.level}: ${a.title}`,
      message: `${a.cityName} (${a.area}) — ${a.guidance}`,
      level: a.level,
      cityId: a.cityId,
      isRead: a.status === 'Acknowledged',
      createdAt: a.issuedAt,
      isDemoData: true,
    }));
}

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [supabaseReady, setSupabaseReady] = useState<boolean>(isSupabaseConfigured);
  const [supabaseError, setSupabaseError] = useState<string | null>(supabaseInitError);
  const [retryingSupabase, setRetryingSupabase] = useState<boolean>(false);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [passwordRecoveryPending, setPasswordRecoveryPending] = useState(false);
  const [activeView, setActiveView] = useState<AppView>('dashboard');

  const [reports, setReports] = useState<FloodReport[]>(INITIAL_DEMO_REPORTS);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reportsError, setReportsError] = useState<string | null>(null);

  const [alerts, setAlerts] = useState<HazardAlert[]>(INITIAL_DEMO_ALERTS);
  const [sensors, setSensors] = useState<Esp32SensorNode[]>(INITIAL_ESP32_SENSORS);
  const [notifications, setNotifications] = useState<InAppNotification[]>(() =>
    buildInitialDemoNotifications(INITIAL_DEMO_ALERTS)
  );
  const [emailDispatchStatus, setEmailDispatchStatus] = useState<string | null>(null);
  const [emailNotificationsEnabled, setEmailNotificationsEnabled] = useState(false);

  const [reportThresholds, setReportThresholds] = useState<ReportAlertThresholdConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_REPORT_THRESHOLDS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<ReportAlertThresholdConfig>;
        if (
          typeof parsed.advisoryMinDepthCm === 'number' &&
          typeof parsed.warningMinDepthCm === 'number' &&
          typeof parsed.emergencyMinDepthCm === 'number'
        ) {
          return {
            advisoryMinDepthCm: parsed.advisoryMinDepthCm,
            warningMinDepthCm: parsed.warningMinDepthCm,
            emergencyMinDepthCm: parsed.emergencyMinDepthCm,
          };
        }
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_REPORT_ALERT_THRESHOLDS;
  });

  const [acknowledgedAlertIds, setAcknowledgedAlertIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_ACK_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [mapFocusReportId, setMapFocusReportId] = useState<string | null>(null);
  const [mapFocusAlertId, setMapFocusAlertId] = useState<string | null>(null);
  const [focusedAlertId, setFocusedAlertId] = useState<string | null>(null);
  const [managedReportId, setManagedReportId] = useState<string | null>(null);
  const [selectedLocation, setSelectedLocation] = useState<Exclude<CityId, 'all'>>('lahore');
  const [riskDetailTarget, setRiskDetailTarget] = useState<RiskDetailTarget>({
    kind: 'city',
    cityId: 'lahore',
  });
  const [previousView, setPreviousView] = useState<AppView>('dashboard');
  const [prefilledReportAnalysis, setPrefilledReportAnalysis] = useState<{
    imageUrl: string;
    analysis: AiAnalysisResult;
  } | null>(null);

  const isLiveDatabase = Boolean(
    supabaseReady && user && !user.isDemoSession
  );

  // Initialize Supabase (Vite env or /api/public-config) and restore authenticated session
  useEffect(() => {
    let cancelled = false;
    let unsubscribe = () => {};

    const bootstrapAuth = async () => {
      try {
        const initState = await initializeSupabase();
        if (cancelled) return;

        setSupabaseReady(initState.configured);
        setSupabaseError(initState.error);

        if (!initState.configured) {
          return;
        }

        const profile = await getCurrentUserProfile().catch(() => null);
        if (!cancelled && profile) {
          setUser(profile);
          setSelectedLocation(profile.city);
          setRiskDetailTarget({ kind: 'city', cityId: profile.city });
        }

        unsubscribe = subscribeToAuthChanges((event, hasSession) => {
          if (event === 'PASSWORD_RECOVERY') {
            setPasswordRecoveryPending(true);
            setUser(null);
            return;
          }

          if (!hasSession) {
            setUser((prev) => (prev?.isDemoSession ? prev : null));
          } else {
            void getCurrentUserProfile()
              .then((nextProfile) => {
                if (!cancelled && nextProfile) {
                  setUser(nextProfile);
                }
              })
              .catch(() => {
                // Handled explicitly on UI actions
              });
          }
        });
      } finally {
        if (!cancelled) setAuthChecking(false);
      }
    };

    void bootstrapAuth();

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const handleRetrySupabase = async () => {
    setRetryingSupabase(true);
    try {
      const initState = await initializeSupabase({ forceRetry: true });
      setSupabaseReady(initState.configured);
      setSupabaseError(initState.error);
      if (initState.configured) {
        const profile = await getCurrentUserProfile().catch(() => null);
        if (profile) {
          setUser(profile);
          setSelectedLocation(profile.city);
          setRiskDetailTarget({ kind: 'city', cityId: profile.city });
        }
      }
    } finally {
      setRetryingSupabase(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetch('/api/health')
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((data: { emailProviderConfigured?: boolean } | null) => {
        if (!cancelled && data) {
          setEmailNotificationsEnabled(Boolean(data.emailProviderConfigured));
        }
      })
      .catch(() => {
        // Optional email notifications remain disabled if health check is unavailable
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshSupabaseData = useCallback(async () => {
    if (!isLiveDatabase || !user) return;
    setReportsLoading(true);
    setReportsError(null);
    try {
      const isCoordinator = user.role === 'Municipal Coordinator';
      const [dbReports, dbAlerts, dbSensors, dbNotifications] = await Promise.all([
        fetchReports(),
        fetchAlerts().catch(() => []),
        isCoordinator
          ? fetchSensorsWithReadings().catch(() => [])
          : Promise.resolve([]),
        fetchNotifications().catch(() => []),
      ]);
      // Strict honesty rule: Live mode shows ONLY real database rows (never demo fallbacks)
      setReports(dbReports);
      setAlerts(dbAlerts);
      setSensors(dbSensors);
      setNotifications(dbNotifications);
    } catch (err: unknown) {
      setReportsError(
        err instanceof Error
          ? err.message
          : 'Failed to synchronize reports from Supabase PostgreSQL.'
      );
    } finally {
      setReportsLoading(false);
    }
  }, [isLiveDatabase, user]);

  // Synchronize with Supabase PostgreSQL + Realtime when authenticated
  useEffect(() => {
    if (!user) return;

    if (user.isDemoSession || !supabaseReady) {
      setReports(INITIAL_DEMO_REPORTS);
      setAlerts(INITIAL_DEMO_ALERTS);
      setSensors(INITIAL_ESP32_SENSORS);
      setNotifications(buildInitialDemoNotifications(INITIAL_DEMO_ALERTS));
      setReportsError(null);
      setReportsLoading(false);
      return;
    }

    void refreshSupabaseData();
    const unsubReports = subscribeToReports(() => {
      void refreshSupabaseData();
    });
    const unsubAlerts = subscribeToAlerts(() => {
      void refreshSupabaseData();
    });
    const unsubNotifications = subscribeToNotifications(() => {
      void fetchNotifications()
        .then(setNotifications)
        .catch(() => {});
    });

    return () => {
      unsubReports();
      unsubAlerts();
      unsubNotifications();
    };
  }, [user, refreshSupabaseData]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ACK_KEY, JSON.stringify(acknowledgedAlertIds));
    } catch {
      // Ignore storage quota issues
    }
  }, [acknowledgedAlertIds]);

  const handleUpdateReportThresholds = (next: ReportAlertThresholdConfig) => {
    setReportThresholds(next);
    try {
      localStorage.setItem(STORAGE_REPORT_THRESHOLDS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  useEffect(() => {
    if (user && user.role !== 'Municipal Coordinator' && activeView === 'sensors') {
      setActiveView('dashboard');
    }
  }, [user, activeView]);

  const handleNavigate = (view: AppView) => {
    if (view === 'sensors' && user?.role !== 'Municipal Coordinator') {
      setActiveView('dashboard');
      return;
    }
    setActiveView(view);
  };

  const handleLogin = (profile: UserProfile) => {
    setPasswordRecoveryPending(false);
    setUser(profile);
    setSelectedLocation(profile.city);
    setRiskDetailTarget({ kind: 'city', cityId: profile.city });
    setActiveView('dashboard');
  };

  const handlePasswordRecoveryComplete = async () => {
    setPasswordRecoveryPending(false);
    try {
      const profile = await getCurrentUserProfile();
      if (profile) {
        setUser(profile);
        setActiveView('dashboard');
      }
    } catch {
      // User can sign in directly if session is unavailable
    }
  };

  const handleLogout = async () => {
    try {
      await signOutSession();
    } catch {
      // Proceed with local sign-out state reset
    }
    setUser(null);
    setReports(INITIAL_DEMO_REPORTS);
    setAlerts(INITIAL_DEMO_ALERTS);
    setSensors(INITIAL_ESP32_SENSORS);
    setNotifications(buildInitialDemoNotifications(INITIAL_DEMO_ALERTS));
    setEmailDispatchStatus(null);
    setReportsError(null);
    setActiveView('dashboard');
  };

  const handleAddReport = async (
    newReport: FloodReport,
    aiAnalysis?: AiAnalysisResult | null
  ) => {
    if (isLiveDatabase) {
      const saved = await createReport(newReport, aiAnalysis);
      setReports((prev) => [
        saved,
        ...prev.filter((r) => r.id !== saved.id),
      ]);
      setMapFocusReportId(saved.id);
      return;
    }

    setReports((prev) => [newReport, ...prev]);
    setMapFocusReportId(newReport.id);
  };

  const maybeDispatchLiveEmail = useCallback(
    async (alert: HazardAlert) => {
      if (alert.isDemoData || !emailNotificationsEnabled) return;
      try {
        const res = await triggerOptionalEmailNotification(alert);
        if (res.sent) {
          setEmailDispatchStatus(res.message);
        }
      } catch {
        // Keep alert flow non-blocking if email dispatch endpoint reports an error
      }
    },
    [emailNotificationsEnabled]
  );

  const syncDemoNotification = useCallback((alert: HazardAlert) => {
    setNotifications((prev) => [
      {
        id: `notif-demo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        alertId: alert.id,
        title: `${alert.level}: ${alert.title}`,
        message: `${alert.cityName} (${alert.area}) — ${alert.guidance}`,
        level: alert.level,
        cityId: alert.cityId,
        isRead: false,
        createdAt: new Date().toISOString(),
        isDemoData: true,
      },
      ...prev,
    ]);
  }, []);

  const handleUpdateReport = async (
    reportId: string,
    updates: {
      status?: ReportStatus;
      municipalResponse?: MunicipalResponseInfo;
      timelineNote?: string;
    }
  ) => {
    if (!user || user.role !== 'Municipal Coordinator') {
      throw new Error('Only Municipal Coordinators can update report status.');
    }

    if (isLiveDatabase) {
      const target = reports.find((r) => r.id === reportId);
      if (!target) {
        throw new Error('Report could not be found.');
      }
      const updated = await updateReport(target, updates, user);
      setReports((prev) =>
        prev.map((item) => (item.id === reportId ? updated : item))
      );

      // Evaluate verified/dispatched report against configurable report thresholds
      const evalResult = evaluateVerifiedReport(updated, reportThresholds);
      if (evalResult.level) {
        const candidate = buildCandidateAlertFromReport(updated, evalResult);
        if (candidate) {
          const dedup = computeAlertDeduplication(alerts, candidate, user);
          if (dedup.outcome !== 'noop') {
            const savedAlert = await upsertAlertFromEngine(dedup.outcome, dedup.alert);
            setAlerts((prev) => {
              const withoutOld = prev.filter((a) => a.id !== savedAlert.id);
              return [savedAlert, ...withoutOld];
            });
            void fetchNotifications().then(setNotifications).catch(() => {});
            if (dedup.outcome === 'create' || dedup.outcome === 'escalate') {
              void maybeDispatchLiveEmail(savedAlert);
            }
          }
        }
      }
      return;
    }

    if (user.role !== 'Municipal Coordinator') {
      throw new Error('Only Municipal Coordinators can update report status.');
    }

    const nowIso = new Date().toISOString();
    let updatedReportForAlert: FloodReport | null = null;

    setReports((prev) =>
      prev.map((report) => {
        if (report.id !== reportId) return report;

        const nextStatus = updates.status ?? report.status;
        const statusChanged = nextStatus !== report.status;
        const nextHistory = statusChanged
          ? [
              ...report.statusHistory,
              {
                status: nextStatus,
                timestamp: nowIso,
                actorName: user.name,
                actorRole: user.role,
                note: updates.timelineNote,
              },
            ]
          : report.statusHistory;

        const updatedObj: FloodReport = {
          ...report,
          status: nextStatus,
          timestamp: nowIso,
          statusHistory: nextHistory,
          municipalResponse: {
            ...report.municipalResponse,
            ...updates.municipalResponse,
          },
        };
        updatedReportForAlert = updatedObj;
        return updatedObj;
      })
    );

    if (updatedReportForAlert) {
      const evalResult = evaluateVerifiedReport(updatedReportForAlert, reportThresholds);
      if (evalResult.level) {
        const candidate = buildCandidateAlertFromReport(updatedReportForAlert, evalResult);
        if (candidate) {
          const dedup = computeAlertDeduplication(alerts, candidate, user);
          if (dedup.outcome === 'create') {
            setAlerts((prev) => [dedup.alert, ...prev]);
            syncDemoNotification(dedup.alert);
          } else if (dedup.outcome === 'escalate' || dedup.outcome === 'corroborate') {
            setAlerts((prev) =>
              prev.map((a) => (a.id === dedup.alert.id ? dedup.alert : a))
            );
            if (dedup.outcome === 'escalate') {
              syncDemoNotification(dedup.alert);
            }
          }
        }
      }
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    if (!user) return;
    const target = reports.find((r) => r.id === reportId);
    if (!target) return;

    if (isLiveDatabase) {
      await deleteReport(target);
    }
    setReports((prev) => prev.filter((r) => r.id !== reportId));
  };

  const handleCreateAlert = async (input: {
    title: string;
    cityId: Exclude<CityId, 'all'>;
    area: string;
    level: AlertLevel;
    guidance: string;
    affectedRoutes: string[];
  }) => {
    if (!user || user.role !== 'Municipal Coordinator') {
      throw new Error('Only Municipal Coordinators can publish hazard alerts.');
    }

    if (isLiveDatabase) {
      const created = await createAlert(input, user);
      setAlerts((prev) => [
        created,
        ...prev.filter((a) => a.id !== created.id),
      ]);
      void fetchNotifications().then(setNotifications).catch(() => {});
      void maybeDispatchLiveEmail(created);
      return;
    }

    const cityObj =
      PAKISTAN_CITIES.find((c) => c.id === input.cityId) || PAKISTAN_CITIES[0];
    const nowIso = new Date().toISOString();
    const demoAlert: HazardAlert = {
      id: `ALT-DEMO-${Math.floor(100 + Math.random() * 899)}`,
      title: input.title,
      cityId: cityObj.id,
      cityName: cityObj.name,
      area: input.area,
      level: input.level,
      status: 'Active',
      latitude: cityObj.lat,
      longitude: cityObj.lng,
      issuedAt: nowIso,
      expiresAt: new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString(),
      affectedRoutes: input.affectedRoutes,
      guidance: input.guidance,
      sourceLabel: 'Demonstration Coordinator Advisory',
      sourceType: 'manual',
      reportCount: 1,
      history: [
        {
          action: 'Manual-Published',
          timestamp: nowIso,
          actorName: user.name,
          actorRole: user.role,
          level: input.level,
          note: input.guidance,
        },
      ],
      isDemoData: true,
    };
    setAlerts((prev) => [demoAlert, ...prev]);
    syncDemoNotification(demoAlert);
  };

  const applyDemoAlertTransition = (
    alert: HazardAlert,
    nextStatus: AlertStatus,
    action: AlertHistoryEvent['action'],
    note: string
  ) => {
    if (!user) return;
    const nowIso = new Date().toISOString();
    const historyEvent: AlertHistoryEvent = {
      action,
      timestamp: nowIso,
      actorName: user.name,
      actorRole: user.role,
      level: alert.level,
      note,
    };

    setAlerts((prev) =>
      prev.map((item) => {
        if (item.id !== alert.id) return item;
        return {
          ...item,
          status: nextStatus,
          acknowledgedBy:
            nextStatus === 'Acknowledged' ? user.name : item.acknowledgedBy,
          acknowledgedAt:
            nextStatus === 'Acknowledged' ? nowIso : item.acknowledgedAt,
          resolvedBy:
            nextStatus === 'Resolved'
              ? user.name
              : nextStatus === 'Active'
              ? undefined
              : item.resolvedBy,
          resolvedAt:
            nextStatus === 'Resolved'
              ? nowIso
              : nextStatus === 'Active'
              ? undefined
              : item.resolvedAt,
          history: [...(item.history || []), historyEvent],
        };
      })
    );
  };

  const handleCoordinatorAcknowledgeAlert = async (alert: HazardAlert) => {
    if (!user || user.role !== 'Municipal Coordinator') {
      throw new Error('Only Municipal Coordinators can acknowledge operational alerts.');
    }
    if (isLiveDatabase && alert.dbId) {
      const updated = await acknowledgeAlertInDb(alert, user);
      setAlerts((prev) => prev.map((item) => (item.id === alert.id ? updated : item)));
      return;
    }
    applyDemoAlertTransition(
      alert,
      'Acknowledged',
      'Acknowledged',
      'Alert acknowledged by coordinator (Demo Mode).'
    );
  };

  const handleResolveAlert = async (alert: HazardAlert) => {
    if (!user || user.role !== 'Municipal Coordinator') {
      throw new Error('Only Municipal Coordinators can resolve alerts.');
    }
    if (isLiveDatabase && alert.dbId) {
      const updated = await resolveAlertInDb(alert, user);
      setAlerts((prev) => prev.map((item) => (item.id === alert.id ? updated : item)));
      return;
    }
    applyDemoAlertTransition(
      alert,
      'Resolved',
      'Resolved',
      'Hazard cleared and alert resolved (Demo Mode).'
    );
  };

  const handleReopenAlert = async (alert: HazardAlert) => {
    if (!user || user.role !== 'Municipal Coordinator') {
      throw new Error('Only Municipal Coordinators can reopen alerts.');
    }
    if (isLiveDatabase && alert.dbId) {
      const updated = await reopenAlertInDb(alert, user);
      setAlerts((prev) => prev.map((item) => (item.id === alert.id ? updated : item)));
      return;
    }
    applyDemoAlertTransition(
      alert,
      'Active',
      'Reopened',
      'Alert reopened (Demo Mode).'
    );
  };

  const handleUpdateAlertStatus = async (
    alert: HazardAlert,
    status: AlertStatus
  ) => {
    if (!user || user.role !== 'Municipal Coordinator') {
      throw new Error('Only Municipal Coordinators can manage alerts.');
    }

    if (status === 'Acknowledged') {
      await handleCoordinatorAcknowledgeAlert(alert);
      return;
    }
    if (status === 'Resolved') {
      await handleResolveAlert(alert);
      return;
    }
    if (status === 'Active') {
      await handleReopenAlert(alert);
      return;
    }

    if (isLiveDatabase && alert.dbId) {
      const updated = await updateAlertStatus(alert, status, user);
      setAlerts((prev) =>
        prev.map((item) => (item.id === alert.id ? updated : item))
      );
      return;
    }

    setAlerts((prev) =>
      prev.map((item) => (item.id === alert.id ? { ...item, status } : item))
    );
  };

  const handleDeleteAlert = async (alert: HazardAlert) => {
    if (!user || user.role !== 'Municipal Coordinator') {
      throw new Error('Only Municipal Coordinators can delete alerts.');
    }

    if (isLiveDatabase && alert.dbId) {
      await deleteAlert(alert);
    }
    setAlerts((prev) => prev.filter((item) => item.id !== alert.id));
  };

  const handleSendEmailNotification = async (alert: HazardAlert) => {
    if (!user || user.role !== 'Municipal Coordinator') {
      throw new Error('Only Municipal Coordinators can trigger email notifications.');
    }
    if (!emailNotificationsEnabled) {
      setEmailDispatchStatus(
        'Email notifications are disabled until provider credentials are configured. In-app notifications remain active.'
      );
      return;
    }
    const res = await triggerOptionalEmailNotification(alert);
    setEmailDispatchStatus(res.message);
  };

  const handleUpdateSensorThresholds = async (
    sensor: Esp32SensorNode,
    thresholds: {
      advisoryThresholdCm: number;
      warningThresholdCm: number;
      criticalThresholdCm: number;
    }
  ) => {
    if (!user || user.role !== 'Municipal Coordinator') {
      throw new Error('Only Municipal Coordinators can update sensor thresholds.');
    }
    if (isLiveDatabase && sensor.dbId) {
      const updated = await updateSensorThresholds(sensor, thresholds);
      setSensors((prev) =>
        prev.map((node) => (node.id === updated.id ? updated : node))
      );
      return;
    }

    setSensors((prev) =>
      prev.map((node) => {
        if (node.id !== sensor.id) return node;
        const preview = { ...node, ...thresholds };
        const evalRes = evaluateSensorReading(preview, preview.waterLevelCm);
        return { ...preview, status: evalRes.sensorStatus };
      })
    );
  };

  const handleRecordSensorReading = async (
    sensor: Esp32SensorNode,
    reading: {
      waterLevelCm: number;
      rainfallMmHr: number;
      flowRateLMin: number;
    }
  ): Promise<{ message: string }> => {
    if (!user || user.role !== 'Municipal Coordinator') {
      throw new Error('Only Municipal Coordinators can evaluate sensor readings.');
    }

    if (isLiveDatabase && sensor.dbId) {
      const result = await submitSensorReadingAndSyncAlert(
        sensor,
        reading,
        user,
        alerts
      );
      setSensors((prev) =>
        prev.map((node) => (node.id === result.sensor.id ? result.sensor : node))
      );

      if (!result.alertResult) {
        return {
          message: `Recorded ${reading.waterLevelCm} cm for ${sensor.id}. Below ${sensor.advisoryThresholdCm} cm Advisory threshold — no alert generated.`,
        };
      }

      const { outcome, alert } = result.alertResult;
      if (outcome === 'noop') {
        return {
          message: `Recorded ${reading.waterLevelCm} cm for ${sensor.id}. Deduplicated: ${alert.level} alert ${alert.id} is already ${alert.status}.`,
        };
      }

      setAlerts((prev) => [alert, ...prev.filter((a) => a.id !== alert.id)]);
      void fetchNotifications().then(setNotifications).catch(() => {});
      if (outcome === 'create' || outcome === 'escalate') {
        void maybeDispatchLiveEmail(alert);
      }

      return {
        message:
          outcome === 'escalate'
            ? `Reading (${reading.waterLevelCm} cm) escalated active alert ${alert.id} to ${alert.level}.`
            : `Reading (${reading.waterLevelCm} cm) auto-generated ${alert.level} alert ${alert.id}.`,
      };
    }

    // Demo Mode threshold evaluation (local only; never sends real notifications)
    const nowIso = new Date().toISOString();
    const evaluation = evaluateSensorReading(sensor, reading.waterLevelCm);
    const updatedSensor: Esp32SensorNode = {
      ...sensor,
      waterLevelCm: reading.waterLevelCm,
      rainfallMmHr: reading.rainfallMmHr,
      flowRateLMin: reading.flowRateLMin,
      status: evaluation.sensorStatus,
      lastPacketAt: nowIso,
      historyCm: [...sensor.historyCm.slice(-6), reading.waterLevelCm],
    };

    setSensors((prev) =>
      prev.map((node) => (node.id === updatedSensor.id ? updatedSensor : node))
    );

    const candidate = buildCandidateAlertFromSensor(updatedSensor, reading, evaluation);
    if (!candidate) {
      return {
        message: `Demo reading (${reading.waterLevelCm} cm) is Nominal — below ${sensor.advisoryThresholdCm} cm Advisory threshold.`,
      };
    }

    const dedup = computeAlertDeduplication(alerts, candidate, user);
    if (dedup.outcome === 'noop') {
      return {
        message: `Demo reading (${reading.waterLevelCm} cm) deduplicated — ${dedup.alert.level} alert ${dedup.alert.id} is already ${dedup.alert.status}.`,
      };
    }

    if (dedup.outcome === 'create') {
      setAlerts((prev) => [dedup.alert, ...prev]);
      syncDemoNotification(dedup.alert);
      return {
        message: `Demo reading (${reading.waterLevelCm} cm) generated local ${dedup.alert.level} alert ${dedup.alert.id} (no live emails sent).`,
      };
    }

    setAlerts((prev) =>
      prev.map((a) => (a.id === dedup.alert.id ? dedup.alert : a))
    );
    if (dedup.outcome === 'escalate') {
      syncDemoNotification(dedup.alert);
    }

    return {
      message: `Demo reading (${reading.waterLevelCm} cm) escalated alert ${dedup.alert.id} to ${dedup.alert.level}.`,
    };
  };

  const handleCreateSensor = async (input: {
    sensorName: string;
    cityId: Exclude<CityId, 'all'>;
    location: string;
    latitude: number;
    longitude: number;
    advisoryThresholdCm: number;
    warningThresholdCm: number;
    criticalThresholdCm: number;
  }) => {
    if (!user || user.role !== 'Municipal Coordinator') {
      throw new Error('Only Municipal Coordinators can register ESP32 sensors.');
    }
    if (!isLiveDatabase) return;
    const created = await createSensorNode(input);
    setSensors((prev) => [...prev, created]);
  };

  const handleMarkNotificationRead = async (notificationId: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n))
    );
    if (isLiveDatabase) {
      await markNotificationRead(notificationId).catch(() => {});
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    if (isLiveDatabase) {
      await markAllNotificationsRead().catch(() => {});
    }
  };

  const handleLocateReportOnMap = (reportId: string) => {
    setMapFocusAlertId(null);
    setMapFocusReportId(reportId);
    setActiveView('map');
  };

  const handleClearMapFocus = useCallback(() => {
    setMapFocusReportId(null);
  }, []);

  const handleOpenAlertOnMap = useCallback((alertId: string) => {
    setMapFocusReportId(null);
    setMapFocusAlertId(alertId);
    setActiveView('map');
  }, []);

  const handleClearMapAlertFocus = useCallback(() => {
    setMapFocusAlertId(null);
  }, []);

  const handleOpenNotification = useCallback((notification: InAppNotification) => {
    if (notification.alertId) {
      setFocusedAlertId(notification.alertId);
    }
    setActiveView('alerts');
  }, []);

  const handleFocusedAlertHandled = useCallback(() => {
    setFocusedAlertId(null);
  }, []);

  const handleDemoSensorsChange = useCallback((next: Esp32SensorNode[]) => {
    setSensors(next);
  }, []);

  const handleOpenRiskDetail = useCallback(
    (target: RiskDetailTarget) => {
      if (activeView !== 'risk-detail') {
        setPreviousView(activeView);
      }
      setRiskDetailTarget(target);
      setActiveView('risk-detail');
    },
    [activeView]
  );

  const handleManageReport = useCallback((reportId: string) => {
    setManagedReportId(reportId);
    setActiveView('reports');
  }, []);

  const handleClearManagedReport = useCallback(() => {
    setManagedReportId(null);
  }, []);

  const handleToggleAcknowledgeAlert = (alertId: string) => {
    setAcknowledgedAlertIds((prev) =>
      prev.includes(alertId) ? prev.filter((id) => id !== alertId) : [...prev, alertId]
    );
  };

  const handleCreateReportFromAnalysis = (payload: {
    imageUrl: string;
    analysis: AiAnalysisResult;
  }) => {
    setPrefilledReportAnalysis(payload);
    setActiveView('report');
  };

  if (authChecking) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-6 text-slate-700">
        <Loader2 className="h-7 w-7 animate-spin text-blue-700" aria-hidden="true" />
        <p className="mt-3 text-sm font-medium">Checking FloodLens session...</p>
      </div>
    );
  }

  if (passwordRecoveryPending || !user) {
    return (
      <WelcomeLoginPage
        onLogin={handleLogin}
        passwordRecoveryPending={passwordRecoveryPending}
        onPasswordRecoveryComplete={() => void handlePasswordRecoveryComplete()}
        supabaseConfigured={supabaseReady}
        supabaseError={supabaseError}
        onRetrySupabase={handleRetrySupabase}
        retryingSupabase={retryingSupabase}
      />
    );
  }

  const activeAlertCount = alerts.filter(
    (a) => a.status !== 'Resolved' && a.status !== 'Expired'
  ).length;
  const unreadNotificationCount = notifications.filter(
    (notification) => !notification.isRead
  ).length;

    const assistantCitySummary = computeCityRiskSummary({
    cityId: selectedLocation,
    reports,
    alerts,
    sensors,
  });

  return ( 
    <>
    <AppShell
      activeView={activeView}
      onNavigate={handleNavigate}
      user={user}
      onLogout={() => void handleLogout()}
      activeAlertCount={activeAlertCount}
      unreadNotificationCount={unreadNotificationCount}
      notifications={notifications}
      isLiveDatabase={isLiveDatabase}
      onMarkNotificationRead={(id) => void handleMarkNotificationRead(id)}
      onMarkAllNotificationsRead={() => void handleMarkAllNotificationsRead()}
      onOpenNotification={handleOpenNotification}
    >
      {activeView === 'dashboard' && (
        <DashboardOverview
          reports={reports}
          alerts={alerts}
          sensors={sensors}
          selectedLocation={selectedLocation}
          onChangeLocation={setSelectedLocation}
          onNavigate={handleNavigate}
          onSelectReportForMap={handleLocateReportOnMap}
          onOpenRiskDetail={handleOpenRiskDetail}
          isLiveDatabase={isLiveDatabase}
          userRole={user.role}
          isLoading={reportsLoading}
          error={reportsError}
          onRefreshData={refreshSupabaseData}
        />
      )}

      {activeView === 'map' && (
        <InteractiveFloodMap
          reports={reports}
          sensors={sensors}
          alerts={alerts}
          initialSelectedReportId={mapFocusReportId}
          onClearInitialSelection={handleClearMapFocus}
          initialSelectedAlertId={mapFocusAlertId}
          onClearInitialAlertSelection={handleClearMapAlertFocus}
          onOpenRiskDetail={handleOpenRiskDetail}
          onManageReport={handleManageReport}
          onNavigate={handleNavigate}
          isLiveDatabase={isLiveDatabase}
          userRole={user.role}
          isLoading={reportsLoading}
          error={reportsError}
        />
      )}

      {activeView === 'risk-detail' && (
        <FloodRiskDetailView
          target={riskDetailTarget}
          onChangeTarget={setRiskDetailTarget}
          reports={reports}
          alerts={alerts}
          sensors={sensors}
          isLiveDatabase={isLiveDatabase}
          userRole={user.role}
          isLoading={reportsLoading}
          error={reportsError}
          onBack={() =>
            handleNavigate(previousView === 'risk-detail' ? 'dashboard' : previousView)
          }
          onLocateReportOnMap={handleLocateReportOnMap}
          onManageReport={handleManageReport}
          onOpenMap={() => handleNavigate('map')}
          onNavigateToReportForm={() => handleNavigate('report')}
        />
      )}

      {activeView === 'report' && (
        <ReportWaterloggingForm
          user={user}
          existingReportIds={reports.map((r) => r.id)}
          prefilledAnalysis={prefilledReportAnalysis}
          onClearPrefill={() => setPrefilledReportAnalysis(null)}
          onSubmitReport={handleAddReport}
          onNavigate={handleNavigate}
          isLiveDatabase={isLiveDatabase}
        />
      )}

      {activeView === 'reports' && (
        <ReportsDirectory
          user={user}
          reports={reports}
          onUpdateReport={handleUpdateReport}
          onDeleteReport={handleDeleteReport}
          onRefreshReports={refreshSupabaseData}
          onLocateOnMap={handleLocateReportOnMap}
          onOpenRiskDetail={(reportId) =>
            handleOpenRiskDetail({ kind: 'report', reportId })
          }
          initialSelectedReportId={managedReportId}
          onClearInitialSelection={handleClearManagedReport}
          onNavigateToReportForm={() => handleNavigate('report')}
          isLiveDatabase={isLiveDatabase}
          reportsLoading={reportsLoading}
          reportsError={reportsError}
        />
      )}

      {activeView === 'ai-analysis' && (
        <AiWaterloggingAnalyzer
          onCreateReportFromAnalysis={handleCreateReportFromAnalysis}
          isLiveDatabase={isLiveDatabase}
        />
      )}

      {activeView === 'alerts' && (
        <AlertsCenter
          alerts={alerts}
          acknowledgedIds={acknowledgedAlertIds}
          onToggleAcknowledge={handleToggleAcknowledgeAlert}
          onOpenMap={() => handleNavigate('map')}
          onOpenAlertOnMap={handleOpenAlertOnMap}
          focusedAlertId={focusedAlertId}
          onFocusedAlertHandled={handleFocusedAlertHandled}
          isLiveDatabase={isLiveDatabase}
          userRole={user.role}
          onCreateAlert={handleCreateAlert}
          onUpdateAlertStatus={handleUpdateAlertStatus}
          onCoordinatorAcknowledge={handleCoordinatorAcknowledgeAlert}
          onResolveAlert={handleResolveAlert}
          onReopenAlert={handleReopenAlert}
          onDeleteAlert={handleDeleteAlert}
          reportThresholds={reportThresholds}
          onUpdateReportThresholds={handleUpdateReportThresholds}
          emailDispatchStatus={emailDispatchStatus}
          emailNotificationsEnabled={emailNotificationsEnabled}
          onSendEmailNotification={handleSendEmailNotification}
        />
      )}

      {activeView === 'sensors' &&
        (user.role === 'Municipal Coordinator' ? (
          <Esp32SensorDashboard
            initialSensors={sensors}
            isLiveDatabase={isLiveDatabase}
            onUpdateThresholds={handleUpdateSensorThresholds}
            onRecordSensorReading={handleRecordSensorReading}
            onCreateSensor={handleCreateSensor}
            onDemoSensorsChange={handleDemoSensorsChange}
          />
        ) : (
          <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-8 text-center">
            <ShieldAlert className="mx-auto h-8 w-8 text-amber-600" aria-hidden="true" />
            <h2 className="mt-3 font-display text-lg font-semibold text-slate-900">
              Municipal Coordinator Access Required
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              ESP32 culvert sensor telemetry and analytics are restricted to authorized Municipal
              Coordinators.
            </p>
            <button
              type="button"
              onClick={() => handleNavigate('dashboard')}
              className="mt-5 min-h-[40px] rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              Return to Dashboard
            </button>
          </div>
        ))}

      {activeView === 'profile' && (
        <ProfileView
          user={user}
          isLiveDatabase={isLiveDatabase}
          onProfileUpdated={(updated) => setUser(updated)}
        />
      )}
    </AppShell>

    <AiAssistant
        cityName={assistantCitySummary.cityName}
        cityRiskScore={assistantCitySummary.riskScore}
        cityRiskCategory={assistantCitySummary.riskTier}
        activeAlerts={alerts.filter((a) => a.cityId === selectedLocation)}
        recentReports={reports.filter((r) => r.cityId === selectedLocation)}
      />
    </>
    
  );
}
