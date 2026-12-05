import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Clock,
  History,
  XCircle,
} from 'lucide-react';
import {
  EVENT_STATUS_LABELS,
  REPORT_STATUS_LABELS,
  SEVERITY_LABELS,
  VERIFICATION_STATUS_LABELS,
  type AlertSeverity,
  type EventStatus,
  type InfrastructureStatus,
  type PriorityLevel,
  type ReportStatus,
  type SeverityLevel,
  type VerificationStatus,
} from '../../shared/types.ts';

/**
 * Clean, zero-pill semantic indicators pairing restrained color with explicit
 * text labels and geometric icons for color-blind legibility.
 */
export function VerificationLabel({
  status,
  compact = false,
}: {
  status: VerificationStatus;
  compact?: boolean;
}) {
  const config: Record<
    VerificationStatus,
    { color: string; icon: typeof Circle; textClass?: string }
  > = {
    verified: { color: 'text-emerald-400', icon: CheckCircle2 },
    pending_verification: { color: 'text-amber-400', icon: Clock },
    unreviewed: { color: 'text-slate-400', icon: Circle },
    disputed: { color: 'text-rose-400', icon: AlertTriangle },
    rejected: { color: 'text-red-400', icon: XCircle },
    outdated: { color: 'text-slate-500', icon: History, textClass: 'line-through decoration-slate-600' },
  };

  const { color, icon: Icon, textClass } = config[status];
  const label = compact && status === 'pending_verification' ? 'Pending' : VERIFICATION_STATUS_LABELS[status];

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${color}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span className={textClass}>{label}</span>
    </span>
  );
}

export function EventStatusLabel({ status }: { status: EventStatus }) {
  const colorMap: Record<EventStatus, string> = {
    active: 'text-rose-400',
    watch: 'text-amber-400',
    monitoring: 'text-sky-400',
    contained: 'text-emerald-400',
    recovery: 'text-teal-300',
    archived: 'text-slate-500',
  };
  return (
    <span className={`text-xs font-medium whitespace-nowrap ${colorMap[status]}`}>
      {EVENT_STATUS_LABELS[status]}
    </span>
  );
}

export function SeverityLabel({ severity }: { severity: SeverityLevel | PriorityLevel }) {
  const map: Record<string, { color: string; text: string }> = {
    critical: { color: 'text-rose-400', text: 'Critical' },
    high: { color: 'text-amber-400', text: 'High' },
    moderate: { color: 'text-sky-300', text: SEVERITY_LABELS.moderate },
    medium: { color: 'text-sky-300', text: 'Medium' },
    low: { color: 'text-slate-400', text: 'Low' },
  };
  const item = map[severity] ?? { color: 'text-slate-400', text: severity };
  return <span className={`text-xs font-medium whitespace-nowrap ${item.color}`}>{item.text}</span>;
}

export function ReportStatusLabel({ status }: { status: ReportStatus }) {
  const colorMap: Record<ReportStatus, string> = {
    ingested: 'text-slate-400',
    reviewed: 'text-sky-400',
    linked_to_evidence: 'text-emerald-400',
    flagged: 'text-rose-400',
  };
  return (
    <span className={`text-xs font-medium whitespace-nowrap ${colorMap[status]}`}>
      {REPORT_STATUS_LABELS[status]}
    </span>
  );
}

export function InfraStatusLabel({ status }: { status: InfrastructureStatus }) {
  const map: Record<InfrastructureStatus, { label: string; color: string }> = {
    operational: { label: 'Operational', color: 'text-emerald-400' },
    degraded: { label: 'Degraded', color: 'text-amber-400' },
    offline: { label: 'Offline', color: 'text-rose-400' },
    unknown: { label: 'Unknown', color: 'text-slate-400' },
  };
  const cfg = map[status];
  return <span className={`text-xs font-medium whitespace-nowrap ${cfg.color}`}>{cfg.label}</span>;
}

export function AlertSeverityLabel({ severity }: { severity: AlertSeverity }) {
  const map: Record<AlertSeverity, { label: string; color: string }> = {
    critical: { label: 'Critical', color: 'text-rose-400' },
    warning: { label: 'Warning', color: 'text-amber-400' },
    advisory: { label: 'Advisory', color: 'text-sky-400' },
    info: { label: 'Notice', color: 'text-slate-400' },
  };
  const cfg = map[severity];
  return <span className={`text-xs font-medium whitespace-nowrap ${cfg.color}`}>{cfg.label}</span>;
}

export function SampleMarker() {
  return (
    <span className="text-[11px] font-mono text-amber-300/80 whitespace-nowrap" title="Illustrative demonstration record — not real confirmed operational data">
      Sample
    </span>
  );
}

export function verificationHexColor(status: VerificationStatus): string {
  switch (status) {
    case 'verified':
      return '#34d399';
    case 'pending_verification':
      return '#fbbf24';
    case 'disputed':
      return '#fb7185';
    case 'rejected':
      return '#f87171';
    case 'outdated':
      return '#64748b';
    case 'unreviewed':
    default:
      return '#94a3b8';
  }
}

export function eventStatusHexColor(status: EventStatus): string {
  switch (status) {
    case 'active':
      return '#f43f5e';
    case 'watch':
      return '#f59e0b';
    case 'monitoring':
      return '#38bdf8';
    case 'contained':
      return '#34d399';
    case 'recovery':
      return '#2dd4bf';
    case 'archived':
    default:
      return '#64748b';
  }
}
