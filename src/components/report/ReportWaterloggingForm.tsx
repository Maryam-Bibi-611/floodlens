import React, { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Crosshair,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  DEMO_SAMPLE_IMAGES,
  PAKISTAN_CITIES,
  formatRelativeTimestamp,
  generateUniqueReportId,
} from '../../data/demoData';
import { getAccessToken } from '../../services/supabaseService';
import {
  AiAnalysisResult,
  AppView,
  CityId,
  FloodReport,
  SeverityLevel,
  UserProfile,
} from '../../types/floodlens';
import { DemoBanner } from '../common/DemoBanner';
import { ScreenHero } from '../common/ScreenHero';
import { SeverityIndicator } from '../common/SeverityBadge';

interface ReportWaterloggingFormProps {
  user: UserProfile;
  existingReportIds: string[];
  prefilledAnalysis?: {
    imageUrl: string;
    analysis: AiAnalysisResult;
  } | null;
  onClearPrefill: () => void;
  onSubmitReport: (
    report: FloodReport,
    aiAnalysis?: AiAnalysisResult | null
  ) => Promise<void> | void;
  onNavigate: (view: AppView) => void;
  isLiveDatabase?: boolean;
}

async function compressImageFile(file: File): Promise<{ dataUrl: string; mimeType: string }> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  if (typeof Image === 'undefined') {
    return { dataUrl: rawDataUrl, mimeType: file.type || 'image/jpeg' };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1280;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ dataUrl: rawDataUrl, mimeType: file.type || 'image/jpeg' });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const compressed = canvas.toDataURL('image/jpeg', 0.82);
      resolve({ dataUrl: compressed, mimeType: 'image/jpeg' });
    };
    img.onerror = () => {
      resolve({ dataUrl: rawDataUrl, mimeType: file.type || 'image/jpeg' });
    };
    img.src = rawDataUrl;
  });
}

interface FormFieldErrors {
  neighborhood?: string;
  lat?: string;
  lng?: string;
  title?: string;
  description?: string;
  estimatedDepthCm?: string;
}

const SEVERITY_OPTIONS: {
  level: SeverityLevel;
  depthHint: string;
  defaultCm: number;
}[] = [
  { level: 'Low', depthHint: '< 10 cm (curb pooling)', defaultCm: 7 },
  { level: 'Moderate', depthHint: '10–25 cm (ankle-deep)', defaultCm: 18 },
  { level: 'High', depthHint: '25–40 cm (wheel-hub)', defaultCm: 32 },
  { level: 'Critical', depthHint: '> 40 cm (impassable)', defaultCm: 48 },
];

