import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BatteryCharging,
  CheckCircle2,
  CloudRain,
  Code2,
  Cpu,
  PlusCircle,
  RotateCcw,
  SlidersHorizontal,
  Waves,
  Wifi,
} from 'lucide-react';
import { PAKISTAN_CITIES, formatRelativeTimestamp } from '../../data/demoData';
import { ScreenHero } from '../common/ScreenHero';
import {
  evaluateSensorReading,
  validateSensorThresholds,
} from '../../services/alertEngine';
import { CityId, Esp32SensorNode } from '../../types/floodlens';

interface Esp32SensorDashboardProps {
  initialSensors: Esp32SensorNode[];
  isLiveDatabase?: boolean;
  onUpdateThresholds?: (
    sensor: Esp32SensorNode,
    thresholds: {
      advisoryThresholdCm: number;
      warningThresholdCm: number;
      criticalThresholdCm: number;
    }
  ) => Promise<void> | void;
  onRecordSensorReading?: (
    sensor: Esp32SensorNode,
    reading: {
      waterLevelCm: number;
      rainfallMmHr: number;
      flowRateLMin: number;
    }
  ) => Promise<{ message: string } | void> | void;
  onCreateSensor?: (input: {
    sensorName: string;
    cityId: Exclude<CityId, 'all'>;
    location: string;
    latitude: number;
    longitude: number;
    advisoryThresholdCm: number;
    warningThresholdCm: number;
    criticalThresholdCm: number;
  }) => Promise<void> | void;
  onDemoSensorsChange?: (nodes: Esp32SensorNode[]) => void;
}

