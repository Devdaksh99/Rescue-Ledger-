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
 * Restrained, zero-pill semantic status indicators pairing graphite-calibrated
 * colors with explicit text labels and geometric icons for accessibility.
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
    verified: { color: 'text-[#65C58A]', icon: CheckCircle2 },
    pending_verification: { color: 'text-[#F2A65A]', icon: Clock },
    unreviewed: { color: 'text-[#A6B0BA]', icon: Circle },
    disputed: { color: 'text-[#FF555B]', icon: AlertTriangle },
    rejected: { color: 'text-[#E06C75]', icon: XCircle },
    outdated: {
      color: 'text-[#75818D]',
      icon: History,
      textClass: 'line-through decoration-[#525C66]',
    },
  };

  const { color, icon: Icon, textClass } = config[status];
  const label =
    compact && status === 'pending_verification'
      ? 'Pending'
      : VERIFICATION_STATUS_LABELS[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[11.5px] font-medium whitespace-nowrap ${color}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span className={textClass}>{label}</span>
    </span>
  );
}

export function EventStatusLabel({ status }: { status: EventStatus }) {
  const colorMap: Record<EventStatus, string> = {
    active: 'text-[#FF555B]',
    watch: 'text-[#F2A65A]',
    monitoring: 'text-[#78A9E8]',
    contained: 'text-[#65C58A]',
    recovery: 'text-[#84D2A4]',
    archived: 'text-[#75818D]',
  };
  return (
    <span className={`text-[11.5px] font-medium whitespace-nowrap ${colorMap[status]}`}>
      {EVENT_STATUS_LABELS[status]}
    </span>
  );
}

export function SeverityLabel({ severity }: { severity: SeverityLevel | PriorityLevel }) {
  const map: Record<string, { color: string; text: string }> = {
    critical: { color: 'text-[#FF555B]', text: 'Critical' },
    high: { color: 'text-[#F2A65A]', text: 'High' },
    moderate: { color: 'text-[#78A9E8]', text: SEVERITY_LABELS.moderate },
    medium: { color: 'text-[#78A9E8]', text: 'Medium' },
    low: { color: 'text-[#A6B0BA]', text: 'Low' },
  };
  const item = map[severity] ?? { color: 'text-[#A6B0BA]', text: severity };
  return (
    <span className={`text-[11.5px] font-medium whitespace-nowrap ${item.color}`}>
      {item.text}
    </span>
  );
}

export function ReportStatusLabel({ status }: { status: ReportStatus }) {
  const colorMap: Record<ReportStatus, string> = {
    ingested: 'text-[#A6B0BA]',
    reviewed: 'text-[#78A9E8]',
    linked_to_evidence: 'text-[#65C58A]',
    flagged: 'text-[#FF555B]',
  };
  return (
    <span className={`text-[11.5px] font-medium whitespace-nowrap ${colorMap[status]}`}>
      {REPORT_STATUS_LABELS[status]}
    </span>
  );
}

export function InfraStatusLabel({ status }: { status: InfrastructureStatus }) {
  const map: Record<InfrastructureStatus, { label: string; color: string }> = {
    operational: { label: 'Operational', color: 'text-[#65C58A]' },
    degraded: { label: 'Degraded', color: 'text-[#F2A65A]' },
    offline: { label: 'Offline', color: 'text-[#FF555B]' },
    unknown: { label: 'Unknown', color: 'text-[#75818D]' },
  };
  const cfg = map[status];
  return (
    <span className={`text-[11.5px] font-medium whitespace-nowrap ${cfg.color}`}>
      {cfg.label}
    </span>
  );
}

export function AlertSeverityLabel({ severity }: { severity: AlertSeverity }) {
  const map: Record<AlertSeverity, { label: string; color: string }> = {
    critical: { label: 'Critical', color: 'text-[#FF555B]' },
    warning: { label: 'Warning', color: 'text-[#F2A65A]' },
    advisory: { label: 'Advisory', color: 'text-[#78A9E8]' },
    info: { label: 'Notice', color: 'text-[#A6B0BA]' },
  };
  const cfg = map[severity];
  return (
    <span className={`text-[11.5px] font-medium whitespace-nowrap ${cfg.color}`}>
      {cfg.label}
    </span>
  );
}

export function SampleMarker() {
  return (
    <span
      className="text-[10.5px] font-mono text-[#F2A65A]/80 whitespace-nowrap"
      title="Illustrative demonstration record — not real confirmed operational data"
    >
      Demo data
    </span>
  );
}

export function verificationHexColor(status: VerificationStatus): string {
  switch (status) {
    case 'verified':
      return '#65C58A';
    case 'pending_verification':
      return '#F2A65A';
    case 'disputed':
      return '#FF555B';
    case 'rejected':
      return '#E06C75';
    case 'outdated':
      return '#5C6773';
    case 'unreviewed':
    default:
      return '#A6B0BA';
  }
}

export function eventStatusHexColor(status: EventStatus): string {
  switch (status) {
    case 'active':
      return '#FF555B';
    case 'watch':
      return '#F2A65A';
    case 'monitoring':
      return '#78A9E8';
    case 'contained':
      return '#65C58A';
    case 'recovery':
      return '#84D2A4';
    case 'archived':
    default:
      return '#75818D';
  }
}
