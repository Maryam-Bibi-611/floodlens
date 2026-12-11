import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  AlertCircle,
  Bell,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Compass,
  Cpu,
  FileText,
  Layers,
  Loader2,
  MapPin,
  Minus,
  Navigation,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { PAKISTAN_CITIES, formatRelativeTimestamp } from '../../data/demoData';
import {
  AlertLevel,
  CityId,
  Esp32SensorNode,
  FloodReport,
  HazardAlert,
  ReportStatus,
  RiskDetailTarget,
  SeverityLevel,
  UserRole,
} from '../../types/floodlens';
import { DemoBanner } from '../common/DemoBanner';
import {
  AlertLevelIndicator,
  SeverityIndicator,
  StatusIndicator,
} from '../common/SeverityBadge';

interface InteractiveFloodMapProps {
  reports: FloodReport[];
  sensors: Esp32SensorNode[];
  alerts?: HazardAlert[];
  initialSelectedReportId?: string | null;
  onClearInitialSelection?: () => void;
  initialSelectedAlertId?: string | null;
  onClearInitialAlertSelection?: () => void;
  onOpenRiskDetail?: (target: RiskDetailTarget) => void;
  onManageReport?: (reportId: string) => void;
  onNavigate?: (view: 'reports' | 'alerts' | 'sensors' | 'report') => void;
  isLiveDatabase?: boolean;
  userRole?: UserRole;
  isLoading?: boolean;
  error?: string | null;
}

const ALERT_LEVEL_COLORS: Record<AlertLevel, string> = {
  Emergency: '#dc2626',
  Warning: '#d97706',
  Advisory: '#2563eb',
};

const SEVERITY_COLORS: Record<SeverityLevel, string> = {
  Critical: '#dc2626',
  High: '#ea580c',
  Moderate: '#eab308',
  Low: '#2563eb',
};

