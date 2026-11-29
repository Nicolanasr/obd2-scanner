import { useState } from 'react';
import { AlertTriangle, BookOpen, CheckCircle2, Search, Sparkles, Trash2 } from 'lucide-react';
import { lookupDtcFallback } from '../data/dtcDatabase';
import { askAiForRepairGuide, searchManuals } from '../services/pdfManual';
import { AppSettings, CarProfile, DtcEntry, StoredManual } from '../types/obd';

interface Props {
  car: CarProfile;
  manuals: StoredManual[];
  settings: AppSettings;
  connected: boolean;
  onScan: () => Promise<string[]>;
  onClear: () => Promise<boolean>;
}

export function DiagnosticsView({ car, manuals, settings, connected, onScan, onClear }: Props) {
  const [scanning, setScanning] = useState(false);
  const [results, setResults] = useState<DtcEntry[] | null>(null);
  const [aiNotes, setAiNotes] = useState<Record<string, string>>({});
  const [aiLoading, setAiLoading] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleScanAll = async () => {
    setScanning(true);
    setStatusMsg(null);
    try {
      const codes = await onScan();
      const enriched = codes.map((code) => {
        const entry = lookupDtcFallback(code);
        entry.manualHits = searchManuals(manuals, code, 4);
        return entry;
      });
      setResults(enriched);
      setStatusMsg(
        enriched.length === 0
          ? 'Scan complete: 0 trouble codes found.'
          : `Scan complete: found ${enriched.length} trouble code(s).`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Scan failed.');
    } finally {
      setScanning(false);
    }
  };

  const handleClear = async () => {
    const ok = await onClear();
    if (ok) {
      setResults([]);
      setStatusMsg('Diagnostic trouble codes cleared.');
    } else {
      setStatusMsg('Could not clear trouble codes.');
    }
  };

  const handleAskAi = async (entry: DtcEntry) => {
    setAiLoading(entry.code);
    try {
      const reply = await askAiForRepairGuide(settings, car, entry.code, entry.manualHits ?? []);
      setAiNotes((prev) => ({ ...prev, [entry.code]: reply }));
    } catch (err) {
      setAiNotes((prev) => ({
        ...prev,
        [entry.code]: err instanceof Error ? err.message : 'AI lookup failed.',
      }));
    } finally {
      setAiLoading(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <div>
          <h2 className="text-lg font-semibold text-white">Full Vehicle Diagnostics</h2>
          <p className="text-xs text-slate-400">
            Scans stored &amp; pending DTCs, searches {manuals.length} stored manual(s) for{' '}
            <span className="text-slate-200">
              {car.year} {car.make} {car.model}
            </span>
            , and shows repair steps.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            disabled={!connected || scanning}
            onClick={handleScanAll}
            className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-40"
          >
            <Search className="h-4 w-4" />
            {scanning ? 'Scanning ECU...' : 'Scan Everything'}
          </button>
          <button
            disabled={!connected || scanning || !results?.length}
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-sm font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-40"
          >
            <Trash2 className="h-4 w-4" /> Clear Codes
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 px-4 py-2.5 text-sm text-slate-200">
          {statusMsg}
        </div>
      )}

      {results && results.length === 0 && (
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-emerald-200">
          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-400" />
          <div>
            <div className="font-semibold">All Clear — No Fault Codes Detected</div>
            <div className="text-xs text-emerald-300/80">ECU reports zero stored or pending OBD2 trouble codes.</div>
          </div>
        </div>
      )}

      {results &&
        results.map((entry) => (
          <div key={entry.code} className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <AlertTriangle
                    className={`h-5 w-5 ${
                      entry.severity === 'high'
                        ? 'text-rose-400'
                        : entry.severity === 'medium'
                        ? 'text-amber-400'
                        : 'text-sky-400'
                    }`}
                  />
                  <span className="font-mono text-xl font-bold text-white">{entry.code}</span>
                  <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs text-slate-300">
                    {entry.system}
                  </span>
                </div>
                <h3 className="mt-1 text-base font-medium text-slate-100">{entry.title}</h3>
              </div>

              <button
                onClick={() => handleAskAi(entry)}
                disabled={aiLoading === entry.code}
                className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/40 bg-violet-500/15 px-3 py-1.5 text-xs font-medium text-violet-200 hover:bg-violet-500/25 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {aiLoading === entry.code ? 'Analyzing...' : 'AI Repair Guide'}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl bg-slate-950/60 p-3">
                <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Common Causes
                </div>
                <ul className="list-disc space-y-1 pl-4 text-sm text-slate-300">
                  {entry.causes.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl bg-slate-950/60 p-3">
                <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  How To Solve It
                </div>
                <ol className="list-decimal space-y-1 pl-4 text-sm text-slate-300">
                  {entry.fixSteps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
              </div>
            </div>

            {/* Stored Manual Hits */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                <BookOpen className="h-4 w-4" />
                Matches in Your Stored {car.model} Manual(s)
              </div>
              {entry.manualHits && entry.manualHits.length > 0 ? (
                <div className="space-y-2">
                  {entry.manualHits.map((hit, idx) => (
                    <div key={idx} className="rounded-lg bg-slate-900 p-2 text-xs text-slate-300">
                      <div className="font-semibold text-slate-200">
                        {hit.fileName} — Page {hit.page}
                      </div>
                      <p className="mt-0.5 text-slate-400">{hit.snippet}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  {manuals.length === 0
                    ? 'No PDF manual uploaded for this car yet. Upload one in the Garage tab for instant offline manual lookup.'
                    : `No exact match for "${entry.code}" found in the uploaded PDF(s).`}
                </p>
              )}
            </div>

            {aiNotes[entry.code] && (
              <div className="whitespace-pre-wrap rounded-xl border border-violet-500/30 bg-violet-950/25 p-3 text-sm text-slate-200">
                {aiNotes[entry.code]}
              </div>
            )}
          </div>
        ))}
    </div>
  );
}
