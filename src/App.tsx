import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bluetooth,
  BluetoothOff,
  Car,
  Database,
  Gauge,
  Settings,
  Sliders,
  Volume2,
  Wrench,
} from 'lucide-react';
import { ControlsView } from './components/ControlsView';
import { DashboardView } from './components/DashboardView';
import { DiagnosticsView } from './components/DiagnosticsView';
import { GarageView } from './components/GarageView';
import { RecorderView } from './components/RecorderView';
import { SettingsView } from './components/SettingsView';
import { SoundView } from './components/SoundView';
import { DEFAULT_CARS } from './data/cars';
import {
  createEmptyTelemetry,
  LocalBridgeObdDriver,
  ObdDriver,
  SimulatorObdDriver,
  WebBluetoothObdDriver,
  WebSerialObdDriver,
} from './services/obdTransport';
import { EngineSoundSynthesizer, SoundConfig } from './services/soundEngine';
import {
  deleteCar,
  deleteManual,
  deleteSession,
  getCars,
  getManualsForCar,
  getSelectedCarId,
  getSessions,
  getSettings,
  saveCar,
  saveManual,
  saveSession,
  saveSettings,
  setSelectedCarId,
} from './services/storage';
import {
  AppSettings,
  CarProfile,
  ConnectionMode,
  ConnectionState,
  ControlId,
  ControlState,
  RecordedSession,
  StoredManual,
  TelemetryData,
} from './types/obd';

type TabId = 'dashboard' | 'diagnostics' | 'controls' | 'sound' | 'recorder' | 'garage' | 'settings';

