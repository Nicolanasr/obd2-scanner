import { useEffect, useState } from 'react';
import {
  Car,
  Fan,
  Lightbulb,
  Lock,
  Music,
  PartyPopper,
  Power,
  RefreshCw,
  Unlock,
  Wrench,
} from 'lucide-react';
import { ControlId, ControlState, SupportStatus } from '../types/obd';
import { CapabilityBadge } from './CapabilityBadge';

interface Props {
  capabilities: Record<ControlId, SupportStatus>;
  controlState: ControlState;
  onExecute: (id: ControlId, value?: boolean | number) => Promise<{ ok: boolean; message: string }>;
}

export function ControlsView({ capabilities, controlState, onExecute }: Props) {
  const [feedback, setFeedback] = useState<string | null>(null);
  const [partyHue, setPartyHue] = useState(0);

  useEffect(() => {
    if (!controlState.partyModeActive) return;
    const id = setInterval(() => setPartyHue((h) => (h + 45) % 360), 180);
    return () => clearInterval(id);
  }, [controlState.partyModeActive]);

  const run = async (id: ControlId, value?: boolean | number) => {
    const res = await onExecute(id, value);
    setFeedback(res.message);
  };

  const buttons: Array<{
    id: ControlId;
    label: string;
    active?: boolean;
    icon: React.ReactNode;
    onClick: () => void;
  }> = [
    {
      id: 'remoteStart',
      label: controlState.engineRunning ? 'Stop Engine' : 'Remote Start',
      active: controlState.engineRunning,
      icon: <Power className="h-5 w-5" />,
      onClick: () => run('remoteStart'),
    },
    {
      id: 'lockDoors',
      label: 'Lock Doors',
      active: controlState.doorsLocked,
      icon: <Lock className="h-5 w-5" />,
      onClick: () => run('lockDoors'),
    },
    {
      id: 'unlockDoors',
      label: 'Unlock Doors',
      active: !controlState.doorsLocked,
      icon: <Unlock className="h-5 w-5" />,
      onClick: () => run('unlockDoors'),
    },
    {
      id: 'windowsUp',
      label: 'Windows Up',
      active: controlState.windowsOpenPct === 0,
      icon: <Car className="h-5 w-5" />,
      onClick: () => run('windowsUp'),
    },
    {
      id: 'windowsDown',
      label: 'Windows Down',
      active: controlState.windowsOpenPct > 0,
      icon: <Car className="h-5 w-5" />,
      onClick: () => run('windowsDown'),
    },
    {
      id: 'openTrunk',
      label: controlState.trunkOpen ? 'Close Trunk' : 'Pop Trunk',
      active: controlState.trunkOpen,
      icon: <Car className="h-5 w-5" />,
      onClick: () => run('openTrunk'),
    },
    {
      id: 'acToggle',
      label: controlState.acOn ? 'A/C ON' : 'A/C OFF',
      active: controlState.acOn,
      icon: <Fan className="h-5 w-5" />,
      onClick: () => run('acToggle'),
    },
    {
      id: 'autoDoorLock',
      label: `Auto Lock: ${controlState.autoDoorLock ? 'ON' : 'OFF'}`,
      active: controlState.autoDoorLock,
      icon: <Wrench className="h-5 w-5" />,
      onClick: () => run('autoDoorLock', !controlState.autoDoorLock),
    },
    {
      id: 'headlights',
      label: controlState.headlightsOn ? 'Lights ON' : 'Lights OFF',
      active: controlState.headlightsOn,
      icon: <Lightbulb className="h-5 w-5" />,
      onClick: () => run('headlights'),
    },
    {
      id: 'partyMode',
      label: controlState.partyModeActive ? 'Stop Party Mode' : 'Party Mode Lights',
      active: controlState.partyModeActive,
      icon: <PartyPopper className="h-5 w-5" />,
      onClick: () => run('partyMode'),
    },
    {
      id: 'musicTrigger',
      label: controlState.musicPlaying ? 'Pause Music' : 'Play Music',
      active: controlState.musicPlaying,
      icon: <Music className="h-5 w-5" />,
      onClick: () => run('musicTrigger'),
    },
    {
      id: 'serviceReset',
      label: `Service Reset (${controlState.serviceIntervalKm} km)`,
      icon: <RefreshCw className="h-5 w-5" />,
      onClick: () => run('serviceReset'),
    },
  ];

  return (
    <div className="space-y-4">
      {controlState.partyModeActive && (
        <div
          className="rounded-2xl border border-white/20 p-4 text-center font-bold text-white shadow-lg transition-colors duration-150"
          style={{
            background: `linear-gradient(90deg, hsl(${partyHue}, 85%, 45%), hsl(${(partyHue + 120) % 360}, 85%, 45%))`,
          }}
        >
          PARTY MODE ACTIVE — Headlights, Hazards &amp; Interior Strobing
        </div>
      )}

      {feedback && (
        <div className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-2 text-sm text-sky-300">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {buttons.map((btn) => {
          const status = capabilities[btn.id];
          const disabled = status === 'unsupported';
          return (
            <button
              key={btn.id}
              onClick={btn.onClick}
              disabled={disabled}
              className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                disabled
                  ? 'cursor-not-allowed border-slate-800/80 bg-slate-900/40 opacity-60'
                  : btn.active
                  ? 'border-sky-500/50 bg-sky-500/15 text-white hover:bg-sky-500/20'
                  : 'border-slate-800 bg-slate-900/70 text-slate-200 hover:border-slate-700 hover:bg-slate-800/70'
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span className="text-sky-400">{btn.icon}</span>
                <CapabilityBadge status={status} />
              </div>
              <div className="mt-3 text-sm font-semibold">{btn.label}</div>
            </button>
          );
        })}
      </div>

      {/* Virtual Accelerator Pedal */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-semibold text-white">
            Press Pedal (Virtual Throttle Actuator): {controlState.pedalPressedPct}%
          </span>
          <CapabilityBadge status={capabilities.pressPedal} />
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={controlState.pedalPressedPct}
          disabled={capabilities.pressPedal === 'unsupported'}
          onChange={(e) => run('pressPedal', Number(e.target.value))}
          className="w-full accent-orange-500"
        />
        <p className="mt-1 text-xs text-slate-400">
          In Simulator mode, dragging this revs the engine, updates live RPM/speed, and drives the Fun Mode exhaust sound.
        </p>
      </div>
    </div>
  );
}
