import { Upload, Volume2, VolumeX } from 'lucide-react';
import { SOUND_PRESETS, SoundConfig, SoundPresetId } from '../services/soundEngine';
import { TelemetryData } from '../types/obd';

interface Props {
  active: boolean;
  config: SoundConfig;
  telemetry: TelemetryData;
  onToggle: () => void;
  onChangeConfig: (partial: Partial<SoundConfig>) => void;
  onUploadSample: (file: File) => void;
}

export function SoundView({ active, config, telemetry, onToggle, onChangeConfig, onUploadSample }: Props) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <div>
          <h2 className="text-lg font-semibold text-white">Fun Mode — Engine Sound Synthesizer</h2>
          <p className="text-xs text-slate-400">
            Real-time Web Audio engine synthesizer driven by live RPM ({telemetry.rpm ?? 0}), throttle (
            {telemetry.throttlePct ?? 0}%), and speed ({telemetry.speedKmh ?? 0} km/h).
          </p>
        </div>

        <button
          onClick={onToggle}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
            active ? 'bg-rose-500 text-white hover:bg-rose-400' : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
          }`}
        >
          {active ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          {active ? 'Mute Engine Sound' : 'Start Engine Sound'}
        </button>
      </div>

      {/* Presets */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {(Object.keys(SOUND_PRESETS) as Array<Exclude<SoundPresetId, 'custom-sample'>>).map((id) => {
          const preset = SOUND_PRESETS[id];
          const selected = config.preset === id;
          return (
            <button
              key={id}
              onClick={() => onChangeConfig(preset.config)}
              className={`rounded-2xl border p-4 text-left transition ${
                selected
                  ? 'border-orange-500 bg-orange-500/15 text-white'
                  : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="font-semibold">{preset.label}</div>
              <div className="mt-1 text-xs text-slate-400">
                {preset.config.cylinders} cyl · Rasp {Math.round(preset.config.exhaustRasp * 100)}% · Turbo{' '}
                {Math.round(preset.config.turboWhine * 100)}%
              </div>
            </button>
          );
        })}

        <label
          className={`flex cursor-pointer flex-col justify-between rounded-2xl border p-4 text-left transition ${
            config.preset === 'custom-sample'
              ? 'border-orange-500 bg-orange-500/15 text-white'
              : 'border-dashed border-slate-700 bg-slate-900/50 text-slate-300 hover:border-slate-500'
          }`}
        >
          <div className="flex items-center gap-2 font-semibold">
            <Upload className="h-4 w-4 text-orange-400" />
            Real Audio Sample (MP3/WAV)
          </div>
          <div className="mt-1 truncate text-xs text-slate-400">
            {config.customSampleName ? `Loaded: ${config.customSampleName}` : 'Upload any real engine idle/rev loop'}
          </div>
          <input
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadSample(file);
              e.target.value = '';
            }}
          />
        </label>
      </div>

      {/* Customizer Sliders */}
      <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:grid-cols-2">
        <SliderRow
          label={`Cylinders (${config.cylinders})`}
          min={2}
          max={12}
          step={1}
          value={config.cylinders}
          onChange={(v) => onChangeConfig({ cylinders: v })}
        />
        <SliderRow
          label={`Volume (${Math.round(config.volume * 100)}%)`}
          min={0}
          max={1}
          step={0.05}
          value={config.volume}
          onChange={(v) => onChangeConfig({ volume: v })}
        />
        <SliderRow
          label={`Exhaust Rasp (${Math.round(config.exhaustRasp * 100)}%)`}
          min={0}
          max={1}
          step={0.05}
          value={config.exhaustRasp}
          onChange={(v) => onChangeConfig({ exhaustRasp: v })}
        />
        <SliderRow
          label={`Turbo / Whine (${Math.round(config.turboWhine * 100)}%)`}
          min={0}
          max={1}
          step={0.05}
          value={config.turboWhine}
          onChange={(v) => onChangeConfig({ turboWhine: v })}
        />
      </div>
    </div>
  );
}

function SliderRow({
  label,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (val: number) => void;
}) {
  return (
    <div>
      <div className="mb-1 text-xs font-medium text-slate-300">{label}</div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-orange-500"
      />
    </div>
  );
}
