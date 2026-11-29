import { describe, expect, it } from 'vitest';
import { lookupDtcFallback } from '../data/dtcDatabase';
import {
  decodeDtcs,
  decodeMode01Pid,
  extractHexBytes,
  parseBatteryVoltage,
  parseSupportedPidsBitmask,
} from './obdProtocol';
import { SimulatorObdDriver } from './obdTransport';

describe('obdProtocol', () => {
  it('extracts hex bytes while stripping ELM327 prompts and noise (spaced and ATS0 no-space)', () => {
    const raw = 'SEARCHING...\r\n41 0C 1A F8 \r\n>';
    expect(extractHexBytes(raw, '410C')).toEqual([0x1a, 0xf8]);
    expect(extractHexBytes('SEARCHING...\r\n4100BE3EB811\r\n>', '4100')).toEqual([0xbe, 0x3e, 0xb8, 0x11]);
    expect(extractHexBytes('410C1AF8\r\n>', '410C')).toEqual([0x1a, 0xf8]);
    expect(extractHexBytes('NO DATA\r\n>', '410C')).toBeNull();
  });

  it('decodes Mode 01 PIDs accurately', () => {
    expect(decodeMode01Pid('010C', [0x1a, 0xf8])).toBe(1726); // RPM
    expect(decodeMode01Pid('010D', [0x50])).toBe(80); // Speed 80 km/h
    expect(decodeMode01Pid('0105', [0x82])).toBe(90); // Coolant 90°C
    expect(decodeMode01Pid('0111', [0x80])).toBe(50); // Throttle ~50%
    expect(decodeMode01Pid('0142', [0x37, 0x14])).toBe(14.1); // 14.1V
  });

  it('decodes supported PIDs bitmask', () => {
    // 0xBE 0x3E 0xB8 0x11 -> includes 0101, 0103, 0104, 0105, 0106, 0107, 010C, 010D, 010F, 0110, 0111, 0120
    const supported = parseSupportedPidsBitmask(0x00, [0xbe, 0x3e, 0xb8, 0x11]);
    expect(supported.has('010C')).toBe(true);
    expect(supported.has('010D')).toBe(true);
    expect(supported.has('0120')).toBe(true);
    expect(supported.has('0102')).toBe(false);
  });

  it('decodes Mode 03 DTCs across P/C/B/U prefixes', () => {
    const codes = decodeDtcs('43 01 28 04 20 C0 35\r\n>');
    expect(codes).toEqual(['P0128', 'P0420', 'U0035']);
  });

  it('parses AT RV battery voltage', () => {
    expect(parseBatteryVoltage('12.6V\r\n>')).toBe(12.6);
  });

  it('provides fallback DTC info for unknown codes', () => {
    const entry = lookupDtcFallback('P1234');
    expect(entry.code).toBe('P1234');
    expect(entry.fixSteps.length).toBeGreaterThan(0);
  });
});

describe('SimulatorObdDriver', () => {
  it('connects, polls telemetry, scans & clears DTCs, and updates controls', async () => {
    const sim = new SimulatorObdDriver();
    await sim.connect();
    await sim.executeControl('pressPedal', 80);
    const data = await sim.pollTelemetry();
    expect(data.rpm).toBeGreaterThan(800);
    expect(data.throttlePct).toBe(80);

    const dtcs = await sim.scanDtcs();
    expect(dtcs).toEqual(['P0128', 'P0420']);
    await sim.clearDtcs();
    expect(await sim.scanDtcs()).toEqual([]);
  });
});
