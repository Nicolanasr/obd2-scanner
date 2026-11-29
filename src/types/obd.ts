export type SupportStatus = 'supported' | 'unsupported' | 'simulated' | 'unknown';

export type ConnectionMode = 'simulator' | 'bluetooth' | 'serial' | 'bridge';

export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error';

export type ControlId =
  | 'remoteStart'
  | 'lockDoors'
  | 'unlockDoors'
  | 'windowsUp'
  | 'windowsDown'
  | 'openTrunk'
  | 'acToggle'
  | 'autoDoorLock'
  | 'headlights'
  | 'partyMode'
  | 'musicTrigger'
  | 'pressPedal'
  | 'serviceReset';

export type SensorKey =
  | 'rpm'
  | 'speedKmh'
  | 'coolantTempC'
  | 'intakeTempC'
  | 'ambientTempC'
  | 'fuelLevelPct'
  | 'throttlePct'
  | 'batteryVolts'
  | 'engineLoadPct'
  | 'mafGramsSec'
  | 'mapKpa'
  | 'shortTermFuelTrimPct'
  | 'longTermFuelTrimPct'
  | 'timingAdvanceDeg'
  | 'oilTempC'
  | 'oilPressureKpa'
  | 'oilLevelPct'
  | 'tpms'
  | 'wheelSpeeds';

export interface WheelValues {
  fl: number | null;
  fr: number | null;
  rl: number | null;
  rr: number | null;
}

export interface TelemetryData {
  timestamp: number;
  rpm: number | null;
  speedKmh: number | null;
  coolantTempC: number | null;
  intakeTempC: number | null;
  ambientTempC: number | null;
  fuelLevelPct: number | null;
  throttlePct: number | null;
  batteryVolts: number | null;
  engineLoadPct: number | null;
  mafGramsSec: number | null;
  mapKpa: number | null;
  shortTermFuelTrimPct: number | null;
  longTermFuelTrimPct: number | null;
  timingAdvanceDeg: number | null;
  oilTempC: number | null;
  oilPressureKpa: number | null;
  oilLevelPct: number | null;
  tpmsKpa: WheelValues;
  wheelSpeedKmh: WheelValues;
}

export interface CarProfile {
  id: string;
  make: string;
  model: string;
  year: number;
  engine: string;
  protocolHint: string;
  redlineRpm: number;
  tankLiters: number;
  notes?: string;
}

export interface ManualPage {
  page: number;
  text: string;
}

export interface StoredManual {
  id: string;
  carId: string;
  fileName: string;
  uploadedAt: number;
  pageCount: number;
  pages: ManualPage[];
}

export interface ManualSearchHit {
  manualId: string;
  fileName: string;
  page: number;
  snippet: string;
}

export interface DtcEntry {
  code: string;
  system: string;
  title: string;
  severity: 'low' | 'medium' | 'high';
  causes: string[];
  fixSteps: string[];
  manualHits?: ManualSearchHit[];
}

export interface ControlState {
  engineRunning: boolean;
  doorsLocked: boolean;
  windowsOpenPct: number;
  trunkOpen: boolean;
  acOn: boolean;
  autoDoorLock: boolean;
  headlightsOn: boolean;
  partyModeActive: boolean;
  musicPlaying: boolean;
  pedalPressedPct: number;
  serviceIntervalKm: number;
}

export interface RecordedSession {
  id: string;
  carId: string;
  carName: string;
  startedAt: number;
  endedAt: number;
  samples: TelemetryData[];
}

export interface AppSettings {
  units: 'metric' | 'imperial';
  aiProvider: 'none' | 'gemini' | 'openai';
  aiApiKey: string;
}