const REPORT_STATUS_OPTIONS: Array<'All' | ReportStatus> = [
  'All',
  'Submitted',
  'Under Review',
  'Verified',
  'Dispatched',
  'Resolved',
  'Rejected',
];

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatFullDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-PK', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function InteractiveFloodMap({
  reports,
  sensors,
  alerts = [],
  initialSelectedReportId,
  onClearInitialSelection,
  initialSelectedAlertId,
  onClearInitialAlertSelection,
  onOpenRiskDetail,
  onManageReport,
  onNavigate,
  isLiveDatabase = false,
  userRole = 'Citizen Reporter',
  isLoading = false,
  error = null,
}: InteractiveFloodMapProps) {
  const isCoordinator = userRole === 'Municipal Coordinator';
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const reportLayerRef = useRef<L.LayerGroup | null>(null);
  const sensorLayerRef = useRef<L.LayerGroup | null>(null);
  const riskZoneLayerRef = useRef<L.LayerGroup | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState<CityId>('all');
  const [severityFilter, setSeverityFilter] = useState<'All' | SeverityLevel>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | ReportStatus>('All');
  const [sensorFilter, setSensorFilter] = useState<string>('all');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [showReports, setShowReports] = useState(true);
  const [showRiskZones, setShowRiskZones] = useState(true);
  const [showSensors, setShowSensors] = useState(isCoordinator || !isLiveDatabase);

  const [selectedReportId, setSelectedReportId] = useState<string | null>(
    initialSelectedReportId || reports[0]?.id || null
  );
  const [selectedSensorId, setSelectedSensorId] = useState<string | null>(null);
  const [selectedAlertId, setSelectedAlertId] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState<boolean>(
    Boolean(initialSelectedReportId)
  );

  const [locatingUser, setLocatingUser] = useState(false);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reports.filter((r) => {
      if (selectedCity !== 'all' && r.cityId !== selectedCity) return false;
      if (severityFilter !== 'All' && r.severity !== severityFilter) return false;
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (
        q &&
        !r.title.toLowerCase().includes(q) &&
        !r.neighborhood.toLowerCase().includes(q) &&
        !r.cityName.toLowerCase().includes(q) &&
        !r.id.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [reports, selectedCity, severityFilter, statusFilter, searchQuery]);

  const filteredAlerts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return alerts.filter((a) => {
      if (a.status === 'Resolved' || a.status === 'Expired') return false;
      if (selectedCity !== 'all' && a.cityId !== selectedCity) return false;
      if (
        q &&
        !a.title.toLowerCase().includes(q) &&
        !a.area.toLowerCase().includes(q) &&
        !a.cityName.toLowerCase().includes(q) &&
        !a.id.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [alerts, selectedCity, searchQuery]);

  const filteredSensors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sensors.filter((s) => {
      if (selectedCity !== 'all' && s.cityId !== selectedCity) return false;
      if (sensorFilter === 'elevated') {
        if (s.status !== 'Advisory' && s.status !== 'Warning' && s.status !== 'Critical') {
          return false;
        }
      } else if (sensorFilter !== 'all' && s.id !== sensorFilter) {
        return false;
      }
      if (
        q &&
        !s.id.toLowerCase().includes(q) &&
        !s.siteName.toLowerCase().includes(q) &&
        !s.cityName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [sensors, selectedCity, sensorFilter, searchQuery]);

  const selectedReport = useMemo(
    () => reports.find((r) => r.id === selectedReportId) || null,
    [reports, selectedReportId]
  );

  const selectedSensor = useMemo(
    () => sensors.find((s) => s.id === selectedSensorId) || null,
    [sensors, selectedSensorId]
  );

  const selectedAlert = useMemo(
    () => alerts.find((a) => a.id === selectedAlertId) || null,
    [alerts, selectedAlertId]
  );

  const coordinatorStats = useMemo(() => {
    return {
      pendingTriage: reports.filter(
        (r) => r.status === 'Submitted' || r.status === 'Under Review'
      ).length,
      activeDispatch: reports.filter(
        (r) => r.status === 'Verified' || r.status === 'Dispatched'
      ).length,
      activeZones: alerts.filter(
        (a) => a.status !== 'Resolved' && a.status !== 'Expired'
      ).length,
      elevatedSensors: sensors.filter(
        (s) =>
          s.status === 'Advisory' || s.status === 'Warning' || s.status === 'Critical'
      ).length,
    };
  }, [reports, alerts, sensors]);

  const activeFilterCount =
    (severityFilter !== 'All' ? 1 : 0) +
    (statusFilter !== 'All' ? 1 : 0) +
    (sensorFilter !== 'all' ? 1 : 0);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [30.3753, 69.3451],
      zoom: 5,
      zoomControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    riskZoneLayerRef.current = L.layerGroup().addTo(map);
    reportLayerRef.current = L.layerGroup().addTo(map);
    sensorLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      riskZoneLayerRef.current = null;
      reportLayerRef.current = null;
      sensorLayerRef.current = null;
    };
  }, []);

  // Fly to initial report if navigated from dashboard or reports directory, then clear focus
  useEffect(() => {
    if (!initialSelectedReportId || !mapInstanceRef.current) return;
    const match = reports.find((r) => r.id === initialSelectedReportId);
    if (match) {
      setSelectedReportId(match.id);
      setSelectedAlertId(null);
      setSelectedSensorId(null);
      setMobileSheetOpen(true);
      mapInstanceRef.current.flyTo([match.lat, match.lng], 13, { duration: 0.7 });
      onClearInitialSelection?.();
    }
  }, [initialSelectedReportId, reports, onClearInitialSelection]);

  useEffect(() => {
    if (!initialSelectedAlertId || !mapInstanceRef.current) return;
    const match = alerts.find((alert) => alert.id === initialSelectedAlertId);
    if (!match) return;
    const cityObj = PAKISTAN_CITIES.find((city) => city.id === match.cityId);
    const lat = match.latitude ?? cityObj?.lat ?? 30.3753;
    const lng = match.longitude ?? cityObj?.lng ?? 69.3451;
    setSelectedAlertId(match.id);
    setSelectedReportId(null);
    setSelectedSensorId(null);
    setShowRiskZones(true);
    setMobileSheetOpen(true);
    mapInstanceRef.current.flyTo([lat, lng], 12, { duration: 0.7 });
    onClearInitialAlertSelection?.();
  }, [initialSelectedAlertId, alerts, onClearInitialAlertSelection]);

  const handleCitySelect = (cityId: CityId) => {
    setSelectedCity(cityId);
    setLocationMessage(null);
    const map = mapInstanceRef.current;
    if (!map) return;

    if (cityId === 'all') {
      map.flyTo([30.3753, 69.3451], 5, { duration: 0.7 });
      return;
    }
    const cityInfo = PAKISTAN_CITIES.find((c) => c.id === cityId);
    if (cityInfo) {
      map.flyTo([cityInfo.lat, cityInfo.lng], cityInfo.zoom, { duration: 0.7 });
    }
  };

  const handleResetMap = () => {
    setSearchQuery('');
    setSelectedCity('all');
    setSeverityFilter('All');
    setStatusFilter('All');
    setSensorFilter('all');
    setShowReports(true);
    setShowRiskZones(true);
    setShowSensors(isCoordinator || !isLiveDatabase);
    setLocationMessage(null);
    setMobileSheetOpen(false);
    mapInstanceRef.current?.flyTo([30.3753, 69.3451], 5, { duration: 0.7 });
  };

  const handleZoomToCurrentLocation = () => {
    setLocationMessage(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationMessage('Browser geolocation is unavailable in this environment.');
      return;
    }
    setLocatingUser(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingUser(false);
        mapInstanceRef.current?.flyTo(
          [pos.coords.latitude, pos.coords.longitude],
          13,
          { duration: 0.8 }
        );
        setLocationMessage(
          `Centered map on your location (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}).`
        );
      },
      () => {
        setLocatingUser(false);
        setLocationMessage(
          'Location access denied or unavailable. Use city quick-jump buttons instead.'
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleApplySearchFocus = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (filteredReports.length > 0) {
      const first = filteredReports[0];
      setSelectedReportId(first.id);
      setSelectedAlertId(null);
      setSelectedSensorId(null);
      setMobileSheetOpen(true);
      map.flyTo([first.lat, first.lng], 13, { duration: 0.7 });
      return;
    }
    if (filteredSensors.length > 0 && showSensors) {
      const firstSensor = filteredSensors[0];
      setSelectedSensorId(firstSensor.id);
      setSelectedReportId(null);
      setSelectedAlertId(null);
      setMobileSheetOpen(true);
      map.flyTo([firstSensor.lat, firstSensor.lng], 13, { duration: 0.7 });
      return;
    }
    if (filteredAlerts.length > 0) {
      const firstAlert = filteredAlerts[0];
      const cityObj = PAKISTAN_CITIES.find((c) => c.id === firstAlert.cityId);
      const lat = firstAlert.latitude ?? cityObj?.lat ?? 30.3753;
      const lng = firstAlert.longitude ?? cityObj?.lng ?? 69.3451;
      setSelectedAlertId(firstAlert.id);
      setSelectedReportId(null);
      setSelectedSensorId(null);
      setMobileSheetOpen(true);
      map.flyTo([lat, lng], 12, { duration: 0.7 });
    }
  };

  // Sync Leaflet markers and selectable flood-risk zone overlays
  useEffect(() => {
    const zoneGroup = riskZoneLayerRef.current;
    const reportGroup = reportLayerRef.current;
    const sensorGroup = sensorLayerRef.current;
    if (!zoneGroup || !reportGroup || !sensorGroup) return;

    zoneGroup.clearLayers();
    reportGroup.clearLayers();
    sensorGroup.clearLayers();

    if (showRiskZones) {
      filteredAlerts.forEach((alert) => {
        const cityFallback =
          PAKISTAN_CITIES.find((c) => c.id === alert.cityId) || PAKISTAN_CITIES[0];
        const lat =
          typeof alert.latitude === 'number' && Number.isFinite(alert.latitude)
            ? alert.latitude
            : cityFallback.lat;
        const lng =
          typeof alert.longitude === 'number' && Number.isFinite(alert.longitude)
            ? alert.longitude
            : cityFallback.lng;
        const color = ALERT_LEVEL_COLORS[alert.level];
        const isZoneSelected = selectedAlertId === alert.id;

        const zoneCircle = L.circle([lat, lng], {
          radius: alert.level === 'Emergency' ? 2400 : alert.level === 'Warning' ? 1750 : 1300,
          color,
          weight: isZoneSelected ? 3 : 2,
          dashArray: isZoneSelected ? undefined : '5 4',
          fillColor: color,
          fillOpacity: isZoneSelected ? 0.25 : 0.14,
        });

        const safeId = escapeHtml(alert.id);
        const safeLevel = escapeHtml(alert.level);
        const safeTitle = escapeHtml(alert.title);
        const safeArea = escapeHtml(`${alert.cityName} · ${alert.area}`);
        const safeStatus = escapeHtml(alert.status || 'Active');

        const popupHtml = `<div style="min-width:210px">
          <div style="font-size:11px;color:${color};font-weight:700;margin-bottom:3px">${safeLevel.toUpperCase()} RISK ZONE · ${safeId} (${safeStatus})</div>
          <div style="font-weight:600;font-size:13px;color:#0f172a;margin-bottom:4px">${safeTitle}</div>
          <div style="font-size:12px;color:#334155">${safeArea}</div>
        </div>`;

        zoneCircle.bindPopup(popupHtml);

        const selectZone = () => {
          setSelectedAlertId(alert.id);
          setSelectedReportId(null);
          setSelectedSensorId(null);
          setMobileSheetOpen(true);
        };

        zoneCircle.on('click', selectZone);
        zoneCircle.addTo(zoneGroup);

        // Add center anchor target so risk zones remain easily tappable at city/national zoom
        const zoneHandle = L.circleMarker([lat, lng], {
          radius: isZoneSelected ? 8 : 6,
          color: '#ffffff',
          weight: 2,
          fillColor: color,
          fillOpacity: 0.9,
        });
        zoneHandle.bindPopup(popupHtml);
        zoneHandle.on('click', selectZone);
        zoneHandle.addTo(zoneGroup);
      });
    }

    if (showReports) {
      filteredReports.forEach((report) => {
        const color = SEVERITY_COLORS[report.severity];
        const isSelected = selectedReportId === report.id;
        const baseRadius =
          report.severity === 'Critical' ? 10 : report.severity === 'High' ? 9 : 7.5;

        const marker = L.circleMarker([report.lat, report.lng], {
          radius: isSelected ? baseRadius + 3 : baseRadius,
          color: isSelected ? '#0f172a' : '#ffffff',
          weight: isSelected ? 3 : 2,
          fillColor: color,
          fillOpacity: 0.94,
        });

        const safeId = escapeHtml(report.id);
        const safeCity = escapeHtml(report.cityName);
        const safeTitle = escapeHtml(report.title);
        const safeSeverity = escapeHtml(report.severity);
        const safeStatus = escapeHtml(report.status);
        const sourceTag = report.isDemoData ? ' (Demo)' : '';

        marker.bindPopup(
          `<div style="min-width:210px">
            <div style="font-size:11px;color:#64748b;margin-bottom:3px">${safeId} · ${safeCity}${sourceTag}</div>
            <div style="font-weight:600;font-size:13px;color:#0f172a;margin-bottom:4px">${safeTitle}</div>
            <div style="font-size:12px;color:#334155">Severity: <strong>${safeSeverity}</strong> · Status: <strong>${safeStatus}</strong></div>
            <div style="font-size:12px;color:#475569;margin-top:2px">Depth: ~${Number(report.estimatedDepthCm)} cm</div>
          </div>`
        );

        marker.on('click', () => {
          setSelectedReportId(report.id);
          setSelectedAlertId(null);
          setSelectedSensorId(null);
          setMobileSheetOpen(true);
        });

        marker.addTo(reportGroup);
      });
    }

    if (showSensors && (isCoordinator || !isLiveDatabase)) {
      filteredSensors.forEach((sensor) => {
        const isSelected = selectedSensorId === sensor.id;
        const isElevated =
          sensor.status === 'Advisory' ||
          sensor.status === 'Warning' ||
          sensor.status === 'Critical';
        const marker = L.circleMarker([sensor.lat, sensor.lng], {
          radius: isSelected ? 10 : 7.5,
          color: isSelected ? '#1d4ed8' : '#0f172a',
          weight: isSelected ? 3 : 2,
          fillColor: isElevated ? '#0d9488' : '#0284c7',
          fillOpacity: 0.92,
        });

        const safeSensorId = escapeHtml(sensor.id);
        const safeSite = escapeHtml(sensor.siteName);
        const safeStatus = escapeHtml(sensor.status);
        const sensorTag = sensor.isSimulated ? 'Simulated ESP32' : 'ESP32 Node';

        marker.bindPopup(
          `<div style="min-width:200px">
            <div style="font-size:11px;color:#0f766e;font-weight:600;margin-bottom:3px">${safeSensorId} (${sensorTag})</div>
            <div style="font-weight:600;font-size:13px;color:#0f172a;margin-bottom:4px">${safeSite}</div>
            <div style="font-size:12px;color:#334155">Depth: <strong>${Number(sensor.waterLevelCm)} cm</strong> · Rain: <strong>${Number(sensor.rainfallMmHr)} mm/h</strong> · ${safeStatus}</div>
          </div>`
        );

        marker.on('click', () => {
          setSelectedSensorId(sensor.id);
          setSelectedAlertId(null);
          setSelectedReportId(null);
          setMobileSheetOpen(true);
        });

        marker.addTo(sensorGroup);
      });
    }
  }, [
    filteredAlerts,
    filteredReports,
    filteredSensors,
    isCoordinator,
    isLiveDatabase,
    selectedAlertId,
    selectedReportId,
    selectedSensorId,
    showRiskZones,
    showReports,
    showSensors,
  ]);

  const renderInspectorDetails = () => {
    if (selectedAlert) {
      return (
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
            <span className="font-mono font-semibold text-slate-700">
              {selectedAlert.id}
            </span>
            <span>{selectedAlert.status || 'Active'} Risk Zone</span>
          </div>
          <div className="mt-2">
            <AlertLevelIndicator level={selectedAlert.level} />
          </div>
          <h2 className="mt-2 font-display text-base font-semibold text-slate-900">
            {selectedAlert.title}
          </h2>
          <p className="mt-1 text-xs font-medium text-slate-600">
            {selectedAlert.cityName} · {selectedAlert.area}
          </p>
          <p className="mt-3 text-sm leading-relaxed text-slate-700">
            {selectedAlert.guidance}
          </p>

          <dl className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Affected Corridors</dt>
              <dd className="text-right font-medium text-slate-800">
                {selectedAlert.affectedRoutes.join(', ')}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Source</dt>
              <dd className="text-right font-medium text-slate-800">
                {selectedAlert.sourceLabel}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Corroborations</dt>
              <dd className="font-mono text-slate-700 tabular-nums">
                {selectedAlert.reportCount}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Issued</dt>
              <dd className="font-mono text-slate-700 tabular-nums">
                {formatFullDate(selectedAlert.issuedAt)}
              </dd>
            </div>
          </dl>

          <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            {onOpenRiskDetail && (
              <button
                type="button"
                onClick={() => {
                  setMobileSheetOpen(false);
                  onOpenRiskDetail({ kind: 'city', cityId: selectedAlert.cityId });
                }}
                className="min-h-[40px] flex-1 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
              >
                Open Risk Detail
              </button>
            )}
            {onNavigate && (
              <button
                type="button"
                onClick={() => {
                  setMobileSheetOpen(false);
                  onNavigate('alerts');
                }}
                className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                Alerts Center
              </button>
            )}
          </div>
        </div>
      );
    }

    if (selectedReport) {
      const reportDateIso = selectedReport.submittedAt || selectedReport.timestamp;
      return (
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
            <span className="font-mono font-semibold text-blue-800">
              {selectedReport.id}
            </span>
            <span>
              {selectedReport.isDemoData ? 'Demonstration Report' : 'Submitted Report'}
            </span>
          </div>
          <h2 className="mt-1.5 font-display text-base font-semibold text-slate-900">
            {selectedReport.title}
          </h2>
          <p className="mt-1 text-xs font-medium text-slate-600">
            {selectedReport.cityName} · {selectedReport.neighborhood}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-4 border-y border-slate-100 py-3">
            <SeverityIndicator severity={selectedReport.severity} />
            <StatusIndicator status={selectedReport.status} />
          </div>

          {selectedReport.imageUrl && (
            <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              <img
                src={selectedReport.imageUrl}
                alt={selectedReport.imageCaption || selectedReport.title}
                referrerPolicy="no-referrer"
                className="h-36 w-full object-cover"
              />
            </div>
          )}

          <p className="mt-3 text-sm leading-relaxed text-slate-700">
            {selectedReport.description}
          </p>

          {/* AI Assessment Callout */}
          <div className="mt-3 rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-blue-900">
              <Sparkles className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>AI Assessment</span>
            </div>
            <p className="mt-1 leading-relaxed text-slate-700">
              {selectedReport.aiSummary
                ? selectedReport.aiSummary
                : 'No automated Gemini photo analysis was attached to this submission.'}
            </p>
          </div>

          <dl className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Report Date</dt>
              <dd className="text-right font-mono text-slate-800 tabular-nums">
                {formatFullDate(reportDateIso)} ({formatRelativeTimestamp(reportDateIso)})
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Estimated Depth</dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                ~{selectedReport.estimatedDepthCm} cm
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Assigned Team</dt>
              <dd className="text-right font-medium text-slate-800">
                {selectedReport.municipalResponse?.assignedTeam || 'Unassigned'}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Coordinates</dt>
              <dd className="font-mono text-slate-700 tabular-nums">
                {selectedReport.lat.toFixed(4)}, {selectedReport.lng.toFixed(4)}
              </dd>
            </div>
          </dl>

          <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            {onManageReport && (
              <button
                type="button"
                onClick={() => {
                  setMobileSheetOpen(false);
                  onManageReport(selectedReport.id);
                }}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isCoordinator ? 'Manage & Full Details' : 'View Full Details'}</span>
              </button>
            )}
            {onOpenRiskDetail && (
              <button
                type="button"
                onClick={() => {
                  setMobileSheetOpen(false);
                  onOpenRiskDetail({ kind: 'report', reportId: selectedReport.id });
                }}
                className="min-h-[42px] rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap"
              >
                Risk Detail
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMobileSheetOpen(false);
                mapInstanceRef.current?.flyTo(
                  [selectedReport.lat, selectedReport.lng],
                  14,
                  { duration: 0.6 }
                );
              }}
              className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Zoom In
            </button>
          </div>
        </div>
      );
    }

    if (selectedSensor) {
      const statusBadgeColor =
        selectedSensor.status === 'Critical'
          ? 'border-red-200 bg-red-50 text-red-800'
          : selectedSensor.status === 'Warning'
          ? 'border-orange-200 bg-orange-50 text-orange-800'
          : selectedSensor.status === 'Advisory'
          ? 'border-blue-200 bg-blue-50 text-blue-800'
          : 'border-emerald-200 bg-emerald-50 text-emerald-800';

      return (
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-teal-800">
            <span className="font-mono font-semibold">{selectedSensor.id}</span>
            <span>
              {selectedSensor.isSimulated ? 'Simulated ESP32 Telemetry' : 'Live ESP32 Node'}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-slate-900">
              {selectedSensor.siteName}
            </h2>
            <span
              className={`rounded-lg border px-2.5 py-0.5 text-xs font-semibold ${statusBadgeColor}`}
            >
              {selectedSensor.status}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {selectedSensor.cityName} · {selectedSensor.hardwareModel}
          </p>

          <dl className="mt-4 space-y-2.5 border-t border-slate-100 pt-4 text-xs">
            <div className="flex justify-between">
              <dt className="text-slate-500">Current Water Depth</dt>
              <dd className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                {selectedSensor.waterLevelCm} cm
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Rainfall Intensity</dt>
              <dd className="font-mono text-slate-700 tabular-nums">
                {selectedSensor.rainfallMmHr} mm/hr
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Flow Rate</dt>
              <dd className="font-mono text-slate-700 tabular-nums">
                {selectedSensor.flowRateLMin} L/min
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Alert Thresholds</dt>
              <dd className="font-mono text-slate-700 tabular-nums">
                Adv {selectedSensor.advisoryThresholdCm} / Warn{' '}
                {selectedSensor.warningThresholdCm} / Crit{' '}
                {selectedSensor.criticalThresholdCm} cm
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Last Packet</dt>
              <dd className="font-mono text-slate-700 tabular-nums">
                {formatRelativeTimestamp(selectedSensor.lastPacketAt)}
              </dd>
            </div>
          </dl>

          <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            {onOpenRiskDetail && (
              <button
                type="button"
                onClick={() => {
                  setMobileSheetOpen(false);
                  onOpenRiskDetail({ kind: 'sensor', sensorId: selectedSensor.id });
                }}
                className="min-h-[42px] flex-1 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
              >
                View Sensor History &amp; Risk
              </button>
            )}
            {isCoordinator && onNavigate && (
              <button
                type="button"
                onClick={() => {
                  setMobileSheetOpen(false);
                  onNavigate('sensors');
                }}
                className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                Sensor Console
              </button>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="py-10 text-center">
        <Navigation className="mx-auto h-7 w-7 text-slate-300" aria-hidden="true" />
        <p className="mt-3 text-sm font-medium text-slate-800">Select a map marker</p>
        <p className="mt-1 text-xs text-slate-500">
          Tap any flood report, risk zone overlay, or ESP32 node on the map to inspect telemetry
          and take action.
        </p>
      </div>
    );
  };

  const sheetTitle = selectedAlert
    ? `Risk Zone · ${selectedAlert.cityName}`
    : selectedReport
    ? `Flood Report · ${selectedReport.id}`
    : selectedSensor
    ? `ESP32 Sensor · ${selectedSensor.id}`
    : 'Marker Details';

  return (
    <div className="space-y-4 sm:space-y-5">
      <DemoBanner compact isLiveDatabase={isLiveDatabase} />

      {isLiveDatabase && !isCoordinator && (
        <p className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
          Live map pins are limited to reports you submitted. City-wide hazard alerts still appear as risk zones.
        </p>
      )}

      {/* Coordinator Monitoring Console Header (Municipal Coordinator Only) */}
      {isCoordinator && (
        <section
          aria-label="Coordinator Monitoring Console"
          className="rounded-2xl border border-blue-200 bg-white p-4 shadow-xs sm:p-5"
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-700">
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Coordinator Monitoring Console</span>
              </div>
              <h2 className="mt-1 font-display text-base font-semibold text-slate-900">
                Incident Triage, Risk Zones &amp; Sensor Oversight
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setStatusFilter((prev) => (prev === 'Submitted' ? 'All' : 'Submitted'));
                  setSeverityFilter('All');
                }}
                className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === 'Submitted'
                    ? 'border-blue-600 bg-blue-50 text-blue-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Needs Review ({coordinatorStats.pendingTriage})
              </button>
              <button
                type="button"
                onClick={() => {
                  setSeverityFilter((prev) => (prev === 'Critical' ? 'All' : 'Critical'));
                  setStatusFilter('All');
                }}
                className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  severityFilter === 'Critical'
                    ? 'border-red-500 bg-red-50 text-red-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Critical Only
              </button>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('reports')}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                >
                  <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Report Management</span>
                </button>
              )}
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('sensors')}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sensors ({coordinatorStats.elevatedSensors} elevated)</span>
                </button>
              )}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-4 text-xs">
            <div>
              <span className="text-slate-500">Pending Triage</span>
              <p className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums">
                {coordinatorStats.pendingTriage}
              </p>
            </div>
            <div>
              <span className="text-slate-500">Verified / Dispatched</span>
              <p className="mt-0.5 font-mono text-base font-bold text-blue-700 tabular-nums">
                {coordinatorStats.activeDispatch}
              </p>
            </div>
            <div>
              <span className="text-slate-500">Active Risk Zones</span>
              <p className="mt-0.5 font-mono text-base font-bold text-red-700 tabular-nums">
                {coordinatorStats.activeZones}
              </p>
            </div>
            <div>
              <span className="text-slate-500">Elevated Sensors</span>
              <p className="mt-0.5 font-mono text-base font-bold text-teal-700 tabular-nums">
                {coordinatorStats.elevatedSensors}/{sensors.length}
              </p>
            </div>
          </div>
        </section>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-900"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Search, City Quick-Jump, Filters & Map Controls */}
      <div className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs sm:p-4">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          {/* Location Search */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleApplySearchFocus();
            }}
            className="flex flex-1 items-center gap-2"
          >
            <div className="relative flex-1 max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search area, city, report ID, or sensor..."
                aria-label="Search map by location"
                className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
            <button
              type="submit"
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Locate
            </button>
          </form>

          {/* Zoom-to-Location, Reset & Mobile Filters Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleZoomToCurrentLocation}
              disabled={locatingUser}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
            >
              {locatingUser ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Compass className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              )}
              <span>My Location</span>
            </button>

            <button
              type="button"
              onClick={handleResetMap}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Map</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileFiltersOpen((prev) => !prev)}
              aria-expanded={mobileFiltersOpen}
              className="inline-flex md:hidden min-h-[40px] items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-blue-800 whitespace-nowrap"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
              </span>
              {mobileFiltersOpen ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {locationMessage && (
          <p className="text-xs text-slate-600">{locationMessage}</p>
        )}

        {/* Horizontal Touch-Friendly City Quick-Jump Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-t border-slate-100 pt-2.5">
          <button
            type="button"
            onClick={() => handleCitySelect('all')}
            className={`min-h-[36px] shrink-0 rounded-xl px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
              selectedCity === 'all'
                ? 'bg-blue-700 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            All Pakistan
          </button>
          {PAKISTAN_CITIES.map((city) => (
            <button
              key={city.id}
              type="button"
              onClick={() => handleCitySelect(city.id)}
              className={`min-h-[36px] shrink-0 rounded-xl px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                selectedCity === city.id
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {city.name}
            </button>
          ))}
        </div>

        {/* Severity, Status, Sensor Filters + Toggleable Layers (Collapsible on Mobile) */}
        <div
          className={`${
            mobileFiltersOpen ? 'flex' : 'hidden md:flex'
          } flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter reports by severity"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as 'All' | SeverityLevel)}
              className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
            >
              <option value="All">All Severities</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Moderate">Moderate</option>
              <option value="Low">Low</option>
            </select>

            <select
              aria-label="Filter reports by workflow status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | ReportStatus)}
              className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
            >
              {REPORT_STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {status === 'All' ? 'All Statuses' : status}
                </option>
              ))}
            </select>

            {(isCoordinator || !isLiveDatabase) && (
              <select
                aria-label="Filter sensor locations"
                value={sensorFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setSensorFilter(val);
                  if (val !== 'all' && val !== 'elevated') {
                    const match = sensors.find((s) => s.id === val);
                    if (match) {
                      setSelectedSensorId(match.id);
                      setSelectedReportId(null);
                      setSelectedAlertId(null);
                      setMobileSheetOpen(true);
                      mapInstanceRef.current?.flyTo([match.lat, match.lng], 13, {
                        duration: 0.7,
                      });
                    }
                  }
                }}
                className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
              >
                <option value="all">All Sensor Sites ({sensors.length})</option>
                <option value="elevated">Elevated Sensors Only</option>
                {sensors.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id} — {s.siteName}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Toggleable Map Layers */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowReports((prev) => !prev)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                showReports
                  ? 'border-blue-300 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reports ({filteredReports.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setShowRiskZones((prev) => !prev)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                showRiskZones
                  ? 'border-red-300 bg-red-50 text-red-900'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Risk Zones ({filteredAlerts.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSensors((prev) => !prev)}
              disabled={isLiveDatabase && !isCoordinator}
              title={
                isLiveDatabase && !isCoordinator
                  ? 'Live sensor nodes require Municipal Coordinator permission under PostgreSQL RLS'
                  : 'Toggle ESP32 sensor markers'
              }
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50 ${
                showSensors && (isCoordinator || !isLiveDatabase)
                  ? 'border-teal-300 bg-teal-50 text-teal-900'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Sensors (
                {isLiveDatabase && !isCoordinator ? 'Restricted' : filteredSensors.length})
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Map + Desktop Side Inspector Split */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-4">
          <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs relative">
            {isLoading && (
              <div className="flex items-center gap-2 border-b border-slate-100 bg-blue-50/70 px-4 py-2 text-xs text-blue-900">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Synchronizing latest markers from PostgreSQL...</span>
              </div>
            )}

            <div className="relative">
              <div
                ref={mapContainerRef}
                className={
                  isCoordinator
                    ? 'h-[min(52vh,430px)] min-h-[280px] w-full sm:h-[560px]'
                    : 'h-[min(48vh,410px)] min-h-[260px] w-full sm:h-[520px]'
                }
                aria-label="Interactive OpenStreetMap showing Pakistan flood reports, risk zones, and sensor nodes"
              />

              {/* Custom Floating Zoom & Quick Re-open Controls */}
              <div className="pointer-events-none absolute right-3 top-3 z-[5] flex flex-col gap-1.5">
                <button
                  type="button"
                  aria-label="Zoom in map"
                  onClick={() => mapInstanceRef.current?.zoomIn()}
                  className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white/95 text-slate-700 shadow-sm backdrop-blur-xs hover:bg-slate-50 active:scale-95"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Zoom out map"
                  onClick={() => mapInstanceRef.current?.zoomOut()}
                  className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white/95 text-slate-700 shadow-sm backdrop-blur-xs hover:bg-slate-50 active:scale-95"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Reset map zoom and filters"
                  onClick={handleResetMap}
                  className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white/95 text-slate-700 shadow-sm backdrop-blur-xs hover:bg-slate-50 active:scale-95"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Mobile Quick Reopen Pill when a marker is selected and sheet is closed */}
              {(selectedReport || selectedSensor || selectedAlert) && !mobileSheetOpen && (
                <div className="pointer-events-none absolute inset-x-3 bottom-3 z-[5] flex justify-center lg:hidden">
                  <button
                    type="button"
                    onClick={() => setMobileSheetOpen(true)}
                    className="pointer-events-auto inline-flex min-h-[40px] items-center gap-2 rounded-full border border-blue-200 bg-white/95 px-4 py-1.5 text-xs font-semibold text-blue-800 shadow-md backdrop-blur-sm active:scale-95"
                  >
                    <MapPin className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                    <span className="truncate max-w-[230px]">{sheetTitle}</span>
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>

            {/* Visible Map Legend */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
              <div className="flex flex-wrap items-center gap-3.5 sm:gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-600" aria-hidden="true" />
                  <span>Critical</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-orange-600" aria-hidden="true" />
                  <span>High</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-yellow-500" aria-hidden="true" />
                  <span>Moderate</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-blue-600" aria-hidden="true" />
                  <span>Low</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-3 w-3 rounded-full border-2 border-dashed border-red-600 bg-red-600/15"
                    aria-hidden="true"
                  />
                  <span>Risk Zone</span>
                </span>
                {(isCoordinator || !isLiveDatabase) && (
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-slate-900 bg-teal-600"
                      aria-hidden="true"
                    />
                    <span>ESP32 Sensor</span>
                  </span>
                )}
              </div>
              <span className="inline-flex items-center gap-1 text-slate-500">
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                <span>OpenStreetMap</span>
              </span>
            </div>
          </div>

          {/* Mobile Matching Reports Quick Strip (since Desktop Side Panel hides on mobile) */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs lg:hidden">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-700">
                Matching Reports ({filteredReports.length})
              </p>
              {filteredReports.length === 0 && (
                <button
                  type="button"
                  onClick={handleResetMap}
                  className="text-xs font-semibold text-blue-700 hover:text-blue-800"
                >
                  Clear Filters
                </button>
              )}
            </div>

            {filteredReports.length === 0 ? (
              <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50 p-4 text-center text-xs leading-relaxed text-slate-500">
                {reports.length === 0 && isLiveDatabase && !isCoordinator
                  ? 'You have no submitted reports on the map yet. Live mode shows only your own reports. City hazard alerts still appear as risk zones.'
                  : 'No flood reports match the active map filters.'}
              </div>
            ) : (
              <div className="mt-2.5 space-y-1.5 max-h-56 overflow-y-auto">
                {filteredReports.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setSelectedReportId(r.id);
                      setSelectedAlertId(null);
                      setSelectedSensorId(null);
                      setMobileSheetOpen(true);
                      mapInstanceRef.current?.flyTo([r.lat, r.lng], 13, { duration: 0.6 });
                    }}
                    className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                      selectedReportId === r.id
                        ? 'bg-blue-50 text-blue-900 ring-1 ring-blue-200'
                        : 'bg-slate-50/70 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="truncate font-medium pr-2">
                      {r.cityName} · {r.neighborhood}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-slate-600 shrink-0 tabular-nums">
                      {r.severity}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Desktop Side Panel (Preserved for lg+ viewports) */}
        <aside className="hidden lg:block lg:col-span-4">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            {renderInspectorDetails()}

            {/* Quick Matching List below Desktop Inspector */}
            <div className="mt-6 border-t border-slate-200 pt-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700">
                  Matching Reports ({filteredReports.length})
                </p>
                {filteredReports.length === 0 && (
                  <button
                    type="button"
                    onClick={handleResetMap}
                    className="text-[11px] font-semibold text-blue-700 hover:text-blue-800"
                  >
                    Clear Filters
                  </button>
                )}
              </div>

              {filteredReports.length === 0 ? (
                <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50 p-4 text-center text-xs text-slate-500">
                  <ShieldAlert className="mx-auto h-5 w-5 text-slate-300" aria-hidden="true" />
                  <p className="mt-1.5">
                    {reports.length === 0 && isLiveDatabase && !isCoordinator
                      ? 'You have no submitted reports on the map yet. Live mode shows only your own reports. City hazard alerts still appear as risk zones.'
                      : 'No flood reports match the active map filters.'}
                  </p>
                </div>
              ) : (
                <div className="mt-2.5 max-h-52 space-y-1.5 overflow-y-auto pr-1">
                  {filteredReports.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setSelectedReportId(r.id);
                        setSelectedAlertId(null);
                        setSelectedSensorId(null);
                        mapInstanceRef.current?.flyTo([r.lat, r.lng], 13, { duration: 0.6 });
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition-colors ${
                        selectedReportId === r.id
                          ? 'bg-blue-50 text-blue-900'
                          : 'hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <span className="truncate font-medium pr-2">
                        {r.cityName} · {r.neighborhood}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
                        {r.severity}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile-Style Bottom Sheet for Selected Marker (< lg viewports only) */}
      {mobileSheetOpen && (selectedReport || selectedSensor || selectedAlert) && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={sheetTitle}
        >
          {/* Backdrop */}
          <button
            type="button"
            aria-label="Close marker details sheet"
            onClick={() => setMobileSheetOpen(false)}
            className="absolute inset-0 bg-slate-900/45 backdrop-blur-[1px]"
          />

          {/* Slide-Up Bottom Sheet */}
          <div className="floodlens-sheet-enter relative z-10 flex max-h-[min(82vh,calc(100dvh-4.5rem))] flex-col rounded-t-3xl border-t border-slate-200 bg-white shadow-2xl">
            <div className="flex flex-col items-center border-b border-slate-100 px-5 pb-3 pt-2.5">
              <span
                aria-hidden="true"
                className="h-1.5 w-10 rounded-full bg-slate-300"
              />
              <div className="mt-2 flex w-full items-center justify-between gap-2">
                <p className="truncate text-xs font-semibold text-blue-800">{sheetTitle}</p>
                <button
                  type="button"
                  onClick={() => setMobileSheetOpen(false)}
                  aria-label="Close bottom sheet"
                  className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto px-5 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              {renderInspectorDetails()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
