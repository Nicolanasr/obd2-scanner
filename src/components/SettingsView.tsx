import { AppSettings, ConnectionMode } from '../types/obd';

interface Props {
  mode: ConnectionMode;
  settings: AppSettings;
  onChangeMode: (mode: ConnectionMode) => void;
  onSaveSettings: (next: AppSettings) => void;
}

export function SettingsView({ mode, settings, onChangeMode, onSaveSettings }: Props) {
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <h2 className="text-lg font-semibold text-white">Adapter &amp; Connection Mode</h2>
        <p className="mt-1 text-xs text-slate-400">
          Use <strong>Bluetooth BLE</strong> for real ELM327 BLE adapters, <strong>Serial / RFCOMM</strong> on Linux if BlueZ rejects BLE GATT, or{' '}
          <strong>Simulator</strong> to test all features offline.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {(['simulator', 'bluetooth', 'serial'] as ConnectionMode[]).map((m) => (
            <button
              key={m}
              onClick={() => onChangeMode(m)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                mode === m
                  ? 'bg-sky-500 text-slate-950'
                  : 'border border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {m === 'bluetooth'
                ? 'Bluetooth BLE'
                : m === 'serial'
                ? 'Serial / RFCOMM (Linux)'
                : 'Simulator (Demo Mode)'}
            </button>
          ))}
        </div>
        {mode === 'serial' && (
          <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-300">
            On Linux, bind your Classic SPP OBD2 adapter once in terminal:{' '}
            <code className="text-sky-300">sudo rfcomm bind 0 66:1E:31:10:39:76 1</code> then click{' '}
            <strong>Connect Serial</strong> in the top bar and pick <code className="text-sky-300">rfcomm0</code>.
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <h3 className="text-base font-semibold text-white">Display Units</h3>
        <div className="mt-3 flex gap-2">
          {(['metric', 'imperial'] as const).map((u) => (
            <button
              key={u}
              onClick={() => onSaveSettings({ ...settings, units: u })}
              className={`rounded-xl px-4 py-2 text-sm font-semibold capitalize transition ${
                settings.units === u
                  ? 'bg-sky-500 text-slate-950'
                  : 'border border-slate-700 bg-slate-950 text-slate-300'
              }`}
            >
              {u === 'metric' ? 'Metric (km/h, °C, kPa)' : 'Imperial (mph, °F, psi)'}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
        <div>
          <h3 className="text-base font-semibold text-white">Optional AI Repair Assistant (Online)</h3>
          <p className="text-xs text-slate-400">
            Stored locally on your device only. When online, Diagnostics can summarize your PDF manual excerpts into step-by-step repair instructions.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <select
            value={settings.aiProvider}
            onChange={(e) =>
              onSaveSettings({ ...settings, aiProvider: e.target.value as AppSettings['aiProvider'] })
            }
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            <option value="none">Disabled (Offline Only)</option>
            <option value="gemini">Google Gemini</option>
            <option value="openai">OpenAI</option>
          </select>

          <input
            type="password"
            placeholder="Paste API Key (optional)"
            value={settings.aiApiKey}
            onChange={(e) => onSaveSettings({ ...settings, aiApiKey: e.target.value })}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
        </div>
      </div>
    </div>
  );
}
