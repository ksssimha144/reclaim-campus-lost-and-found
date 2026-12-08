import {
  CheckCircle2,
  Clock,
  ShieldCheck,
  ShieldQuestion,
  XCircle,
} from 'lucide-react';
import type { ClaimStatus, RecoveryStatus } from '../shared/constants.ts';

type StatusValue = RecoveryStatus | ClaimStatus;

const STATUS_CONFIG: Record<
  StatusValue,
  { label: string; colorClass: string; Icon: typeof Clock }
> = {
  Pending: {
    label: 'Pending',
    colorClass: 'text-slate-600',
    Icon: Clock,
  },
  Verification: {
    label: 'Verification',
    colorClass: 'text-amber-700',
    Icon: ShieldQuestion,
  },
  Approved: {
    label: 'Approved',
    colorClass: 'text-indigo-700',
    Icon: ShieldCheck,
  },
  Recovered: {
    label: 'Recovered',
    colorClass: 'text-emerald-700',
    Icon: CheckCircle2,
  },
  Rejected: {
    label: 'Rejected',
    colorClass: 'text-red-700',
    Icon: XCircle,
  },
};

export function StatusLabel({ status }: { status: StatusValue }) {
  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.Pending;
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${cfg.colorClass}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
