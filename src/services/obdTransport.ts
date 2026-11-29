import {
  ControlId,
  ControlState,
  SensorKey,
  SupportStatus,
  TelemetryData,
} from '../types/obd';
import {
  decodeDtcs,
  decodeMode01Pid,
  extractHexBytes,
  parseBatteryVoltage,
  parseSupportedPidsBitmask,
  SUPPORTED_PIDS_QUERIES,
} from './obdProtocol';

export interface ObdDriver {
  readonly mode: 'simulator' | 'bluetooth' | 'serial' | 'bridge';
  readonly deviceName: string;
  readonly protocolName: string;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  pollTelemetry(): Promise<TelemetryData>;
  scanDtcs(): Promise<string[]>;
  clearDtcs(): Promise<boolean>;
  getSensorCapabilities(): Record<SensorKey, SupportStatus>;
  getControlCapabilities(): Record<ControlId, SupportStatus>;
  getControlState(): ControlState;
  executeControl(id: ControlId, value?: boolean | number): Promise<{ ok: boolean; message: string }>;
  getDebugLogs?(): string[];
}

const PID_TO_SENSOR: Array<{ pid: string; responseHeader: string; key: keyof TelemetryData }> = [
  { pid: '010C', responseHeader: '410C', key: 'rpm' },
  { pid: '010D', responseHeader: '410D', key: 'speedKmh' },
  { pid: '0105', responseHeader: '4105', key: 'coolantTempC' },
  { pid: '010F', responseHeader: '410F', key: 'intakeTempC' },
  { pid: '0146', responseHeader: '4146', key: 'ambientTempC' },
  { pid: '012F', responseHeader: '412F', key: 'fuelLevelPct' },
  { pid: '0111', responseHeader: '4111', key: 'throttlePct' },
  { pid: '0104', responseHeader: '4104', key: 'engineLoadPct' },
  { pid: '0110', responseHeader: '4110', key: 'mafGramsSec' },
  { pid: '010B', responseHeader: '410B', key: 'mapKpa' },
  { pid: '0106', responseHeader: '4106', key: 'shortTermFuelTrimPct' },
  { pid: '0107', responseHeader: '4107', key: 'longTermFuelTrimPct' },
  { pid: '010E', responseHeader: '410E', key: 'timingAdvanceDeg' },
  { pid: '015C', responseHeader: '415C', key: 'oilTempC' },
];

export function createEmptyTelemetry(): TelemetryData {
  return {
    timestamp: Date.now(),
    rpm: null,
    speedKmh: null,
    coolantTempC: null,
    intakeTempC: null,
    ambientTempC: null,
    fuelLevelPct: null,
    throttlePct: null,
    batteryVolts: null,
    engineLoadPct: null,
    mafGramsSec: null,
    mapKpa: null,
    shortTermFuelTrimPct: null,
    longTermFuelTrimPct: null,
    timingAdvanceDeg: null,
    oilTempC: null,
    oilPressureKpa: null,
    oilLevelPct: null,
    tpmsKpa: { fl: null, fr: null, rl: null, rr: null },
    wheelSpeedKmh: { fl: null, fr: null, rl: null, rr: null },
  };
}

export class SimulatorObdDriver implements ObdDriver {
  readonly mode = 'simulator' as const;
  readonly deviceName = 'OBD2 Virtual ECU Simulator';
  readonly protocolName = 'Simulated CAN 500kbps';

  private tick = 0;
  private dtcs = ['P0128', 'P0420'];
  private speed = 0;
  private rpm = 820;
  private coolant = 72;
  private fuel = 68;
  private controlState: ControlState = {
    engineRunning: true,
    doorsLocked: false,
    windowsOpenPct: 0,
    trunkOpen: false,
    acOn: false,
    autoDoorLock: true,
    headlightsOn: false,
    partyModeActive: false,
    musicPlaying: false,
    pedalPressedPct: 0,
    serviceIntervalKm: 4200,
  };

  async connect(): Promise<void> {
    await new Promise((r) => setTimeout(r, 250));
  }

  async disconnect(): Promise<void> {}

  setManualThrottle(pct: number): void {
    this.controlState.pedalPressedPct = Math.max(0, Math.min(100, pct));
  }

