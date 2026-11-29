import { CarProfile } from '../types/obd';

export const DEFAULT_CARS: CarProfile[] = [
  {
    id: 'mitsubishi-lancer-2016',
    make: 'Mitsubishi',
    model: 'Lancer',
    year: 2016,
    engine: '2.0L 4B11 I4',
    protocolHint: 'ISO 15765-4 CAN (11-bit 500kbps)',
    redlineRpm: 6500,
    tankLiters: 59,
    notes: 'CAN-bus equipped. Standard OBD2 PIDs + ETACS/ABS CAN modules where supported by adapter.',
  },
  {
    id: 'mitsubishi-montero-2002',
    make: 'Mitsubishi',
    model: 'Montero',
    year: 2002,
    engine: '3.5L 6G74 V6',
    protocolHint: 'ISO 9141-2 / KWP2000 (Pre-CAN)',
    redlineRpm: 6000,
    tankLiters: 90,
    notes: 'Pre-CAN OBD2. Supports standard engine PIDs and DTCs; body/TPMS/window CAN controls are not exposed over OBD2.',
  },
];