export function ReportWaterloggingForm({
  user,
  existingReportIds,
  prefilledAnalysis,
  onClearPrefill,
  onSubmitReport,
  onNavigate,
  isLiveDatabase = false,
}: ReportWaterloggingFormProps) {
  const defaultCity =
    PAKISTAN_CITIES.find((c) => c.id === user.city) || PAKISTAN_CITIES[0];

  const [cityId, setCityId] = useState<Exclude<CityId, 'all'>>(defaultCity.id);
  const [neighborhood, setNeighborhood] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<SeverityLevel>('Moderate');
  const [estimatedDepthCm, setEstimatedDepthCm] = useState<number>(18);
  const [lat, setLat] = useState<string>(defaultCity.lat.toFixed(5));
  const [lng, setLng] = useState<string>(defaultCity.lng.toFixed(5));
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);

  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string>('image/jpeg');
  const [aiChecking, setAiChecking] = useState(false);
  const [aiResult, setAiResult] = useState<AiAnalysisResult | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FormFieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedReport, setSubmittedReport] = useState<FloodReport | null>(null);

  useEffect(() => {
    if (!prefilledAnalysis) return;
    setImagePreviewUrl(prefilledAnalysis.imageUrl);
    setAiResult(prefilledAnalysis.analysis);
    if (prefilledAnalysis.analysis.severity !== 'None') {
      setSeverity(prefilledAnalysis.analysis.severity);
      const matched = SEVERITY_OPTIONS.find(
        (s) => s.level === prefilledAnalysis.analysis.severity
      );
      if (matched) setEstimatedDepthCm(matched.defaultCm);
    }
    setDescription(prefilledAnalysis.analysis.summary);
    onClearPrefill();
  }, [prefilledAnalysis, onClearPrefill]);

  const handleCityChange = (nextCityId: Exclude<CityId, 'all'>) => {
    setCityId(nextCityId);
    const cityObj = PAKISTAN_CITIES.find((c) => c.id === nextCityId);
    if (cityObj) {
      setLat(cityObj.lat.toFixed(5));
      setLng(cityObj.lng.toFixed(5));
      setGpsStatus(`Centered to ${cityObj.name} reference coordinates.`);
      setFieldErrors((prev) => ({ ...prev, lat: undefined, lng: undefined }));
    }
  };

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is not supported by this browser. Enter coordinates manually.');
      return;
    }
    setGpsLoading(true);
    setGpsStatus('Requesting device GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(5));
        setLng(pos.coords.longitude.toFixed(5));
        setGpsStatus(
          `GPS locked (±${Math.round(pos.coords.accuracy)} m accuracy).`
        );
        setFieldErrors((prev) => ({ ...prev, lat: undefined, lng: undefined }));
        setGpsLoading(false);
      },
      (err) => {
        setGpsStatus(
          `Could not read GPS (${err.message}). Using selected city coordinates instead.`
        );
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAiResult(null);
    setAiError(null);
    try {
      const { dataUrl, mimeType } = await compressImageFile(file);
      setImageMimeType(mimeType);
      setImagePreviewUrl(dataUrl);
    } catch {
      setAiError('Unable to read the selected image file.');
    }
  };

  const handleSelectDemoSample = (sampleId: string) => {
    const sample = DEMO_SAMPLE_IMAGES.find((s) => s.id === sampleId);
    if (!sample) return;
    setImagePreviewUrl(sample.imageUrl);
    setImageMimeType('image/jpeg');
    setAiResult(sample.precomputedAnalysis);
    setAiError(null);
    if (sample.precomputedAnalysis.severity !== 'None') {
      setSeverity(sample.precomputedAnalysis.severity);
    }
  };

  const handleRunAiPrecheck = async () => {
    if (!imagePreviewUrl) return;
    setAiChecking(true);
    setAiError(null);
    try {
      let base64Data = imagePreviewUrl;
      if (!imagePreviewUrl.startsWith('data:')) {
        const imgResp = await fetch(imagePreviewUrl);
        const blob = await imgResp.blob();
        base64Data = await new Promise<string>((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result));
          r.onerror = () => reject(new Error('Failed to read sample image data'));
          r.readAsDataURL(blob);
        });
      }

      const token = await getAccessToken();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const resp = await fetch('/api/analyze-waterlogging', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          imageBase64: base64Data,
          mimeType: imageMimeType,
          contextNote: `${cityId} ${neighborhood} ${description}`.trim(),
        }),
      });

      const payload = await resp.json();
      if (!resp.ok) {
        throw new Error(payload?.error || 'AI analysis failed');
      }

      const analysis: AiAnalysisResult = {
        ...payload.analysis,
        sourceMode: 'live-gemini',
        analyzedAt: payload.analyzedAt || new Date().toISOString(),
      };
      setAiResult(analysis);
      if (analysis.severity !== 'None') {
        setSeverity(analysis.severity);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to complete AI check.';
      setAiError(msg);
    } finally {
      setAiChecking(false);
    }
  };

  const validateForm = (): FormFieldErrors => {
    const errors: FormFieldErrors = {};
    const trimmedNeighborhood = neighborhood.trim();
    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();
    const parsedLat = Number(lat);
    const parsedLng = Number(lng);

    if (!trimmedNeighborhood) {
      errors.neighborhood = 'Neighborhood, street, or underpass name is required.';
    } else if (trimmedNeighborhood.length < 3) {
      errors.neighborhood = 'Enter at least 3 characters for the location.';
    }

    if (!lat.trim() || !Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90) {
      errors.lat = 'Enter a valid latitude between -90 and 90.';
    }

    if (!lng.trim() || !Number.isFinite(parsedLng) || parsedLng < -180 || parsedLng > 180) {
      errors.lng = 'Enter a valid longitude between -180 and 180.';
    }

    if (!Number.isFinite(estimatedDepthCm) || estimatedDepthCm < 1 || estimatedDepthCm > 300) {
      errors.estimatedDepthCm = 'Estimated depth must be between 1 and 300 cm.';
    }

    if (!trimmedTitle) {
      errors.title = 'A short report headline is required.';
    } else if (trimmedTitle.length < 5) {
      errors.title = 'Headline must be at least 5 characters.';
    }

    if (!trimmedDescription) {
      errors.description = 'Please describe the waterlogging situation.';
    } else if (trimmedDescription.length < 15) {
      errors.description = 'Please enter at least 15 characters describing road/drainage conditions.';
    }

    return errors;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setSubmitError('Please complete all required fields highlighted below before submitting.');
      return;
    }

    setFieldErrors({});
    setSubmitError(null);

    const parsedLat = Number(lat);
    const parsedLng = Number(lng);
    const nowIso = new Date().toISOString();
    const cityObj = PAKISTAN_CITIES.find((c) => c.id === cityId)!;
    const reportId = generateUniqueReportId(existingReportIds);

    const newReport: FloodReport = {
      id: reportId,
      reporterId: user.id,
      title: title.trim(),
      cityId,
      cityName: cityObj.name,
      neighborhood: neighborhood.trim(),
      lat: parsedLat,
      lng: parsedLng,
      severity,
      status: 'Submitted',
      estimatedDepthCm,
      description: description.trim(),
      reporterName: user.name,
      reporterEmail: user.email,
      reporterUser: {
        name: user.name,
        email: user.email,
        city: user.city,
        role: user.role,
      },
      submittedAt: nowIso,
      timestamp: nowIso,
      statusHistory: [
        {
          status: 'Submitted',
          timestamp: nowIso,
          actorName: user.name,
          actorRole: user.role,
          note: isLiveDatabase
            ? 'Waterlogging report submitted to FloodLens PostgreSQL database.'
            : 'Waterlogging report submitted in demonstration mode.',
        },
      ],
      municipalResponse: {},
      imageUrl: imagePreviewUrl || undefined,
      imageCaption: imagePreviewUrl ? 'Uploaded street condition photo' : undefined,
      isDemoData: !isLiveDatabase,
      aiSummary: aiResult?.summary,
      aiConfidence: aiResult?.confidencePercent,
    };

    setSubmitting(true);
    try {
      await onSubmitReport(newReport, aiResult);
      setSubmittedReport(newReport);
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Failed to submit report. Please verify your connection and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedReport) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="rounded-2xl border border-emerald-200 bg-white p-6 sm:p-8">
          <div className="flex items-center gap-3 text-emerald-700">
            <CheckCircle2 className="h-6 w-6 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold text-slate-900">
              Report Submitted — Tracking ID Assigned
            </h2>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Your submission <span className="font-mono font-semibold text-slate-900">{submittedReport.id}</span>{' '}
            for <span className="font-semibold text-slate-900">{submittedReport.neighborhood}, {submittedReport.cityName}</span>{' '}
            was recorded at{' '}
            <span className="font-mono text-xs font-medium text-slate-800 tabular-nums">
              {formatRelativeTimestamp(submittedReport.submittedAt)}
            </span>{' '}
            under <span className="font-semibold text-slate-900">{submittedReport.reporterName}</span>{' '}
            with initial status <span className="font-semibold text-slate-900">Submitted</span>.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="min-h-[42px] rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
            >
              Track Report Progress
            </button>
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              View on Leaflet Map
            </button>
            <button
              type="button"
              onClick={() => {
                setSubmittedReport(null);
                setTitle('');
                setNeighborhood('');
                setDescription('');
                setImagePreviewUrl(null);
                setAiResult(null);
                setFieldErrors({});
                setSubmitError(null);
              }}
              className="min-h-[42px] rounded-lg px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50"
            >
              Submit Another
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ScreenHero
        tone={severity === 'Critical' || severity === 'High' ? 'alarm' : severity === 'Moderate' ? 'deep' : 'azure'}
        eyebrow="New report"
        title="See water? Tell your city."
        text="Pin the spot, pick a severity and add a photo so neighbours can plan around it."
        level={{ Low: 1, Moderate: 2, High: 3, Critical: 4 }[severity]}
        gauge={{ tier: severity, label: 'You are reporting', caption: `${severity} · ${estimatedDepthCm} cm` }}
      />
      <DemoBanner compact isLiveDatabase={isLiveDatabase} />

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-6 lg:grid-cols-12"
      >
        {/* Left Column: Location, Severity, Description */}
        <div className="space-y-6 lg:col-span-7">
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <h2 className="font-display text-base font-semibold text-slate-900">
              01. Location &amp; GPS Coordinates
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Select a Pakistani city and capture or adjust coordinates for accurate map placement.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="report-city"
                  className="block text-xs font-medium text-slate-700"
                >
                  City
                </label>
                <select
                  id="report-city"
                  value={cityId}
                  onChange={(e) =>
                    handleCityChange(e.target.value as Exclude<CityId, 'all'>)
                  }
                  className="mt-1.5 w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  {PAKISTAN_CITIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.province})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="report-neighborhood"
                  className="block text-xs font-medium text-slate-700"
                >
                  Neighborhood / Road / Underpass <span className="text-red-700">*</span>
                </label>
                <input
                  id="report-neighborhood"
                  type="text"
                  value={neighborhood}
                  onChange={(e) => {
                    setNeighborhood(e.target.value);
                    if (fieldErrors.neighborhood) {
                      setFieldErrors((prev) => ({ ...prev, neighborhood: undefined }));
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.neighborhood)}
                  placeholder="e.g., Gulberg Main Boulevard / Kalma Underpass"
                  className={`mt-1.5 w-full min-h-[42px] rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                    fieldErrors.neighborhood
                      ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20'
                      : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20'
                  }`}
                />
                {fieldErrors.neighborhood && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.neighborhood}</p>
                )}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[130px]">
                <label
                  htmlFor="report-lat"
                  className="block text-xs font-medium text-slate-700"
                >
                  Latitude <span className="text-red-700">*</span>
                </label>
                <input
                  id="report-lat"
                  type="text"
                  value={lat}
                  onChange={(e) => {
                    setLat(e.target.value);
                    if (fieldErrors.lat) {
                      setFieldErrors((prev) => ({ ...prev, lat: undefined }));
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.lat)}
                  className={`mt-1.5 w-full min-h-[42px] rounded-lg border bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums ${
                    fieldErrors.lat ? 'border-red-500' : 'border-slate-300'
                  }`}
                />
                {fieldErrors.lat && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.lat}</p>
                )}
              </div>
              <div className="flex-1 min-w-[130px]">
                <label
                  htmlFor="report-lng"
                  className="block text-xs font-medium text-slate-700"
                >
                  Longitude <span className="text-red-700">*</span>
                </label>
                <input
                  id="report-lng"
                  type="text"
                  value={lng}
                  onChange={(e) => {
                    setLng(e.target.value);
                    if (fieldErrors.lng) {
                      setFieldErrors((prev) => ({ ...prev, lng: undefined }));
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.lng)}
                  className={`mt-1.5 w-full min-h-[42px] rounded-lg border bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums ${
                    fieldErrors.lng ? 'border-red-500' : 'border-slate-300'
                  }`}
                />
                {fieldErrors.lng && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.lng}</p>
                )}
              </div>
              <button
                type="button"
                onClick={handleCaptureGps}
                disabled={gpsLoading}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 disabled:opacity-60 whitespace-nowrap"
              >
                {gpsLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Crosshair className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Use My GPS</span>
              </button>
            </div>
            {gpsStatus && (
              <p className="mt-2 text-xs text-slate-600">{gpsStatus}</p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900">
                02. Severity &amp; Situation Description
              </h2>
              <span className="text-xs text-slate-500">
                Submitting as <strong className="text-slate-700">{user.name}</strong>
              </span>
            </div>

            <div className="mt-4">
              <span className="block text-xs font-medium text-slate-700">
                Select Waterlogging Severity
              </span>
              <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {SEVERITY_OPTIONS.map((opt) => {
                  const selected = severity === opt.level;
                  return (
                    <button
                      key={opt.level}
                      type="button"
                      onClick={() => {
                        setSeverity(opt.level);
                        setEstimatedDepthCm(opt.defaultCm);
                      }}
                      className={`min-h-[60px] rounded-lg border p-2.5 text-left transition-colors ${
                        selected
                          ? 'border-blue-600 bg-blue-50/70'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <SeverityIndicator severity={opt.level} />
                      <p className="mt-1 text-[11px] text-slate-500">{opt.depthHint}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="report-depth"
                  className="text-xs font-medium text-slate-700"
                >
                  Estimated Water Depth (cm)
                </label>
                <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
                  {estimatedDepthCm} cm
                </span>
              </div>
              <input
                id="report-depth"
                type="range"
                min={2}
                max={90}
                value={estimatedDepthCm}
                onChange={(e) => setEstimatedDepthCm(Number(e.target.value))}
                className="mt-2 w-full accent-blue-700"
              />
              {fieldErrors.estimatedDepthCm && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.estimatedDepthCm}</p>
              )}
            </div>

            <div className="mt-4">
              <label
                htmlFor="report-title"
                className="block text-xs font-medium text-slate-700"
              >
                Short Report Headline <span className="text-red-700">*</span>
              </label>
              <input
                id="report-title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (fieldErrors.title) {
                    setFieldErrors((prev) => ({ ...prev, title: undefined }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.title)}
                placeholder="e.g., Standing rainwater blocking left lane near Liberty Roundabout"
                className={`mt-1.5 w-full min-h-[42px] rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                  fieldErrors.title
                    ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20'
                    : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20'
                }`}
              />
              {fieldErrors.title && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.title}</p>
              )}
            </div>

            <div className="mt-4">
              <label
                htmlFor="report-desc"
                className="block text-xs font-medium text-slate-700"
              >
                Situation Details <span className="text-red-700">*</span>
              </label>
              <textarea
                id="report-desc"
                rows={4}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (fieldErrors.description) {
                    setFieldErrors((prev) => ({ ...prev, description: undefined }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.description)}
                placeholder="Describe blocked storm drains, vehicle passability, manhole hazards, or nearby landmarks (min. 15 characters)..."
                className={`mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                  fieldErrors.description
                    ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20'
                    : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20'
                }`}
              />
              {fieldErrors.description && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.description}</p>
              )}
            </div>

            {submitError && (
              <p role="alert" className="mt-3 text-xs font-medium text-red-700">
                {submitError}
              </p>
            )}

            <div className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-10 mt-5 -mx-5 border-t border-slate-100 bg-white/95 px-5 py-3 backdrop-blur-md sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:py-0">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 sm:w-auto"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>
                  {submitting
                    ? 'Saving Report...'
                    : isLiveDatabase
                    ? 'Submit Report to Database'
                    : 'Submit Demonstration Report'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Photograph Upload + Optional AI Check */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <h2 className="font-display text-base font-semibold text-slate-900">
              03. Street Photograph &amp; AI Triage
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Upload a photo or load a demonstration sample image to attach visual evidence.
            </p>

            <label
              htmlFor="report-photo-upload"
              className="mt-4 flex min-h-[150px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-5 text-center transition-colors hover:border-blue-400 hover:bg-blue-50/40"
            >
              <Upload className="h-6 w-6 text-blue-700" aria-hidden="true" />
              <span className="mt-2 text-sm font-medium text-slate-800">
                Click to upload street photograph
              </span>
              <span className="mt-1 text-xs text-slate-500">
                PNG, JPG, or WEBP up to 10 MB
              </span>
              <input
                id="report-photo-upload"
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            <div className="mt-3">
              <p className="text-xs font-medium text-slate-600">
                Or test with a labelled Demonstration Sample:
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {DEMO_SAMPLE_IMAGES.map((sample, idx) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => handleSelectDemoSample(sample.id)}
                    className="min-h-[34px] rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Sample {idx + 1}: {sample.cityName.replace(' (Sample)', '')}
                  </button>
                ))}
              </div>
            </div>

            {imagePreviewUrl && (
              <div className="mt-4 space-y-3">
                <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                  <img
                    src={imagePreviewUrl}
                    alt="Uploaded street waterlogging preview"
                    referrerPolicy="no-referrer"
                    className="h-48 w-full object-cover"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleRunAiPrecheck}
                  disabled={aiChecking}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 disabled:opacity-60"
                >
                  {aiChecking ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {aiChecking
                      ? 'Analyzing photo with Gemini Vision...'
                      : 'Run AI Waterlogging Check'}
                  </span>
                </button>
              </div>
            )}

            {aiError && (
              <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                {aiError}
              </p>
            )}

            {aiResult && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">
                    {aiResult.sourceMode === 'live-gemini'
                      ? 'Gemini Vision Assessment'
                      : 'Pre-computed Demo Sample Assessment'}
                  </span>
                  <span className="font-mono text-slate-600 tabular-nums">
                    {aiResult.confidencePercent}% conf.
                  </span>
                </div>
                <div className="mt-2">
                  <SeverityIndicator severity={aiResult.severity} />
                </div>
                <p className="mt-2 leading-relaxed text-slate-700">{aiResult.summary}</p>
                <p className="mt-2 text-slate-600">
                  <span className="font-semibold">Estimated depth:</span>{' '}
                  {aiResult.estimatedWaterDepth}
                </p>
              </div>
            )}

            {!imagePreviewUrl && (
              <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
                <Camera className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                <span>Photographs help municipal crews verify depth and storm grate state.</span>
              </div>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