  async pollTelemetry(): Promise<TelemetryData> {
    this.tick++;
    const pedal = this.controlState.pedalPressedPct;

    if (!this.controlState.engineRunning) {
      this.rpm = 0;
      this.speed = Math.max(0, this.speed - 4);
    } else {
      // If user is pressing the virtual pedal, rev/accelerate directly; otherwise cruise wave
      const targetThrottle =
        pedal > 0 ? pedal : Math.max(8, Math.round(28 + 24 * Math.sin(this.tick * 0.14)));
      const targetRpm = 800 + targetThrottle * 52 + (this.controlState.acOn ? 140 : 0);
      this.rpm = Math.round(this.rpm + (targetRpm - this.rpm) * 0.35);

      const targetSpeed = Math.min(185, Math.max(0, (targetThrottle - 8) * 1.65));
      this.speed = Math.round(Math.max(0, this.speed + (targetSpeed - this.speed) * 0.2));
      this.coolant = Math.min(92, this.coolant + 0.08);
      this.fuel = Math.max(5, Number((this.fuel - 0.002).toFixed(2)));
    }

    const throttle = this.controlState.engineRunning
      ? pedal > 0
        ? pedal
        : Math.max(8, Math.round(28 + 24 * Math.sin(this.tick * 0.14)))
      : 0;

    const wheelJitter = () => (this.speed > 2 ? Number((Math.random() * 0.8 - 0.4).toFixed(1)) : 0);

    return {
      timestamp: Date.now(),
      rpm: this.rpm,
      speedKmh: this.speed,
      coolantTempC: Math.round(this.coolant),
      intakeTempC: Math.round(27 + Math.sin(this.tick * 0.05) * 2),
      ambientTempC: 24,
      fuelLevelPct: Math.round(this.fuel),
      throttlePct: throttle,
      batteryVolts: this.controlState.engineRunning ? 14.1 : 12.5,
      engineLoadPct: this.controlState.engineRunning ? Math.min(99, Math.round(throttle * 0.92 + 10)) : 0,
      mafGramsSec: this.controlState.engineRunning ? Number((3.2 + (this.rpm / 6500) * 95).toFixed(1)) : 0,
      mapKpa: this.controlState.engineRunning ? Math.round(32 + throttle * 0.68) : 101,
      shortTermFuelTrimPct: Number((Math.sin(this.tick * 0.2) * 3.2).toFixed(1)),
      longTermFuelTrimPct: 1.6,
      timingAdvanceDeg: this.controlState.engineRunning ? Number((10 + (this.rpm / 6500) * 24).toFixed(1)) : 0,
      oilTempC: Math.round(this.coolant + 8),
      oilPressureKpa: this.controlState.engineRunning ? Math.round(180 + (this.rpm / 6500) * 310) : 0,
      oilLevelPct: 86,
      tpmsKpa: { fl: 228, fr: 230, rl: 224, rr: 226 },
      wheelSpeedKmh: {
        fl: Math.max(0, Math.round(this.speed + wheelJitter())),
        fr: Math.max(0, Math.round(this.speed + wheelJitter())),
        rl: Math.max(0, Math.round(this.speed + wheelJitter())),
        rr: Math.max(0, Math.round(this.speed + wheelJitter())),
      },
    };
  }

  async scanDtcs(): Promise<string[]> {
    await new Promise((r) => setTimeout(r, 350));
    return [...this.dtcs];
  }

  async clearDtcs(): Promise<boolean> {
    this.dtcs = [];
    return true;
  }

  getSensorCapabilities(): Record<SensorKey, SupportStatus> {
    return {
      rpm: 'simulated',
      speedKmh: 'simulated',
      coolantTempC: 'simulated',
      intakeTempC: 'simulated',
      ambientTempC: 'simulated',
      fuelLevelPct: 'simulated',
      throttlePct: 'simulated',
      batteryVolts: 'simulated',
      engineLoadPct: 'simulated',
      mafGramsSec: 'simulated',
      mapKpa: 'simulated',
      shortTermFuelTrimPct: 'simulated',
      longTermFuelTrimPct: 'simulated',
      timingAdvanceDeg: 'simulated',
      oilTempC: 'simulated',
      oilPressureKpa: 'simulated',
      oilLevelPct: 'simulated',
      tpms: 'simulated',
      wheelSpeeds: 'simulated',
    };
  }

