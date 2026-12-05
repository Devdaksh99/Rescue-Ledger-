export const DISASTER_TYPES = [
  'cyclone',
  'flood',
  'earthquake',
  'wildfire',
  'landslide',
  'drought',
  'tsunami',
  'volcanic',
  'industrial',
  'heatwave',
  'storm_surge',
  'other',
] as const;
export type DisasterType = (typeof DISASTER_TYPES)[number];

export const DISASTER_TYPE_LABELS: Record<DisasterType, string> = {
  cyclone: 'Tropical Cyclone',
  flood: 'Flooding',
  earthquake: 'Earthquake',
  wildfire: 'Wildfire',
  landslide: 'Landslide',
  drought: 'Drought',
  tsunami: 'Tsunami',
  volcanic: 'Volcanic Activity',
  industrial: 'Industrial Hazard',
  heatwave: 'Extreme Heat',
  storm_surge: 'Storm Surge',
  other: 'Multi-Hazard / Other',
};

export const EVENT_STATUSES = [
  'monitoring',
  'watch',
  'active',
  'contained',
  'recovery',
  'archived',
] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  monitoring: 'Monitoring',
  watch: 'Watch',
  active: 'Active Response',
  contained: 'Contained',
  recovery: 'Recovery',
  archived: 'Archived',
};

export const SEVERITY_LEVELS = ['critical', 'high', 'moderate', 'low'] as const;
export type SeverityLevel = (typeof SEVERITY_LEVELS)[number];

export const SEVERITY_LABELS: Record<SeverityLevel, string> = {
  critical: 'Critical',
  high: 'High',
  moderate: 'Moderate',
  low: 'Low',
};

export const SOURCE_TYPES = [
  'official_agency',
  'meteorological',
  'humanitarian',
  'field_team',
  'sensor_feed',
  'news_media',
  'satellite',
  'community',
  'academic',
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  official_agency: 'Official Agency',
  meteorological: 'Meteorological Service',
  humanitarian: 'Humanitarian Org',
  field_team: 'Field Response Team',
  sensor_feed: 'Sensor Network',
  news_media: 'News Media',
  satellite: 'Earth Observation',
  community: 'Community Report',
  academic: 'Research Institute',
};

export const RELIABILITY_TIERS = [
  'tier_1_primary',
  'tier_2_corroborated',
  'tier_3_unverified',
  'unknown',
] as const;
export type ReliabilityTier = (typeof RELIABILITY_TIERS)[number];

export const RELIABILITY_TIER_LABELS: Record<ReliabilityTier, string> = {
  tier_1_primary: 'Tier 1 — Primary Authority',
  tier_2_corroborated: 'Tier 2 — Established Partner',
  tier_3_unverified: 'Tier 3 — Uncorroborated',
  unknown: 'Unassessed',
};

export const INGESTION_CHANNELS = [
  'manual_entry',
  'api_feed',
  'document_upload',
  'email_gateway',
  'sensor_stream',
] as const;
export type IngestionChannel = (typeof INGESTION_CHANNELS)[number];

export const INGESTION_CHANNEL_LABELS: Record<IngestionChannel, string> = {
  manual_entry: 'Manual Entry',
  api_feed: 'External API Feed',
  document_upload: 'Document Import',
  email_gateway: 'Bulletin Gateway',
  sensor_stream: 'Sensor Telemetry',
};

export const REPORT_STATUSES = [
  'ingested',
  'reviewed',
  'linked_to_evidence',
  'flagged',
] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  ingested: 'Ingested',
  reviewed: 'Reviewed',
  linked_to_evidence: 'Evidence Logged',
  flagged: 'Flagged',
};

