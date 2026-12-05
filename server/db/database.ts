import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { serverConfig } from '../config.ts';

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) {
    return dbInstance;
  }

  fs.mkdirSync(serverConfig.dataRoot, { recursive: true });
  const db = new DatabaseSync(serverConfig.databasePath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');

  initializeSchema(db);
  dbInstance = db;
  return db;
}

export function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    -- 1. Geographic Locations
    CREATE TABLE IF NOT EXISTS geographic_locations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      region TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL,
      latitude REAL NOT NULL CHECK (latitude >= -90 AND latitude <= 90),
      longitude REAL NOT NULL CHECK (longitude >= -180 AND longitude <= 180),
      radius_km REAL,
      geojson_boundary TEXT,
      precision_level TEXT NOT NULL DEFAULT 'district',
      created_at TEXT NOT NULL
    );

    -- 2. Disaster Events
    CREATE TABLE IF NOT EXISTS disaster_events (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      disaster_type TEXT NOT NULL,
      severity TEXT NOT NULL,
      status TEXT NOT NULL,
      description TEXT NOT NULL,
      location_id TEXT NOT NULL REFERENCES geographic_locations(id),
      started_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_by TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_events_status ON disaster_events(status);
    CREATE INDEX IF NOT EXISTS idx_events_started_at ON disaster_events(started_at);

    -- 3. Sources
    CREATE TABLE IF NOT EXISTS sources (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      source_type TEXT NOT NULL,
      organization TEXT NOT NULL DEFAULT '',
      contact_or_url TEXT NOT NULL DEFAULT '',
      reliability_tier TEXT NOT NULL DEFAULT 'unknown',
      notes TEXT NOT NULL DEFAULT '',
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    -- 4. Reports (raw_content preserved immutable after creation)
    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES disaster_events(id) ON DELETE CASCADE,
      source_id TEXT NOT NULL REFERENCES sources(id),
      location_id TEXT NOT NULL REFERENCES geographic_locations(id),
      title TEXT NOT NULL,
      raw_content TEXT NOT NULL,
      content_hash TEXT NOT NULL,
      ingestion_channel TEXT NOT NULL DEFAULT 'manual_entry',
      observation_at TEXT NOT NULL,
      published_at TEXT,
      ingested_at TEXT NOT NULL,
      external_ref TEXT NOT NULL DEFAULT '',
      language TEXT NOT NULL DEFAULT 'en',
      metadata_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'ingested',
      is_sample INTEGER NOT NULL DEFAULT 0,
      submitted_by TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_reports_event ON reports(event_id);
    CREATE INDEX IF NOT EXISTS idx_reports_observed ON reports(observation_at);

    -- 5. Evidence Records
    CREATE TABLE IF NOT EXISTS evidence_records (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES disaster_events(id) ON DELETE CASCADE,
      report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
      source_id TEXT NOT NULL REFERENCES sources(id),
      location_id TEXT NOT NULL REFERENCES geographic_locations(id),
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      excerpt_from_report TEXT NOT NULL DEFAULT '',
      evidence_type TEXT NOT NULL DEFAULT 'observation',
      verification_status TEXT NOT NULL DEFAULT 'unreviewed',
      status_rationale TEXT NOT NULL DEFAULT '',
      observed_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      created_by TEXT NOT NULL,
      updated_by TEXT NOT NULL,
      is_sample INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_evidence_event ON evidence_records(event_id);
    CREATE INDEX IF NOT EXISTS idx_evidence_status ON evidence_records(verification_status);
    CREATE INDEX IF NOT EXISTS idx_evidence_report ON evidence_records(report_id);

    -- 6. Extracted Claims
    CREATE TABLE IF NOT EXISTS extracted_claims (
      id TEXT PRIMARY KEY,
      evidence_id TEXT NOT NULL REFERENCES evidence_records(id) ON DELETE CASCADE,
      report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
      event_id TEXT NOT NULL REFERENCES disaster_events(id) ON DELETE CASCADE,
      claim_text TEXT NOT NULL,
      claim_category TEXT NOT NULL DEFAULT 'operational',
      quantitative_value TEXT NOT NULL DEFAULT '',
      unit TEXT NOT NULL DEFAULT '',
      extraction_method TEXT NOT NULL DEFAULT 'manual',
      confidence_note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'unassessed',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_claims_evidence ON extracted_claims(evidence_id);

    -- 7. Verification Records (append-only status transition history)
    CREATE TABLE IF NOT EXISTS verification_records (
      id TEXT PRIMARY KEY,
      evidence_id TEXT NOT NULL REFERENCES evidence_records(id) ON DELETE CASCADE,
      previous_status TEXT,
      new_status TEXT NOT NULL,
      verifier_name TEXT NOT NULL,
      verifier_role TEXT NOT NULL,
      rationale TEXT NOT NULL,
      corroborating_source_ids_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_verification_evidence ON verification_records(evidence_id);

    -- 8. Forecasts
    CREATE TABLE IF NOT EXISTS forecasts (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES disaster_events(id) ON DELETE CASCADE,
      source_id TEXT NOT NULL REFERENCES sources(id),
      location_id TEXT NOT NULL REFERENCES geographic_locations(id),
      model_name TEXT NOT NULL,
      hazard_metric TEXT NOT NULL,
      summary TEXT NOT NULL,
      valid_from TEXT NOT NULL,
      valid_to TEXT NOT NULL,
      issued_at TEXT NOT NULL,
      confidence_band TEXT NOT NULL DEFAULT '',
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_forecasts_event ON forecasts(event_id);

    -- 9. Infrastructure Assets
    CREATE TABLE IF NOT EXISTS infrastructure_assets (
      id TEXT PRIMARY KEY,
      event_id TEXT REFERENCES disaster_events(id) ON DELETE SET NULL,
      location_id TEXT NOT NULL REFERENCES geographic_locations(id),
      name TEXT NOT NULL,
      asset_type TEXT NOT NULL,
      operational_status TEXT NOT NULL DEFAULT 'unknown',
      dependency_notes TEXT NOT NULL DEFAULT '',
      capacity_note TEXT NOT NULL DEFAULT '',
      is_sample INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_infra_event ON infrastructure_assets(event_id);

    -- 10. Assessments (includes Critical Information Gaps / Unknowns)
    CREATE TABLE IF NOT EXISTS assessments (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES disaster_events(id) ON DELETE CASCADE,
      assessment_type TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'medium',
      status TEXT NOT NULL DEFAULT 'open',
      linked_evidence_ids_json TEXT NOT NULL DEFAULT '[]',
      owner_name TEXT NOT NULL DEFAULT 'Unassigned',
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_assessments_event ON assessments(event_id);

    -- 11. Tasks
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES disaster_events(id) ON DELETE CASCADE,
      assessment_id TEXT REFERENCES assessments(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      assignee_name TEXT NOT NULL DEFAULT 'Unassigned',
      priority TEXT NOT NULL DEFAULT 'medium',
      status TEXT NOT NULL DEFAULT 'open',
      due_at TEXT,
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- 12. Alerts / Notifications
    CREATE TABLE IF NOT EXISTS alerts (
      id TEXT PRIMARY KEY,
      event_id TEXT REFERENCES disaster_events(id) ON DELETE SET NULL,
      severity TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'operational',
      is_read INTEGER NOT NULL DEFAULT 0,
      acknowledged_by TEXT,
      created_at TEXT NOT NULL,
      is_sample INTEGER NOT NULL DEFAULT 0
    );

    -- 13. Human Decisions
    CREATE TABLE IF NOT EXISTS human_decisions (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES disaster_events(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      decision_summary TEXT NOT NULL,
      rationale TEXT NOT NULL,
      decision_maker TEXT NOT NULL,
      linked_evidence_ids_json TEXT NOT NULL DEFAULT '[]',
      linked_forecast_ids_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'proposed',
      decided_at TEXT NOT NULL,
      is_sample INTEGER NOT NULL DEFAULT 0
    );

    -- 14. Audit Records (append-only accountability trail)
    CREATE TABLE IF NOT EXISTS audit_records (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      event_id TEXT REFERENCES disaster_events(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      summary TEXT NOT NULL,
      before_json TEXT,
      after_json TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_records(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_event ON audit_records(event_id);
    CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_records(entity_type, entity_id);

    -- 15. Model Evaluations
    CREATE TABLE IF NOT EXISTS model_evaluations (
      id TEXT PRIMARY KEY,
      forecast_id TEXT REFERENCES forecasts(id) ON DELETE SET NULL,
      event_id TEXT REFERENCES disaster_events(id) ON DELETE SET NULL,
      model_name TEXT NOT NULL,
      evaluation_metric TEXT NOT NULL,
      notes TEXT NOT NULL,
      evaluated_at TEXT NOT NULL,
      is_sample INTEGER NOT NULL DEFAULT 0
    );

    -- Workspace Operator Profile (for attribution & display preferences)
    CREATE TABLE IF NOT EXISTS operator_profiles (
      id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      role_title TEXT NOT NULL,
      organization TEXT NOT NULL,
      timezone TEXT NOT NULL DEFAULT 'UTC',
      show_sample_data INTEGER NOT NULL DEFAULT 1,
      map_basemap TEXT NOT NULL DEFAULT 'dark_tiles',
      updated_at TEXT NOT NULL
    );
  `);
}