export function App() {
  const [tab, setTab] = useState<TabId>('dashboard');
  const [mode, setMode] = useState<ConnectionMode>('simulator');
  const [connState, setConnState] = useState<ConnectionState>('disconnected');
  const [connError, setConnError] = useState<string | null>(null);

  const [cars, setCars] = useState<CarProfile[]>(DEFAULT_CARS);
  const [selectedCarId, setSelectedCarIdState] = useState<string>(DEFAULT_CARS[0].id);
  const [manuals, setManuals] = useState<StoredManual[]>([]);
  const [sessions, setSessions] = useState<RecordedSession[]>([]);
  const [settings, setSettingsState] = useState<AppSettings>({
    units: 'metric',
    aiProvider: 'none',
    aiApiKey: '',
  });

  const driverRef = useRef<ObdDriver>(new SimulatorObdDriver());
  const soundRef = useRef<EngineSoundSynthesizer>(new EngineSoundSynthesizer());

  const [telemetry, setTelemetry] = useState<TelemetryData>(createEmptyTelemetry);
  const [controlState, setControlState] = useState<ControlState>(() => driverRef.current.getControlState());
  const [soundActive, setSoundActive] = useState(false);
  const [soundConfig, setSoundConfig] = useState<SoundConfig>(() => soundRef.current.getConfig());

  const [recording, setRecording] = useState(false);
  const recordingStartRef = useRef<number>(0);
  const recordingSamplesRef = useRef<TelemetryData[]>([]);
  const [sampleCount, setSampleCount] = useState(0);

  const selectedCar = cars.find((c) => c.id === selectedCarId) ?? cars[0];

  // Initial load from IndexedDB
  useEffect(() => {
    (async () => {
      const [loadedCars, carId, loadedSessions, loadedSettings] = await Promise.all([
        getCars(),
        getSelectedCarId(),
        getSessions(),
        getSettings(),
      ]);
      setCars(loadedCars);
      const validId = loadedCars.some((c) => c.id === carId) ? carId : loadedCars[0].id;
      setSelectedCarIdState(validId);
      setManuals(await getManualsForCar(validId));
      setSessions(loadedSessions);
      setSettingsState(loadedSettings);
    })();
  }, []);

  const handleSelectCar = async (id: string) => {
    setSelectedCarIdState(id);
    await setSelectedCarId(id);
    setManuals(await getManualsForCar(id));
  };

  const handleConnect = useCallback(async () => {
    setConnError(null);
    setConnState('connecting');
    try {
      await driverRef.current.disconnect();
      driverRef.current =
        mode === 'bluetooth'
          ? new WebBluetoothObdDriver()
          : mode === 'bridge'
          ? new LocalBridgeObdDriver()
          : mode === 'serial'
          ? new WebSerialObdDriver()
          : new SimulatorObdDriver();
      await driverRef.current.connect();
      setControlState(driverRef.current.getControlState());
      setConnState('connected');
    } catch (err) {
      setConnState('error');
      setConnError(err instanceof Error ? err.message : 'Connection failed');
    }
  }, [mode]);

  const handleDisconnect = useCallback(async () => {
    await driverRef.current.disconnect();
    setConnState('disconnected');
  }, []);

  // Auto-connect simulator on first boot for instant out-of-box experience
  useEffect(() => {
    if (mode === 'simulator' && connState === 'disconnected') {
      handleConnect();
    }
  }, [mode, connState, handleConnect]);

  // Live telemetry polling loop
  useEffect(() => {
    if (connState !== 'connected') return;
    let cancelled = false;
    let timer: number;

    const poll = async () => {
      if (cancelled) return;
      try {
        const data = await driverRef.current.pollTelemetry();
        if (cancelled) return;
        setTelemetry(data);
        if (soundRef.current.isRunning()) {
          soundRef.current.updateTelemetry(data.rpm ?? 0, data.throttlePct ?? 0, data.speedKmh ?? 0);
        }
        if (recording) {
          recordingSamplesRef.current.push(data);
          setSampleCount(recordingSamplesRef.current.length);
        }
      } catch {
        // Ignore transient poll errors
      }
      if (!cancelled) {
        timer = window.setTimeout(poll, mode === 'simulator' ? 220 : 50);
      }
    };

    poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [connState, mode, recording]);

  const handleToggleSound = () => {
    if (soundRef.current.isRunning()) {
      soundRef.current.stop();
      setSoundActive(false);
    } else {
      soundRef.current.start();
      setSoundActive(true);
    }
  };

  const handleChangeSoundConfig = (partial: Partial<SoundConfig>) => {
    soundRef.current.updateConfig(partial);
    setSoundConfig(soundRef.current.getConfig());
  };

  const handleStartRecording = () => {
    recordingStartRef.current = Date.now();
    recordingSamplesRef.current = [];
    setSampleCount(0);
    setRecording(true);
  };

  const handleStopRecording = async () => {
    setRecording(false);
    const session: RecordedSession = {
      id: `rec-${Date.now()}`,
      carId: selectedCar.id,
      carName: `${selectedCar.year} ${selectedCar.make} ${selectedCar.model}`,
      startedAt: recordingStartRef.current,
      endedAt: Date.now(),
      samples: recordingSamplesRef.current,
    };
    await saveSession(session);
    setSessions(await getSessions());
  };

  const handleExecuteControl = async (id: ControlId, value?: boolean | number) => {
    const res = await driverRef.current.executeControl(id, value);
    setControlState(driverRef.current.getControlState());
    return res;
  };

  const handleChangeMode = async (nextMode: ConnectionMode) => {
    if (nextMode === mode) return;
    await driverRef.current.disconnect();
    setConnState('disconnected');
    setConnError(null);
    setMode(nextMode);
  };

  const navItems: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <Gauge className="h-4 w-4" /> },
    { id: 'diagnostics', label: 'Diagnostics', icon: <Wrench className="h-4 w-4" /> },
    { id: 'controls', label: 'Controls', icon: <Sliders className="h-4 w-4" /> },
    { id: 'sound', label: 'Fun Sound', icon: <Volume2 className="h-4 w-4" /> },
    { id: 'recorder', label: 'Recorder', icon: <Database className="h-4 w-4" /> },
    { id: 'garage', label: 'Garage', icon: <Car className="h-4 w-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#090d16] pb-20 text-slate-100 md:pb-8">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-[#090d16]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">OBD2 Pro Scanner</div>
              <div className="text-[11px] text-slate-400">
                {selectedCar.year} {selectedCar.make} {selectedCar.model} · {driverRef.current.protocolName}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedCar.id}
              onChange={(e) => handleSelectCar(e.target.value)}
              className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200"
            >
              {cars.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.year} {c.make} {c.model}
                </option>
              ))}
            </select>

            {connState === 'connected' ? (
              <button
                onClick={handleDisconnect}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300"
              >
                <Bluetooth className="h-3.5 w-3.5" />
                {mode === 'simulator' ? 'Simulator Live' : driverRef.current.deviceName}
              </button>
            ) : (
              <button
                onClick={handleConnect}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
              >
                <BluetoothOff className="h-3.5 w-3.5" />
                {connState === 'connecting'
                  ? 'Connecting...'
                  : mode === 'bluetooth'
                  ? 'Connect BLE'
                  : mode === 'bridge'
                  ? 'Connect Bridge'
                  : mode === 'serial'
                  ? 'Connect Serial'
                  : 'Start Sim'}
              </button>
            )}
          </div>
        </div>

        {/* Desktop Nav */}
        <nav className="mx-auto hidden max-w-6xl gap-1 px-4 pb-2 md:flex">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                tab === item.id
                  ? 'bg-sky-500/15 text-sky-300'
                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl p-4">
        {connError && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-200">
            {connError}
          </div>
        )}

        {tab === 'dashboard' && (
          <DashboardView
            car={selectedCar}
            telemetry={telemetry}
            capabilities={driverRef.current.getSensorCapabilities()}
            settings={settings}
          />
        )}

        {tab === 'diagnostics' && (
          <DiagnosticsView
            car={selectedCar}
            manuals={manuals}
            settings={settings}
            connected={connState === 'connected'}
            onScan={() => driverRef.current.scanDtcs()}
            onClear={() => driverRef.current.clearDtcs()}
          />
        )}

        {tab === 'controls' && (
          <ControlsView
            capabilities={driverRef.current.getControlCapabilities()}
            controlState={controlState}
            onExecute={handleExecuteControl}
          />
        )}

        {tab === 'sound' && (
          <SoundView
            active={soundActive}
            config={soundConfig}
            telemetry={telemetry}
            onToggle={handleToggleSound}
            onChangeConfig={handleChangeSoundConfig}
            onUploadSample={async (file) => {
              await soundRef.current.loadCustomSample(file);
              setSoundConfig(soundRef.current.getConfig());
            }}
          />
        )}

        {tab === 'recorder' && (
          <RecorderView
            recording={recording}
            sampleCount={sampleCount}
            sessions={sessions}
            onStart={handleStartRecording}
            onStop={handleStopRecording}
            onDelete={async (id) => {
              await deleteSession(id);
              setSessions(await getSessions());
            }}
          />
        )}

        {tab === 'garage' && (
          <GarageView
            cars={cars}
            selectedCarId={selectedCar.id}
            manuals={manuals}
            onSelectCar={handleSelectCar}
            onAddCar={async (car) => {
              await saveCar(car);
              setCars(await getCars());
            }}
            onDeleteCar={async (id) => {
              await deleteCar(id);
              const next = await getCars();
              setCars(next);
              if (id === selectedCar.id && next[0]) {
                await handleSelectCar(next[0].id);
              }
            }}
            onSaveManual={async (manual) => {
              await saveManual(manual);
              setManuals(await getManualsForCar(selectedCar.id));
            }}
            onDeleteManual={async (id) => {
              await deleteManual(id);
              setManuals(await getManualsForCar(selectedCar.id));
            }}
          />
        )}

        {tab === 'settings' && (
          <SettingsView
            mode={mode}
            settings={settings}
            debugLogs={driverRef.current.getDebugLogs?.() ?? []}
            onChangeMode={handleChangeMode}
            onSaveSettings={async (next) => {
              setSettingsState(next);
              await saveSettings(next);
            }}
          />
        )}
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="fixed inset-x-0 bottom-0 z-20 flex justify-around border-t border-slate-800 bg-[#090d16]/95 py-1.5 backdrop-blur md:hidden">
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] ${
              tab === item.id ? 'text-sky-400' : 'text-slate-400'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
export default App;