  getControlCapabilities(): Record<ControlId, SupportStatus> {
    return {
      remoteStart: 'simulated',
      lockDoors: 'simulated',
      unlockDoors: 'simulated',
      windowsUp: 'simulated',
      windowsDown: 'simulated',
      openTrunk: 'simulated',
      acToggle: 'simulated',
      autoDoorLock: 'simulated',
      headlights: 'simulated',
      partyMode: 'simulated',
      musicTrigger: 'simulated',
      pressPedal: 'simulated',
      serviceReset: 'simulated',
    };
  }

  getControlState(): ControlState {
    return { ...this.controlState };
  }

  async executeControl(id: ControlId, value?: boolean | number): Promise<{ ok: boolean; message: string }> {
    switch (id) {
      case 'remoteStart':
        this.controlState.engineRunning = !this.controlState.engineRunning;
        return {
          ok: true,
          message: this.controlState.engineRunning ? 'Simulated engine started' : 'Simulated engine stopped',
        };
      case 'lockDoors':
        this.controlState.doorsLocked = true;
        return { ok: true, message: 'Doors locked (simulated)' };
      case 'unlockDoors':
        this.controlState.doorsLocked = false;
        return { ok: true, message: 'Doors unlocked (simulated)' };
      case 'windowsUp':
        this.controlState.windowsOpenPct = 0;
        return { ok: true, message: 'All windows closed (simulated)' };
      case 'windowsDown':
        this.controlState.windowsOpenPct = 100;
        return { ok: true, message: 'All windows rolled down (simulated)' };
      case 'openTrunk':
        this.controlState.trunkOpen = !this.controlState.trunkOpen;
        return { ok: true, message: this.controlState.trunkOpen ? 'Trunk popped (simulated)' : 'Trunk closed (simulated)' };
      case 'acToggle':
        this.controlState.acOn = !this.controlState.acOn;
        return { ok: true, message: `A/C ${this.controlState.acOn ? 'ON' : 'OFF'} (simulated)` };
      case 'autoDoorLock':
        this.controlState.autoDoorLock = typeof value === 'boolean' ? value : !this.controlState.autoDoorLock;
        return { ok: true, message: `Auto door lock ${this.controlState.autoDoorLock ? 'enabled' : 'disabled'} (simulated)` };
      case 'headlights':
        this.controlState.headlightsOn = !this.controlState.headlightsOn;
        return { ok: true, message: `Headlights ${this.controlState.headlightsOn ? 'ON' : 'OFF'} (simulated)` };
      case 'partyMode':
        this.controlState.partyModeActive = !this.controlState.partyModeActive;
        return { ok: true, message: `Party Mode ${this.controlState.partyModeActive ? 'ACTIVE' : 'STOPPED'} (simulated)` };
      case 'musicTrigger':
        this.controlState.musicPlaying = !this.controlState.musicPlaying;
        return { ok: true, message: `In-car audio ${this.controlState.musicPlaying ? 'playing' : 'paused'} (simulated)` };
      case 'pressPedal':
        this.setManualThrottle(typeof value === 'number' ? value : 65);
        return { ok: true, message: `Virtual pedal set to ${this.controlState.pedalPressedPct}%` };
      case 'serviceReset':
        this.controlState.serviceIntervalKm = 10000;
        return { ok: true, message: 'Service interval reset to 10,000 km (simulated)' };
    }
  }
}

// Common BLE GATT Service/Characteristic pairs used by Veepeak, OBDLink CX, vLinker, Vgate iCar Pro, and generic BLE ELM327
const BLE_PROFILES = [
  { service: '0000fff0-0000-1000-8000-00805f9b34fb', rx: '0000fff1-0000-1000-8000-00805f9b34fb', tx: '0000fff2-0000-1000-8000-00805f9b34fb' },
  { service: '0000ffe0-0000-1000-8000-00805f9b34fb', rx: '0000ffe1-0000-1000-8000-00805f9b34fb', tx: '0000ffe1-0000-1000-8000-00805f9b34fb' },
  { service: '000018f0-0000-1000-8000-00805f9b34fb', rx: '00002af0-0000-1000-8000-00805f9b34fb', tx: '00002af1-0000-1000-8000-00805f9b34fb' },
  { service: '6e400001-b5a3-f393-e0a9-e50e24dcca9e', rx: '6e400003-b5a3-f393-e0a9-e50e24dcca9e', tx: '6e400002-b5a3-f393-e0a9-e50e24dcca9e' },
];

