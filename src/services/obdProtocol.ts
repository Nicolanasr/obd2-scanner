export const SUPPORTED_PIDS_QUERIES = ['0100', '0120', '0140', '0160'] as const;

export function cleanElmResponse(raw: string): string {
  return raw
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => {
      if (!line || line === '>') return false;
      const upper = line.toUpperCase();
      return (
        !upper.startsWith('SEARCHING') &&
        !upper.startsWith('BUS INIT') &&
        !upper.startsWith('AT') &&
        upper !== 'OK'
      );
    })
    .join(' ')
    .replace(/>/g, '')
    .trim();
}

function tokenizeHex(cleaned: string): string[] {
  const tokens: string[] = [];
  for (const part of cleaned.split(/\s+/)) {
    if (/^[0-9A-F]+$/.test(part) && part.length >= 2 && part.length % 2 === 0) {
      for (let i = 0; i < part.length; i += 2) {
        tokens.push(part.slice(i, i + 2));
      }
    }
  }
  return tokens;
}

export function extractHexBytes(raw: string, expectedHeader?: string): number[] | null {
  const cleaned = cleanElmResponse(raw).toUpperCase();
  if (!cleaned || cleaned.includes('NO DATA') || cleaned.includes('ERROR') || cleaned.includes('UNABLE')) {
    return null;
  }

  const tokens = tokenizeHex(cleaned);
  if (tokens.length === 0) return null;

  if (expectedHeader) {
    const headerParts = expectedHeader.toUpperCase().match(/.{1,2}/g) ?? [];
    for (let i = 0; i <= tokens.length - headerParts.length; i++) {
      if (headerParts.every((h, idx) => tokens[i + idx] === h)) {
        return tokens.slice(i + headerParts.length).map((t) => parseInt(t, 16));
      }
    }
    return null;
  }

  return tokens.map((t) => parseInt(t, 16));
}

/**
 * Decodes Mode 01 supported PID bitmasks (0100, 0120, 0140, 0160).
 * Returns PID hex strings like "010C", "010D", etc.
 */
export function parseSupportedPidsBitmask(basePid: number, bytes: number[]): Set<string> {
  const supported = new Set<string>();
  if (bytes.length < 4) return supported;

  for (let byteIdx = 0; byteIdx < 4; byteIdx++) {
    const byte = bytes[byteIdx];
    for (let bit = 7; bit >= 0; bit--) {
      if ((byte & (1 << bit)) !== 0) {
        const pidNum = basePid + byteIdx * 8 + (8 - bit);
        supported.add(`01${pidNum.toString(16).toUpperCase().padStart(2, '0')}`);
      }
    }
  }
  return supported;
}

export function decodeMode01Pid(pid: string, bytes: number[]): number | null {
  const p = pid.toUpperCase();
  const a = bytes[0];
  const b = bytes[1] ?? 0;
  if (a === undefined) return null;

  switch (p) {
    case '0104': // Engine Load (%)
      return Math.round((a * 100) / 255);
    case '0105': // Coolant Temp (°C)
    case '010F': // Intake Air Temp (°C)
    case '0146': // Ambient Air Temp (°C)
    case '015C': // Oil Temp (°C)
      return a - 40;
    case '0106': // STFT (%)
    case '0107': // LTFT (%)
      return Number((((a - 128) * 100) / 128).toFixed(1));
    case '010B': // MAP (kPa)
      return a;
    case '010C': // RPM
      return Math.round((a * 256 + b) / 4);
    case '010D': // Speed (km/h)
      return a;
    case '010E': // Timing advance (°)
      return Number((a / 2 - 64).toFixed(1));
    case '0110': // MAF (g/s)
      return Number(((a * 256 + b) / 100).toFixed(2));
    case '0111': // Throttle (%)
      return Math.round((a * 100) / 255);
    case '012F': // Fuel Level (%)
      return Math.round((a * 100) / 255);
    case '0142': // Control Module Voltage (V)
      return Number(((a * 256 + b) / 1000).toFixed(2));
    default:
      return null;
  }
}

const DTC_PREFIX = ['P', 'C', 'B', 'U'] as const;

export function decodeDtcs(raw: string): string[] {
  const cleaned = cleanElmResponse(raw).toUpperCase();
  if (!cleaned || cleaned.includes('NO DATA')) return [];

  const tokens = tokenizeHex(cleaned);
  const codes: string[] = [];

  // Mode 03 responses start with 43 (or 47 for pending Mode 07)
  let i = 0;
  while (i < tokens.length) {
    if (tokens[i] === '43' || tokens[i] === '47') {
      i++;
      // Optional byte count on CAN ISO-TP responses
      if (tokens.length - i > 2 && tokens.length % 2 === 0 && parseInt(tokens[i], 16) <= 12) {
        // Keep simple: only skip if odd remaining count
      }
      while (i + 1 < tokens.length) {
        if (tokens[i] === '43' || tokens[i] === '47') break;
        const b1 = parseInt(tokens[i], 16);
        const b2 = parseInt(tokens[i + 1], 16);
        i += 2;
        if (b1 === 0 && b2 === 0) continue;

        const prefix = DTC_PREFIX[(b1 >> 6) & 0x03];
        const d1 = (b1 >> 4) & 0x03;
        const d2 = b1 & 0x0f;
        const d3 = (b2 >> 4) & 0x0f;
        const d4 = b2 & 0x0f;
        const code = `${prefix}${d1}${d2.toString(16).toUpperCase()}${d3.toString(16).toUpperCase()}${d4.toString(16).toUpperCase()}`;
        if (!codes.includes(code)) codes.push(code);
      }
    } else {
      i++;
    }
  }
  return codes;
}

export function parseBatteryVoltage(raw: string): number | null {
  const match = raw.match(/(\d+(?:\.\d+)?)\s*V/i);
  return match ? Number(match[1]) : null;
}