export const VERIFICATION_STATUSES = [
  'unreviewed',
  'pending_verification',
  'verified',
  'disputed',
  'rejected',
  'outdated',
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const VERIFICATION_STATUS_LABELS: Record<VerificationStatus, string> = {
  unreviewed: 'Unreviewed',
  pending_verification: 'Pending Verification',
  verified: 'Verified',
  disputed: 'Disputed',
  rejected: 'Rejected',
  outdated: 'Outdated',
};

export const EVIDENCE_TYPES = [
  'observation',
  'measurement',
  'damage_report',
  'displacement',
  'infrastructure_status',
  'weather_bulletin',
  'advisory',
  'media_record',
] as const;
export type EvidenceType = (typeof EVIDENCE_TYPES)[number];

export const EVIDENCE_TYPE_LABELS: Record<EvidenceType, string> = {
  observation: 'Field Observation',
  measurement: 'Hazard Measurement',
  damage_report: 'Damage Report',
  displacement: 'Population Displacement',
  infrastructure_status: 'Infrastructure Status',
  weather_bulletin: 'Weather Bulletin',
  advisory: 'Official Advisory',
  media_record: 'Media Record',
};

export const INFRASTRUCTURE_TYPES = [
  'hospital',
  'power_substation',
  'bridge',
  'water_treatment',
  'port',
  'airport',
  'telecom_tower',
  'shelter',
  'dam',
] as const;
export type InfrastructureType = (typeof INFRASTRUCTURE_TYPES)[number];

export const INFRASTRUCTURE_STATUSES = [
  'operational',
  'degraded',
  'offline',
  'unknown',
] as const;
export type InfrastructureStatus = (typeof INFRASTRUCTURE_STATUSES)[number];

export const ASSESSMENT_TYPES = [
  'information_gap',
  'impact_estimate',
  'risk_brief',
  'disagreement_note',
] as const;
export type AssessmentType = (typeof ASSESSMENT_TYPES)[number];

export const PRIORITY_LEVELS = ['critical', 'high', 'medium', 'low'] as const;
export type PriorityLevel = (typeof PRIORITY_LEVELS)[number];

export const ALERT_SEVERITIES = ['critical', 'warning', 'advisory', 'info'] as const;
export type AlertSeverity = (typeof ALERT_SEVERITIES)[number];

// ── Shared Entity Interfaces (15 core relational entities) ──────────────────

export interface GeographicLocation {
  id: string;
  name: string;
  region: string;
  country: string;
  latitude: number;
  longitude: number;
  radiusKm: number | null;
  precisionLevel: 'exact' | 'district' | 'regional' | 'approximate';
  createdAt: string;
}

export interface DisasterEvent {
  id: string;
  code: string;
  name: string;
  disasterType: DisasterType;
  severity: SeverityLevel;
  status: EventStatus;
  description: string;
  locationId: string;
  location: GeographicLocation;
  startedAt: string;
  updatedAt: string;
  createdAt: string;
  isSample: boolean;
  createdBy: string;
  stats?: {
    reportCount: number;
    evidenceCount: number;
    verifiedCount: number;
    pendingCount: number;
    disputedCount: number;
    openGapCount: number;
    assetCount: number;
    openTaskCount: number;
  };
}

export interface SourceRecord {
  id: string;
  name: string;
  sourceType: SourceType;
  organization: string;
  contactOrUrl: string;
  reliabilityTier: ReliabilityTier;
  notes: string;
  isSample: boolean;
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  eventId: string;
  eventName?: string;
  eventCode?: string;
  sourceId: string;
  source: SourceRecord;
  locationId: string;
  location: GeographicLocation;
  title: string;
  rawContent: string;
  contentHash: string;
  ingestionChannel: IngestionChannel;
  observationAt: string;
  publishedAt: string | null;
  ingestedAt: string;
  externalRef: string;
  language: string;
  status: ReportStatus;
  isSample: boolean;
  submittedBy: string;
  evidenceCount?: number;
}

export interface EvidenceRecord {
  id: string;
  eventId: string;
  eventName?: string;
  eventCode?: string;
  reportId: string;
  reportTitle?: string;
  reportContentHash?: string;
  reportRawContent?: string;
  sourceId: string;
  source: SourceRecord;
  locationId: string;
  location: GeographicLocation;
  title: string;
  content: string;
  excerptFromReport: string;
  evidenceType: EvidenceType;
  verificationStatus: VerificationStatus;
  statusRationale: string;
  observedAt: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  isSample: boolean;
  historyCount?: number;
  claims?: ExtractedClaim[];
  verificationHistory?: VerificationRecord[];
}

export interface ExtractedClaim {
  id: string;
  evidenceId: string;
  reportId: string;
  eventId: string;
  claimText: string;
  claimCategory: string;
  quantitativeValue: string;
  unit: string;
  extractionMethod: 'manual' | 'ai_structured';
  confidenceNote: string;
  status: 'unassessed' | 'corroborated' | 'conflicting' | 'refuted';
  createdAt: string;
}

export interface VerificationRecord {
  id: string;
  evidenceId: string;
  previousStatus: VerificationStatus | null;
  newStatus: VerificationStatus;
  verifierName: string;
  verifierRole: string;
  rationale: string;
  corroboratingSourceIds: string[];
  createdAt: string;
}

export interface ForecastRecord {
  id: string;
  eventId: string;
  sourceId: string;
  sourceName?: string;
  locationId: string;
  locationName?: string;
  modelName: string;
  hazardMetric: string;
  summary: string;
  validFrom: string;
  validTo: string;
  issuedAt: string;
  confidenceBand: string;
  isSample: boolean;
  createdAt: string;
}

export interface InfrastructureAsset {
  id: string;
  eventId: string | null;
  locationId: string;
  location: GeographicLocation;
  name: string;
  assetType: InfrastructureType;
  operationalStatus: InfrastructureStatus;
  dependencyNotes: string;
  capacityNote: string;
  isSample: boolean;
  updatedAt: string;
}

export interface AssessmentRecord {
  id: string;
  eventId: string;
  eventName?: string;
  eventCode?: string;
  assessmentType: AssessmentType;
  title: string;
  summary: string;
  priority: PriorityLevel;
  status: 'open' | 'in_review' | 'resolved';
  linkedEvidenceIds: string[];
  ownerName: string;
  isSample: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TaskRecord {
  id: string;
  eventId: string;
  assessmentId: string | null;
  title: string;
  description: string;
  assigneeName: string;
  priority: PriorityLevel;
  status: 'open' | 'in_progress' | 'blocked' | 'completed';
  dueAt: string | null;
  isSample: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AlertRecord {
  id: string;
  eventId: string | null;
  eventName?: string;
  severity: AlertSeverity;
  title: string;
  message: string;
  category: string;
  isRead: boolean;
  acknowledgedBy: string | null;
  createdAt: string;
  isSample: boolean;
}

export interface HumanDecisionRecord {
  id: string;
  eventId: string;
  title: string;
  decisionSummary: string;
  rationale: string;
  decisionMaker: string;
  linkedEvidenceIds: string[];
  linkedForecastIds: string[];
  status: 'proposed' | 'approved' | 'superseded';
  decidedAt: string;
  isSample: boolean;
}

export interface AuditRecord {
  id: string;
  entityType: string;
  entityId: string;
  eventId: string | null;
  action: string;
  actorName: string;
  actorRole: string;
  summary: string;
  beforeJson: string | null;
  afterJson: string | null;
  createdAt: string;
}

export interface ModelEvaluationRecord {
  id: string;
  forecastId: string | null;
  eventId: string | null;
  modelName: string;
  evaluationMetric: string;
  notes: string;
  evaluatedAt: string;
  isSample: boolean;
}

export interface OperatorProfile {
  id: string;
  displayName: string;
  roleTitle: string;
  organization: string;
  timezone: string;
  showSampleData: boolean;
  mapBasemap: 'dark_tiles' | 'vector_only';
  updatedAt: string;
}

export interface TimelineItem {
  id: string;
  timestamp: string;
  kind: 'event' | 'report' | 'evidence' | 'verification' | 'alert' | 'gap';
  title: string;
  subtitle: string;
  eventId: string | null;
  entityId: string;
  status?: string;
  isSample: boolean;
}

export interface OverviewPayload {
  summary: {
    totalEvents: number;
    activeEvents: number;
    totalReports: number;
    totalEvidence: number;
    verifiedEvidence: number;
    pendingEvidence: number;
    unreviewedEvidence: number;
    disputedEvidence: number;
    rejectedEvidence: number;
    outdatedEvidence: number;
    openInformationGaps: number;
    unreadAlerts: number;
    sampleRecordCount: number;
  };
  events: DisasterEvent[];
  recentReports: ReportRecord[];
  recentEvidence: EvidenceRecord[];
  pendingQueue: EvidenceRecord[];
  informationGaps: AssessmentRecord[];
  infrastructure: InfrastructureAsset[];
  recentAudit: AuditRecord[];
  alerts: AlertRecord[];
  timeline: TimelineItem[];
  serverConfig: {
    aiProviderConfigured: boolean;
    storageEngine: string;
    stage: string;
  };
}

export interface EventWorkspacePayload {
  event: DisasterEvent;
  reports: ReportRecord[];
  evidence: EvidenceRecord[];
  forecasts: ForecastRecord[];
  infrastructure: InfrastructureAsset[];
  assessments: AssessmentRecord[];
  tasks: TaskRecord[];
  alerts: AlertRecord[];
  decisions: HumanDecisionRecord[];
  modelEvaluations: ModelEvaluationRecord[];
  audit: AuditRecord[];
  timeline: TimelineItem[];
}

export interface SearchResultsPayload {
  query: string;
  events: DisasterEvent[];
  reports: ReportRecord[];
  evidence: EvidenceRecord[];
  sources: SourceRecord[];
  assessments: AssessmentRecord[];
  infrastructure: InfrastructureAsset[];
}