abstract class Elm327BaseDriver implements ObdDriver {
  abstract readonly mode: 'bluetooth' | 'serial' | 'bridge';
  deviceName = 'ELM327 OBD2 Adapter';
  protocolName = 'Auto-Detecting...';

  private responseBuffer = '';
  private pendingResolve: ((val: string) => void) | null = null;
  private supportedPids = new Set<string>();
  private commandQueue: Promise<unknown> = Promise.resolve();
  private debugLogs: string[] = [];
  private pollCount = 0;
  private lastTelemetry: TelemetryData = createEmptyTelemetry();
  protected encoder = new TextEncoder();
  protected decoder = new TextDecoder();

  getDebugLogs(): string[] {
    return [...this.debugLogs];
  }

  private pushLog(cmd: string, raw: string): void {
    const clean = raw.replace(/\r/g, ' ').replace(/\n/g, ' ').trim();
    this.debugLogs = [`${cmd} -> ${clean}`, ...this.debugLogs].slice(0, 12);
  }

  protected abstract openTransport(): Promise<void>;
  protected abstract closeTransport(): Promise<void>;
  protected abstract writeRaw(payload: Uint8Array): Promise<void>;

  async connect(): Promise<void> {
    await this.openTransport();
    await this.sendCommand('ATZ', 3000);
    await new Promise((r) => setTimeout(r, 200));
    this.responseBuffer = '';

    await this.sendCommand('ATE0');
    await this.sendCommand('ATL0');
    await this.sendCommand('ATS0');
    await this.sendCommand('ATAT2'); // Aggressive adaptive timing for faster live polling
    await this.sendCommand('ATSP0');

    await this.probeSupportedPids();

    const proto = await this.sendCommand('ATDP');
    this.protocolName = proto.replace(/>/g, '').trim() || 'OBD2 Auto';
  }

  async disconnect(): Promise<void> {
    await this.closeTransport();
  }

  protected onIncomingText(chunk: string): void {
    this.responseBuffer += chunk;
    if (this.responseBuffer.includes('>') && this.pendingResolve) {
      const resolve = this.pendingResolve;
      const full = this.responseBuffer;
      this.responseBuffer = '';
      this.pendingResolve = null;
      resolve(full);
    }
  }

  private sendCommand(cmd: string, timeoutMs = 2500): Promise<string> {
    const run = async () => {
      this.responseBuffer = '';
      const payload = this.encoder.encode(`${cmd}\r`);

      const responsePromise = new Promise<string>((resolve) => {
        this.pendingResolve = resolve;
        setTimeout(() => {
          if (this.pendingResolve === resolve) {
            this.pendingResolve = null;
            const partial = this.responseBuffer;
            this.responseBuffer = '';
            resolve(partial);
          }
        }, timeoutMs);
      });

      await this.writeRaw(payload);
      const res = await responsePromise;
      if (cmd !== 'AT RV') this.pushLog(cmd, res);
      return res;
    };

    const next = this.commandQueue.then(run, run);
    this.commandQueue = next;
    return next;
  }

  private async probeSupportedPids(): Promise<void> {
    this.supportedPids.clear();
    const bases = [0x00, 0x20, 0x40, 0x60];

    for (let i = 0; i < SUPPORTED_PIDS_QUERIES.length; i++) {
      const query = SUPPORTED_PIDS_QUERIES[i];
      const raw = await this.sendCommand(query, i === 0 ? 8000 : 3000);
      const bytes = extractHexBytes(raw, `41${query.slice(2)}`);
      if (!bytes) break;

      const found = parseSupportedPidsBitmask(bases[i], bytes);
      found.forEach((p) => this.supportedPids.add(p));

      const nextBlockPid = `01${(bases[i] + 0x20).toString(16).toUpperCase().padStart(2, '0')}`;
      if (!found.has(nextBlockPid)) break;
    }
  }

