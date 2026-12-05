import type {
  AlertRecord,
  AssessmentRecord,
  AuditRecord,
  DisasterEvent,
  EventWorkspacePayload,
  EvidenceRecord,
  ExtractedClaim,
  OperatorProfile,
  OverviewPayload,
  ReportRecord,
  SearchResultsPayload,
  SourceRecord,
} from '../../shared/types.ts';
import type {
  PlatformCapability,
  PlatformSystem,
} from '../../shared/capabilities.ts';

export class ClientApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly issues?: Array<{ path: string; message: string }>;

  constructor(
    status: number,
    code: string,
    message: string,
    issues?: Array<{ path: string; message: string }>
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.issues = issues;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const contentType = res.headers.get('content-type') ?? '';
  const body = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    const errObj = body?.error;
    throw new ClientApiError(
      res.status,
      typeof errObj?.code === 'string' ? errObj.code : 'REQUEST_FAILED',
      typeof errObj?.message === 'string' ? errObj.message : `Request failed (${res.status})`,
      Array.isArray(errObj?.issues) ? errObj.issues : undefined
    );
  }

  return body as T;
}

function buildQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      sp.set(k, String(v));
    }
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}

export interface ArchitectureResponse {
  systems: PlatformSystem[];
  capabilities: PlatformCapability[];
  dataModels: Array<{
    table: string;
    label: string;
    relations: readonly string[];
    recordCount: number;
  }>;
  ingestionAdapters: Array<{
    channel: string;
    label: string;
    status: 'active' | 'planned';
    stageTarget: string;
    description: string;
    acceptedFormats: string[];
  }>;
  aiGateway: {
    providerId: string;
    configured: boolean;
    stage1Mode: string;
  };
  storageEngine: string;
  stage: string;
}

export const api = {
  getOverview(params?: { eventId?: string; includeSample?: boolean }): Promise<OverviewPayload> {
    return requestJson(`/api/overview${buildQuery({ eventId: params?.eventId, includeSample: params?.includeSample })}`);
  },

  search(q: string, includeSample = true): Promise<SearchResultsPayload> {
    return requestJson(`/api/search${buildQuery({ q, includeSample })}`);
  },

  getArchitecture(): Promise<ArchitectureResponse> {
    return requestJson('/api/architecture');
  },

  getProfile(): Promise<OperatorProfile> {
    return requestJson('/api/profile');
  },

  updateProfile(payload: {
    displayName: string;
    roleTitle: string;
    organization: string;
    timezone: string;
    showSampleData: boolean;
    mapBasemap: 'dark_tiles' | 'vector_only';
  }): Promise<OperatorProfile> {
    return requestJson('/api/profile', { method: 'PATCH', body: JSON.stringify(payload) });
  },

  resetSampleData(): Promise<{ ok: true }> {
    return requestJson('/api/demo/reset', { method: 'POST' });
  },

  // Events
  listEvents(params?: {
    status?: string;
    disasterType?: string;
    includeSample?: boolean;
  }): Promise<{ events: DisasterEvent[] }> {
    return requestJson(`/api/events${buildQuery(params ?? {})}`);
  },

  createEvent(payload: Record<string, unknown>): Promise<DisasterEvent> {
    return requestJson('/api/events', { method: 'POST', body: JSON.stringify(payload) });
  },

  updateEvent(id: string, payload: Record<string, unknown>): Promise<DisasterEvent> {
    return requestJson(`/api/events/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  getEventWorkspace(id: string): Promise<EventWorkspacePayload> {
    return requestJson(`/api/events/${encodeURIComponent(id)}/workspace`);
  },

  // Sources
  listSources(includeSample = true): Promise<{ sources: SourceRecord[] }> {
    return requestJson(`/api/sources${buildQuery({ includeSample })}`);
  },

  createSource(payload: Record<string, unknown>): Promise<SourceRecord> {
    return requestJson('/api/sources', { method: 'POST', body: JSON.stringify(payload) });
  },

  // Reports
  listReports(params?: {
    eventId?: string;
    status?: string;
    channel?: string;
    includeSample?: boolean;
  }): Promise<{ reports: ReportRecord[] }> {
    return requestJson(`/api/reports${buildQuery(params ?? {})}`);
  },

  createReport(payload: Record<string, unknown>): Promise<{ report: ReportRecord; evidence?: EvidenceRecord }> {
    return requestJson('/api/reports', { method: 'POST', body: JSON.stringify(payload) });
  },

  updateReportStatus(id: string, status: string, note?: string): Promise<ReportRecord> {
    return requestJson(`/api/reports/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, note }),
    });
  },

  getIngestionAdapters(): Promise<{
    adapters: ArchitectureResponse['ingestionAdapters'];
  }> {
    return requestJson('/api/ingestion/adapters');
  },

  // Evidence
  listEvidence(params?: {
    eventId?: string;
    reportId?: string;
    verificationStatus?: string;
    evidenceType?: string;
    includeSample?: boolean;
  }): Promise<{ evidence: EvidenceRecord[] }> {
    return requestJson(`/api/evidence${buildQuery(params ?? {})}`);
  },

  getEvidence(id: string): Promise<EvidenceRecord> {
    return requestJson(`/api/evidence/${encodeURIComponent(id)}`);
  },

  createEvidence(payload: Record<string, unknown>): Promise<EvidenceRecord> {
    return requestJson('/api/evidence', { method: 'POST', body: JSON.stringify(payload) });
  },

  updateEvidence(id: string, payload: Record<string, unknown>): Promise<EvidenceRecord> {
    return requestJson(`/api/evidence/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  addClaim(evidenceId: string, payload: Record<string, unknown>): Promise<ExtractedClaim> {
    return requestJson(`/api/evidence/${encodeURIComponent(evidenceId)}/claims`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Assessments / Gaps
  listAssessments(params?: {
    eventId?: string;
    includeSample?: boolean;
  }): Promise<{ assessments: AssessmentRecord[] }> {
    return requestJson(`/api/assessments${buildQuery(params ?? {})}`);
  },

  createAssessment(payload: Record<string, unknown>): Promise<AssessmentRecord> {
    return requestJson('/api/assessments', { method: 'POST', body: JSON.stringify(payload) });
  },

  updateAssessment(id: string, payload: Record<string, unknown>): Promise<AssessmentRecord> {
    return requestJson(`/api/assessments/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  // Alerts
  listAlerts(includeSample = true): Promise<{ alerts: AlertRecord[] }> {
    return requestJson(`/api/alerts${buildQuery({ includeSample })}`);
  },

  markAlertRead(id: string): Promise<AlertRecord> {
    return requestJson(`/api/alerts/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
  },

  markAllAlertsRead(): Promise<{ updatedCount: number }> {
    return requestJson('/api/alerts/read-all', { method: 'POST' });
  },

  // Audit
  listAudit(params?: {
    entityType?: string;
    eventId?: string;
    limit?: number;
  }): Promise<{ records: AuditRecord[] }> {
    return requestJson(`/api/audit${buildQuery(params ?? {})}`);
  },
};
