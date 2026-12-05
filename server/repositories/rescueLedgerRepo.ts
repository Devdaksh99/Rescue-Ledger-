import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  DATA_MODEL_CATALOG,
  PLATFORM_CAPABILITIES,
  PLATFORM_SYSTEMS,
} from '../../shared/capabilities.ts';
import type {
  AlertRecord,
  AssessmentRecord,
  AuditRecord,
  DisasterEvent,
  DisasterType,
  EventStatus,
  EventWorkspacePayload,
  EvidenceRecord,
  ExtractedClaim,
  ForecastRecord,
  GeographicLocation,
  HumanDecisionRecord,
  InfrastructureAsset,
  ModelEvaluationRecord,
  OperatorProfile,
  OverviewPayload,
  ReportRecord,
  ReportStatus,
  SearchResultsPayload,
  SourceRecord,
  TaskRecord,
  TimelineItem,
  VerificationRecord,
  VerificationStatus,
} from '../../shared/types.ts';
import { serverConfig } from '../config.ts';
import { resetSampleDataset } from '../db/seed.ts';
import { intelligenceGateway } from '../services/aiProvider.ts';
import { INGESTION_ADAPTERS, normalizeIncomingReport } from '../services/ingestionAdapters.ts';

type RawRow = Record<string, unknown>;

export class ApiError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

function makeId(prefix: string): string {
  const token = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `${prefix}-${token}`;
}

function makeEventCode(disasterType: DisasterType, startedAt: string): string {
  const prefixMap: Record<DisasterType, string> = {
    cyclone: 'CYC',
    flood: 'FLD',
    earthquake: 'EQK',
    wildfire: 'WDF',
    landslide: 'LND',
    drought: 'DRT',
    tsunami: 'TSU',
    volcanic: 'VOL',
    industrial: 'IND',
    heatwave: 'HTW',
    storm_surge: 'SRG',
    other: 'HAZ',
  };
  const year = new Date(startedAt).getUTCFullYear() || new Date().getUTCFullYear();
  const suffix = crypto.randomInt(100, 999);
  return `${prefixMap[disasterType]}-${year}-${suffix}`;
}