  async pollTelemetry(): Promise<TelemetryData> {
    const FAST_PIDS = new Set(['010C', '010D', '0111']);
    const pollSlow = this.pollCount % 6 === 0;
    this.pollCount++;

    const data: TelemetryData = { ...this.lastTelemetry, timestamp: Date.now() };

    for (const item of PID_TO_SENSOR) {
      if (!this.supportedPids.has(item.pid)) continue;
      if (!pollSlow && !FAST_PIDS.has(item.pid)) continue;

      const raw = await this.sendCommand(item.pid, 900);
      const bytes = extractHexBytes(raw, item.responseHeader);
      if (bytes) {
        const val = decodeMode01Pid(item.pid, bytes);
        if (val !== null) {
          (data[item.key] as number | null) = val;
        }
      }
    }

    if (pollSlow) {
      const rvRaw = await this.sendCommand('AT RV', 800);
      const volts = parseBatteryVoltage(rvRaw);
      if (volts !== null) data.batteryVolts = volts;
    }

    this.lastTelemetry = data;
    return data;
  }

  async scanDtcs(): Promise<string[]> {
    const storedRaw = await this.sendCommand('03', 3000);
    const pendingRaw = await this.sendCommand('07', 3000);
    const combined = new Set([...decodeDtcs(storedRaw), ...decodeDtcs(pendingRaw)]);
    return Array.from(combined);
  }

  async clearDtcs(): Promise<boolean> {
    const raw = await this.sendCommand('04', 3000);
    return raw.toUpperCase().includes('44') || raw.toUpperCase().includes('OK');
  }

  getSensorCapabilities(): Record<SensorKey, SupportStatus> {
    const has = (pid: string): SupportStatus => (this.supportedPids.has(pid) ? 'supported' : 'unsupported');
    return {
      rpm: has('010C'),
      speedKmh: has('010D'),
      coolantTempC: has('0105'),
      intakeTempC: has('010F'),
      ambientTempC: has('0146'),
      fuelLevelPct: has('012F'),
      throttlePct: has('0111'),
      batteryVolts: 'supported',
      engineLoadPct: has('0104'),
      mafGramsSec: has('0110'),
      mapKpa: has('010B'),
      shortTermFuelTrimPct: has('0106'),
      longTermFuelTrimPct: has('0107'),
      timingAdvanceDeg: has('010E'),
      oilTempC: has('015C'),
      oilPressureKpa: 'unsupported',
      oilLevelPct: 'unsupported',
      tpms: 'unsupported',
      wheelSpeeds: 'unsupported',
    };
  }

  getControlCapabilities(): Record<ControlId, SupportStatus> {
    return {
      remoteStart: 'unsupported',
      lockDoors: 'unsupported',
      unlockDoors: 'unsupported',
      windowsUp: 'unsupported',
      windowsDown: 'unsupported',
      openTrunk: 'unsupported',
      acToggle: 'unsupported',
      autoDoorLock: 'unsupported',
      headlights: 'unsupported',
      partyMode: 'unsupported',
      musicTrigger: 'unsupported',
      pressPedal: 'unsupported',
      serviceReset: 'unsupported',
    };
  }

  getControlState(): ControlState {
    return {
      engineRunning: false,
      doorsLocked: false,
      windowsOpenPct: 0,
      trunkOpen: false,
      acOn: false,
      autoDoorLock: false,
      headlightsOn: false,
      partyModeActive: false,
      musicPlaying: false,
      pedalPressedPct: 0,
      serviceIntervalKm: 0,
    };
  }

  async executeControl(id: ControlId): Promise<{ ok: boolean; message: string }> {
    return {
      ok: false,
      message: `${id} is not supported over standard OBD2 on this vehicle/adapter.`,
    };
  }
}

export class WebBluetoothObdDriver extends Elm327BaseDriver {
  readonly mode = 'bluetooth' as const;
  private device: BluetoothDevice | null = null;
  private txChar: BluetoothRemoteGATTCharacteristic | null = null;
  private rxChar: BluetoothRemoteGATTCharacteristic | null = null;

