import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Battery,
  Droplets,
  Flame,
  Fuel,
  Gauge,
  RotateCcw,
  Thermometer,
  Timer,
  Wind,
} from 'lucide-react';
import { AppSettings, CarProfile, SensorKey, SupportStatus, TelemetryData } from '../types/obd';
import { CapabilityBadge } from './CapabilityBadge';

interface Props {
  car: CarProfile;
  telemetry: TelemetryData;
  capabilities: Record<SensorKey, SupportStatus>;
  settings: AppSettings;
}

function fmtTemp(c: number | null, imperial: boolean): string {
  if (c === null) return '—';
  return imperial ? `${Math.round((c * 9) / 5 + 32)}°F` : `${Math.round(c)}°C`;
}

function fmtSpeed(kmh: number | null, imperial: boolean): string {
  if (kmh === null) return '—';
  return imperial ? `${Math.round(kmh * 0.621371)}` : `${Math.round(kmh)}`;
}

function fmtPressure(kpa: number | null, imperial: boolean): string {
  if (kpa === null) return '—';
  return imperial ? `${(kpa * 0.145038).toFixed(1)} psi` : `${Math.round(kpa)} kPa`;
}

export function DashboardView({ car, telemetry, capabilities, settings }: Props) {
  const imperial = settings.units === 'imperial';
  const speedUnit = imperial ? 'mph' : 'km/h';

  // Trip Computer state
  const [tripStart, setTripStart] = useState(() => Date.now());
  const [distanceKm, setDistanceKm] = useState(0);
  const [maxSpeedKmh, setMaxSpeedKmh] = useState(0);
  const [speedSamples, setSpeedSamples] = useState<number[]>([]);
  const lastPollRef = useRef<number>(telemetry.timestamp);

  // Performance 0-100 km/h (or 0-60 mph) timer
  const [perfArmed, setPerfArmed] = useState(false);
  const [perfStartMs, setPerfStartMs] = useState<number | null>(null);
  const [lastRunSec, setLastRunSec] = useState<number | null>(null);
  const [bestRunSec, setBestRunSec] = useState<number | null>(null);

  useEffect(() => {
    const dtHours = Math.max(0, (telemetry.timestamp - lastPollRef.current) / 3_600_000);
    lastPollRef.current = telemetry.timestamp;

    if (telemetry.speedKmh !== null) {
      const spd = telemetry.speedKmh;
      if (dtHours < 0.05) {
        setDistanceKm((d) => d + spd * dtHours);
      }
      setMaxSpeedKmh((m) => Math.max(m, spd));
      setSpeedSamples((prev) => [...prev.slice(-120), spd]);

      const targetKmh = imperial ? 96.56 : 100;
      if (perfArmed) {
        if (perfStartMs === null && spd > 2) {
          setPerfStartMs(telemetry.timestamp);
        } else if (perfStartMs !== null && spd >= targetKmh) {
          const elapsed = Number(((telemetry.timestamp - perfStartMs) / 1000).toFixed(2));
          setLastRunSec(elapsed);
          setBestRunSec((b) => (b === null ? elapsed : Math.min(b, elapsed)));
          setPerfArmed(false);
          setPerfStartMs(null);
        }
      }
    }
  }, [telemetry, imperial, perfArmed, perfStartMs]);

  const avgSpeedKmh =
    speedSamples.length > 0 ? speedSamples.reduce((a, b) => a + b, 0) / speedSamples.length : 0;
  const elapsedMin = Math.floor((Date.now() - tripStart) / 60000);
  const rpmPct = telemetry.rpm !== null ? Math.min(100, Math.round((telemetry.rpm / car.redlineRpm) * 100)) : 0;
  const throttlePct = telemetry.throttlePct ?? 0;

  const resetTrip = () => {
    setTripStart(Date.now());
    setDistanceKm(0);
    setMaxSpeedKmh(0);
    setSpeedSamples([]);
  };

  return (
    <div className="space-y-4">
      {/* Primary Cluster */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Speed + RPM */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 md:col-span-2">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs text-slate-400">
                  <Gauge className="h-4 w-4 text-sky-400" /> Speed
                </span>
                <CapabilityBadge status={capabilities.speedKmh} />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-5xl font-bold tracking-tight text-white tabular-nums">
                  {fmtSpeed(telemetry.speedKmh, imperial)}
                </span>
                <span className="text-sm text-slate-400">{speedUnit}</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs text-slate-400">
                  <Activity className="h-4 w-4 text-orange-400" /> RPM
                </span>
                <CapabilityBadge status={capabilities.rpm} />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-5xl font-bold tracking-tight text-white tabular-nums">
                  {telemetry.rpm ?? '—'}
                </span>
                <span className="text-xs text-slate-400">/ {car.redlineRpm}</span>
              </div>
            </div>
          </div>

          {/* RPM Bar */}
          <div className="mt-4">
            <div className="mb-1 flex justify-between text-[11px] text-slate-400">
              <span>RPM Band</span>
              <span>{rpmPct}%</span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full transition-all duration-150 ${
                  rpmPct > 85 ? 'bg-red-500' : rpmPct > 65 ? 'bg-amber-400' : 'bg-sky-400'
                }`}
                style={{ width: `${rpmPct}%` }}
              />
            </div>
          </div>

          {/* Throttle Position Bar */}
          <div className="mt-4">
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-slate-300">
                Throttle Position
                <CapabilityBadge status={capabilities.throttlePct} />
              </span>
              <span className="font-mono font-semibold text-emerald-400">
                {telemetry.throttlePct !== null ? `${telemetry.throttlePct}%` : '—'}
              </span>
            </div>
            <div className="h-4 w-full overflow-hidden rounded-full bg-slate-800 p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-lime-400 to-orange-500 transition-all duration-150"
                style={{ width: `${throttlePct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Core Vitals */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-1">
          <StatCard
            icon={<Thermometer className="h-4 w-4 text-rose-400" />}
            label="Coolant Temp"
            value={fmtTemp(telemetry.coolantTempC, imperial)}
            status={capabilities.coolantTempC}
          />
          <StatCard
            icon={<Fuel className="h-4 w-4 text-amber-400" />}
            label="Fuel Level"
            value={telemetry.fuelLevelPct !== null ? `${telemetry.fuelLevelPct}%` : '—'}
            status={capabilities.fuelLevelPct}
          />
          <StatCard
            icon={<Battery className="h-4 w-4 text-emerald-400" />}
            label="Battery"
            value={telemetry.batteryVolts !== null ? `${telemetry.batteryVolts.toFixed(1)}V` : '—'}
            status={capabilities.batteryVolts}
          />
        </div>
      </div>

      {/* Extended Engine Sensors */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        <StatCard
          icon={<Wind className="h-4 w-4 text-sky-400" />}
          label="Intake Temp"
          value={fmtTemp(telemetry.intakeTempC, imperial)}
          status={capabilities.intakeTempC}
        />
        <StatCard
          icon={<Thermometer className="h-4 w-4 text-cyan-400" />}
          label="Ambient Temp"
          value={fmtTemp(telemetry.ambientTempC, imperial)}
          status={capabilities.ambientTempC}
        />
        <StatCard
          icon={<Flame className="h-4 w-4 text-orange-400" />}
          label="Engine Load"
          value={telemetry.engineLoadPct !== null ? `${telemetry.engineLoadPct}%` : '—'}
          status={capabilities.engineLoadPct}
        />
        <StatCard
          icon={<Wind className="h-4 w-4 text-indigo-400" />}
          label="MAF / MAP"
          value={`${telemetry.mafGramsSec ?? '—'} g/s · ${telemetry.mapKpa ?? '—'} kPa`}
          status={capabilities.mafGramsSec}
        />
        <StatCard
          icon={<Activity className="h-4 w-4 text-violet-400" />}
          label="STFT / LTFT"
          value={`${telemetry.shortTermFuelTrimPct ?? '—'}% / ${telemetry.longTermFuelTrimPct ?? '—'}%`}
          status={capabilities.shortTermFuelTrimPct}
        />
        <StatCard
          icon={<Droplets className="h-4 w-4 text-amber-400" />}
          label="Oil (Temp / Press / Lvl)"
          value={`${fmtTemp(telemetry.oilTempC, imperial)} · ${fmtPressure(telemetry.oilPressureKpa, imperial)} · ${
            telemetry.oilLevelPct !== null ? `${telemetry.oilLevelPct}%` : '—'
          }`}
          status={capabilities.oilPressureKpa}
        />
      </div>

      {/* Chassis: TPMS & Wheel Speeds + Trip & Performance */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* TPMS & Wheel Speeds */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-200">Wheels: TPMS &amp; Speeds</h3>
            <CapabilityBadge status={capabilities.tpms} />
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            {(['fl', 'fr', 'rl', 'rr'] as const).map((pos) => (
              <div key={pos} className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
                <div className="font-semibold uppercase text-slate-400">{pos} Wheel</div>
                <div className="mt-1 font-mono text-sm text-white">
                  {fmtPressure(telemetry.tpmsKpa[pos], imperial)}
                </div>
                <div className="text-slate-400">
                  {fmtSpeed(telemetry.wheelSpeedKmh[pos], imperial)} {speedUnit}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Trip Computer */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-200">Trip Computer</h3>
            <button
              onClick={resetTrip}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800"
            >
              <RotateCcw className="h-3 w-3" /> Reset
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-slate-950/60 p-3">
              <div className="text-xs text-slate-400">Distance</div>
              <div className="mt-1 font-mono text-lg font-semibold text-white">
                {imperial ? `${(distanceKm * 0.621371).toFixed(2)} mi` : `${distanceKm.toFixed(2)} km`}
              </div>
            </div>
            <div className="rounded-xl bg-slate-950/60 p-3">
              <div className="text-xs text-slate-400">Drive Time</div>
              <div className="mt-1 font-mono text-lg font-semibold text-white">{elapsedMin} min</div>
            </div>
            <div className="rounded-xl bg-slate-950/60 p-3">
              <div className="text-xs text-slate-400">Avg Speed</div>
              <div className="mt-1 font-mono text-lg font-semibold text-white">
                {fmtSpeed(avgSpeedKmh, imperial)} {speedUnit}
              </div>
            </div>
            <div className="rounded-xl bg-slate-950/60 p-3">
              <div className="text-xs text-slate-400">Max Speed</div>
              <div className="mt-1 font-mono text-lg font-semibold text-white">
                {fmtSpeed(maxSpeedKmh, imperial)} {speedUnit}
              </div>
            </div>
          </div>
        </div>

        {/* Performance Mode */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-200">
              <Timer className="h-4 w-4 text-orange-400" />
              Performance ({imperial ? '0–60 mph' : '0–100 km/h'})
            </h3>
            <button
              onClick={() => {
                setPerfArmed((a) => !a);
                setPerfStartMs(null);
              }}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                perfArmed
                  ? 'bg-orange-500 text-white'
                  : 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              {perfArmed ? (perfStartMs ? 'Running...' : 'Armed (Launch!)') : 'Arm Launch'}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-950/60 p-3">
              <div className="text-xs text-slate-400">Last Run</div>
              <div className="mt-1 font-mono text-2xl font-bold text-white">
                {lastRunSec !== null ? `${lastRunSec}s` : '—'}
              </div>
            </div>
            <div className="rounded-xl bg-slate-950/60 p-3">
              <div className="text-xs text-slate-400">Personal Best</div>
              <div className="mt-1 font-mono text-2xl font-bold text-emerald-400">
                {bestRunSec !== null ? `${bestRunSec}s` : '—'}
              </div>
            </div>
          </div>
          <p className="mt-3 text-xs text-slate-400">
            Stop the vehicle, tap <strong>Arm Launch</strong>, and accelerate. Timer starts automatically above 2 {speedUnit}.
          </p>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  status,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  status: SupportStatus;
}) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs text-slate-400">
          {icon}
          {label}
        </span>
        <CapabilityBadge status={status} />
      </div>
      <div className="mt-2 truncate font-mono text-lg font-semibold text-white">{value}</div>
    </div>
  );
}
