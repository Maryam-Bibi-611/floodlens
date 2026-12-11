import {
  CityInfo,
  DemoSampleImage,
  Esp32SensorNode,
  FloodReport,
  HazardAlert,
} from '../types/floodlens';

export const HERO_IMAGE_URL = '/src/assets/images/hero_lahore_urban_rain_1796792117527.jpg';

export const PAKISTAN_CITIES: CityInfo[] = [
  {
    id: 'lahore',
    name: 'Lahore',
    province: 'Punjab',
    lat: 31.5204,
    lng: 74.3587,
    zoom: 12,
    drainageAuthority: 'WASA Lahore (Demo Reference)',
  },
  {
    id: 'karachi',
    name: 'Karachi',
    province: 'Sindh',
    lat: 24.8607,
    lng: 67.0011,
    zoom: 12,
    drainageAuthority: 'KWSB / DMC Storm Cell (Demo Reference)',
  },
  {
    id: 'rawalpindi',
    name: 'Rawalpindi',
    province: 'Punjab',
    lat: 33.5651,
    lng: 73.0169,
    zoom: 12,
    drainageAuthority: 'WASA Rawalpindi / Nallah Lai Watch (Demo Reference)',
  },
  {
    id: 'islamabad',
    name: 'Islamabad',
    province: 'ICT',
    lat: 33.6844,
    lng: 73.0479,
    zoom: 12,
    drainageAuthority: 'CDA Sanitation & Drainage (Demo Reference)',
  },
  {
    id: 'peshawar',
    name: 'Peshawar',
    province: 'Khyber Pakhtunkhwa',
    lat: 34.0151,
    lng: 71.5249,
    zoom: 12,
    drainageAuthority: 'WSSP Peshawar (Demo Reference)',
  },
  {
    id: 'multan',
    name: 'Multan',
    province: 'Punjab',
    lat: 30.1575,
    lng: 71.5249,
    zoom: 12,
    drainageAuthority: 'WASA Multan (Demo Reference)',
  },
];

export const DEMO_SAMPLE_IMAGES: DemoSampleImage[] = [
  {
    id: 'sample-karachi-underpass',
    label: 'Demo Sample 01 — Urban Underpass Waterlogging',
    cityName: 'Karachi (Sample)',
    imageUrl: '/src/assets/images/sample_karachi_waterlogging_1796792118643.jpg',
    description: 'Demonstration street underpass scene with standing murky rainwater across traffic lanes.',
    precomputedAnalysis: {
      waterloggingDetected: true,
      severity: 'High',
      confidencePercent: 94,
      estimatedWaterDepth: '25–38 cm (wheel-hub / ankle-to-shin level)',
      drainageBlockageRisk: 'High',
      surfaceIndicators: [
        'Standing turbid water covering full underpass carriageway',
        'Submerged road markings and curb edges',
        'Motorcycles and compact vehicles navigating reduced clearance',
      ],
      recommendedAction:
        'Flag underpass for traffic diversion, dispatch suction pump unit, and warn low-clearance vehicles.',
      summary:
        'Demonstration sample indicates significant water accumulation inside a recessed urban underpass. Standing depth impairs small vehicles and indicates overwhelmed storm drainage.',
      sourceMode: 'demo-sample',
      analyzedAt: '2026-12-08T19:40:00Z',
    },
  },
  {
    id: 'sample-lahore-grate',
    label: 'Demo Sample 02 — Partially Blocked Curb Drain',
    cityName: 'Lahore (Sample)',
    imageUrl: '/src/assets/images/sample_lahore_drainage_1796792118345.jpg',
    description: 'Demonstration neighborhood road showing leaf debris around a storm drain grate with curb pooling.',
    precomputedAnalysis: {
      waterloggingDetected: true,
      severity: 'Moderate',
      confidencePercent: 89,
      estimatedWaterDepth: '8–16 cm along curb channel',
      drainageBlockageRisk: 'Moderate',
      surfaceIndicators: [
        'Organic leaf litter partially obstructing steel catch-basin grate',
        'Localized rainwater ponding along sidewalk curb',
        'Main traffic crown remains passable',
      ],
      recommendedAction:
        'Schedule manual grate clearing crew to restore intake capacity before subsequent rainfall.',
      summary:
        'Demonstration sample shows localized curb-side pooling caused by partial surface debris over the storm inlet. Traffic lanes remain navigable with caution.',
      sourceMode: 'demo-sample',
      analyzedAt: '2026-12-08T19:15:00Z',
    },
  },
  {
    id: 'sample-islamabad-clear',
    label: 'Demo Sample 03 — Clear Post-Rain Arterial Drain',
    cityName: 'Islamabad (Sample)',
    imageUrl: '/src/assets/images/sample_clear_street_1796792118725.jpg',
    description: 'Demonstration arterial corridor after rain with damp asphalt and unobstructed curb drainage.',
    precomputedAnalysis: {
      waterloggingDetected: false,
      severity: 'None',
      confidencePercent: 96,
      estimatedWaterDepth: '0 cm (damp pavement only)',
      drainageBlockageRisk: 'Low',
      surfaceIndicators: [
        'Open concrete curb drainage grates with clear flow path',
        'No standing water across lane markings',
        'Normal unobstructed vehicle movement',
      ],
      recommendedAction:
        'No intervention required; retain as baseline reference for corridor drainage health.',
      summary:
        'Demonstration sample depicts damp post-rainfall road conditions without standing water or surface ponding. Storm grates appear clear and functional.',
      sourceMode: 'demo-sample',
      analyzedAt: '2026-12-08T18:50:00Z',
    },
  },
];

