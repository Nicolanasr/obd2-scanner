import { useState } from 'react';
import { BookOpen, Car, Plus, Search, Trash2, Upload } from 'lucide-react';
import { parsePdfManual, searchManuals } from '../services/pdfManual';
import { CarProfile, ManualSearchHit, StoredManual } from '../types/obd';

interface Props {
  cars: CarProfile[];
  selectedCarId: string;
  manuals: StoredManual[];
  onSelectCar: (id: string) => void;
  onAddCar: (car: CarProfile) => Promise<void>;
  onDeleteCar: (id: string) => Promise<void>;
  onSaveManual: (manual: StoredManual) => Promise<void>;
  onDeleteManual: (id: string) => Promise<void>;
}

export function GarageView({
  cars,
  selectedCarId,
  manuals,
  onSelectCar,
  onAddCar,
  onDeleteCar,
  onSaveManual,
  onDeleteManual,
}: Props) {
  const [showAdd, setShowAdd] = useState(false);
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState(2020);
  const [engine, setEngine] = useState('');
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<ManualSearchHit[]>([]);

  const handleAddCar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!make.trim() || !model.trim()) return;
    const car: CarProfile = {
      id: `${make.toLowerCase()}-${model.toLowerCase()}-${year}-${Date.now()}`,
      make: make.trim(),
      model: model.trim(),
      year,
      engine: engine.trim() || 'Standard',
      protocolHint: 'OBD2 Auto',
      redlineRpm: 6500,
      tankLiters: 55,
    };
    await onAddCar(car);
    onSelectCar(car.id);
    setShowAdd(false);
    setMake('');
    setModel('');
    setEngine('');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadProgress(`Indexing ${file.name}...`);
    try {
      const parsed = await parsePdfManual(file, selectedCarId, (p, total) => {
        setUploadProgress(`Extracting page ${p} / ${total}...`);
      });
      await onSaveManual(parsed);
      setUploadProgress(`Saved "${file.name}" (${parsed.pageCount} pages) offline!`);
    } catch (err) {
      setUploadProgress(err instanceof Error ? err.message : 'Failed to parse PDF.');
    }
    e.target.value = '';
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setHits(searchManuals(manuals, query, 12));
  };

  return (
    <div className="space-y-4">
      {/* Cars */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">My Garage</h2>
          <button
            onClick={() => setShowAdd((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
          >
            <Plus className="h-4 w-4" /> Add Car
          </button>
        </div>

        {showAdd && (
          <form onSubmit={handleAddCar} className="mb-4 grid grid-cols-1 gap-2 rounded-xl bg-slate-950/70 p-3 sm:grid-cols-5">
            <input
              placeholder="Make (e.g. Mitsubishi)"
              value={make}
              onChange={(e) => setMake(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              required
            />
            <input
              placeholder="Model (e.g. Evo X)"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              required
            />
            <input
              type="number"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              required
            />
            <input
              placeholder="Engine (e.g. 2.0L Turbo)"
              value={engine}
              onChange={(e) => setEngine(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
            />
            <button type="submit" className="rounded-lg bg-emerald-500 px-3 py-2 text-sm font-semibold text-slate-950">
              Save
            </button>
          </form>
        )}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {cars.map((car) => {
            const active = car.id === selectedCarId;
            return (
              <div
                key={car.id}
                onClick={() => onSelectCar(car.id)}
                className={`cursor-pointer rounded-xl border p-3.5 transition ${
                  active
                    ? 'border-sky-500 bg-sky-500/10'
                    : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <Car className={`h-5 w-5 ${active ? 'text-sky-400' : 'text-slate-400'}`} />
                    <div>
                      <div className="font-semibold text-white">
                        {car.year} {car.make} {car.model}
                      </div>
                      <div className="text-xs text-slate-400">
                        {car.engine} · {car.protocolHint}
                      </div>
                    </div>
                  </div>
                  {cars.length > 1 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteCar(car.id);
                      }}
                      className="rounded-lg p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
                {car.notes && <p className="mt-2 text-xs text-slate-400">{car.notes}</p>}
              </div>
            );
          })}
        </div>
      </div>

      {/* Offline Manuals */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-white">
              <BookOpen className="h-4 w-4 text-sky-400" />
              Stored Offline Manuals (Selected Car)
            </h3>
            <p className="text-xs text-slate-400">
              Upload your factory service or owner&apos;s PDF manual. Stored locally in IndexedDB for offline search.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700">
            <Upload className="h-4 w-4" />
            Upload PDF Manual
            <input type="file" accept="application/pdf" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>

        {uploadProgress && (
          <div className="mb-3 rounded-lg bg-slate-950 px-3 py-2 text-xs text-sky-300">{uploadProgress}</div>
        )}

        {manuals.length > 0 ? (
          <div className="space-y-2">
            {manuals.map((m) => (
              <div key={m.id} className="flex items-center justify-between rounded-xl bg-slate-950/70 px-3 py-2 text-sm">
                <div>
                  <span className="font-medium text-white">{m.fileName}</span>
                  <span className="ml-2 text-xs text-slate-400">({m.pageCount} pages)</span>
                </div>
                <button
                  onClick={() => onDeleteManual(m.id)}
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500">No PDF manuals stored for this car yet.</p>
        )}

        {/* Manual Search */}
        <form onSubmit={handleSearch} className="mt-4 flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search manual (e.g. P0128, oil capacity, fuse, timing)..."
            className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950"
          >
            <Search className="h-4 w-4" /> Search
          </button>
        </form>

        {hits.length > 0 && (
          <div className="mt-3 space-y-2">
            {hits.map((h, i) => (
              <div key={i} className="rounded-xl bg-slate-950/80 p-3 text-xs">
                <div className="font-semibold text-sky-300">
                  {h.fileName} · Page {h.page}
                </div>
                <div className="mt-1 text-slate-300">{h.snippet}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