  protected async openTransport(): Promise<void> {
    if (!navigator.bluetooth) {
      throw new Error(
        'Web Bluetooth is not available in this browser. Use Chrome/Edge on Android or Desktop, or Bluefy on iOS.'
      );
    }

    this.device = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: BLE_PROFILES.map((p) => p.service),
    });

    this.deviceName = this.device.name || 'BLE OBD2 Adapter';
    let server: BluetoothRemoteGATTServer | undefined;
    try {
      server = await this.device.gatt?.connect();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(
        `GATT connection failed (${msg}). On Linux, unpair the OBD2 device from OS Bluetooth settings first, or use Serial / RFCOMM mode.`
      );
    }
    if (!server) throw new Error('Failed to connect to GATT server.');

    for (const profile of BLE_PROFILES) {
      try {
        const service = await server.getPrimaryService(profile.service);
        this.rxChar = await service.getCharacteristic(profile.rx);
        this.txChar = await service.getCharacteristic(profile.tx);
        break;
      } catch {
        // Try next BLE profile
      }
    }

    if (!this.rxChar || !this.txChar) {
      throw new Error('Could not find a compatible ELM327 BLE GATT characteristic on this adapter.');
    }

    await this.rxChar.startNotifications();
    this.rxChar.addEventListener('characteristicvaluechanged', this.onNotify);
  }

  private onNotify = (event: Event) => {
    const char = event.target as BluetoothRemoteGATTCharacteristic;
    if (char.value) {
      this.onIncomingText(this.decoder.decode(char.value));
    }
  };

  protected async writeRaw(payload: Uint8Array): Promise<void> {
    if (!this.txChar) throw new Error('Not connected');
    await this.txChar.writeValue(payload);
  }

  protected async closeTransport(): Promise<void> {
    if (this.rxChar) {
      this.rxChar.removeEventListener('characteristicvaluechanged', this.onNotify);
    }
    if (this.device?.gatt?.connected) {
      this.device.gatt.disconnect();
    }
    this.txChar = null;
    this.rxChar = null;
  }
}

export class WebSerialObdDriver extends Elm327BaseDriver {
  readonly mode = 'serial' as const;
  private port: SerialPort | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private reading = false;

  protected async openTransport(): Promise<void> {
    if (!navigator.serial) {
      throw new Error('Web Serial is not available in this browser. Use Chrome or Chromium on Desktop.');
    }
    this.port = await navigator.serial.requestPort();
    await this.port.open({ baudRate: 38400 });
    this.deviceName = 'Serial / RFCOMM OBD2';

    if (!this.port.readable || !this.port.writable) {
      throw new Error('Serial port is not readable/writable.');
    }

    this.writer = this.port.writable.getWriter();
    this.reader = this.port.readable.getReader();
    this.reading = true;
    void this.readLoop();
  }

  private async readLoop(): Promise<void> {
    if (!this.reader) return;
    try {
      while (this.reading) {
        const { value, done } = await this.reader.read();
        if (done) break;
        if (value) {
          this.onIncomingText(this.decoder.decode(value, { stream: true }));
        }
      }
    } catch {
      // Port closed
    }
  }

  protected async writeRaw(payload: Uint8Array): Promise<void> {
    if (!this.writer) throw new Error('Serial port not connected');
    await this.writer.write(payload);
  }

  protected async closeTransport(): Promise<void> {
    this.reading = false;
    try {
      await this.reader?.cancel();
      this.reader?.releaseLock();
      this.writer?.releaseLock();
      await this.port?.close();
    } catch {
      // Ignore close errors
    }
    this.reader = null;
    this.writer = null;
    this.port = null;
  }
}

export class LocalBridgeObdDriver extends Elm327BaseDriver {
  readonly mode = 'bridge' as const;
  private ws: WebSocket | null = null;

  protected async openTransport(): Promise<void> {
    this.deviceName = 'Linux RFCOMM Bridge';
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket('ws://127.0.0.1:8765');
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => {
        this.ws = ws;
        resolve();
      };
      ws.onerror = () => {
        reject(
          new Error(
            'Could not connect to ws://127.0.0.1:8765. Start the bridge first: python3 scripts/obd-rfcomm-bridge.py'
          )
        );
      };
      ws.onmessage = (ev) => {
        if (ev.data instanceof ArrayBuffer) {
          this.onIncomingText(this.decoder.decode(ev.data, { stream: true }));
        } else if (typeof ev.data === 'string') {
          this.onIncomingText(ev.data);
        }
      };
    });
  }

  protected async writeRaw(payload: Uint8Array): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('RFCOMM bridge disconnected');
    }
    this.ws.send(payload);
  }

  protected async closeTransport(): Promise<void> {
    this.ws?.close();
    this.ws = null;
  }
}