export function generateUniqueReportId(existingIds: string[] = []): string {
  const existingSet = new Set(existingIds);
  const now = new Date();
  const datePart = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(
    2,
    '0'
  )}${String(now.getUTCDate()).padStart(2, '0')}`;

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const entropy =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()
        : `${Date.now().toString(36).slice(-4)}${Math.random()
            .toString(36)
            .slice(2, 4)}`.toUpperCase();
    const candidate = `FL-${datePart}-${entropy}`;
    if (!existingSet.has(candidate)) {
      return candidate;
    }
  }
  return `FL-${datePart}-${Date.now().toString(36).toUpperCase()}`;
}

export function normalizeFloodReport(raw: Partial<FloodReport>): FloodReport {
  const submittedAt =
    raw.submittedAt || raw.timestamp || new Date().toISOString();
  const status = raw.status || 'Submitted';
  const reporterName = raw.reporterName || 'Community Reporter (Legacy)';
  const cityId = raw.cityId || 'lahore';
  const cityObj = PAKISTAN_CITIES.find((c) => c.id === cityId) || PAKISTAN_CITIES[0];

  const fallbackHistory: FloodReport['statusHistory'] = [
    {
      status: 'Submitted',
      timestamp: submittedAt,
      actorName: reporterName,
      actorRole: 'Citizen Reporter',
      note: 'Report logged into FloodLens.',
    },
  ];

  if (status !== 'Submitted') {
    fallbackHistory.push({
      status,
      timestamp: raw.timestamp || submittedAt,
      actorName: 'Demo Coordinator',
      actorRole: 'Municipal Coordinator',
      note: `Migrated status (${status}).`,
    });
  }

  return {
    id: raw.id || generateUniqueReportId(),
    title: raw.title || 'Untitled Waterlogging Report',
    cityId,
    cityName: raw.cityName || cityObj.name,
    neighborhood: raw.neighborhood || 'Unspecified Area',
    lat: typeof raw.lat === 'number' && Number.isFinite(raw.lat) ? raw.lat : cityObj.lat,
    lng: typeof raw.lng === 'number' && Number.isFinite(raw.lng) ? raw.lng : cityObj.lng,
    severity: raw.severity || 'Moderate',
    status,
    estimatedDepthCm:
      typeof raw.estimatedDepthCm === 'number' && Number.isFinite(raw.estimatedDepthCm)
        ? raw.estimatedDepthCm
        : 15,
    description: raw.description || '',
    reporterName,
    reporterEmail: raw.reporterEmail || raw.reporterUser?.email,
    reporterUser: raw.reporterUser || {
      name: reporterName,
      email: raw.reporterEmail || 'legacy@floodlens.pk',
      city: cityId,
      role: 'Citizen Reporter',
    },
    submittedAt,
    timestamp: raw.timestamp || submittedAt,
    statusHistory:
      Array.isArray(raw.statusHistory) && raw.statusHistory.length > 0
        ? raw.statusHistory
        : fallbackHistory,
    municipalResponse: raw.municipalResponse || {},
    imageUrl: raw.imageUrl,
    imageCaption: raw.imageCaption,
    isDemoData: raw.isDemoData ?? true,
    aiSummary: raw.aiSummary,
    aiConfidence: raw.aiConfidence,
  };
}

export const INITIAL_DEMO_REPORTS: FloodReport[] = [
  {
    id: 'FL-DEMO-1042',
    title: 'Underpass water accumulation near Liaquatabad / Gharibabad',
    cityId: 'karachi',
    cityName: 'Karachi',
    neighborhood: 'Liaquatabad Underpass',
    lat: 24.9056,
    lng: 67.0475,
    severity: 'Critical',
    status: 'Dispatched',
    estimatedDepthCm: 42,
    description:
      'Demonstration record: Heavy runoff pooling in lower underpass dip. Motorcycles stalling near center lane; two-way bottleneck reported by commuters.',
    reporterName: 'A. Siddiqui (Demo)',
    reporterEmail: 'a.siddiqui@floodlens.pk',
    reporterUser: {
      name: 'A. Siddiqui (Demo)',
      email: 'a.siddiqui@floodlens.pk',
      city: 'karachi',
      role: 'Citizen Reporter',
    },
    submittedAt: '2026-12-08T19:12:00Z',
    timestamp: '2026-12-08T19:45:00Z',
    statusHistory: [
      {
        status: 'Submitted',
        timestamp: '2026-12-08T19:12:00Z',
        actorName: 'A. Siddiqui (Demo)',
        actorRole: 'Citizen Reporter',
        note: 'Initial citizen report with underpass photograph.',
      },
      {
        status: 'Under Review',
        timestamp: '2026-12-08T19:20:00Z',
        actorName: 'KWSB Duty Desk (Demo)',
        actorRole: 'Municipal Coordinator',
        note: 'Cross-checked against nearby ESP32-KHI-02 sump readings.',
      },
      {
        status: 'Verified',
        timestamp: '2026-12-08T19:32:00Z',
        actorName: 'KWSB Duty Desk (Demo)',
        actorRole: 'Municipal Coordinator',
        note: 'Confirmed 40+ cm accumulation across recessed carriageway.',
      },
      {
        status: 'Dispatched',
        timestamp: '2026-12-08T19:45:00Z',
        actorName: 'KWSB Duty Desk (Demo)',
        actorRole: 'Municipal Coordinator',
        note: 'Dewatering pump truck deployed via Gharibabad ramp.',
      },
    ],
    municipalResponse: {
      assignedTeam: 'KWSB Central Suction Unit 04 (Demo)',
      verificationDate: '2026-12-08T19:32:00Z',
      municipalRemarks:
        'Traffic diversion requested at Liaquatabad approach; mobile dewatering unit en route.',
    },
    imageUrl: '/src/assets/images/sample_karachi_waterlogging_1796792118643.jpg',
    imageCaption: 'Demonstration sample image — Karachi underpass waterlogging',
    isDemoData: true,
    aiSummary:
      'Vision check flagged high-depth standing water across full underpass width (94% demo confidence).',
    aiConfidence: 94,
  },
  {
    id: 'FL-DEMO-1041',
    title: 'Blocked storm drain grate and curb pooling on Temple Road',
    cityId: 'lahore',
    cityName: 'Lahore',
    neighborhood: 'Laxmi Chowk / Temple Road',
    lat: 31.5648,
    lng: 74.3249,
    severity: 'Moderate',
    status: 'Verified',
    estimatedDepthCm: 14,
    description:
      'Demonstration record: Curb-side ponding extending 40 meters east of intersection due to solid waste and leaves obstructing storm grate.',
    reporterName: 'M. Tariq (Demo)',
    reporterEmail: 'm.tariq@floodlens.pk',
    reporterUser: {
      name: 'M. Tariq (Demo)',
      email: 'm.tariq@floodlens.pk',
      city: 'lahore',
      role: 'Citizen Reporter',
    },
    submittedAt: '2026-12-08T18:48:00Z',
    timestamp: '2026-12-08T19:10:00Z',
    statusHistory: [
      {
        status: 'Submitted',
        timestamp: '2026-12-08T18:48:00Z',
        actorName: 'M. Tariq (Demo)',
        actorRole: 'Citizen Reporter',
        note: 'Submitted curb pooling photo.',
      },
      {
        status: 'Under Review',
        timestamp: '2026-12-08T18:59:00Z',
        actorName: 'WASA Lahore Coordinator (Demo)',
        actorRole: 'Municipal Coordinator',
      },
      {
        status: 'Verified',
        timestamp: '2026-12-08T19:10:00Z',
        actorName: 'WASA Lahore Coordinator (Demo)',
        actorRole: 'Municipal Coordinator',
        note: 'Confirmed grate blockage requiring manual clearing crew.',
      },
    ],
    municipalResponse: {
      assignedTeam: 'WASA Gulberg-Data Zone Drain Crew 2 (Demo)',
      verificationDate: '2026-12-08T19:10:00Z',
      municipalRemarks:
        'Queued for inlet screen desilting and solid waste removal.',
    },
    imageUrl: '/src/assets/images/sample_lahore_drainage_1796792118345.jpg',
    imageCaption: 'Demonstration sample image — Lahore clogged storm inlet',
    isDemoData: true,
    aiSummary: 'Curb ponding (8–16 cm) with partial grate obstruction detected.',
    aiConfidence: 89,
  },
  {
    id: 'FL-DEMO-1040',
    title: 'Nallah Lai embankment runoff near Gawalmandi Bridge',
    cityId: 'rawalpindi',
    cityName: 'Rawalpindi',
    neighborhood: 'Gawalmandi / Committee Chowk',
    lat: 33.6007,
    lng: 73.0679,
    severity: 'High',
    status: 'Verified',
    estimatedDepthCm: 28,
    description:
      'Demonstration record: Surface backflow from roadside culvert slowing traffic along low-lying service road adjacent to bridge.',
    reporterName: 'S. Raza (Demo)',
    reporterEmail: 's.raza@floodlens.pk',
    reporterUser: {
      name: 'S. Raza (Demo)',
      email: 's.raza@floodlens.pk',
      city: 'rawalpindi',
      role: 'Citizen Reporter',
    },
    submittedAt: '2026-12-08T18:05:00Z',
    timestamp: '2026-12-08T18:22:00Z',
    statusHistory: [
      {
        status: 'Submitted',
        timestamp: '2026-12-08T18:05:00Z',
        actorName: 'S. Raza (Demo)',
        actorRole: 'Citizen Reporter',
      },
      {
        status: 'Verified',
        timestamp: '2026-12-08T18:22:00Z',
        actorName: 'WASA Rawalpindi Desk (Demo)',
        actorRole: 'Municipal Coordinator',
        note: 'Corroborated with ESP32-RWP-01 culvert warning.',
      },
    ],
    municipalResponse: {
      assignedTeam: 'WASA Nallah Lai Rapid Team (Demo)',
      verificationDate: '2026-12-08T18:22:00Z',
      municipalRemarks: 'Service road culvert outlet under inspection.',
    },
    isDemoData: true,
    aiSummary: 'Awaiting photo upload; corroborated by nearby simulated ESP32-RWP-01 threshold alert.',
  },
  {
    id: 'FL-DEMO-1039',
    title: 'Standing water outside University Road BRT station',
    cityId: 'peshawar',
    cityName: 'Peshawar',
    neighborhood: 'University Town',
    lat: 34.0008,
    lng: 71.4847,
    severity: 'Moderate',
    status: 'Under Review',
    estimatedDepthCm: 18,
    description:
      'Demonstration record: Pedestrian crossing submerged up to curb height following afternoon downpour; drainage channel clearing requested.',
    reporterName: 'K. Afridi (Demo)',
    reporterEmail: 'k.afridi@floodlens.pk',
    reporterUser: {
      name: 'K. Afridi (Demo)',
      email: 'k.afridi@floodlens.pk',
      city: 'peshawar',
      role: 'Citizen Reporter',
    },
    submittedAt: '2026-12-08T17:25:00Z',
    timestamp: '2026-12-08T17:35:00Z',
    statusHistory: [
      {
        status: 'Submitted',
        timestamp: '2026-12-08T17:25:00Z',
        actorName: 'K. Afridi (Demo)',
        actorRole: 'Citizen Reporter',
      },
      {
        status: 'Under Review',
        timestamp: '2026-12-08T17:35:00Z',
        actorName: 'WSSP Operations (Demo)',
        actorRole: 'Municipal Coordinator',
        note: 'Assigned to zone supervisor for visual verification.',
      },
    ],
    municipalResponse: {
      municipalRemarks: 'Reviewing BRT corridor drainage intake status.',
    },
    isDemoData: true,
  },
  {
    id: 'FL-DEMO-1038',
    title: 'Shahrah-e-Faisal Nursery Flyover service lane ponding',
    cityId: 'karachi',
    cityName: 'Karachi',
    neighborhood: 'PECHS Block 6 / Nursery',
    lat: 24.8617,
    lng: 67.0672,
    severity: 'High',
    status: 'Submitted',
    estimatedDepthCm: 26,
    description:
      'Demonstration record: Eastbound service lane flooded along 120m stretch; main flyover deck remains clear.',
    reporterName: 'Ayesha Khan',
    reporterEmail: 'ayesha.khan@floodlens.pk',
    reporterUser: {
      name: 'Ayesha Khan',
      email: 'ayesha.khan@floodlens.pk',
      city: 'karachi',
      role: 'Citizen Reporter',
    },
    submittedAt: '2026-12-08T16:50:00Z',
    timestamp: '2026-12-08T16:50:00Z',
    statusHistory: [
      {
        status: 'Submitted',
        timestamp: '2026-12-08T16:50:00Z',
        actorName: 'Ayesha Khan',
        actorRole: 'Citizen Reporter',
        note: 'Report submitted for coordinator review.',
      },
    ],
    municipalResponse: {},
    isDemoData: true,
  },
  {
    id: 'FL-DEMO-1037',
    title: 'Sector G-9 / Kashmir Highway drainage clearance check',
    cityId: 'islamabad',
    cityName: 'Islamabad',
    neighborhood: 'Sector G-9 / Srinagar Highway',
    lat: 33.6884,
    lng: 73.0352,
    severity: 'Low',
    status: 'Resolved',
    estimatedDepthCm: 4,
    description:
      'Demonstration record: Earlier minor pooling cleared within 35 minutes after municipal crew cleared inlet screen.',
    reporterName: 'Z. Malik (Demo)',
    reporterEmail: 'z.malik@floodlens.pk',
    reporterUser: {
      name: 'Z. Malik (Demo)',
      email: 'z.malik@floodlens.pk',
      city: 'islamabad',
      role: 'Citizen Reporter',
    },
    submittedAt: '2026-12-08T14:20:00Z',
    timestamp: '2026-12-08T15:18:00Z',
    statusHistory: [
      {
        status: 'Submitted',
        timestamp: '2026-12-08T14:20:00Z',
        actorName: 'Z. Malik (Demo)',
        actorRole: 'Citizen Reporter',
      },
      {
        status: 'Under Review',
        timestamp: '2026-12-08T14:30:00Z',
        actorName: 'CDA Drainage Cell (Demo)',
        actorRole: 'Municipal Coordinator',
      },
      {
        status: 'Verified',
        timestamp: '2026-12-08T14:38:00Z',
        actorName: 'CDA Drainage Cell (Demo)',
        actorRole: 'Municipal Coordinator',
      },
      {
        status: 'Dispatched',
        timestamp: '2026-12-08T14:46:00Z',
        actorName: 'CDA Drainage Cell (Demo)',
        actorRole: 'Municipal Coordinator',
        note: 'Sanitation team dispatched to Sector G-9 curb drain.',
      },
      {
        status: 'Resolved',
        timestamp: '2026-12-08T15:18:00Z',
        actorName: 'CDA Drainage Cell (Demo)',
        actorRole: 'Municipal Coordinator',
        note: 'Inlet grates cleared; road surface open.',
      },
    ],
    municipalResponse: {
      assignedTeam: 'CDA Sector G-9 Drainage Squad (Demo)',
      verificationDate: '2026-12-08T14:38:00Z',
      resolutionDate: '2026-12-08T15:18:00Z',
      municipalRemarks: 'Minor leaf blockage near greenbelt catch basin.',
      resolutionNotes:
        'Debris cleared and post-clearance photo confirmed normal runoff flow.',
    },
    imageUrl: '/src/assets/images/sample_clear_street_1796792118725.jpg',
    imageCaption: 'Demonstration sample image — Cleared arterial drainage',
    isDemoData: true,
    aiSummary: 'No active waterlogging detected; open drainage grates confirmed.',
    aiConfidence: 96,
  },
  {
    id: 'FL-DEMO-1036',
    title: 'Bosan Road depression rainwater collection',
    cityId: 'multan',
    cityName: 'Multan',
    neighborhood: 'Bosan Road / Gulgasht',
    lat: 30.2054,
    lng: 71.4712,
    severity: 'Moderate',
    status: 'Rejected',
    estimatedDepthCm: 15,
    description:
      'Demonstration record: Shallow rainwater accumulation near commercial market entrance; duplicate of earlier municipal maintenance ticket.',
    reporterName: 'H. Gillani (Demo)',
    reporterEmail: 'h.gillani@floodlens.pk',
    reporterUser: {
      name: 'H. Gillani (Demo)',
      email: 'h.gillani@floodlens.pk',
      city: 'multan',
      role: 'Citizen Reporter',
    },
    submittedAt: '2026-12-08T14:05:00Z',
    timestamp: '2026-12-08T14:25:00Z',
    statusHistory: [
      {
        status: 'Submitted',
        timestamp: '2026-12-08T14:05:00Z',
        actorName: 'H. Gillani (Demo)',
        actorRole: 'Citizen Reporter',
      },
      {
        status: 'Under Review',
        timestamp: '2026-12-08T14:15:00Z',
        actorName: 'WASA Multan Desk (Demo)',
        actorRole: 'Municipal Coordinator',
      },
      {
        status: 'Rejected',
        timestamp: '2026-12-08T14:25:00Z',
        actorName: 'WASA Multan Desk (Demo)',
        actorRole: 'Municipal Coordinator',
        note: 'Closed as duplicate / routine dampness outside flood threshold.',
      },
    ],
    municipalResponse: {
      municipalRemarks:
        'Field inspector noted minor puddle already covered under scheduled Bosan Road sweeping.',
    },
    isDemoData: true,
  },
];

export const DEFAULT_REPORT_ALERT_THRESHOLDS = {
  advisoryMinDepthCm: 15,
  warningMinDepthCm: 25,
  emergencyMinDepthCm: 40,
};

export const INITIAL_DEMO_ALERTS: HazardAlert[] = [
  {
    id: 'ALT-DEMO-301',
    title: 'Underpass Submergence Hazard — Avoid Low-Clearance Entry',
    cityId: 'karachi',
    cityName: 'Karachi',
    area: 'Liaquatabad & Shahrah-e-Faisal Service Lanes',
    level: 'Emergency',
    status: 'Active',
    latitude: 24.9056,
    longitude: 67.0475,
    issuedAt: '2026-12-08T19:50:00Z',
    expiresAt: '2026-12-09T01:50:00Z',
    affectedRoutes: ['Liaquatabad Underpass', 'Nursery Eastbound Service Road'],
    guidance:
      'Use elevated flyover lanes where available. Avoid driving sedans or motorcycles through submerged underpass approaches.',
    sourceLabel: 'Demonstration Community Alert (3 sample reports)',
    sourceType: 'report',
    sourceRefId: 'FL-DEMO-1042',
    reportCount: 3,
    history: [
      {
        action: 'Auto-Generated',
        timestamp: '2026-12-08T19:32:00Z',
        actorName: 'Alert Engine (Demo)',
        actorRole: 'Automation Engine',
        level: 'Warning',
        note: 'Verified report FL-DEMO-1042 exceeded 25 cm warning threshold.',
      },
      {
        action: 'Escalated',
        timestamp: '2026-12-08T19:50:00Z',
        actorName: 'Alert Engine (Demo)',
        actorRole: 'Automation Engine',
        level: 'Emergency',
        note: 'Depth reached 42 cm (above 40 cm emergency threshold).',
      },
    ],
    isDemoData: true,
  },
  {
    id: 'ALT-DEMO-302',
    title: 'Nallah Lai Culvert Runoff & Service Road Advisory',
    cityId: 'rawalpindi',
    cityName: 'Rawalpindi',
    area: 'Gawalmandi Bridge & Committee Chowk Corridor',
    level: 'Warning',
    status: 'Acknowledged',
    latitude: 33.6012,
    longitude: 73.0685,
    issuedAt: '2026-12-08T18:30:00Z',
    expiresAt: '2026-12-08T23:30:00Z',
    affectedRoutes: ['Gawalmandi Link Road', 'Committee Chowk Underpass Ramp'],
    guidance:
      'Monitor local drainage levels before crossing low-lying bridges. Simulated ESP32-RWP-01 node is above warning threshold.',
    sourceLabel: 'Demonstration Sensor + Citizen Corroboration',
    sourceType: 'sensor',
    sourceRefId: 'ESP32-RWP-01',
    reportCount: 2,
    acknowledgedBy: 'WASA Rawalpindi Desk (Demo)',
    acknowledgedAt: '2026-12-08T18:45:00Z',
    history: [
      {
        action: 'Auto-Generated',
        timestamp: '2026-12-08T18:30:00Z',
        actorName: 'Alert Engine (Demo)',
        actorRole: 'Automation Engine',
        level: 'Warning',
        note: 'Simulated sensor ESP32-RWP-01 crossed 22 cm warning threshold.',
      },
      {
        action: 'Acknowledged',
        timestamp: '2026-12-08T18:45:00Z',
        actorName: 'WASA Rawalpindi Desk (Demo)',
        actorRole: 'Municipal Coordinator',
        level: 'Warning',
        note: 'Field team dispatched for culvert monitoring.',
      },
    ],
    isDemoData: true,
  },
  {
    id: 'ALT-DEMO-303',
    title: 'Drainage Inlet Blockage & Localized Curb Pooling',
    cityId: 'lahore',
    cityName: 'Lahore',
    area: 'Laxmi Chowk / Temple Road / Hall Road',
    level: 'Warning',
    status: 'Active',
    latitude: 31.5648,
    longitude: 74.3249,
    issuedAt: '2026-12-08T19:18:00Z',
    expiresAt: '2026-12-08T22:45:00Z',
    affectedRoutes: ['Temple Road Eastbound Curb', 'Laxmi Chowk Intersection'],
    guidance:
      'Expect 10–15 minute traffic slowdowns along curb lanes. Pedestrians advised to watch for obscured manhole covers.',
    sourceLabel: 'Demonstration Community Verification',
    sourceType: 'report',
    sourceRefId: 'FL-DEMO-1041',
    reportCount: 2,
    history: [
      {
        action: 'Auto-Generated',
        timestamp: '2026-12-08T19:18:00Z',
        actorName: 'Alert Engine (Demo)',
        actorRole: 'Automation Engine',
        level: 'Warning',
        note: 'Triggered from verified Temple Road drainage report.',
      },
    ],
    isDemoData: true,
  },
  {
    id: 'ALT-DEMO-304',
    title: 'Moderate Runoff Watch — University Road Corridor',
    cityId: 'peshawar',
    cityName: 'Peshawar',
    area: 'University Town & Abdara Road',
    level: 'Advisory',
    status: 'Resolved',
    latitude: 34.0008,
    longitude: 71.4847,
    issuedAt: '2026-12-08T17:45:00Z',
    expiresAt: '2026-12-08T22:00:00Z',
    affectedRoutes: ['University Road Pedestrian Crossing'],
    guidance:
      'Use designated BRT pedestrian overpasses until curb drainage clears.',
    sourceLabel: 'Demonstration Citizen Report',
    sourceType: 'report',
    sourceRefId: 'FL-DEMO-1039',
    reportCount: 1,
    resolvedBy: 'WSSP Operations (Demo)',
    resolvedAt: '2026-12-08T20:10:00Z',
    history: [
      {
        action: 'Auto-Generated',
        timestamp: '2026-12-08T17:45:00Z',
        actorName: 'Alert Engine (Demo)',
        actorRole: 'Automation Engine',
        level: 'Advisory',
        note: 'Advisory threshold crossed along BRT roadside drain.',
      },
      {
        action: 'Resolved',
        timestamp: '2026-12-08T20:10:00Z',
        actorName: 'WSSP Operations (Demo)',
        actorRole: 'Municipal Coordinator',
        level: 'Advisory',
        note: 'Runoff subsided after inlet screen clearing.',
      },
    ],
    isDemoData: true,
  },
];

export const INITIAL_ESP32_SENSORS: Esp32SensorNode[] = [
  {
    id: 'ESP32-KHI-02',
    hardwareModel: 'ESP32-WROOM-32 + JSN-SR04T',
    sensorType: 'Ultrasonic Water Depth & Rain Gauge',
    cityId: 'karachi',
    cityName: 'Karachi',
    siteName: 'Liaquatabad Underpass Sump',
    lat: 24.9061,
    lng: 67.0482,
    waterLevelCm: 41.8,
    advisoryThresholdCm: 12,
    warningThresholdCm: 20,
    criticalThresholdCm: 35,
    rainfallMmHr: 34.2,
    flowRateLMin: 185,
    batteryVoltage: 3.92,
    rssiDbm: -68,
    status: 'Critical',
    lastPacketAt: '2026-12-08T20:52:10Z',
    historyCm: [12, 16, 22, 29, 34, 38, 41.8],
    isSimulated: true,
  },
  {
    id: 'ESP32-RWP-01',
    hardwareModel: 'ESP32-S3 + Ultrasonic + YF-S201',
    sensorType: 'Nallah Culvert Depth & Flow',
    cityId: 'rawalpindi',
    cityName: 'Rawalpindi',
    siteName: 'Gawalmandi Bridge Culvert',
    lat: 33.6012,
    lng: 73.0685,
    waterLevelCm: 27.4,
    advisoryThresholdCm: 14,
    warningThresholdCm: 22,
    criticalThresholdCm: 38,
    rainfallMmHr: 21.5,
    flowRateLMin: 240,
    batteryVoltage: 4.05,
    rssiDbm: -74,
    status: 'Warning',
    lastPacketAt: '2026-12-08T20:51:45Z',
    historyCm: [9, 11, 14, 18, 22, 25, 27.4],
    isSimulated: true,
  },
  {
    id: 'ESP32-LHR-01',
    hardwareModel: 'ESP32-WROOM-32 + JSN-SR04T',
    sensorType: 'Storm Grate Level Monitor',
    cityId: 'lahore',
    cityName: 'Lahore',
    siteName: 'Laxmi Chowk Catch Basin',
    lat: 31.5653,
    lng: 74.3254,
    waterLevelCm: 15.2,
    advisoryThresholdCm: 10,
    warningThresholdCm: 18,
    criticalThresholdCm: 32,
    rainfallMmHr: 12.8,
    flowRateLMin: 96,
    batteryVoltage: 4.11,
    rssiDbm: -63,
    status: 'Advisory',
    lastPacketAt: '2026-12-08T20:52:02Z',
    historyCm: [4, 6, 8, 11, 13, 14, 15.2],
    isSimulated: true,
  },
  {
    id: 'ESP32-ISB-01',
    hardwareModel: 'ESP32-WROOM-32 + Tipping Bucket',
    sensorType: 'Arterial Culvert & Rainfall Node',
    cityId: 'islamabad',
    cityName: 'Islamabad',
    siteName: 'Zero Point Interchange Drain',
    lat: 33.6938,
    lng: 73.0652,
    waterLevelCm: 5.1,
    advisoryThresholdCm: 12,
    warningThresholdCm: 20,
    criticalThresholdCm: 35,
    rainfallMmHr: 3.4,
    flowRateLMin: 48,
    batteryVoltage: 4.18,
    rssiDbm: -61,
    status: 'Nominal',
    lastPacketAt: '2026-12-08T20:51:58Z',
    historyCm: [2, 3, 4, 6, 6, 5.5, 5.1],
    isSimulated: true,
  },
  {
    id: 'ESP32-PSH-01',
    hardwareModel: 'ESP32-C3 + Float & Ultrasonic',
    sensorType: 'Roadside Channel Depth',
    cityId: 'peshawar',
    cityName: 'Peshawar',
    siteName: 'University Road BRT Drain',
    lat: 34.0014,
    lng: 71.4855,
    waterLevelCm: 19.6,
    advisoryThresholdCm: 12,
    warningThresholdCm: 18,
    criticalThresholdCm: 30,
    rainfallMmHr: 16.0,
    flowRateLMin: 112,
    batteryVoltage: 3.84,
    rssiDbm: -79,
    status: 'Warning',
    lastPacketAt: '2026-12-08T20:50:40Z',
    historyCm: [7, 9, 12, 14, 16, 18, 19.6],
    isSimulated: true,
  },
];

export function formatRelativeTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString('en-PK', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}
