import { SupportStatus } from '../types/obd';

const STYLES: Record<SupportStatus, string> = {
  supported: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  simulated: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  unsupported: 'bg-slate-800 text-slate-400 border-slate-700',
  unknown: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
};

const LABELS: Record<SupportStatus, string> = {
  supported: 'Supported',
  simulated: 'Simulated',
  unsupported: 'Not Supported',
  unknown: 'Unknown',
};

export function CapabilityBadge({ status }: { status: SupportStatus }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${STYLES[status]}`}>
      {LABELS[status]}
    </span>
  );
}