function parseJsonArray(raw: unknown): string[] {
  if (typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function mapLocation(row: RawRow, prefix = 'loc_'): GeographicLocation {
  return {
    id: String(row[`${prefix}id`]),
    name: String(row[`${prefix}name`]),
    region: String(row[`${prefix}region`] ?? ''),
    country: String(row[`${prefix}country`]),
    latitude: Number(row[`${prefix}latitude`]),
    longitude: Number(row[`${prefix}longitude`]),
    radiusKm: row[`${prefix}radius_km`] === null || row[`${prefix}radius_km`] === undefined ? null : Number(row[`${prefix}radius_km`]),
    precisionLevel: (row[`${prefix}precision_level`] as GeographicLocation['precisionLevel']) || 'district',
    createdAt: String(row[`${prefix}created_at`]),
  };
}

function mapSource(row: RawRow, prefix = 'src_'): SourceRecord {
  return {
    id: String(row[`${prefix}id`]),
    name: String(row[`${prefix}name`]),
    sourceType: row[`${prefix}source_type`] as SourceRecord['sourceType'],
    organization: String(row[`${prefix}organization`] ?? ''),
    contactOrUrl: String(row[`${prefix}contact_or_url`] ?? ''),
    reliabilityTier: row[`${prefix}reliability_tier`] as SourceRecord['reliabilityTier'],
    notes: String(row[`${prefix}notes`] ?? ''),
    isSample: Boolean(row[`${prefix}is_sample`]),
    createdAt: String(row[`${prefix}created_at`]),
  };
}

export class RescueLedgerRepository {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  private runInTransaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const result = fn();
      this.db.exec('COMMIT;');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  // ── Operator Profile ──────────────────────────────────────────────────────

  getProfile(): OperatorProfile {
    const row = this.db
      .prepare('SELECT * FROM operator_profiles WHERE id = ?')
      .get('OP-DEFAULT') as RawRow | undefined;

    if (!row) {
      const now = new Date().toISOString();
      return {
        id: 'OP-DEFAULT',
        displayName: 'Duty Intelligence Officer',
        roleTitle: 'Operations & Verification Lead',
        organization: 'Joint Emergency Operations Center',
        timezone: 'UTC',
        showSampleData: true,
        mapBasemap: 'dark_tiles',
        updatedAt: now,
      };
    }

    return {
      id: String(row.id),
      displayName: String(row.display_name),
      roleTitle: String(row.role_title),
      organization: String(row.organization),
      timezone: String(row.timezone),
      showSampleData: Boolean(row.show_sample_data),
      mapBasemap: row.map_basemap === 'vector_only' ? 'vector_only' : 'dark_tiles',
      updatedAt: String(row.updated_at),
    };
  }

  updateProfile(input: {
    displayName: string;
    roleTitle: string;
    organization: string;
    timezone: string;
    showSampleData: boolean;
    mapBasemap: 'dark_tiles' | 'vector_only';
  }): OperatorProfile {
    const before = this.getProfile();
    const now = new Date().toISOString();

    return this.runInTransaction(() => {
      this.db
        .prepare(`
          UPDATE operator_profiles
          SET display_name = ?, role_title = ?, organization = ?, timezone = ?, show_sample_data = ?, map_basemap = ?, updated_at = ?
          WHERE id = 'OP-DEFAULT'
        `)
        .run(
          input.displayName,
          input.roleTitle,
          input.organization,
          input.timezone,
          input.showSampleData ? 1 : 0,
          input.mapBasemap,
          now
        );

      const after = this.getProfile();
      this.writeAudit({
        entityType: 'profile',
        entityId: 'OP-DEFAULT',
        eventId: null,
        action: 'profile_updated',
        actorName: after.displayName,
        actorRole: after.roleTitle,
        summary: `Updated operator profile & workspace preferences (${after.displayName}).`,
        before,
        after,
      });
      return after;
    });
  }

  // ── Audit Logging ─────────────────────────────────────────────────────────

  private writeAudit(params: {
    entityType: string;
    entityId: string;
    eventId: string | null;
    action: string;
    actorName?: string;
    actorRole?: string;
    summary: string;
    before?: unknown;
    after?: unknown;
  }): AuditRecord {
    const profile = this.getProfile();
    const id = makeId('AUD');
    const now = new Date().toISOString();
    const actorName = params.actorName || profile.displayName;
    const actorRole = params.actorRole || profile.roleTitle;
    const beforeJson = params.before === undefined ? null : JSON.stringify(params.before);
    const afterJson = params.after === undefined ? null : JSON.stringify(params.after);

    this.db
      .prepare(`
        INSERT INTO audit_records
        (id, entity_type, entity_id, event_id, action, actor_name, actor_role, summary, before_json, after_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        params.entityType,
        params.entityId,
        params.eventId,
        params.action,
        actorName,
        actorRole,
        params.summary,
        beforeJson,
        afterJson,
        now
      );

    return {
      id,
      entityType: params.entityType,
      entityId: params.entityId,
      eventId: params.eventId,
      action: params.action,
      actorName,
      actorRole,
      summary: params.summary,
      beforeJson,
      afterJson,
      createdAt: now,
    };
  }

  listAuditRecords(filters?: {
    entityType?: string;
    eventId?: string;
    limit?: number;
  }): AuditRecord[] {
    const clauses: string[] = [];
    const params: (string | number)[] = [];

    if (filters?.entityType && filters.entityType !== 'all') {
      clauses.push('entity_type = ?');
      params.push(filters.entityType);
    }
    if (filters?.eventId) {
      clauses.push('event_id = ?');
      params.push(filters.eventId);
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const limit = Math.min(Math.max(filters?.limit ?? 100, 1), 300);
    params.push(limit);

    const rows = this.db
      .prepare(`SELECT * FROM audit_records ${where} ORDER BY created_at DESC LIMIT ?`)
      .all(...params) as RawRow[];

    return rows.map((r) => ({
      id: String(r.id),
      entityType: String(r.entity_type),
      entityId: String(r.entity_id),
      eventId: r.event_id ? String(r.event_id) : null,
      action: String(r.action),
      actorName: String(r.actor_name),
      actorRole: String(r.actor_role),
      summary: String(r.summary),
      beforeJson: r.before_json ? String(r.before_json) : null,
      afterJson: r.after_json ? String(r.after_json) : null,
      createdAt: String(r.created_at),
    }));
  }

  // ── Locations Helper ──────────────────────────────────────────────────────

  private insertLocation(input: {
    name: string;
    region?: string;
    country: string;
    latitude: number;
    longitude: number;
    radiusKm?: number | null;
    precisionLevel?: GeographicLocation['precisionLevel'];
  }): GeographicLocation {
    const id = makeId('LOC');
    const now = new Date().toISOString();
    const region = input.region ?? '';
    const radiusKm = input.radiusKm ?? null;
    const precisionLevel = input.precisionLevel ?? 'district';

    this.db
      .prepare(`
        INSERT INTO geographic_locations
        (id, name, region, country, latitude, longitude, radius_km, precision_level, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(id, input.name, region, input.country, input.latitude, input.longitude, radiusKm, precisionLevel, now);

    return {
      id,
      name: input.name,
      region,
      country: input.country,
      latitude: input.latitude,
      longitude: input.longitude,
      radiusKm,
      precisionLevel,
      createdAt: now,
    };
  }

  // ── Sources ───────────────────────────────────────────────────────────────

  listSources(includeSample = true): SourceRecord[] {
    const where = includeSample ? '' : 'WHERE is_sample = 0';
    const rows = this.db
      .prepare(`SELECT * FROM sources ${where} ORDER BY is_sample ASC, name ASC`)
      .all() as RawRow[];

    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      sourceType: r.source_type as SourceRecord['sourceType'],
      organization: String(r.organization ?? ''),
      contactOrUrl: String(r.contact_or_url ?? ''),
      reliabilityTier: r.reliability_tier as SourceRecord['reliabilityTier'],
      notes: String(r.notes ?? ''),
      isSample: Boolean(r.is_sample),
      createdAt: String(r.created_at),
    }));
  }

  createSource(input: {
    name: string;
    sourceType: SourceRecord['sourceType'];
    organization?: string;
    contactOrUrl?: string;
    reliabilityTier?: SourceRecord['reliabilityTier'];
    notes?: string;
    isSample?: boolean;
  }): SourceRecord {
    const id = makeId('SRC');
    const now = new Date().toISOString();
    const organization = input.organization ?? '';
    const contactOrUrl = input.contactOrUrl ?? '';
    const reliabilityTier = input.reliabilityTier ?? 'unknown';
    const notes = input.notes ?? '';
    const isSample = Boolean(input.isSample);

    this.db
      .prepare(`
        INSERT INTO sources
        (id, name, source_type, organization, contact_or_url, reliability_tier, notes, is_sample, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(id, input.name, input.sourceType, organization, contactOrUrl, reliabilityTier, notes, isSample ? 1 : 0, now);

    const created: SourceRecord = {
      id,
      name: input.name,
      sourceType: input.sourceType,
      organization,
      contactOrUrl,
      reliabilityTier,
      notes,
      isSample,
      createdAt: now,
    };

    this.writeAudit({
      entityType: 'source',
      entityId: id,
      eventId: null,
      action: 'source_created',
      summary: `Registered information source "${input.name}" (${input.sourceType}).`,
      after: { id, name: input.name, sourceType: input.sourceType, reliabilityTier },
    });

    return created;
  }

  // ── Disaster Events ───────────────────────────────────────────────────────

  listEvents(filters?: {
    status?: string;
    disasterType?: string;
    includeSample?: boolean;
  }): DisasterEvent[] {
    const clauses: string[] = [];
    const params: (string | number)[] = [];

    if (filters?.includeSample === false) {
      clauses.push('e.is_sample = 0');
    }
    if (filters?.status && filters.status !== 'all') {
      clauses.push('e.status = ?');
      params.push(filters.status);
    }
    if (filters?.disasterType && filters.disasterType !== 'all') {
      clauses.push('e.disaster_type = ?');
      params.push(filters.disasterType);
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`
        SELECT
          e.*,
          l.id as loc_id, l.name as loc_name, l.region as loc_region, l.country as loc_country,
          l.latitude as loc_latitude, l.longitude as loc_longitude, l.radius_km as loc_radius_km,
          l.precision_level as loc_precision_level, l.created_at as loc_created_at,
          (SELECT COUNT(*) FROM reports r WHERE r.event_id = e.id) as report_count,
          (SELECT COUNT(*) FROM evidence_records ev WHERE ev.event_id = e.id) as evidence_count,
          (SELECT COUNT(*) FROM evidence_records ev WHERE ev.event_id = e.id AND ev.verification_status = 'verified') as verified_count,
          (SELECT COUNT(*) FROM evidence_records ev WHERE ev.event_id = e.id AND ev.verification_status IN ('unreviewed','pending_verification')) as pending_count,
          (SELECT COUNT(*) FROM evidence_records ev WHERE ev.event_id = e.id AND ev.verification_status = 'disputed') as disputed_count,
          (SELECT COUNT(*) FROM assessments a WHERE a.event_id = e.id AND a.status != 'resolved') as open_gap_count,
          (SELECT COUNT(*) FROM infrastructure_assets inf WHERE inf.event_id = e.id) as asset_count,
          (SELECT COUNT(*) FROM tasks t WHERE t.event_id = e.id AND t.status != 'completed') as open_task_count
        FROM disaster_events e
        JOIN geographic_locations l ON l.id = e.location_id
        ${where}
        ORDER BY
          CASE e.status
            WHEN 'active' THEN 1
            WHEN 'watch' THEN 2
            WHEN 'monitoring' THEN 3
            WHEN 'contained' THEN 4
            WHEN 'recovery' THEN 5
            ELSE 6
          END,
          e.updated_at DESC
      `)
      .all(...params) as RawRow[];

    return rows.map((row) => ({
      id: String(row.id),
      code: String(row.code),
      name: String(row.name),
      disasterType: row.disaster_type as DisasterType,
      severity: row.severity as DisasterEvent['severity'],
      status: row.status as EventStatus,
      description: String(row.description),
      locationId: String(row.location_id),
      location: mapLocation(row),
      startedAt: String(row.started_at),
      updatedAt: String(row.updated_at),
      createdAt: String(row.created_at),
      isSample: Boolean(row.is_sample),
      createdBy: String(row.created_by),
      stats: {
        reportCount: Number(row.report_count ?? 0),
        evidenceCount: Number(row.evidence_count ?? 0),
        verifiedCount: Number(row.verified_count ?? 0),
        pendingCount: Number(row.pending_count ?? 0),
        disputedCount: Number(row.disputed_count ?? 0),
        openGapCount: Number(row.open_gap_count ?? 0),
        assetCount: Number(row.asset_count ?? 0),
        openTaskCount: Number(row.open_task_count ?? 0),
      },
    }));
  }

  getEventById(id: string): DisasterEvent | null {
    const row = this.db
      .prepare(`
        SELECT
          e.*,
          l.id as loc_id, l.name as loc_name, l.region as loc_region, l.country as loc_country,
          l.latitude as loc_latitude, l.longitude as loc_longitude, l.radius_km as loc_radius_km,
          l.precision_level as loc_precision_level, l.created_at as loc_created_at,
          (SELECT COUNT(*) FROM reports r WHERE r.event_id = e.id) as report_count,
          (SELECT COUNT(*) FROM evidence_records ev WHERE ev.event_id = e.id) as evidence_count,
          (SELECT COUNT(*) FROM evidence_records ev WHERE ev.event_id = e.id AND ev.verification_status = 'verified') as verified_count,
          (SELECT COUNT(*) FROM evidence_records ev WHERE ev.event_id = e.id AND ev.verification_status IN ('unreviewed','pending_verification')) as pending_count,
          (SELECT COUNT(*) FROM evidence_records ev WHERE ev.event_id = e.id AND ev.verification_status = 'disputed') as disputed_count,
          (SELECT COUNT(*) FROM assessments a WHERE a.event_id = e.id AND a.status != 'resolved') as open_gap_count,
          (SELECT COUNT(*) FROM infrastructure_assets inf WHERE inf.event_id = e.id) as asset_count,
          (SELECT COUNT(*) FROM tasks t WHERE t.event_id = e.id AND t.status != 'completed') as open_task_count
        FROM disaster_events e
        JOIN geographic_locations l ON l.id = e.location_id
        WHERE e.id = ?
      `)
      .get(id) as RawRow | undefined;

    if (!row) return null;

    return {
      id: String(row.id),
      code: String(row.code),
      name: String(row.name),
      disasterType: row.disaster_type as DisasterType,
      severity: row.severity as DisasterEvent['severity'],
      status: row.status as EventStatus,
      description: String(row.description),
      locationId: String(row.location_id),
      location: mapLocation(row),
      startedAt: String(row.started_at),
      updatedAt: String(row.updated_at),
      createdAt: String(row.created_at),
      isSample: Boolean(row.is_sample),
      createdBy: String(row.created_by),
      stats: {
        reportCount: Number(row.report_count ?? 0),
        evidenceCount: Number(row.evidence_count ?? 0),
        verifiedCount: Number(row.verified_count ?? 0),
        pendingCount: Number(row.pending_count ?? 0),
        disputedCount: Number(row.disputed_count ?? 0),
        openGapCount: Number(row.open_gap_count ?? 0),
        assetCount: Number(row.asset_count ?? 0),
        openTaskCount: Number(row.open_task_count ?? 0),
      },
    };
  }

  createEvent(input: {
    name: string;
    disasterType: DisasterType;
    severity: DisasterEvent['severity'];
    status: EventStatus;
    description: string;
    startedAt: string;
    location: {
      name: string;
      region?: string;
      country: string;
      latitude: number;
      longitude: number;
      radiusKm?: number | null;
      precisionLevel?: GeographicLocation['precisionLevel'];
    };
    isSample?: boolean;
  }): DisasterEvent {
    const profile = this.getProfile();
    const id = makeId('EVT');
    const code = makeEventCode(input.disasterType, input.startedAt);
    const now = new Date().toISOString();
    const startedIso = new Date(input.startedAt).toISOString();

    return this.runInTransaction(() => {
      const location = this.insertLocation(input.location);
      this.db
        .prepare(`
          INSERT INTO disaster_events
          (id, code, name, disaster_type, severity, status, description, location_id, started_at, updated_at, created_at, is_sample, created_by)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          id,
          code,
          input.name,
          input.disasterType,
          input.severity,
          input.status,
          input.description,
          location.id,
          startedIso,
          now,
          now,
          input.isSample ? 1 : 0,
          profile.displayName
        );

      this.db
        .prepare(`
          INSERT INTO alerts (id, event_id, severity, title, message, category, is_read, created_at, is_sample)
          VALUES (?, ?, ?, ?, ?, 'event', 0, ?, ?)
        `)
        .run(
          makeId('ALT'),
          id,
          input.severity === 'critical' ? 'critical' : input.severity === 'high' ? 'warning' : 'info',
          `New event registered: ${input.name}`,
          `${code} opened in ${location.name}, ${location.country} (${input.status}).`,
          now,
          input.isSample ? 1 : 0
        );

      this.writeAudit({
        entityType: 'event',
        entityId: id,
        eventId: id,
        action: 'event_created',
        summary: `Created disaster event ${code} — "${input.name}" (${input.disasterType}, status: ${input.status}).`,
        after: { id, code, name: input.name, status: input.status, severity: input.severity, location: location.name },
      });

      const created = this.getEventById(id);
      if (!created) throw new ApiError(500, 'CREATE_FAILED', 'Failed to retrieve newly created event');
      return created;
    });
  }

  updateEvent(
    id: string,
    input: {
      name?: string;
      disasterType?: DisasterType;
      severity?: DisasterEvent['severity'];
      status?: EventStatus;
      description?: string;
      startedAt?: string;
      location?: {
        name: string;
        region?: string;
        country: string;
        latitude: number;
        longitude: number;
        radiusKm?: number | null;
        precisionLevel?: GeographicLocation['precisionLevel'];
      };
      statusNote?: string;
    }
  ): DisasterEvent {
    const existing = this.getEventById(id);
    if (!existing) {
      throw new ApiError(404, 'EVENT_NOT_FOUND', `Disaster event ${id} not found`);
    }

    const now = new Date().toISOString();

    return this.runInTransaction(() => {
      if (input.location) {
        this.db
          .prepare(`
            UPDATE geographic_locations
            SET name = ?, region = ?, country = ?, latitude = ?, longitude = ?, radius_km = ?, precision_level = ?
            WHERE id = ?
          `)
          .run(
            input.location.name,
            input.location.region ?? '',
            input.location.country,
            input.location.latitude,
            input.location.longitude,
            input.location.radiusKm ?? null,
            input.location.precisionLevel ?? 'district',
            existing.locationId
          );
      }

      const nextName = input.name ?? existing.name;
      const nextType = input.disasterType ?? existing.disasterType;
      const nextSeverity = input.severity ?? existing.severity;
      const nextStatus = input.status ?? existing.status;
      const nextDesc = input.description ?? existing.description;
      const nextStarted = input.startedAt ? new Date(input.startedAt).toISOString() : existing.startedAt;

      this.db
        .prepare(`
          UPDATE disaster_events
          SET name = ?, disaster_type = ?, severity = ?, status = ?, description = ?, started_at = ?, updated_at = ?
          WHERE id = ?
        `)
        .run(nextName, nextType, nextSeverity, nextStatus, nextDesc, nextStarted, now, id);

      const statusChanged = nextStatus !== existing.status;
      const summary = statusChanged
        ? `Updated ${existing.code} status from ${existing.status} to ${nextStatus}${input.statusNote ? ` — ${input.statusNote}` : ''}.`
        : `Updated details for disaster event ${existing.code} ("${nextName}").`;

      this.writeAudit({
        entityType: 'event',
        entityId: id,
        eventId: id,
        action: statusChanged ? 'event_status_updated' : 'event_updated',
        summary,
        before: { name: existing.name, status: existing.status, severity: existing.severity },
        after: { name: nextName, status: nextStatus, severity: nextSeverity, statusNote: input.statusNote || null },
      });

      const updated = this.getEventById(id);
      if (!updated) throw new ApiError(500, 'UPDATE_FAILED', 'Failed to reload updated event');
      return updated;
    });
  }

  // ── Reports (Immutable raw_content) ───────────────────────────────────────

  listReports(filters?: {
    eventId?: string;
    status?: string;
    channel?: string;
    includeSample?: boolean;
  }): ReportRecord[] {
    const clauses: string[] = [];
    const params: (string | number)[] = [];

    if (filters?.includeSample === false) {
      clauses.push('r.is_sample = 0');
    }
    if (filters?.eventId) {
      clauses.push('r.event_id = ?');
      params.push(filters.eventId);
    }
    if (filters?.status && filters.status !== 'all') {
      clauses.push('r.status = ?');
      params.push(filters.status);
    }
    if (filters?.channel && filters.channel !== 'all') {
      clauses.push('r.ingestion_channel = ?');
      params.push(filters.channel);
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`
        SELECT
          r.*,
          e.name as event_name, e.code as event_code,
          s.id as src_id, s.name as src_name, s.source_type as src_source_type,
          s.organization as src_organization, s.contact_or_url as src_contact_or_url,
          s.reliability_tier as src_reliability_tier, s.notes as src_notes,
          s.is_sample as src_is_sample, s.created_at as src_created_at,
          l.id as loc_id, l.name as loc_name, l.region as loc_region, l.country as loc_country,
          l.latitude as loc_latitude, l.longitude as loc_longitude, l.radius_km as loc_radius_km,
          l.precision_level as loc_precision_level, l.created_at as loc_created_at,
          (SELECT COUNT(*) FROM evidence_records ev WHERE ev.report_id = r.id) as evidence_count
        FROM reports r
        JOIN disaster_events e ON e.id = r.event_id
        JOIN sources s ON s.id = r.source_id
        JOIN geographic_locations l ON l.id = r.location_id
        ${where}
        ORDER BY r.observation_at DESC, r.ingested_at DESC
      `)
      .all(...params) as RawRow[];

    return rows.map((row) => ({
      id: String(row.id),
      eventId: String(row.event_id),
      eventName: String(row.event_name),
      eventCode: String(row.event_code),
      sourceId: String(row.source_id),
      source: mapSource(row),
      locationId: String(row.location_id),
      location: mapLocation(row),
      title: String(row.title),
      rawContent: String(row.raw_content),
      contentHash: String(row.content_hash),
      ingestionChannel: row.ingestion_channel as ReportRecord['ingestionChannel'],
      observationAt: String(row.observation_at),
      publishedAt: row.published_at ? String(row.published_at) : null,
      ingestedAt: String(row.ingested_at),
      externalRef: String(row.external_ref ?? ''),
      language: String(row.language ?? 'en'),
      status: row.status as ReportStatus,
      isSample: Boolean(row.is_sample),
      submittedBy: String(row.submitted_by),
      evidenceCount: Number(row.evidence_count ?? 0),
    }));
  }

  getReportById(id: string): ReportRecord | null {
    const row = this.db
      .prepare(`
        SELECT
          r.*,
          e.name as event_name, e.code as event_code,
          s.id as src_id, s.name as src_name, s.source_type as src_source_type,
          s.organization as src_organization, s.contact_or_url as src_contact_or_url,
          s.reliability_tier as src_reliability_tier, s.notes as src_notes,
          s.is_sample as src_is_sample, s.created_at as src_created_at,
          l.id as loc_id, l.name as loc_name, l.region as loc_region, l.country as loc_country,
          l.latitude as loc_latitude, l.longitude as loc_longitude, l.radius_km as loc_radius_km,
          l.precision_level as loc_precision_level, l.created_at as loc_created_at,
          (SELECT COUNT(*) FROM evidence_records ev WHERE ev.report_id = r.id) as evidence_count
        FROM reports r
        JOIN disaster_events e ON e.id = r.event_id
        JOIN sources s ON s.id = r.source_id
        JOIN geographic_locations l ON l.id = r.location_id
        WHERE r.id = ?
      `)
      .get(id) as RawRow | undefined;

    if (!row) return null;
    return {
      id: String(row.id),
      eventId: String(row.event_id),
      eventName: String(row.event_name),
      eventCode: String(row.event_code),
      sourceId: String(row.source_id),
      source: mapSource(row),
      locationId: String(row.location_id),
      location: mapLocation(row),
      title: String(row.title),
      rawContent: String(row.raw_content),
      contentHash: String(row.content_hash),
      ingestionChannel: row.ingestion_channel as ReportRecord['ingestionChannel'],
      observationAt: String(row.observation_at),
      publishedAt: row.published_at ? String(row.published_at) : null,
      ingestedAt: String(row.ingested_at),
      externalRef: String(row.external_ref ?? ''),
      language: String(row.language ?? 'en'),
      status: row.status as ReportStatus,
      isSample: Boolean(row.is_sample),
      submittedBy: String(row.submitted_by),
      evidenceCount: Number(row.evidence_count ?? 0),
    };
  }

  createReport(input: {
    eventId: string;
    title: string;
    rawContent: string;
    sourceId?: string;
    newSource?: {
      name: string;
      sourceType: SourceRecord['sourceType'];
      organization?: string;
      contactOrUrl?: string;
      reliabilityTier?: SourceRecord['reliabilityTier'];
      notes?: string;
    };
    location: {
      name: string;
      region?: string;
      country: string;
      latitude: number;
      longitude: number;
      radiusKm?: number | null;
      precisionLevel?: GeographicLocation['precisionLevel'];
    };
    observationAt: string;
    publishedAt?: string | null;
    ingestionChannel?: ReportRecord['ingestionChannel'];
    externalRef?: string;
    language?: string;
    createEvidenceRecord?: boolean;
    evidenceType?: EvidenceRecord['evidenceType'];
    isSample?: boolean;
  }): { report: ReportRecord; evidence?: EvidenceRecord } {
    const event = this.getEventById(input.eventId);
    if (!event) {
      throw new ApiError(404, 'EVENT_NOT_FOUND', `Associated disaster event ${input.eventId} does not exist`);
    }

    const profile = this.getProfile();
    const channel = input.ingestionChannel ?? 'manual_entry';
    const normalized = normalizeIncomingReport(input.rawContent, channel);
    const id = makeId('RPT');
    const now = new Date().toISOString();
    const obsIso = new Date(input.observationAt).toISOString();
    const pubIso = input.publishedAt ? new Date(input.publishedAt).toISOString() : null;

    return this.runInTransaction(() => {
      let resolvedSourceId = input.sourceId?.trim() || '';
      if (!resolvedSourceId && input.newSource) {
        const createdSource = this.createSource({ ...input.newSource, isSample: Boolean(input.isSample) });
        resolvedSourceId = createdSource.id;
      } else {
        const exists = this.db.prepare('SELECT id FROM sources WHERE id = ?').get(resolvedSourceId);
        if (!exists) {
          throw new ApiError(404, 'SOURCE_NOT_FOUND', `Source ${resolvedSourceId} not found`);
        }
      }

      const location = this.insertLocation(input.location);
      const initialStatus: ReportStatus = input.createEvidenceRecord ? 'linked_to_evidence' : 'ingested';

      this.db
        .prepare(`
          INSERT INTO reports
          (id, event_id, source_id, location_id, title, raw_content, content_hash, ingestion_channel, observation_at, published_at, ingested_at, external_ref, language, metadata_json, status, is_sample, submitted_by)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          id,
          event.id,
          resolvedSourceId,
          location.id,
          input.title,
          normalized.rawContent,
          normalized.contentHash,
          channel,
          obsIso,
          pubIso,
          now,
          input.externalRef ?? '',
          input.language ?? 'en',
          JSON.stringify({ characterCount: normalized.characterCount, wordCount: normalized.wordCount }),
          initialStatus,
          input.isSample ? 1 : 0,
          profile.displayName
        );

      this.db.prepare('UPDATE disaster_events SET updated_at = ? WHERE id = ?').run(now, event.id);

      this.writeAudit({
        entityType: 'report',
        entityId: id,
        eventId: event.id,
        action: 'report_ingested',
        summary: `Ingested immutable report ${id} ("${input.title}") for ${event.code} via ${channel}. SHA-256: ${normalized.contentHash.slice(0, 12)}…`,
        after: { id, eventId: event.id, sourceId: resolvedSourceId, contentHash: normalized.contentHash, status: initialStatus },
      });

      let evidence: EvidenceRecord | undefined;
      if (input.createEvidenceRecord) {
        const evId = makeId('EVD');
        const excerpt = normalized.rawContent.slice(0, 400);
        this.db
          .prepare(`
            INSERT INTO evidence_records
            (id, event_id, report_id, source_id, location_id, title, content, excerpt_from_report, evidence_type, verification_status, status_rationale, observed_at, created_at, updated_at, created_by, updated_by, is_sample)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'unreviewed', ?, ?, ?, ?, ?, ?, ?)
          `)
          .run(
            evId,
            event.id,
            id,
            resolvedSourceId,
            location.id,
            input.title,
            normalized.rawContent.slice(0, 2000),
            excerpt,
            input.evidenceType ?? 'observation',
            'Automatically logged as unreviewed upon report ingestion; verification required before operational citation.',
            obsIso,
            now,
            now,
            profile.displayName,
            profile.displayName,
            input.isSample ? 1 : 0
          );

        this.db
          .prepare(`
            INSERT INTO verification_records
            (id, evidence_id, previous_status, new_status, verifier_name, verifier_role, rationale, corroborating_source_ids_json, created_at)
            VALUES (?, ?, NULL, 'unreviewed', ?, ?, ?, '[]', ?)
          `)
          .run(
            makeId('VER'),
            evId,
            profile.displayName,
            profile.roleTitle,
            'Initial ledger creation linked to report ingestion (unreviewed).',
            now
          );

        this.writeAudit({
          entityType: 'evidence',
          entityId: evId,
          eventId: event.id,
          action: 'evidence_created',
          summary: `Created unreviewed evidence record ${evId} directly from report ${id}.`,
          after: { id: evId, reportId: id, verificationStatus: 'unreviewed' },
        });

        evidence = this.getEvidenceById(evId) ?? undefined;
      }

      const report = this.getReportById(id);
      if (!report) throw new ApiError(500, 'CREATE_FAILED', 'Failed to retrieve newly created report');
      return { report, evidence };
    });
  }

  updateReportStatus(id: string, status: ReportStatus, note?: string): ReportRecord {
    const existing = this.getReportById(id);
    if (!existing) {
      throw new ApiError(404, 'REPORT_NOT_FOUND', `Report ${id} not found`);
    }
    // Original raw_content and content_hash are strictly immutable.
    return this.runInTransaction(() => {
      this.db.prepare('UPDATE reports SET status = ? WHERE id = ?').run(status, id);
      this.writeAudit({
        entityType: 'report',
        entityId: id,
        eventId: existing.eventId,
        action: 'report_status_updated',
        summary: `Updated report ${id} workflow status from ${existing.status} to ${status}${note ? ` — ${note}` : ''}. Original content preserved.`,
        before: { status: existing.status },
        after: { status, note: note || null },
      });
      const updated = this.getReportById(id);
      if (!updated) throw new ApiError(500, 'UPDATE_FAILED', 'Failed to reload report');
      return updated;
    });
  }

  // ── Evidence Ledger ───────────────────────────────────────────────────────

  listEvidence(filters?: {
    eventId?: string;
    reportId?: string;
    verificationStatus?: string;
    evidenceType?: string;
    includeSample?: boolean;
  }): EvidenceRecord[] {
    const clauses: string[] = [];
    const params: (string | number)[] = [];

    if (filters?.includeSample === false) {
      clauses.push('ev.is_sample = 0');
    }
    if (filters?.eventId) {
      clauses.push('ev.event_id = ?');
      params.push(filters.eventId);
    }
    if (filters?.reportId) {
      clauses.push('ev.report_id = ?');
      params.push(filters.reportId);
    }
    if (filters?.verificationStatus && filters.verificationStatus !== 'all') {
      clauses.push('ev.verification_status = ?');
      params.push(filters.verificationStatus);
    }
    if (filters?.evidenceType && filters.evidenceType !== 'all') {
      clauses.push('ev.evidence_type = ?');
      params.push(filters.evidenceType);
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`
        SELECT
          ev.*,
          e.name as event_name, e.code as event_code,
          r.title as report_title, r.content_hash as report_content_hash,
          s.id as src_id, s.name as src_name, s.source_type as src_source_type,
          s.organization as src_organization, s.contact_or_url as src_contact_or_url,
          s.reliability_tier as src_reliability_tier, s.notes as src_notes,
          s.is_sample as src_is_sample, s.created_at as src_created_at,
          l.id as loc_id, l.name as loc_name, l.region as loc_region, l.country as loc_country,
          l.latitude as loc_latitude, l.longitude as loc_longitude, l.radius_km as loc_radius_km,
          l.precision_level as loc_precision_level, l.created_at as loc_created_at,
          (SELECT COUNT(*) FROM verification_records vr WHERE vr.evidence_id = ev.id) as history_count
        FROM evidence_records ev
        JOIN disaster_events e ON e.id = ev.event_id
        JOIN reports r ON r.id = ev.report_id
        JOIN sources s ON s.id = ev.source_id
        JOIN geographic_locations l ON l.id = ev.location_id
        ${where}
        ORDER BY ev.updated_at DESC
      `)
      .all(...params) as RawRow[];

    return rows.map((row) => ({
      id: String(row.id),
      eventId: String(row.event_id),
      eventName: String(row.event_name),
      eventCode: String(row.event_code),
      reportId: String(row.report_id),
      reportTitle: String(row.report_title),
      reportContentHash: String(row.report_content_hash),
      sourceId: String(row.source_id),
      source: mapSource(row),
      locationId: String(row.location_id),
      location: mapLocation(row),
      title: String(row.title),
      content: String(row.content),
      excerptFromReport: String(row.excerpt_from_report ?? ''),
      evidenceType: row.evidence_type as EvidenceRecord['evidenceType'],
      verificationStatus: row.verification_status as VerificationStatus,
      statusRationale: String(row.status_rationale ?? ''),
      observedAt: String(row.observed_at),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      createdBy: String(row.created_by),
      updatedBy: String(row.updated_by),
      isSample: Boolean(row.is_sample),
      historyCount: Number(row.history_count ?? 0),
    }));
  }

  getEvidenceById(id: string): EvidenceRecord | null {
    const row = this.db
      .prepare(`
        SELECT
          ev.*,
          e.name as event_name, e.code as event_code,
          r.title as report_title, r.content_hash as report_content_hash, r.raw_content as report_raw_content,
          s.id as src_id, s.name as src_name, s.source_type as src_source_type,
          s.organization as src_organization, s.contact_or_url as src_contact_or_url,
          s.reliability_tier as src_reliability_tier, s.notes as src_notes,
          s.is_sample as src_is_sample, s.created_at as src_created_at,
          l.id as loc_id, l.name as loc_name, l.region as loc_region, l.country as loc_country,
          l.latitude as loc_latitude, l.longitude as loc_longitude, l.radius_km as loc_radius_km,
          l.precision_level as loc_precision_level, l.created_at as loc_created_at
        FROM evidence_records ev
        JOIN disaster_events e ON e.id = ev.event_id
        JOIN reports r ON r.id = ev.report_id
        JOIN sources s ON s.id = ev.source_id
        JOIN geographic_locations l ON l.id = ev.location_id
        WHERE ev.id = ?
      `)
      .get(id) as RawRow | undefined;

    if (!row) return null;

    const historyRows = this.db
      .prepare('SELECT * FROM verification_records WHERE evidence_id = ? ORDER BY created_at DESC')
      .all(id) as RawRow[];

    const verificationHistory: VerificationRecord[] = historyRows.map((h) => ({
      id: String(h.id),
      evidenceId: String(h.evidence_id),
      previousStatus: h.previous_status ? (h.previous_status as VerificationStatus) : null,
      newStatus: h.new_status as VerificationStatus,
      verifierName: String(h.verifier_name),
      verifierRole: String(h.verifier_role),
      rationale: String(h.rationale),
      corroboratingSourceIds: parseJsonArray(h.corroborating_source_ids_json),
      createdAt: String(h.created_at),
    }));

    const claimRows = this.db
      .prepare('SELECT * FROM extracted_claims WHERE evidence_id = ? ORDER BY created_at DESC')
      .all(id) as RawRow[];

    const claims: ExtractedClaim[] = claimRows.map((c) => ({
      id: String(c.id),
      evidenceId: String(c.evidence_id),
      reportId: String(c.report_id),
      eventId: String(c.event_id),
      claimText: String(c.claim_text),
      claimCategory: String(c.claim_category),
      quantitativeValue: String(c.quantitative_value ?? ''),
      unit: String(c.unit ?? ''),
      extractionMethod: c.extraction_method === 'ai_structured' ? 'ai_structured' : 'manual',
      confidenceNote: String(c.confidence_note ?? ''),
      status: (c.status as ExtractedClaim['status']) || 'unassessed',
      createdAt: String(c.created_at),
    }));

    return {
      id: String(row.id),
      eventId: String(row.event_id),
      eventName: String(row.event_name),
      eventCode: String(row.event_code),
      reportId: String(row.report_id),
      reportTitle: String(row.report_title),
      reportContentHash: String(row.report_content_hash),
      reportRawContent: String(row.report_raw_content),
      sourceId: String(row.source_id),
      source: mapSource(row),
      locationId: String(row.location_id),
      location: mapLocation(row),
      title: String(row.title),
      content: String(row.content),
      excerptFromReport: String(row.excerpt_from_report ?? ''),
      evidenceType: row.evidence_type as EvidenceRecord['evidenceType'],
      verificationStatus: row.verification_status as VerificationStatus,
      statusRationale: String(row.status_rationale ?? ''),
      observedAt: String(row.observed_at),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      createdBy: String(row.created_by),
      updatedBy: String(row.updated_by),
      isSample: Boolean(row.is_sample),
      historyCount: verificationHistory.length,
      verificationHistory,
      claims,
    };
  }

  createEvidence(input: {
    eventId: string;
    reportId: string;
    title: string;
    content: string;
    excerptFromReport?: string;
    evidenceType: EvidenceRecord['evidenceType'];
    verificationStatus: VerificationStatus;
    statusRationale?: string;
    observedAt?: string;
    location?: {
      name: string;
      region?: string;
      country: string;
      latitude: number;
      longitude: number;
      radiusKm?: number | null;
      precisionLevel?: GeographicLocation['precisionLevel'];
    };
    initialClaim?: {
      claimText: string;
      claimCategory?: string;
      quantitativeValue?: string;
      unit?: string;
    };
  }): EvidenceRecord {
    const report = this.getReportById(input.reportId);
    if (!report) {
      throw new ApiError(404, 'REPORT_NOT_FOUND', `Source report ${input.reportId} not found`);
    }
    if (report.eventId !== input.eventId) {
      throw new ApiError(400, 'EVENT_MISMATCH', 'Report does not belong to the selected disaster event');
    }

    const profile = this.getProfile();
    const id = makeId('EVD');
    const now = new Date().toISOString();
    const observedAt = input.observedAt ? new Date(input.observedAt).toISOString() : report.observationAt;
    const rationale = input.statusRationale?.trim() || 'Initial ledger registration; awaiting verification review.';

    return this.runInTransaction(() => {
      const locationId = input.location ? this.insertLocation(input.location).id : report.locationId;

      this.db
        .prepare(`
          INSERT INTO evidence_records
          (id, event_id, report_id, source_id, location_id, title, content, excerpt_from_report, evidence_type, verification_status, status_rationale, observed_at, created_at, updated_at, created_by, updated_by, is_sample)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          id,
          report.eventId,
          report.id,
          report.sourceId,
          locationId,
          input.title,
          input.content,
          input.excerptFromReport ?? '',
          input.evidenceType,
          input.verificationStatus,
          rationale,
          observedAt,
          now,
          now,
          profile.displayName,
          profile.displayName,
          report.isSample ? 1 : 0
        );

      this.db
        .prepare(`
          INSERT INTO verification_records
          (id, evidence_id, previous_status, new_status, verifier_name, verifier_role, rationale, corroborating_source_ids_json, created_at)
          VALUES (?, ?, NULL, ?, ?, ?, ?, '[]', ?)
        `)
        .run(makeId('VER'), id, input.verificationStatus, profile.displayName, profile.roleTitle, rationale, now);

      if (input.initialClaim) {
        this.db
          .prepare(`
            INSERT INTO extracted_claims
            (id, evidence_id, report_id, event_id, claim_text, claim_category, quantitative_value, unit, extraction_method, confidence_note, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'manual', 'Logged manually with evidence record', 'unassessed', ?)
          `)
          .run(
            makeId('CLM'),
            id,
            report.id,
            report.eventId,
            input.initialClaim.claimText,
            input.initialClaim.claimCategory || 'operational',
            input.initialClaim.quantitativeValue || '',
            input.initialClaim.unit || '',
            now
          );
      }

      if (report.status === 'ingested' || report.status === 'reviewed') {
        this.db.prepare("UPDATE reports SET status = 'linked_to_evidence' WHERE id = ?").run(report.id);
      }
      this.db.prepare('UPDATE disaster_events SET updated_at = ? WHERE id = ?').run(now, report.eventId);

      this.writeAudit({
        entityType: 'evidence',
        entityId: id,
        eventId: report.eventId,
        action: 'evidence_created',
        summary: `Created evidence record ${id} ("${input.title}") linked to ${report.id} [${input.verificationStatus}].`,
        after: { id, reportId: report.id, verificationStatus: input.verificationStatus, sourceId: report.sourceId },
      });

      const created = this.getEvidenceById(id);
      if (!created) throw new ApiError(500, 'CREATE_FAILED', 'Failed to load created evidence');
      return created;
    });
  }

  updateEvidence(
    id: string,
    input: {
      title?: string;
      content?: string;
      evidenceType?: EvidenceRecord['evidenceType'];
      verificationStatus?: VerificationStatus;
      statusRationale: string;
      corroboratingSourceIds?: string[];
    }
  ): EvidenceRecord {
    const existing = this.getEvidenceById(id);
    if (!existing) {
      throw new ApiError(404, 'EVIDENCE_NOT_FOUND', `Evidence record ${id} not found`);
    }

    const profile = this.getProfile();
    const now = new Date().toISOString();
    const nextTitle = input.title ?? existing.title;
    const nextContent = input.content ?? existing.content;
    const nextType = input.evidenceType ?? existing.evidenceType;
    const nextStatus = input.verificationStatus ?? existing.verificationStatus;
    const statusChanged = nextStatus !== existing.verificationStatus;

    return this.runInTransaction(() => {
      this.db
        .prepare(`
          UPDATE evidence_records
          SET title = ?, content = ?, evidence_type = ?, verification_status = ?, status_rationale = ?, updated_at = ?, updated_by = ?
          WHERE id = ?
        `)
        .run(nextTitle, nextContent, nextType, nextStatus, input.statusRationale, now, profile.displayName, id);

      this.db
        .prepare(`
          INSERT INTO verification_records
          (id, evidence_id, previous_status, new_status, verifier_name, verifier_role, rationale, corroborating_source_ids_json, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          makeId('VER'),
          id,
          existing.verificationStatus,
          nextStatus,
          profile.displayName,
          profile.roleTitle,
          input.statusRationale,
          JSON.stringify(input.corroboratingSourceIds ?? []),
          now
        );

      if (statusChanged && nextStatus === 'disputed') {
        this.db
          .prepare(`
            INSERT INTO alerts (id, event_id, severity, title, message, category, is_read, created_at, is_sample)
            VALUES (?, ?, 'warning', ?, ?, 'verification', 0, ?, ?)
          `)
          .run(
            makeId('ALT'),
            existing.eventId,
            `Evidence flagged disputed: ${id}`,
            `"${nextTitle}" marked disputed by ${profile.displayName}: ${input.statusRationale}`,
            now,
            existing.isSample ? 1 : 0
          );
      }

      this.db.prepare('UPDATE disaster_events SET updated_at = ? WHERE id = ?').run(now, existing.eventId);

      this.writeAudit({
        entityType: 'evidence',
        entityId: id,
        eventId: existing.eventId,
        action: statusChanged ? 'verification_updated' : 'evidence_updated',
        summary: statusChanged
          ? `Changed ${id} verification status from ${existing.verificationStatus} to ${nextStatus}: ${input.statusRationale}`
          : `Updated evidence record ${id}: ${input.statusRationale}`,
        before: { title: existing.title, verificationStatus: existing.verificationStatus },
        after: { title: nextTitle, verificationStatus: nextStatus, rationale: input.statusRationale },
      });

      const updated = this.getEvidenceById(id);
      if (!updated) throw new ApiError(500, 'UPDATE_FAILED', 'Failed to reload updated evidence');
      return updated;
    });
  }

  addClaimToEvidence(
    evidenceId: string,
    input: {
      claimText: string;
      claimCategory: string;
      quantitativeValue?: string;
      unit?: string;
      confidenceNote?: string;
    }
  ): ExtractedClaim {
    const existing = this.getEvidenceById(evidenceId);
    if (!existing) {
      throw new ApiError(404, 'EVIDENCE_NOT_FOUND', `Evidence record ${evidenceId} not found`);
    }
    const id = makeId('CLM');
    const now = new Date().toISOString();

    return this.runInTransaction(() => {
      this.db
        .prepare(`
          INSERT INTO extracted_claims
          (id, evidence_id, report_id, event_id, claim_text, claim_category, quantitative_value, unit, extraction_method, confidence_note, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'manual', ?, 'unassessed', ?)
        `)
        .run(
          id,
          evidenceId,
          existing.reportId,
          existing.eventId,
          input.claimText,
          input.claimCategory,
          input.quantitativeValue ?? '',
          input.unit ?? '',
          input.confidenceNote ?? '',
          now
        );

      this.writeAudit({
        entityType: 'claim',
        entityId: id,
        eventId: existing.eventId,
        action: 'claim_logged',
        summary: `Logged structured claim ${id} on evidence record ${evidenceId}.`,
        after: { id, evidenceId, claimText: input.claimText },
      });

      return {
        id,
        evidenceId,
        reportId: existing.reportId,
        eventId: existing.eventId,
        claimText: input.claimText,
        claimCategory: input.claimCategory,
        quantitativeValue: input.quantitativeValue ?? '',
        unit: input.unit ?? '',
        extractionMethod: 'manual',
        confidenceNote: input.confidenceNote ?? '',
        status: 'unassessed',
        createdAt: now,
      };
    });
  }

  // ── Assessments / Critical Information Gaps ───────────────────────────────

  listAssessments(filters?: { eventId?: string; includeSample?: boolean }): AssessmentRecord[] {
    const clauses: string[] = [];
    const params: (string | number)[] = [];
    if (filters?.includeSample === false) {
      clauses.push('a.is_sample = 0');
    }
    if (filters?.eventId) {
      clauses.push('a.event_id = ?');
      params.push(filters.eventId);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`
        SELECT a.*, e.name as event_name, e.code as event_code
        FROM assessments a
        JOIN disaster_events e ON e.id = a.event_id
        ${where}
        ORDER BY
          CASE a.status WHEN 'open' THEN 1 WHEN 'in_review' THEN 2 ELSE 3 END,
          CASE a.priority WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END,
          a.updated_at DESC
      `)
      .all(...params) as RawRow[];

    return rows.map((r) => ({
      id: String(r.id),
      eventId: String(r.event_id),
      eventName: String(r.event_name),
      eventCode: String(r.event_code),
      assessmentType: r.assessment_type as AssessmentRecord['assessmentType'],
      title: String(r.title),
      summary: String(r.summary),
      priority: r.priority as AssessmentRecord['priority'],
      status: r.status as AssessmentRecord['status'],
      linkedEvidenceIds: parseJsonArray(r.linked_evidence_ids_json),
      ownerName: String(r.owner_name),
      isSample: Boolean(r.is_sample),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
  }

  createAssessment(input: {
    eventId: string;
    assessmentType: AssessmentRecord['assessmentType'];
    title: string;
    summary: string;
    priority: AssessmentRecord['priority'];
    ownerName?: string;
    linkedEvidenceIds?: string[];
  }): AssessmentRecord {
    const event = this.getEventById(input.eventId);
    if (!event) throw new ApiError(404, 'EVENT_NOT_FOUND', `Event ${input.eventId} not found`);

    const id = makeId('ASM');
    const now = new Date().toISOString();
    const owner = input.ownerName?.trim() || this.getProfile().displayName;

    return this.runInTransaction(() => {
      this.db
        .prepare(`
          INSERT INTO assessments
          (id, event_id, assessment_type, title, summary, priority, status, linked_evidence_ids_json, owner_name, is_sample, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?, 0, ?, ?)
        `)
        .run(
          id,
          event.id,
          input.assessmentType,
          input.title,
          input.summary,
          input.priority,
          JSON.stringify(input.linkedEvidenceIds ?? []),
          owner,
          now,
          now
        );

      this.writeAudit({
        entityType: 'assessment',
        entityId: id,
        eventId: event.id,
        action: 'assessment_created',
        summary: `Logged ${input.assessmentType.replace('_', ' ')} ${id}: "${input.title}" (${input.priority}).`,
        after: { id, title: input.title, priority: input.priority },
      });

      return {
        id,
        eventId: event.id,
        eventName: event.name,
        eventCode: event.code,
        assessmentType: input.assessmentType,
        title: input.title,
        summary: input.summary,
        priority: input.priority,
        status: 'open',
        linkedEvidenceIds: input.linkedEvidenceIds ?? [],
        ownerName: owner,
        isSample: false,
        createdAt: now,
        updatedAt: now,
      };
    });
  }

  updateAssessment(
    id: string,
    input: { status: AssessmentRecord['status']; priority?: AssessmentRecord['priority']; summary?: string }
  ): AssessmentRecord {
    const row = this.db.prepare('SELECT * FROM assessments WHERE id = ?').get(id) as RawRow | undefined;
    if (!row) throw new ApiError(404, 'ASSESSMENT_NOT_FOUND', `Assessment ${id} not found`);

    const now = new Date().toISOString();
    const nextPriority = input.priority ?? (row.priority as AssessmentRecord['priority']);
    const nextSummary = input.summary ?? String(row.summary);

    return this.runInTransaction(() => {
      this.db
        .prepare('UPDATE assessments SET status = ?, priority = ?, summary = ?, updated_at = ? WHERE id = ?')
        .run(input.status, nextPriority, nextSummary, now, id);

      this.writeAudit({
        entityType: 'assessment',
        entityId: id,
        eventId: String(row.event_id),
        action: 'assessment_updated',
        summary: `Updated information gap/assessment ${id} status from ${String(row.status)} to ${input.status}.`,
        before: { status: row.status },
        after: { status: input.status },
      });

      const list = this.listAssessments({ eventId: String(row.event_id), includeSample: true });
      const found = list.find((a) => a.id === id);
      if (!found) throw new ApiError(500, 'UPDATE_FAILED', 'Failed to reload assessment');
      return found;
    });
  }

  // ── Alerts / Notifications ────────────────────────────────────────────────

  listAlerts(includeSample = true): AlertRecord[] {
    const where = includeSample ? '' : 'WHERE a.is_sample = 0';
    const rows = this.db
      .prepare(`
        SELECT a.*, e.name as event_name
        FROM alerts a
        LEFT JOIN disaster_events e ON e.id = a.event_id
        ${where}
        ORDER BY a.is_read ASC, a.created_at DESC
        LIMIT 60
      `)
      .all() as RawRow[];

    return rows.map((r) => ({
      id: String(r.id),
      eventId: r.event_id ? String(r.event_id) : null,
      eventName: r.event_name ? String(r.event_name) : undefined,
      severity: r.severity as AlertRecord['severity'],
      title: String(r.title),
      message: String(r.message),
      category: String(r.category),
      isRead: Boolean(r.is_read),
      acknowledgedBy: r.acknowledged_by ? String(r.acknowledged_by) : null,
      createdAt: String(r.created_at),
      isSample: Boolean(r.is_sample),
    }));
  }

  markAlertRead(id: string): AlertRecord {
    const profile = this.getProfile();
    const row = this.db.prepare('SELECT * FROM alerts WHERE id = ?').get(id) as RawRow | undefined;
    if (!row) throw new ApiError(404, 'ALERT_NOT_FOUND', `Alert ${id} not found`);

    this.db
      .prepare('UPDATE alerts SET is_read = 1, acknowledged_by = ? WHERE id = ?')
      .run(profile.displayName, id);

    this.writeAudit({
      entityType: 'alert',
      entityId: id,
      eventId: row.event_id ? String(row.event_id) : null,
      action: 'alert_acknowledged',
      summary: `Acknowledged alert ${id}: "${String(row.title)}".`,
    });

    const updated = this.listAlerts(true).find((a) => a.id === id);
    if (!updated) throw new ApiError(500, 'UPDATE_FAILED', 'Failed to load alert');
    return updated;
  }

  markAllAlertsRead(): { updatedCount: number } {
    const profile = this.getProfile();
    const result = this.db
      .prepare('UPDATE alerts SET is_read = 1, acknowledged_by = ? WHERE is_read = 0')
      .run(profile.displayName);
    return { updatedCount: Number(result.changes ?? 0) };
  }

  // ── Infrastructure ────────────────────────────────────────────────────────

  listInfrastructure(filters?: { eventId?: string; includeSample?: boolean }): InfrastructureAsset[] {
    const clauses: string[] = [];
    const params: (string | number)[] = [];
    if (filters?.includeSample === false) {
      clauses.push('inf.is_sample = 0');
    }
    if (filters?.eventId) {
      clauses.push('inf.event_id = ?');
      params.push(filters.eventId);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`
        SELECT
          inf.*,
          l.id as loc_id, l.name as loc_name, l.region as loc_region, l.country as loc_country,
          l.latitude as loc_latitude, l.longitude as loc_longitude, l.radius_km as loc_radius_km,
          l.precision_level as loc_precision_level, l.created_at as loc_created_at
        FROM infrastructure_assets inf
        JOIN geographic_locations l ON l.id = inf.location_id
        ${where}
        ORDER BY inf.name ASC
      `)
      .all(...params) as RawRow[];

    return rows.map((row) => ({
      id: String(row.id),
      eventId: row.event_id ? String(row.event_id) : null,
      locationId: String(row.location_id),
      location: mapLocation(row),
      name: String(row.name),
      assetType: row.asset_type as InfrastructureAsset['assetType'],
      operationalStatus: row.operational_status as InfrastructureAsset['operationalStatus'],
      dependencyNotes: String(row.dependency_notes ?? ''),
      capacityNote: String(row.capacity_note ?? ''),
      isSample: Boolean(row.is_sample),
      updatedAt: String(row.updated_at),
    }));
  }

  // ── Timeline Builder ──────────────────────────────────────────────────────

  private buildTimeline(
    events: DisasterEvent[],
    reports: ReportRecord[],
    evidence: EvidenceRecord[],
    alerts: AlertRecord[],
    gaps: AssessmentRecord[]
  ): TimelineItem[] {
    const items: TimelineItem[] = [];

    for (const e of events) {
      items.push({
        id: `tl-ev-${e.id}`,
        timestamp: e.startedAt,
        kind: 'event',
        title: `${e.code} started: ${e.name}`,
        subtitle: `${e.location.name}, ${e.location.country}`,
        eventId: e.id,
        entityId: e.id,
        status: e.status,
        isSample: e.isSample,
      });
    }

    for (const r of reports) {
      items.push({
        id: `tl-rpt-${r.id}`,
        timestamp: r.observationAt,
        kind: 'report',
        title: r.title,
        subtitle: `${r.source.name} · ${r.location.name}`,
        eventId: r.eventId,
        entityId: r.id,
        status: r.status,
        isSample: r.isSample,
      });
    }

    for (const ev of evidence) {
      items.push({
        id: `tl-evd-${ev.id}`,
        timestamp: ev.updatedAt,
        kind: 'evidence',
        title: ev.title,
        subtitle: `${ev.id} · ${ev.source.name}`,
        eventId: ev.eventId,
        entityId: ev.id,
        status: ev.verificationStatus,
        isSample: ev.isSample,
      });
    }

    for (const g of gaps) {
      items.push({
        id: `tl-gap-${g.id}`,
        timestamp: g.createdAt,
        kind: 'gap',
        title: g.title,
        subtitle: `Information gap · ${g.ownerName}`,
        eventId: g.eventId,
        entityId: g.id,
        status: g.status,
        isSample: g.isSample,
      });
    }

    for (const a of alerts) {
      items.push({
        id: `tl-alt-${a.id}`,
        timestamp: a.createdAt,
        kind: 'alert',
        title: a.title,
        subtitle: a.message,
        eventId: a.eventId,
        entityId: a.id,
        status: a.severity,
        isSample: a.isSample,
      });
    }

    return items.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)).slice(0, 48);
  }

  // ── Command Dashboard Overview ────────────────────────────────────────────

  getOverview(options?: { eventId?: string; includeSample?: boolean }): OverviewPayload {
    const includeSample = options?.includeSample ?? true;
    const eventFilter = options?.eventId || undefined;

    const allEvents = this.listEvents({ includeSample });
    const scopedEvents = eventFilter ? allEvents.filter((e) => e.id === eventFilter) : allEvents;
    const reports = this.listReports({ eventId: eventFilter, includeSample });
    const evidence = this.listEvidence({ eventId: eventFilter, includeSample });
    const gaps = this.listAssessments({ eventId: eventFilter, includeSample });
    const infrastructure = this.listInfrastructure({ eventId: eventFilter, includeSample });
    const alertsAll = this.listAlerts(includeSample);
    const alerts = eventFilter ? alertsAll.filter((a) => a.eventId === eventFilter) : alertsAll;
    const recentAudit = this.listAuditRecords({ eventId: eventFilter, limit: 20 });

    const verifiedEvidence = evidence.filter((e) => e.verificationStatus === 'verified').length;
    const pendingEvidence = evidence.filter((e) => e.verificationStatus === 'pending_verification').length;
    const unreviewedEvidence = evidence.filter((e) => e.verificationStatus === 'unreviewed').length;
    const disputedEvidence = evidence.filter((e) => e.verificationStatus === 'disputed').length;
    const rejectedEvidence = evidence.filter((e) => e.verificationStatus === 'rejected').length;
    const outdatedEvidence = evidence.filter((e) => e.verificationStatus === 'outdated').length;

    const pendingQueue = evidence.filter((e) =>
      e.verificationStatus === 'disputed' ||
      e.verificationStatus === 'pending_verification' ||
      e.verificationStatus === 'unreviewed'
    );

    const sampleRecordCount =
      scopedEvents.filter((e) => e.isSample).length +
      reports.filter((r) => r.isSample).length +
      evidence.filter((e) => e.isSample).length;

    return {
      summary: {
        totalEvents: scopedEvents.length,
        activeEvents: scopedEvents.filter((e) => e.status === 'active' || e.status === 'watch').length,
        totalReports: reports.length,
        totalEvidence: evidence.length,
        verifiedEvidence,
        pendingEvidence,
        unreviewedEvidence,
        disputedEvidence,
        rejectedEvidence,
        outdatedEvidence,
        openInformationGaps: gaps.filter((g) => g.status !== 'resolved').length,
        unreadAlerts: alertsAll.filter((a) => !a.isRead).length,
        sampleRecordCount,
      },
      events: scopedEvents,
      recentReports: reports.slice(0, 12),
      recentEvidence: evidence.slice(0, 12),
      pendingQueue: pendingQueue.slice(0, 12),
      informationGaps: gaps.slice(0, 12),
      infrastructure,
      recentAudit,
      alerts,
      timeline: this.buildTimeline(scopedEvents, reports, evidence, alerts, gaps),
      serverConfig: {
        aiProviderConfigured: serverConfig.aiProviderConfigured,
        storageEngine: serverConfig.storageEngine,
        stage: serverConfig.stage,
      },
    };
  }

  // ── Individual Event Workspace ────────────────────────────────────────────

  getEventWorkspace(eventId: string): EventWorkspacePayload {
    const event = this.getEventById(eventId);
    if (!event) {
      throw new ApiError(404, 'EVENT_NOT_FOUND', `Disaster event ${eventId} not found`);
    }

    const reports = this.listReports({ eventId, includeSample: true });
    const evidence = this.listEvidence({ eventId, includeSample: true });
    const infrastructure = this.listInfrastructure({ eventId, includeSample: true });
    const assessments = this.listAssessments({ eventId, includeSample: true });
    const alerts = this.listAlerts(true).filter((a) => a.eventId === eventId);
    const audit = this.listAuditRecords({ eventId, limit: 50 });

    const forecastRows = this.db
      .prepare(`
        SELECT f.*, s.name as source_name, l.name as location_name
        FROM forecasts f
        JOIN sources s ON s.id = f.source_id
        JOIN geographic_locations l ON l.id = f.location_id
        WHERE f.event_id = ?
        ORDER BY f.issued_at DESC
      `)
      .all(eventId) as RawRow[];

    const forecasts: ForecastRecord[] = forecastRows.map((f) => ({
      id: String(f.id),
      eventId: String(f.event_id),
      sourceId: String(f.source_id),
      sourceName: String(f.source_name),
      locationId: String(f.location_id),
      locationName: String(f.location_name),
      modelName: String(f.model_name),
      hazardMetric: String(f.hazard_metric),
      summary: String(f.summary),
      validFrom: String(f.valid_from),
      validTo: String(f.valid_to),
      issuedAt: String(f.issued_at),
      confidenceBand: String(f.confidence_band ?? ''),
      isSample: Boolean(f.is_sample),
      createdAt: String(f.created_at),
    }));

    const taskRows = this.db
      .prepare('SELECT * FROM tasks WHERE event_id = ? ORDER BY created_at DESC')
      .all(eventId) as RawRow[];

    const tasks: TaskRecord[] = taskRows.map((t) => ({
      id: String(t.id),
      eventId: String(t.event_id),
      assessmentId: t.assessment_id ? String(t.assessment_id) : null,
      title: String(t.title),
      description: String(t.description ?? ''),
      assigneeName: String(t.assignee_name),
      priority: t.priority as TaskRecord['priority'],
      status: t.status as TaskRecord['status'],
      dueAt: t.due_at ? String(t.due_at) : null,
      isSample: Boolean(t.is_sample),
      createdAt: String(t.created_at),
      updatedAt: String(t.updated_at),
    }));

    const decisionRows = this.db
      .prepare('SELECT * FROM human_decisions WHERE event_id = ? ORDER BY decided_at DESC')
      .all(eventId) as RawRow[];

    const decisions: HumanDecisionRecord[] = decisionRows.map((d) => ({
      id: String(d.id),
      eventId: String(d.event_id),
      title: String(d.title),
      decisionSummary: String(d.decision_summary),
      rationale: String(d.rationale),
      decisionMaker: String(d.decision_maker),
      linkedEvidenceIds: parseJsonArray(d.linked_evidence_ids_json),
      linkedForecastIds: parseJsonArray(d.linked_forecast_ids_json),
      status: d.status as HumanDecisionRecord['status'],
      decidedAt: String(d.decided_at),
      isSample: Boolean(d.is_sample),
    }));

    const evalRows = this.db
      .prepare('SELECT * FROM model_evaluations WHERE event_id = ? ORDER BY evaluated_at DESC')
      .all(eventId) as RawRow[];

    const modelEvaluations: ModelEvaluationRecord[] = evalRows.map((m) => ({
      id: String(m.id),
      forecastId: m.forecast_id ? String(m.forecast_id) : null,
      eventId: m.event_id ? String(m.event_id) : null,
      modelName: String(m.model_name),
      evaluationMetric: String(m.evaluation_metric),
      notes: String(m.notes),
      evaluatedAt: String(m.evaluated_at),
      isSample: Boolean(m.is_sample),
    }));

    return {
      event,
      reports,
      evidence,
      forecasts,
      infrastructure,
      assessments,
      tasks,
      alerts,
      decisions,
      modelEvaluations,
      audit,
      timeline: this.buildTimeline([event], reports, evidence, alerts, assessments),
    };
  }

  // ── Global Search ─────────────────────────────────────────────────────────

  search(query: string, includeSample = true): SearchResultsPayload {
    const clean = query.trim().toLowerCase();
    if (!clean) {
      return {
        query: '',
        events: [],
        reports: [],
        evidence: [],
        sources: [],
        assessments: [],
        infrastructure: [],
      };
    }

    const match = (fields: Array<string | undefined | null>) =>
      fields.some((f) => (f ?? '').toLowerCase().includes(clean));

    const events = this.listEvents({ includeSample })
      .filter((e) => match([e.id, e.code, e.name, e.description, e.disasterType, e.location.name, e.location.country, e.location.region]))
      .slice(0, 8);

    const reports = this.listReports({ includeSample })
      .filter((r) => match([r.id, r.title, r.rawContent, r.source.name, r.externalRef, r.location.name, r.eventCode]))
      .slice(0, 8);

    const evidence = this.listEvidence({ includeSample })
      .filter((ev) => match([ev.id, ev.title, ev.content, ev.statusRationale, ev.verificationStatus, ev.source.name, ev.location.name, ev.reportId]))
      .slice(0, 8);

    const sources = this.listSources(includeSample)
      .filter((s) => match([s.id, s.name, s.organization, s.sourceType]))
      .slice(0, 6);

    const assessments = this.listAssessments({ includeSample })
      .filter((a) => match([a.id, a.title, a.summary, a.ownerName]))
      .slice(0, 6);

    const infrastructure = this.listInfrastructure({ includeSample })
      .filter((i) => match([i.id, i.name, i.assetType, i.location.name, i.dependencyNotes]))
      .slice(0, 6);

    return { query, events, reports, evidence, sources, assessments, infrastructure };
  }

  // ── Architecture & Schema Diagnostics ─────────────────────────────────────

  getArchitectureSummary() {
    const allowedTables = new Set<string>(DATA_MODEL_CATALOG.map((m) => m.table));
    const tableCounts: Record<string, number> = {};

    for (const model of DATA_MODEL_CATALOG) {
      if (!allowedTables.has(model.table)) continue;
      const row = this.db.prepare(`SELECT COUNT(*) as c FROM ${model.table}`).get() as { c: number };
      tableCounts[model.table] = Number(row.c ?? 0);
    }

    return {
      systems: PLATFORM_SYSTEMS,
      capabilities: PLATFORM_CAPABILITIES,
      dataModels: DATA_MODEL_CATALOG.map((m) => ({
        ...m,
        recordCount: tableCounts[m.table] ?? 0,
      })),
      ingestionAdapters: INGESTION_ADAPTERS,
      aiGateway: intelligenceGateway.describeStatus(),
      storageEngine: serverConfig.storageEngine,
      stage: serverConfig.stage,
    };
  }

  resetSampleData(): { ok: true } {
    resetSampleDataset(this.db);
    this.writeAudit({
      entityType: 'system',
      entityId: 'DEMO-SEED',
      eventId: null,
      action: 'sample_data_restored',
      summary: 'Restored sample demonstration records to initial baseline (user-created records preserved).',
    });
    return { ok: true };
  }
}