function MiniDepthChart({
  history,
  advisoryCm,
  warningCm,
  criticalCm,
}: {
  history: number[];
  advisoryCm: number;
  warningCm: number;
  criticalCm: number;
}) {
  const safeHistory = history.length > 0 ? history : [0];
  const maxVal = Math.max(criticalCm + 10, ...safeHistory, 10);
  const width = 220;
  const height = 56;

  const points = safeHistory
    .map((val, idx) => {
      const x = (idx / Math.max(1, safeHistory.length - 1)) * width;
      const y = height - (val / maxVal) * (height - 8) - 4;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const advY = height - (advisoryCm / maxVal) * (height - 8) - 4;
  const warnY = height - (warningCm / maxVal) * (height - 8) - 4;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-14 w-full overflow-visible"
      aria-label="Water depth trend relative to thresholds"
    >
      <line
        x1={0}
        y1={advY}
        x2={width}
        y2={advY}
        stroke="#2563eb"
        strokeDasharray="2 3"
        strokeWidth={1}
      />
      <line
        x1={0}
        y1={warnY}
        x2={width}
        y2={warnY}
        stroke="#d97706"
        strokeDasharray="3 3"
        strokeWidth={1}
      />
      <polyline
        fill="none"
        stroke="#1d4ed8"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

export function Esp32SensorDashboard({
  initialSensors,
  isLiveDatabase = false,
  onUpdateThresholds,
  onRecordSensorReading,
  onCreateSensor,
  onDemoSensorsChange,
}: Esp32SensorDashboardProps) {
  const [sensors, setSensors] = useState<Esp32SensorNode[]>(initialSensors);
  const [surgeActive, setSurgeActive] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string>(initialSensors[0]?.id || '');

  // Threshold editor state for selected sensor
  const [advInput, setAdvInput] = useState<string>('12');
  const [warnInput, setWarnInput] = useState<string>('20');
  const [critInput, setCritInput] = useState<string>('35');
  const [savingThresholds, setSavingThresholds] = useState(false);

  // Valid reading evaluation form state
  const [readingDepth, setReadingDepth] = useState<string>('24');
  const [readingRain, setReadingRain] = useState<string>('18');
  const [readingFlow, setReadingFlow] = useState<string>('140');
  const [submittingReading, setSubmittingReading] = useState(false);

  // Register sensor form (Live DB mode)
  const [showNewSensorForm, setShowNewSensorForm] = useState(false);
  const [newSensorName, setNewSensorName] = useState('');
  const [newSensorCity, setNewSensorCity] = useState<Exclude<CityId, 'all'>>('lahore');
  const [newSensorLocation, setNewSensorLocation] = useState('');
  const [newSensorLat, setNewSensorLat] = useState('31.5204');
  const [newSensorLng, setNewSensorLng] = useState('74.3587');
  const [creatingSensor, setCreatingSensor] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    setSensors(initialSensors);
    setSelectedNodeId((prev) =>
      initialSensors.some((s) => s.id === prev) ? prev : initialSensors[0]?.id || ''
    );
  }, [initialSensors]);

  const selectedNode = sensors.find((s) => s.id === selectedNodeId) || sensors[0];

  useEffect(() => {
    if (!selectedNode) return;
    setAdvInput(String(selectedNode.advisoryThresholdCm));
    setWarnInput(String(selectedNode.warningThresholdCm));
    setCritInput(String(selectedNode.criticalThresholdCm));
    setReadingDepth(String(selectedNode.waterLevelCm));
    setReadingRain(String(selectedNode.rainfallMmHr));
    setReadingFlow(String(selectedNode.flowRateLMin));
  }, [
    selectedNode?.id,
    selectedNode?.advisoryThresholdCm,
    selectedNode?.warningThresholdCm,
    selectedNode?.criticalThresholdCm,
  ]);

  // Subtle simulated telemetry pulse ONLY in Demo Mode; never triggers real alerts/notifications
  useEffect(() => {
    if (isLiveDatabase) return;
    const timer = window.setInterval(() => {
      setSensors((prev) => {
        const next = prev.map((node) => {
          const drift = (Math.random() - 0.45) * (surgeActive ? 2.4 : 0.8);
          const nextLevel = Math.max(1, Number((node.waterLevelCm + drift).toFixed(1)));
          const nextHistory = [...node.historyCm.slice(1), nextLevel];
          const evaluation = evaluateSensorReading(node, nextLevel);
          return {
            ...node,
            waterLevelCm: nextLevel,
            historyCm: nextHistory,
            status: evaluation.sensorStatus,
            lastPacketAt: new Date().toISOString(),
          };
        });
        window.setTimeout(() => onDemoSensorsChange?.(next), 0);
        return next;
      });
    }, 5000);

    return () => window.clearInterval(timer);
  }, [isLiveDatabase, surgeActive, onDemoSensorsChange]);

  const handleSimulateSurge = () => {
    if (isLiveDatabase) return;
    setSurgeActive(true);
    setSensors((prev) =>
      prev.map((node) => {
        const boosted = Number((node.waterLevelCm + 14).toFixed(1));
        const evaluation = evaluateSensorReading(node, boosted);
        return {
          ...node,
          waterLevelCm: boosted,
          rainfallMmHr: Number((node.rainfallMmHr + 18.5).toFixed(1)),
          flowRateLMin: Math.round(node.flowRateLMin + 75),
          historyCm: [...node.historyCm.slice(1), boosted],
          status: evaluation.sensorStatus,
          lastPacketAt: new Date().toISOString(),
        };
      })
    );
    setFeedback({
      type: 'success',
      text: 'Demo rain surge applied visually to simulated ESP32 cards. Visual simulation never triggers emergency notifications.',
    });
  };

  const handleResetSensors = () => {
    setSurgeActive(false);
    setSensors(initialSensors);
    setFeedback(null);
  };

  const handleSaveThresholds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNode) return;
    setFeedback(null);

    const advisoryThresholdCm = Number(advInput);
    const warningThresholdCm = Number(warnInput);
    const criticalThresholdCm = Number(critInput);

    const check = validateSensorThresholds(
      advisoryThresholdCm,
      warningThresholdCm,
      criticalThresholdCm
    );
    if (!check.valid) {
      setFeedback({ type: 'error', text: check.error || 'Invalid threshold values.' });
      return;
    }

    setSavingThresholds(true);
    try {
      if (onUpdateThresholds) {
        await onUpdateThresholds(selectedNode, {
          advisoryThresholdCm,
          warningThresholdCm,
          criticalThresholdCm,
        });
      } else {
        setSensors((prev) =>
          prev.map((node) => {
            if (node.id !== selectedNode.id) return node;
            const updated = {
              ...node,
              advisoryThresholdCm,
              warningThresholdCm,
              criticalThresholdCm,
            };
            const evalRes = evaluateSensorReading(updated, updated.waterLevelCm);
            return { ...updated, status: evalRes.sensorStatus };
          })
        );
      }
      setFeedback({
        type: 'success',
        text: `Thresholds updated for ${selectedNode.id}: Advisory ${advisoryThresholdCm} cm, Warning ${warningThresholdCm} cm, Emergency ${criticalThresholdCm} cm.`,
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save thresholds.',
      });
    } finally {
      setSavingThresholds(false);
    }
  };

  const handleSubmitReading = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNode) return;
    setFeedback(null);

    const waterLevelCm = Number(readingDepth);
    const rainfallMmHr = Number(readingRain);
    const flowRateLMin = Number(readingFlow);

    if (
      !Number.isFinite(waterLevelCm) ||
      waterLevelCm < 0 ||
      waterLevelCm > 300 ||
      !Number.isFinite(rainfallMmHr) ||
      rainfallMmHr < 0 ||
      !Number.isFinite(flowRateLMin) ||
      flowRateLMin < 0
    ) {
      setFeedback({
        type: 'error',
        text: 'Please enter valid non-negative sensor measurements (water depth 0–300 cm).',
      });
      return;
    }

    setSubmittingReading(true);
    try {
      const result = onRecordSensorReading
        ? await onRecordSensorReading(selectedNode, {
            waterLevelCm,
            rainfallMmHr,
            flowRateLMin,
          })
        : undefined;

      setFeedback({
        type: 'success',
        text:
          result && typeof result === 'object' && 'message' in result
            ? result.message
            : `Evaluated ${waterLevelCm} cm reading for ${selectedNode.id}.`,
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to evaluate sensor reading.',
      });
    } finally {
      setSubmittingReading(false);
    }
  };

  const handleRegisterSensor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateSensor) return;
    setFeedback(null);

    const lat = Number(newSensorLat);
    const lng = Number(newSensorLng);
    if (
      newSensorName.trim().length < 4 ||
      newSensorLocation.trim().length < 3 ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng)
    ) {
      setFeedback({
        type: 'error',
        text: 'Enter a sensor code (4+ chars), location (3+ chars), and valid coordinates.',
      });
      return;
    }

    setCreatingSensor(true);
    try {
      await onCreateSensor({
        sensorName: newSensorName.trim(),
        cityId: newSensorCity,
        location: newSensorLocation.trim(),
        latitude: lat,
        longitude: lng,
        advisoryThresholdCm: 12,
        warningThresholdCm: 20,
        criticalThresholdCm: 35,
      });
      setNewSensorName('');
      setNewSensorLocation('');
      setShowNewSensorForm(false);
      setFeedback({
        type: 'success',
        text: 'ESP32 sensor registered in PostgreSQL with configurable thresholds.',
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to register sensor.',
      });
    } finally {
      setCreatingSensor(false);
    }
  };

  const nominalCount = sensors.filter((s) => s.status === 'Nominal').length;
  const advisoryCount = sensors.filter((s) => s.status === 'Advisory').length;
  const warningCount = sensors.filter((s) => s.status === 'Warning').length;
  const criticalCount = sensors.filter((s) => s.status === 'Critical').length;

  const previewEval = selectedNode
    ? evaluateSensorReading(selectedNode, Number(readingDepth) || 0)
    : null;

  const samplePayload = JSON.stringify(
    {
      device_id: selectedNode?.id || 'ESP32-LHR-01',
      hardware: selectedNode?.hardwareModel || 'ESP32-WROOM-32 + JSN-SR04T',
      city: selectedNode?.cityId || 'lahore',
      water_level_cm: selectedNode?.waterLevelCm ?? 15.2,
      thresholds_cm: {
        advisory: selectedNode?.advisoryThresholdCm ?? 12,
        warning: selectedNode?.warningThresholdCm ?? 20,
        emergency: selectedNode?.criticalThresholdCm ?? 35,
      },
      rainfall_mm_hr: selectedNode?.rainfallMmHr ?? 12.8,
      flow_l_min: selectedNode?.flowRateLMin ?? 96,
      battery_v: selectedNode?.batteryVoltage ?? 4.11,
      rssi_dbm: selectedNode?.rssiDbm ?? -63,
      timestamp_utc: selectedNode?.lastPacketAt || new Date().toISOString(),
    },
    null,
    2
  );

  return (
    <div className="space-y-6">
      <ScreenHero
        tone={criticalCount > 0 ? 'alarm' : 'teal'}
        eyebrow="Drain telemetry"
        title="Drains that talk back"
        text="Culvert water levels measured against each site's thresholds."
        level={criticalCount > 0 ? 4 : warningCount > 0 ? 3 : advisoryCount > 0 ? 2 : 1}
        chips={[
          { label: 'Advisory', value: advisoryCount },
          { label: 'Warning', value: warningCount },
          { label: 'Critical', value: criticalCount },
        ]}
        ring={{ value: nominalCount, total: sensors.length, label: 'Nodes nominal' }}
      />
      {/* Mode Notice */}
      <div
        role="status"
        className={`flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center ${
          isLiveDatabase
            ? 'border-emerald-200 bg-emerald-50/70'
            : 'border-blue-200 bg-blue-50/80'
        }`}
      >
        <div className="flex items-start gap-3">
          <Cpu
            className={`mt-0.5 h-5 w-5 shrink-0 ${
              isLiveDatabase ? 'text-emerald-700' : 'text-blue-700'
            }`}
            aria-hidden="true"
          />
          <div className="text-xs sm:text-sm text-slate-700">
            <p className="font-semibold text-slate-900">
              {isLiveDatabase
                ? 'Live ESP32 Sensor Threshold & Alert Evaluation'
                : 'Simulated ESP32 Telemetry (Demo Testing Environment)'}
            </p>
            <p className="mt-0.5">
              {isLiveDatabase
                ? 'Displays real sensors and telemetry persisted in PostgreSQL. Valid sensor readings evaluate per-node thresholds to trigger deduplicated alerts.'
                : 'Background pulses on demo cards are strictly visual and never trigger emergency notifications. Use the Threshold & Reading Evaluator below to test Demo Mode alert generation.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isLiveDatabase ? (
            onCreateSensor && (
              <button
                type="button"
                onClick={() => setShowNewSensorForm((prev) => !prev)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
              >
                <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{showNewSensorForm ? 'Close Form' : 'Register Sensor Node'}</span>
              </button>
            )
          ) : (
            <>
              <button
                type="button"
                onClick={handleSimulateSurge}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
              >
                <CloudRain className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Visual Rain Surge</span>
              </button>
              <button
                type="button"
                onClick={handleResetSensors}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </>
          )}
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-2 rounded-xl border p-3.5 text-xs ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-900'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
          ) : (
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
              aria-hidden="true"
            />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Optional New Live Sensor Form */}
      {isLiveDatabase && showNewSensorForm && onCreateSensor && (
        <form
          onSubmit={handleRegisterSensor}
          className="rounded-xl border border-blue-200 bg-white p-5 space-y-4"
        >
          <h2 className="font-display text-base font-semibold text-slate-900">
            Register ESP32 Sensor in PostgreSQL
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="new-sensor-name" className="block text-xs font-medium text-slate-700">
                Sensor Node ID
              </label>
              <input
                id="new-sensor-name"
                type="text"
                value={newSensorName}
                onChange={(e) => setNewSensorName(e.target.value)}
                placeholder="e.g., ESP32-LHR-02"
                className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="new-sensor-city" className="block text-xs font-medium text-slate-700">
                City
              </label>
              <select
                id="new-sensor-city"
                value={newSensorCity}
                onChange={(e) => {
                  const cid = e.target.value as Exclude<CityId, 'all'>;
                  setNewSensorCity(cid);
                  const cityObj = PAKISTAN_CITIES.find((c) => c.id === cid);
                  if (cityObj) {
                    setNewSensorLat(String(cityObj.lat));
                    setNewSensorLng(String(cityObj.lng));
                  }
                }}
                className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                {PAKISTAN_CITIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="new-sensor-loc" className="block text-xs font-medium text-slate-700">
                Culvert / Sump Location
              </label>
              <input
                id="new-sensor-loc"
                type="text"
                value={newSensorLocation}
                onChange={(e) => setNewSensorLocation(e.target.value)}
                placeholder="e.g., Kalma Underpass Drain"
                className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="new-sensor-lat" className="block text-xs font-medium text-slate-700">
                Latitude
              </label>
              <input
                id="new-sensor-lat"
                type="number"
                step="0.0001"
                value={newSensorLat}
                onChange={(e) => setNewSensorLat(e.target.value)}
                className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
              />
            </div>
            <div>
              <label htmlFor="new-sensor-lng" className="block text-xs font-medium text-slate-700">
                Longitude
              </label>
              <input
                id="new-sensor-lng"
                type="number"
                step="0.0001"
                value={newSensorLng}
                onChange={(e) => setNewSensorLng(e.target.value)}
                className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewSensorForm(false)}
              className="min-h-[38px] rounded-lg border border-slate-300 px-4 py-1.5 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingSensor}
              className="min-h-[38px] rounded-lg bg-blue-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {creatingSensor ? 'Registering...' : 'Save Sensor Node'}
            </button>
          </div>
        </form>
      )}

      {/* Node Health Summary */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">
            {isLiveDatabase ? 'Registered Nodes' : 'Demo Nodes'}
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {sensors.length}
          </p>
        </div>
        <div data-edge="green" className="fl-edge rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Nominal</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-emerald-700 tabular-nums">
            {nominalCount}
          </p>
        </div>
        <div data-edge="blue" className="fl-edge rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Advisory</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-blue-700 tabular-nums">
            {advisoryCount}
          </p>
        </div>
        <div data-edge="amber" className="fl-edge rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Warning</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-amber-700 tabular-nums">
            {warningCount}
          </p>
        </div>
        <div data-edge="red" className="fl-edge rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Critical / Emergency</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-red-700 tabular-nums">
            {criticalCount}
          </p>
        </div>
      </div>

      {/* Sensor Cards Grid or Honest Empty Live State */}
      {sensors.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <Cpu className="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            No ESP32 sensors registered in PostgreSQL yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
            Live database mode displays only real sensor records. Register an ESP32 node above to
            configure site-specific water-level thresholds and evaluate incoming telemetry readings.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {sensors.map((node) => {
              const isSelected = selectedNode?.id === node.id;
              const statusColor =
                node.status === 'Critical'
                  ? 'text-red-700'
                  : node.status === 'Warning'
                  ? 'text-amber-700'
                  : node.status === 'Advisory'
                  ? 'text-blue-700'
                  : 'text-emerald-700';

              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => setSelectedNodeId(node.id)}
                  data-edge={node.status === 'Critical' ? 'red' : node.status === 'Warning' ? 'amber' : node.status === 'Advisory' ? 'blue' : 'green'}
                  className={`fl-edge fl-spot rounded-2xl border bg-white p-5 text-left transition-colors ${
                    isSelected
                      ? 'border-blue-600 ring-2 ring-blue-600/15'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs font-semibold text-blue-700">
                        {node.id} · {node.isSimulated ? 'Demo' : 'Live DB'}
                      </p>
                      <h3 className="mt-1 font-display text-sm font-semibold text-slate-900">
                        {node.siteName}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {node.cityName} · {node.hardwareModel}
                      </p>
                    </div>
                    <span className={`text-xs font-semibold ${statusColor}`}>
                      {node.status}
                    </span>
                  </div>

                  <div className="mt-4 flex items-end justify-between gap-4">
                    <div>
                      <p className="text-[11px] text-slate-500">Culvert Depth</p>
                      <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                        {node.waterLevelCm} <span className="text-xs font-normal">cm</span>
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                        Adv {node.advisoryThresholdCm} · Warn {node.warningThresholdCm} · Crit{' '}
                        {node.criticalThresholdCm} cm
                      </p>
                    </div>
                    <div className="w-36 shrink-0">
                      <MiniDepthChart
                        history={node.historyCm}
                        advisoryCm={node.advisoryThresholdCm}
                        warningCm={node.warningThresholdCm}
                        criticalCm={node.criticalThresholdCm}
                      />
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 font-mono text-[11px] text-slate-600 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Waves className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      {node.flowRateLMin} L/m
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <BatteryCharging className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      {node.batteryVoltage} V
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Wifi className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      {node.rssiDbm} dBm
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-[11px] text-slate-400 tabular-nums">
                    Last reading: {formatRelativeTimestamp(node.lastPacketAt)}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Configurable Thresholds & Reading Evaluator for Selected Sensor */}
          {selectedNode && (
            <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <form
                onSubmit={handleSaveThresholds}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
              >
                <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                  <SlidersHorizontal className="h-4 w-4 text-blue-700" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-base font-semibold text-slate-900">
                      Configure Alert Thresholds — {selectedNode.id}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Thresholds must follow: 0 &lt; Advisory &lt; Warning &lt; Emergency (cm)
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="thresh-advisory"
                      className="block text-xs font-medium text-blue-800"
                    >
                      Advisory (cm)
                    </label>
                    <input
                      id="thresh-advisory"
                      type="number"
                      step="0.5"
                      min="1"
                      max="298"
                      value={advInput}
                      onChange={(e) => setAdvInput(e.target.value)}
                      className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="thresh-warning"
                      className="block text-xs font-medium text-amber-800"
                    >
                      Warning (cm)
                    </label>
                    <input
                      id="thresh-warning"
                      type="number"
                      step="0.5"
                      min="2"
                      max="299"
                      value={warnInput}
                      onChange={(e) => setWarnInput(e.target.value)}
                      className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="thresh-critical"
                      className="block text-xs font-medium text-red-800"
                    >
                      Emergency (cm)
                    </label>
                    <input
                      id="thresh-critical"
                      type="number"
                      step="0.5"
                      min="3"
                      max="300"
                      value={critInput}
                      onChange={(e) => setCritInput(e.target.value)}
                      className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingThresholds}
                    className="min-h-[40px] rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {savingThresholds ? 'Saving Thresholds...' : 'Save Sensor Thresholds'}
                  </button>
                </div>
              </form>

              <form
                onSubmit={handleSubmitReading}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="font-display text-base font-semibold text-slate-900">
                      Ingest &amp; Evaluate Sensor Reading — {selectedNode.id}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {isLiveDatabase
                        ? 'Records reading in PostgreSQL and triggers deduplicated alert + notifications if thresholds are crossed.'
                        : 'Tests Demo Mode threshold evaluation and deduplication locally without sending real notifications.'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="read-depth"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Water Level (cm)
                    </label>
                    <input
                      id="read-depth"
                      type="number"
                      step="0.1"
                      min="0"
                      max="300"
                      value={readingDepth}
                      onChange={(e) => setReadingDepth(e.target.value)}
                      className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="read-rain"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Rainfall (mm/hr)
                    </label>
                    <input
                      id="read-rain"
                      type="number"
                      step="0.1"
                      min="0"
                      value={readingRain}
                      onChange={(e) => setReadingRain(e.target.value)}
                      className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="read-flow"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Flow Rate (L/min)
                    </label>
                    <input
                      id="read-flow"
                      type="number"
                      step="1"
                      min="0"
                      value={readingFlow}
                      onChange={(e) => setReadingFlow(e.target.value)}
                      className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm"
                    />
                  </div>
                </div>

                {previewEval && (
                  <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                    <strong>Predicted Evaluation:</strong>{' '}
                    {previewEval.level
                      ? `${previewEval.level} Alert (${previewEval.sensorStatus})`
                      : 'Nominal — No alert triggered'}
                    . {previewEval.reason}
                  </p>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submittingReading}
                    className="min-h-[40px] rounded-lg bg-blue-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                  >
                    {submittingReading
                      ? 'Evaluating...'
                      : 'Submit Reading & Evaluate Alerts'}
                  </button>
                </div>
              </form>
            </section>
          )}
        </>
      )}

      {/* Hardware Integration Contract */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Code2 className="h-4 w-4 text-blue-700" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              ESP32 Ingestion Payload Specification
            </h2>
          </div>
          <span className="font-mono text-xs text-slate-500">
            Target Table: public.sensor_readings → Alert Engine
          </span>
        </div>
        <p className="mt-1.5 text-xs text-slate-600">
          When physical ESP32 nodes are deployed with JSN-SR04T ultrasonic sensors and tipping-bucket
          rain gauges, readings are evaluated against each node&apos;s configured Advisory, Warning,
          and Emergency thresholds with automatic incident deduplication.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <p className="text-xs font-semibold text-slate-700">
              Selected Node Telemetry Packet ({selectedNode?.id || 'ESP32-LHR-01'})
            </p>
            <pre className="mt-2 overflow-x-auto rounded-lg border border-slate-200 bg-slate-900 p-4 font-mono text-xs text-slate-100">
              {samplePayload}
            </pre>
          </div>
          <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
            <div>
              <p className="font-semibold text-slate-900">
                Automatic Alert Generation &amp; Deduplication Rules
              </p>
              <ul className="mt-2.5 space-y-2">
                <li className="flex items-start gap-2">
                  <Activity className="mt-0.5 h-3.5 w-3.5 text-blue-700 shrink-0" aria-hidden="true" />
                  <span>
                    <strong>Threshold Crossing:</strong> Generates Advisory, Warning, or Emergency
                    alerts only when a valid reading crosses that node&apos;s configured depth.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Waves className="mt-0.5 h-3.5 w-3.5 text-blue-700 shrink-0" aria-hidden="true" />
                  <span>
                    <strong>Anti-Spam Deduplication:</strong> Repeated packets at the same level
                    while an incident is Active or Acknowledged will not emit duplicate alerts.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Wifi className="mt-0.5 h-3.5 w-3.5 text-blue-700 shrink-0" aria-hidden="true" />
                  <span>
                    <strong>In-Place Escalation:</strong> Rising water levels upgrade an active
                    Advisory/Warning alert to Emergency and log an escalation entry in Alert History.
                  </span>
                </li>
              </ul>
            </div>
            <p className="mt-4 border-t border-slate-200 pt-3 text-[11px] text-slate-500">
              Demo simulation pulses never invoke live database writes or email/in-app emergency
              notifications.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
