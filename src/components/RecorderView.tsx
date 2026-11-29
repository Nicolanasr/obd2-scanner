import { Download, Play, Square, Trash2 } from 'lucide-react';
import { RecordedSession } from '../types/obd';

interface Props {
  recording: boolean;
  sampleCount: number;
  sessions: RecordedSession[];
  onStart: () => void;
  onStop: () => void;
  onDelete: (id: string) => void;
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function exportCsv(session: RecordedSession) {
  const header = 'timestamp,rpm,speedKmh,throttlePct,coolantTempC,batteryVolts,engineLoadPct,mafGramsSec';
  const rows = session.samples.map((s) =>
    [s.timestamp, s.rpm ?? '', s.speedKmh ?? '', s.throttlePct ?? '', s.coolantTempC ?? '', s.batteryVolts ?? '', s.engineLoadPct ?? '', s.mafGramsSec ?? ''].join(',')
  );
  downloadFile(`${session.carId}-${session.startedAt}.csv`, [header, ...rows].join('\n'), 'text/csv');
}

function exportJson(session: RecordedSession) {
  downloadFile(`${session.carId}-${session.startedAt}.json`, JSON.stringify(session, null, 2), 'application/json');
}

export function RecorderView({ recording, sampleCount, sessions, onStart, onStop, onDelete }: Props) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <div>
          <h2 className="text-lg font-semibold text-white">Data Recorder &amp; Telemetry Logs</h2>
          <p className="text-xs text-slate-400">
            Record live sensor streams to IndexedDB and export as CSV or JSON for analysis.
          </p>
        </div>

        {recording ? (
          <button
            onClick={onStop}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-400"
          >
            <Square className="h-4 w-4" /> Stop Recording ({sampleCount} pts)
          </button>
        ) : (
          <button
            onClick={onStart}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
          >
            <Play className="h-4 w-4" /> Start Recording
          </button>
        )}
      </div>

      <div className="space-y-3">
        {sessions.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 text-center text-sm text-slate-400">
            No recorded sessions yet. Tap <strong>Start Recording</strong> while driving or simulating.
          </div>
        ) : (
          sessions.map((s) => {
            const maxRpm = Math.max(0, ...s.samples.map((x) => x.rpm ?? 0));
            const maxSpeed = Math.max(0, ...s.samples.map((x) => x.speedKmh ?? 0));
            const durationSec = Math.round((s.endedAt - s.startedAt) / 1000);

            return (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
                <div>
                  <div className="font-semibold text-white">{s.carName}</div>
                  <div className="text-xs text-slate-400">
                    {new Date(s.startedAt).toLocaleString()} · {s.samples.length} samples · {durationSec}s · Peak{' '}
                    {maxRpm} RPM / {maxSpeed} km/h
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => exportCsv(s)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5" /> CSV
                  </button>
                  <button
                    onClick={() => exportJson(s)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5" /> JSON
                  </button>
                  <button
                    onClick={() => onDelete(s.id)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
