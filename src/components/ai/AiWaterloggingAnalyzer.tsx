import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react';
import { DEMO_SAMPLE_IMAGES, formatRelativeTimestamp } from '../../data/demoData';
import { getAccessToken } from '../../services/supabaseService';
import { AiAnalysisResult } from '../../types/floodlens';
import { DemoBanner } from '../common/DemoBanner';
import { ScreenHero } from '../common/ScreenHero';
import { SeverityIndicator } from '../common/SeverityBadge';

interface AiWaterloggingAnalyzerProps {
  onCreateReportFromAnalysis: (payload: {
    imageUrl: string;
    analysis: AiAnalysisResult;
  }) => void;
  isLiveDatabase?: boolean;
}

export function AiWaterloggingAnalyzer({
  onCreateReportFromAnalysis,
  isLiveDatabase = false,
}: AiWaterloggingAnalyzerProps) {
  const [selectedImageUrl, setSelectedImageUrl] = useState<string>(
    DEMO_SAMPLE_IMAGES[0].imageUrl
  );
  const [selectedMimeType, setSelectedMimeType] = useState<string>('image/jpeg');
  const [selectedLabel, setSelectedLabel] = useState<string>(
    DEMO_SAMPLE_IMAGES[0].label
  );
  const [contextNote, setContextNote] = useState<string>('');
  const [analysis, setAnalysis] = useState<AiAnalysisResult | null>(
    DEMO_SAMPLE_IMAGES[0].precomputedAnalysis
  );
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedMimeType(file.type || 'image/jpeg');
    setSelectedLabel(file.name);
    setAnalysis(null);
    setErrorMsg(null);

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSelectedImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSelectSample = (sampleId: string) => {
    const sample = DEMO_SAMPLE_IMAGES.find((s) => s.id === sampleId);
    if (!sample) return;
    setSelectedImageUrl(sample.imageUrl);
    setSelectedMimeType('image/jpeg');
    setSelectedLabel(sample.label);
    setAnalysis(sample.precomputedAnalysis);
    setErrorMsg(null);
  };

  const handleRunLiveAnalysis = async () => {
    if (!selectedImageUrl) return;
    setIsAnalyzing(true);
    setErrorMsg(null);

    try {
      let base64Payload = selectedImageUrl;
      if (!selectedImageUrl.startsWith('data:')) {
        const res = await fetch(selectedImageUrl);
        const blob = await res.blob();
        base64Payload = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('Could not load image bytes.'));
          reader.readAsDataURL(blob);
        });
      }

      const token = await getAccessToken();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await fetch('/api/analyze-waterlogging', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          imageBase64: base64Payload,
          mimeType: selectedMimeType,
          contextNote,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Gemini Vision request returned an error.');
      }

      setAnalysis({
        ...data.analysis,
        sourceMode: 'live-gemini',
        analyzedAt: data.analyzedAt || new Date().toISOString(),
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to run Gemini Vision assessment right now.';
      setErrorMsg(message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      <ScreenHero
        tone={analysis?.severity === 'Critical' || analysis?.severity === 'High' ? 'alarm' : 'violet'}
        eyebrow={isAnalyzing ? 'Looking closer…' : 'AI vision'}
        title="Let the lens look closer"
        text="Screen a street photo for standing water, depth cues and blocked drains."
        level={analysis ? { None: 0, Low: 1, Moderate: 2, High: 3, Critical: 4 }[analysis.severity] : 2}
        gauge={
          analysis
            ? {
                tier: analysis.severity === 'None' ? 'Safe' : analysis.severity,
                label: `${analysis.confidencePercent}% confidence`,
                caption: analysis.severity === 'None' ? 'No waterlogging' : analysis.severity,
              }
            : undefined
        }
      />
      <DemoBanner compact isLiveDatabase={isLiveDatabase} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Image Input & Sample Selector */}
        <div className="space-y-5 lg:col-span-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Upload Street Photograph for AI Assessment
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              FloodLens Vision evaluates standing rainwater, submerged road curbs, storm grate
              obstructions, and passability risks.
            </p>

            {/* Upload Dropzone */}
            <label
              htmlFor="ai-analyzer-upload"
              className="mt-4 flex cursor-pointer items-center justify-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-4 text-center transition-colors hover:border-blue-400 hover:bg-blue-50/40"
            >
              <Upload className="h-5 w-5 text-blue-700 shrink-0" aria-hidden="true" />
              <div className="text-left">
                <p className="text-sm font-medium text-slate-900">
                  Upload your own street photo
                </p>
                <p className="text-xs text-slate-500">
                  Analyzed live via server-side Gemini Vision
                </p>
              </div>
              <input
                id="ai-analyzer-upload"
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>

            {/* Demonstration Samples */}
            <div className="mt-4">
              <p className="text-xs font-semibold text-slate-700">
                Or inspect Demonstration Sample Photos:
              </p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {DEMO_SAMPLE_IMAGES.map((sample) => {
                  const isActive = selectedImageUrl === sample.imageUrl;
                  return (
                    <button
                      key={sample.id}
                      type="button"
                      onClick={() => handleSelectSample(sample.id)}
                      className={`overflow-hidden rounded-lg border text-left transition-colors ${
                        isActive
                          ? 'border-blue-600 bg-blue-50/50'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <img
                        src={sample.imageUrl}
                        alt={sample.label}
                        referrerPolicy="no-referrer"
                        className="h-20 w-full object-cover"
                      />
                      <div className="p-2">
                        <p className="text-[11px] font-semibold text-slate-900 truncate">
                          {sample.cityName}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {sample.precomputedAnalysis.severity === 'None'
                            ? 'Clear Reference'
                            : `${sample.precomputedAnalysis.severity} Demo`}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Image Preview */}
            <div className="mt-5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="truncate font-medium text-slate-700">{selectedLabel}</span>
                <span>Preview</span>
              </div>
              <div className="mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                <img
                  src={selectedImageUrl}
                  alt={selectedLabel}
                  referrerPolicy="no-referrer"
                  className="h-64 w-full object-cover sm:h-72"
                />
              </div>
            </div>

            <div className="mt-4">
              <label
                htmlFor="ai-context-note"
                className="block text-xs font-medium text-slate-700"
              >
                Optional Location / Street Context
              </label>
              <input
                id="ai-context-note"
                type="text"
                value={contextNote}
                onChange={(e) => setContextNote(e.target.value)}
                placeholder="e.g., Underpass near Shahrah-e-Faisal, Karachi"
                className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
              />
            </div>

            <button
              type="button"
              onClick={handleRunLiveAnalysis}
              disabled={isAnalyzing}
              className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
            >
              {isAnalyzing ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {isAnalyzing
                  ? 'Analyzing Street Condition...'
                  : 'Run Live Gemini Vision Assessment'}
              </span>
            </button>
          </div>
        </div>

        {/* Right Column: Assessment Output */}
        <div className="lg:col-span-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Waterlogging Assessment Output
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {analysis?.sourceMode === 'live-gemini'
                    ? 'Live Gemini Vision evaluation'
                    : analysis?.sourceMode === 'demo-sample'
                    ? 'Pre-computed demonstration sample output (click Run Live to test API)'
                    : 'Awaiting assessment'}
                </p>
              </div>
              <Camera className="h-4 w-4 text-slate-400" aria-hidden="true" />
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Live AI Assessment Unavailable</p>
                  <p className="mt-1 leading-relaxed">{errorMsg}</p>
                </div>
              </div>
            )}

            {isAnalyzing && (
              <div className="space-y-4 py-8">
                <div className="h-5 w-48 animate-pulse rounded bg-slate-200" />
                <div className="h-20 w-full animate-pulse rounded bg-slate-100" />
                <div className="h-24 w-full animate-pulse rounded bg-slate-100" />
              </div>
            )}

            {!isAnalyzing && analysis && (
              <div className="mt-5 space-y-5">
                {/* Summary Strip */}
                <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-3">
                  <div>
                    <p className="text-[11px] font-medium text-slate-500">
                      Waterlogging Detected
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      {analysis.waterloggingDetected ? (
                        <>
                          <AlertCircle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                          <span>Yes — Standing Water</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                          <span>No — Clear Surface</span>
                        </>
                      )}
                    </p>
                  </div>

                  <div>
                    <p className="text-[11px] font-medium text-slate-500">Assessed Severity</p>
                    <div className="mt-1.5">
                      <SeverityIndicator severity={analysis.severity} />
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] font-medium text-slate-500">Model Confidence</p>
                    <p className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
                      {analysis.confidencePercent}%
                    </p>
                  </div>
                </div>

                {/* Summary Prose */}
                <div>
                  <h3 className="text-xs font-semibold text-slate-700">Visual Summary</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                    {analysis.summary}
                  </p>
                </div>

                {/* Depth & Blockage Risk */}
                <div className="grid grid-cols-1 gap-4 border-y border-slate-100 py-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      Estimated Water Depth
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {analysis.estimatedWaterDepth}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      Drainage Blockage Risk
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {analysis.drainageBlockageRisk}
                    </p>
                  </div>
                </div>

                {/* Surface Indicators */}
                <div>
                  <h3 className="text-xs font-semibold text-slate-700">
                    Observed Surface Indicators
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-sm text-slate-700">
                    {analysis.surfaceIndicators.map((indicator, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" aria-hidden="true" />
                        <span>{indicator}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Recommended Action */}
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
                  <p className="text-xs font-semibold text-blue-900">
                    Recommended Field Action
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-800">
                    {analysis.recommendedAction}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    Assessed: {formatRelativeTimestamp(analysis.analyzedAt)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onCreateReportFromAnalysis({
                        imageUrl: selectedImageUrl,
                        analysis,
                      })
                    }
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-50"
                  >
                    <span>Create Report from Analysis</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {!isAnalyzing && !analysis && !errorMsg && (
              <div className="py-12 text-center">
                <Sparkles className="mx-auto h-7 w-7 text-slate-300" aria-hidden="true" />
                <p className="mt-3 text-sm font-medium text-slate-800">
                  Photo ready for Gemini Vision assessment
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Click &ldquo;Run Live Gemini Vision Assessment&rdquo; to evaluate waterlogging
                  indicators.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
