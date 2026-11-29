import { DtcEntry } from '../types/obd';

export const DTC_DATABASE: Record<string, Omit<DtcEntry, 'code'>> = {
  P0101: {
    system: 'Fuel & Air Metering',
    title: 'Mass Air Flow (MAF) Circuit Range/Performance',
    severity: 'medium',
    causes: [
      'Dirty or contaminated MAF sensor hot-wire',
      'Intake air leak after the MAF sensor (cracked hose or loose clamp)',
      'Clogged engine air filter',
    ],
    fixSteps: [
      'Inspect intake boot and vacuum hoses for cracks or loose clamps.',
      'Check air filter condition and replace if dirty.',
      'Clean the MAF sensor element using dedicated MAF cleaner spray.',
      'Clear code and monitor live MAF g/s readings at idle and 2500 RPM.',
    ],
  },
  P0113: {
    system: 'Fuel & Air Metering',
    title: 'Intake Air Temperature (IAT) Sensor 1 Circuit High',
    severity: 'low',
    causes: [
      'Unplugged or corroded IAT/MAF connector',
      'Open circuit in IAT wiring harness',
      'Faulty IAT sensor',
    ],
    fixSteps: [
      'Verify connector on the airbox/MAF sensor is fully seated.',
      'Check IAT live reading: -40°C indicates an open circuit.',
      'Inspect wiring for breaks near the intake housing.',
    ],
  },
  P0128: {
    system: 'Cooling System',
    title: 'Coolant Thermostat (Coolant Temp Below Regulating Temp)',
    severity: 'medium',
    causes: [
      'Thermostat stuck open',
      'Low engine coolant level',
      'Faulty Engine Coolant Temperature (ECT) sensor',
    ],
    fixSteps: [
      'Check coolant level in radiator and overflow reservoir when cold.',
      'Monitor live coolant temp during warm-up; it should reach 85–95°C steadily.',
      'Replace stuck-open thermostat and bleed cooling system.',
    ],
  },
  P0171: {
    system: 'Fuel & Air Metering',
    title: 'System Too Lean (Bank 1)',
    severity: 'medium',
    causes: [
      'Vacuum leak (PCV hose, intake manifold gasket, brake booster line)',
      'Weak fuel pump or clogged fuel filter',
      'Dirty MAF sensor under-reporting airflow',
      'Exhaust leak before upstream O2 sensor',
    ],
    fixSteps: [
      'Monitor Short-Term & Long-Term Fuel Trims (STFT + LTFT > +15% confirms lean).',
      'Inspect all vacuum lines and intake hoses for hissing or cracks.',
      'Clean MAF sensor and verify fuel pressure.',
    ],
  },
  P0300: {
    system: 'Ignition System',
    title: 'Random / Multiple Cylinder Misfire Detected',
    severity: 'high',
    causes: [
      'Worn spark plugs or failing ignition coils',
      'Vacuum leak or low fuel pressure',
      'Carbon buildup or EGR stuck open',
    ],
    fixSteps: [
      'Avoid hard acceleration if Check Engine Light is flashing (protects catalytic converter).',
      'Inspect spark plugs and ignition coil boots for wear or oil fouling.',
      'Check fuel trims and intake vacuum leaks.',
    ],
  },
  P0420: {
    system: 'Emissions / Exhaust',
    title: 'Catalyst System Efficiency Below Threshold (Bank 1)',
    severity: 'medium',
    causes: [
      'Aging or degraded catalytic converter',
      'Exhaust leak near the O2 sensors',
      'Faulty downstream O2 sensor',
    ],
    fixSteps: [
      'Check for exhaust leaks between the manifold and rear O2 sensor.',
      'Resolve any misfire (P030x) or fuel trim (P017x) codes first.',
      'Compare upstream vs downstream O2 sensor waveforms at steady cruise.',
    ],
  },
  P0442: {
    system: 'EVAP System',
    title: 'Evaporative Emission System Leak Detected (Small Leak)',
    severity: 'low',
    causes: [
      'Loose, cracked, or worn gas cap seal',
      'Cracked EVAP purge or vent hose',
      'Faulty EVAP purge solenoid',
    ],
    fixSteps: [
      'Tighten or replace the fuel filler cap and inspect its rubber O-ring.',
      'Inspect EVAP hoses under hood and near fuel tank.',
    ],
  },
  P0500: {
    system: 'Speed & Idle Control',
    title: 'Vehicle Speed Sensor (VSS) Malfunction',
    severity: 'medium',
    causes: [
      'Faulty transmission output speed sensor or ABS wheel speed sensor',
      'Damaged wiring or corroded connector',
    ],
    fixSteps: [
      'Check live speed reading on dashboard while driving.',
      'Inspect transmission speed sensor connector and ABS wheel sensor wiring.',
    ],
  },
  P1590: {
    system: 'Mitsubishi Specific (Transmission / ECU)',
    title: 'Transmission Control Module (TCM) Communication / Torque Reduction Fault',
    severity: 'medium',
    causes: [
      'CAN/UART communication glitch between ECM and TCM/CVT',
      'Low battery voltage or alternator ripple',
    ],
    fixSteps: [
      'Check battery voltage (12.4V+ engine off, 13.8–14.4V running).',
      'Scan TCM for stored transmission codes and inspect harness grounds.',
    ],
  },
  U0100: {
    system: 'Network / CAN Bus',
    title: 'Lost Communication With ECM/PCM "A"',
    severity: 'high',
    causes: [
      'Low battery voltage or poor ground connection',
      'Blown ECU fuse or corroded CAN bus connector',
    ],
    fixSteps: [
      'Check battery health and main engine bay fuses.',
      'Inspect OBD2 port pins and ECU ground straps.',
    ],
  },
};

export function lookupDtcFallback(code: string): DtcEntry {
  const normalized = code.trim().toUpperCase();
  const hit = DTC_DATABASE[normalized];
  if (hit) {
    return { code: normalized, ...hit };
  }

  const prefix = normalized[0];
  const systemMap: Record<string, string> = {
    P: 'Powertrain (Engine / Transmission)',
    C: 'Chassis (ABS / Steering / Suspension)',
    B: 'Body (Airbag / ETACS / Comfort)',
    U: 'Network (CAN / Communication Bus)',
  };

  return {
    code: normalized,
    system: systemMap[prefix] ?? 'Unknown System',
    title: `Diagnostic Trouble Code ${normalized}`,
    severity: 'medium',
    causes: [
      'Specific factory definition not in built-in quick table.',
      'Check your uploaded vehicle service manual below for exact Mitsubishi test steps.',
    ],
    fixSteps: [
      'Search the uploaded car manual for this code.',
      'Check wiring, connectors, and battery voltage before replacing parts.',
      'Use live telemetry & freeze-frame behavior to verify the fault.',
    ],
  };
}
