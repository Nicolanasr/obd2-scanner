import { DEFAULT_CARS } from '../data/cars';
import { AppSettings, CarProfile, RecordedSession, StoredManual } from '../types/obd';

const DB_NAME = 'obd2-pro-db';
const DB_VERSION = 1;

const STORES = {
  cars: 'cars',
  manuals: 'manuals',
  sessions: 'sessions',
  meta: 'meta',
} as const;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.cars)) {
        db.createObjectStore(STORES.cars, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.manuals)) {
        const store = db.createObjectStore(STORES.manuals, { keyPath: 'id' });
        store.createIndex('carId', 'carId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.sessions)) {
        db.createObjectStore(STORES.sessions, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.meta)) {
        db.createObjectStore(STORES.meta);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    const store = transaction.objectStore(storeName);
    const req = fn(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    transaction.oncomplete = () => db.close();
  });
}

export async function getCars(): Promise<CarProfile[]> {
  const cars = await tx<CarProfile[]>(STORES.cars, 'readonly', (s) => s.getAll());
  if (cars.length === 0) {
    for (const car of DEFAULT_CARS) {
      await tx(STORES.cars, 'readwrite', (s) => s.put(car));
    }
    return DEFAULT_CARS;
  }
  return cars;
}

export async function saveCar(car: CarProfile): Promise<void> {
  await tx(STORES.cars, 'readwrite', (s) => s.put(car));
}

export async function deleteCar(id: string): Promise<void> {
  await tx(STORES.cars, 'readwrite', (s) => s.delete(id));
}

export async function getSelectedCarId(): Promise<string> {
  const id = await tx<string | undefined>(STORES.meta, 'readonly', (s) => s.get('selectedCarId'));
  return id ?? DEFAULT_CARS[0].id;
}

export async function setSelectedCarId(id: string): Promise<void> {
  await tx(STORES.meta, 'readwrite', (s) => s.put(id, 'selectedCarId'));
}

export async function getManualsForCar(carId: string): Promise<StoredManual[]> {
  const all = await tx<StoredManual[]>(STORES.manuals, 'readonly', (s) => s.getAll());
  return all.filter((m) => m.carId === carId);
}

export async function saveManual(manual: StoredManual): Promise<void> {
  await tx(STORES.manuals, 'readwrite', (s) => s.put(manual));
}

export async function deleteManual(id: string): Promise<void> {
  await tx(STORES.manuals, 'readwrite', (s) => s.delete(id));
}

export async function getSessions(): Promise<RecordedSession[]> {
  const all = await tx<RecordedSession[]>(STORES.sessions, 'readonly', (s) => s.getAll());
  return all.sort((a, b) => b.startedAt - a.startedAt);
}

export async function saveSession(session: RecordedSession): Promise<void> {
  await tx(STORES.sessions, 'readwrite', (s) => s.put(session));
}

export async function deleteSession(id: string): Promise<void> {
  await tx(STORES.sessions, 'readwrite', (s) => s.delete(id));
}

const DEFAULT_SETTINGS: AppSettings = {
  units: 'metric',
  aiProvider: 'none',
  aiApiKey: '',
};

export async function getSettings(): Promise<AppSettings> {
  const saved = await tx<AppSettings | undefined>(STORES.meta, 'readonly', (s) => s.get('settings'));
  return { ...DEFAULT_SETTINGS, ...(saved ?? {}) };
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await tx(STORES.meta, 'readwrite', (s) => s.put(settings, 'settings'));
}
