import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

function sha256(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

/**
 * Seeds clearly flagged SAMPLE / DEMONSTRATION records (`is_sample = 1`) on first launch.
 * Every record uses illustrative data marked explicitly as sample data so unverified or
 * demonstration intelligence is never presented as real confirmed operational fact.
 */
export function ensureSeedData(db: DatabaseSync): void {
  const profileCount = db.prepare('SELECT COUNT(*) as c FROM operator_profiles').get() as { c: number };
  if (profileCount.c === 0) {
    db.prepare(`
      INSERT INTO operator_profiles (id, display_name, role_title, organization, timezone, show_sample_data, map_basemap, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'OP-DEFAULT',
      'Duty Intelligence Officer',
      'Operations & Verification Lead',
      'Joint Emergency Operations Center (Demo)',
      'UTC',
      1,
      'dark_tiles',
      '2026-12-05T08:00:00.000Z'
    );
  }

  const eventCount = db.prepare('SELECT COUNT(*) as c FROM disaster_events').get() as { c: number };
  if (eventCount.c > 0) {
    return;
  }

  seedSampleDataset(db);
}

export function resetSampleDataset(db: DatabaseSync): void {
  db.exec('PRAGMA foreign_keys = OFF;');
  try {
    db.prepare('DELETE FROM model_evaluations WHERE is_sample = 1').run();
    db.prepare('DELETE FROM human_decisions WHERE is_sample = 1').run();
    db.prepare('DELETE FROM alerts WHERE is_sample = 1').run();
    db.prepare('DELETE FROM tasks WHERE is_sample = 1').run();
    db.prepare('DELETE FROM assessments WHERE is_sample = 1').run();
    db.prepare('DELETE FROM infrastructure_assets WHERE is_sample = 1').run();
    db.prepare('DELETE FROM forecasts WHERE is_sample = 1').run();
    db.prepare('DELETE FROM verification_records WHERE evidence_id IN (SELECT id FROM evidence_records WHERE is_sample = 1)').run();
    db.prepare('DELETE FROM extracted_claims WHERE evidence_id IN (SELECT id FROM evidence_records WHERE is_sample = 1)').run();
    db.prepare('DELETE FROM evidence_records WHERE is_sample = 1').run();
    db.prepare('DELETE FROM reports WHERE is_sample = 1').run();
    db.prepare('DELETE FROM disaster_events WHERE is_sample = 1').run();
    db.prepare('DELETE FROM sources WHERE is_sample = 1').run();
    db.prepare("DELETE FROM geographic_locations WHERE id LIKE 'LOC-DEMO-%'").run();
    db.prepare("DELETE FROM audit_records WHERE id LIKE 'AUD-DEMO-%'").run();
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }

  seedSampleDataset(db);
}

function seedSampleDataset(db: DatabaseSync): void {
  const insertLoc = db.prepare(`
    INSERT OR REPLACE INTO geographic_locations
    (id, name, region, country, latitude, longitude, radius_km, precision_level, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const locations = [
    ['LOC-DEMO-01', 'Paradip Coastal Sector', 'Odisha', 'India', 20.3166, 86.6114, 145, 'regional', '2026-12-03T06:00:00.000Z'],
    ['LOC-DEMO-02', 'Kendrapara Tidal Basin', 'Odisha', 'India', 20.5016, 86.4184, 35, 'district', '2026-12-04T02:15:00.000Z'],
    ['LOC-DEMO-03', 'Jagatsinghpur Port Approach', 'Odisha', 'India', 20.2647, 86.6708, 12, 'exact', '2026-12-04T18:30:00.000Z'],
    ['LOC-DEMO-04', 'Davao Oriental Trench Margin', 'Mindanao', 'Philippines', 7.1255, 126.4492, 95, 'regional', '2026-12-04T11:20:00.000Z'],
    ['LOC-DEMO-05', 'Mati Provincial Highway Km 14', 'Davao Oriental', 'Philippines', 6.9551, 126.2166, 6, 'exact', '2026-12-04T15:10:00.000Z'],
    ['LOC-DEMO-06', 'Santa Clara Foothills Corridor', 'Northern California', 'United States', 37.2431, -121.6512, 48, 'district', '2026-12-02T19:00:00.000Z'],
    ['LOC-DEMO-07', 'Pacheco Ridge Relay Station', 'Northern California', 'United States', 37.0688, -121.2194, 4, 'exact', '2026-12-05T03:40:00.000Z'],
    ['LOC-DEMO-08', 'Bhubaneswar Grid Substation North', 'Odisha', 'India', 20.3412, 85.8189, 2, 'exact', '2026-12-04T09:00:00.000Z'],
    ['LOC-DEMO-09', 'Mati District General Hospital', 'Davao Oriental', 'Philippines', 6.9497, 126.2285, 1, 'exact', '2026-12-04T12:00:00.000Z'],
    ['LOC-DEMO-10', 'Morgan Hill Water Treatment Facility', 'Northern California', 'United States', 37.1305, -121.6544, 2, 'exact', '2026-12-03T10:00:00.000Z'],
  ] as const;

  for (const loc of locations) {
    insertLoc.run(...loc);
  }

  const insertEvent = db.prepare(`
    INSERT OR REPLACE INTO disaster_events
    (id, code, name, disaster_type, severity, status, description, location_id, started_at, updated_at, created_at, is_sample, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  insertEvent.run(
    'EVT-DEMO-01',
    'CYC-2026-014',
    'Cyclone Vayu-Delta (Sample Scenario)',
    'cyclone',
    'critical',
    'active',
    'Illustrative training scenario modeling a severe cyclonic system approaching the Odisha coastline with compound storm-surge risk, coastal power grid exposure, and diverging inland rainfall guidance.',
    'LOC-DEMO-01',
    '2026-12-03T06:00:00.000Z',
    '2026-12-05T14:20:00.000Z',
    '2026-12-03T06:12:00.000Z',
    'Sample Scenario Seed'
  );

  insertEvent.run(
    'EVT-DEMO-02',
    'EQK-2026-031',
    'Mindanao Offshore Seismic Sequence (Sample Scenario)',
    'earthquake',
    'high',
    'watch',
    'Illustrative training scenario tracking a shallow offshore earthquake and subsequent aftershocks near Davao Oriental, with unconfirmed reports of slope instability along coastal access routes.',
    'LOC-DEMO-04',
    '2026-12-04T11:20:00.000Z',
    '2026-12-05T11:45:00.000Z',
    '2026-12-04T11:28:00.000Z',
    'Sample Scenario Seed'
  );

  insertEvent.run(
    'EVT-DEMO-03',
    'WDF-2026-009',
    'Diablo Range Ridge Fire (Sample Scenario)',
    'wildfire',
    'moderate',
    'contained',
    'Illustrative wind-driven brushfire scenario along dry foothill terrain. Primary perimeter containment holds while utility telemetry and air-quality stations remain under monitoring.',
    'LOC-DEMO-06',
    '2026-12-02T19:00:00.000Z',
    '2026-12-05T07:10:00.000Z',
    '2026-12-02T19:15:00.000Z',
    'Sample Scenario Seed'
  );

  const insertSource = db.prepare(`
    INSERT OR REPLACE INTO sources
    (id, name, source_type, organization, contact_or_url, reliability_tier, notes, is_sample, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  const sources = [
    ['SRC-DEMO-01', 'Regional Cyclone Warning Bulletin (Sample)', 'meteorological', 'Bay of Bengal Met Desk (Demo)', 'https://example.org/met-bulletin-sample', 'tier_1_primary', 'Illustrative meteorological advisory source used for Stage 1 demonstration.', '2026-12-03T05:00:00.000Z'],
    ['SRC-DEMO-02', 'Coastal Field Recon Unit Bravo (Sample)', 'field_team', 'State Emergency Response Force (Demo)', 'radio-ch-04 / unit-bravo@example.org', 'tier_2_corroborated', 'Trained field reconnaissance unit reporting via structured radio check-ins.', '2026-12-03T08:00:00.000Z'],
    ['SRC-DEMO-03', 'Local Harbour Social Channel (Sample)', 'community', 'Unverified Public Feed (Demo)', '', 'tier_3_unverified', 'Community-posted observation requiring independent cross-source corroboration.', '2026-12-04T16:00:00.000Z'],
    ['SRC-DEMO-04', 'Pacific Seismic Monitoring Network (Sample)', 'sensor_feed', 'Regional Geophysical Observatory (Demo)', 'https://example.org/seismic-feed-sample', 'tier_1_primary', 'Automated seismic wave arrival and moment-tensor estimation feed (sample).', '2026-12-04T11:21:00.000Z'],
    ['SRC-DEMO-05', 'Provincial Health Liaison Desk (Sample)', 'official_agency', 'Davao Oriental Health Office (Demo)', 'liaison-health@example.org', 'tier_1_primary', 'Direct institutional contact for hospital operational status.', '2026-12-04T12:15:00.000Z'],
    ['SRC-DEMO-06', 'Thermal Ridge Telemetry Array (Sample)', 'satellite', 'Earth Observation Consortium (Demo)', 'https://example.org/eo-thermal-sample', 'tier_2_corroborated', 'Sample orbital thermal anomaly pass and perimeter update.', '2026-12-02T20:00:00.000Z'],
  ] as const;

  for (const s of sources) {
    insertSource.run(...s);
  }

  const insertReport = db.prepare(`
    INSERT OR REPLACE INTO reports
    (id, event_id, source_id, location_id, title, raw_content, content_hash, ingestion_channel, observation_at, published_at, ingested_at, external_ref, language, metadata_json, status, is_sample, submitted_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'en', '{}', ?, 1, ?)
  `);

  const r1Text = 'SAMPLE BULLETIN 14: Severe cyclonic system centered approx. 110 km ESE of Paradip. Automated coastal tide gauge at Jagatsinghpur recorded +1.4m anomaly above predicted astronomical tide at 18:00 UTC. Outer rainbands delivering 45-60 mm/hr rainfall. All values in this record are illustrative demonstration data.';
  const r2Text = 'SAMPLE FIELD LOG (UNIT BRAVO): Embankment section near Kendrapara Ward 7 shows visible seepage along approx. 40m crest following sustained surge pressure. Local road remains passable to high-clearance vehicles as of 06:30 UTC. Requesting civil engineering inspection before next high tide.';
  const r3Text = 'SAMPLE COMMUNITY POST (UNVERIFIED): Multiple posts circulating claiming Paradip port crane jetty has collapsed completely and entire outer harbour is sealed off. No official port confirmation or dated imagery attached to original post.';
  const r4Text = 'SAMPLE SEISMIC SOLUTION (REV 2): Preliminary magnitude M6.1 revised to M5.9 at depth 24 km offshore Davao Oriental. No ocean-wide tsunami wave detected on nearby coastal tide stations within 45 minutes of origin time.';
  const r5Text = 'SAMPLE FIELD CHECK-IN: Cracks reported across northbound lane of Mati Provincial Highway near Km 14 with minor rockfall debris on shoulder. Southbound lane remains open for emergency ambulance passage.';
  const r6Text = 'SAMPLE EARLY BULLETIN 06 (SUPERSEDED): Initial morning trajectory placed landfall window 140 km south near Puri with surge projection under 0.8m. Replaced by revised afternoon track solutions.';
  const r7Text = 'SAMPLE EO PASS: Thermal hotspot count along Pacheco Ridge decreased noticeably overnight. Smoke plume dispersing eastward; ridge relay repeater running on generator backup pending utility line inspection.';

  const reportsData = [
    ['RPT-DEMO-01', 'EVT-DEMO-01', 'SRC-DEMO-01', 'LOC-DEMO-03', 'Cyclone Bulletin 14 — Tide Gauge Surge Anomaly', r1Text, 'api_feed', '2026-12-04T18:00:00.000Z', '2026-12-04T18:15:00.000Z', '2026-12-04T18:18:00.000Z', 'DEMO-MET-2026-14', 'linked_to_evidence', 'Sample Scenario Seed'],
    ['RPT-DEMO-02', 'EVT-DEMO-01', 'SRC-DEMO-02', 'LOC-DEMO-02', 'Kendrapara Ward 7 Embankment Seepage Check-In', r2Text, 'manual_entry', '2026-12-05T06:30:00.000Z', '2026-12-05T06:35:00.000Z', '2026-12-05T06:42:00.000Z', 'RADIO-BRAVO-112', 'linked_to_evidence', 'Sample Scenario Seed'],
    ['RPT-DEMO-03', 'EVT-DEMO-01', 'SRC-DEMO-03', 'LOC-DEMO-03', 'Unverified Social Claim Regarding Paradip Jetty', r3Text, 'manual_entry', '2026-12-05T09:10:00.000Z', '2026-12-05T09:12:00.000Z', '2026-12-05T09:20:00.000Z', 'SOCIAL-FEED-884', 'flagged', 'Sample Scenario Seed'],
    ['RPT-DEMO-04', 'EVT-DEMO-02', 'SRC-DEMO-04', 'LOC-DEMO-04', 'Revised Offshore Moment-Tensor Solution (M5.9)', r4Text, 'sensor_stream', '2026-12-04T11:20:00.000Z', '2026-12-04T12:05:00.000Z', '2026-12-04T12:06:00.000Z', 'SEIS-REV2-904', 'linked_to_evidence', 'Sample Scenario Seed'],
    ['RPT-DEMO-05', 'EVT-DEMO-02', 'SRC-DEMO-05', 'LOC-DEMO-05', 'Mati Highway Km 14 Rockfall & Access Note', r5Text, 'manual_entry', '2026-12-04T15:10:00.000Z', '2026-12-04T15:25:00.000Z', '2026-12-04T15:30:00.000Z', 'HLTH-LIAISON-09', 'linked_to_evidence', 'Sample Scenario Seed'],
    ['RPT-DEMO-06', 'EVT-DEMO-01', 'SRC-DEMO-01', 'LOC-DEMO-01', 'Early Track Bulletin 06 (Superseded)', r6Text, 'api_feed', '2026-12-03T12:00:00.000Z', '2026-12-03T12:15:00.000Z', '2026-12-03T12:20:00.000Z', 'DEMO-MET-2026-06', 'linked_to_evidence', 'Sample Scenario Seed'],
    ['RPT-DEMO-07', 'EVT-DEMO-03', 'SRC-DEMO-06', 'LOC-DEMO-07', 'Overnight Orbital Thermal Perimeter Pass', r7Text, 'document_upload', '2026-12-05T03:40:00.000Z', '2026-12-05T04:10:00.000Z', '2026-12-05T04:18:00.000Z', 'EO-PASS-441', 'linked_to_evidence', 'Sample Scenario Seed'],
  ] as const;

  for (const r of reportsData) {
    insertReport.run(r[0], r[1], r[2], r[3], r[4], r[5], sha256(r[5]), r[6], r[7], r[8], r[9], r[10], r[11], r[12]);
  }

  const insertEvidence = db.prepare(`
    INSERT OR REPLACE INTO evidence_records
    (id, event_id, report_id, source_id, location_id, title, content, excerpt_from_report, evidence_type, verification_status, status_rationale, observed_at, created_at, updated_at, created_by, updated_by, is_sample)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  insertEvidence.run(
    'EVD-DEMO-01', 'EVT-DEMO-01', 'RPT-DEMO-01', 'SRC-DEMO-01', 'LOC-DEMO-03',
    'Jagatsinghpur tide gauge +1.4m surge anomaly',
    'Automated gauge recorded +1.4m surge above predicted astronomical tide at 18:00 UTC alongside 45-60 mm/hr outer rainband intensity.',
    'Automated coastal tide gauge at Jagatsinghpur recorded +1.4m anomaly above predicted astronomical tide at 18:00 UTC.',
    'measurement', 'verified',
    'Confirmed directly against Tier 1 meteorological bulletin DEMO-MET-2026-14 (sample verification entry).',
    '2026-12-04T18:00:00.000Z', '2026-12-04T18:25:00.000Z', '2026-12-04T19:02:00.000Z',
    'Sample Scenario Seed', 'Duty Intelligence Officer'
  );

  insertEvidence.run(
    'EVD-DEMO-02', 'EVT-DEMO-01', 'RPT-DEMO-02', 'SRC-DEMO-02', 'LOC-DEMO-02',
    'Embankment seepage reported near Kendrapara Ward 7',
    'Field reconnaissance reports ~40m embankment seepage crest. High-clearance vehicle access currently intact; structural integrity assessment still pending.',
    'Embankment section near Kendrapara Ward 7 shows visible seepage along approx. 40m crest following sustained surge pressure.',
    'infrastructure_status', 'pending_verification',
    'Single field team radio report; awaiting civil engineering inspection and photographic confirmation.',
    '2026-12-05T06:30:00.000Z', '2026-12-05T06:48:00.000Z', '2026-12-05T07:05:00.000Z',
    'Duty Intelligence Officer', 'Duty Intelligence Officer'
  );

  insertEvidence.run(
    'EVD-DEMO-03', 'EVT-DEMO-01', 'RPT-DEMO-03', 'SRC-DEMO-03', 'LOC-DEMO-03',
    'Claim of total crane jetty collapse at Paradip Port',
    'Unverified social channel posts assert full crane jetty collapse and harbour closure. Contradicts active automated tide-station telemetry and lacks port authority confirmation.',
    'Multiple posts circulating claiming Paradip port crane jetty has collapsed completely and entire outer harbour is sealed off.',
    'damage_report', 'disputed',
    'Flagged disputed: uncorroborated Tier 3 feed lacking imagery or timestamps; port authority has not reported structural collapse.',
    '2026-12-05T09:10:00.000Z', '2026-12-05T09:24:00.000Z', '2026-12-05T10:02:00.000Z',
    'Duty Intelligence Officer', 'Duty Intelligence Officer'
  );

  insertEvidence.run(
    'EVD-DEMO-04', 'EVT-DEMO-02', 'RPT-DEMO-04', 'SRC-DEMO-04', 'LOC-DEMO-04',
    'Revised seismic magnitude M5.9 at 24 km depth; no tsunami wave observed',
    'Moment-tensor revision lowers preliminary M6.1 estimate to M5.9. Tide gauges show no ocean-wide tsunami wave within 45 minutes of origin.',
    'Preliminary magnitude M6.1 revised to M5.9 at depth 24 km offshore Davao Oriental.',
    'measurement', 'verified',
    'Corroborated by revised observatory sensor solution and coastal tide readings (sample).',
    '2026-12-04T11:20:00.000Z', '2026-12-04T12:10:00.000Z', '2026-12-04T12:30:00.000Z',
    'Sample Scenario Seed', 'Duty Intelligence Officer'
  );

  insertEvidence.run(
    'EVD-DEMO-05', 'EVT-DEMO-02', 'RPT-DEMO-05', 'SRC-DEMO-05', 'LOC-DEMO-05',
    'Partial lane restriction on Mati Provincial Highway Km 14',
    'Northbound lane cracking and minor rockfall debris noted; southbound lane reported passable for emergency ambulance transit.',
    'Cracks reported across northbound lane of Mati Provincial Highway near Km 14 with minor rockfall debris on shoulder.',
    'infrastructure_status', 'unreviewed',
    'Newly ingested from health liaison note; requires highways agency verification.',
    '2026-12-04T15:10:00.000Z', '2026-12-04T15:35:00.000Z', '2026-12-04T15:35:00.000Z',
    'Duty Intelligence Officer', 'Duty Intelligence Officer'
  );

  insertEvidence.run(
    'EVD-DEMO-06', 'EVT-DEMO-01', 'RPT-DEMO-06', 'SRC-DEMO-01', 'LOC-DEMO-01',
    'Superseded landfall projection near Puri (<0.8m surge)',
    'Early bulletin placed landfall 140 km south with lower surge envelope. Retained strictly for forecast-evolution traceability.',
    'Initial morning trajectory placed landfall window 140 km south near Puri with surge projection under 0.8m.',
    'weather_bulletin', 'outdated',
    'Superseded by Bulletin 14 (EVD-DEMO-01). Retained in ledger for historical replay and audit.',
    '2026-12-03T12:00:00.000Z', '2026-12-03T12:25:00.000Z', '2026-12-04T19:05:00.000Z',
    'Sample Scenario Seed', 'Duty Intelligence Officer'
  );

  insertEvidence.run(
    'EVD-DEMO-07', 'EVT-DEMO-03', 'RPT-DEMO-07', 'SRC-DEMO-06', 'LOC-DEMO-07',
    'Declining thermal anomaly count; relay repeater on backup generator',
    'Overnight orbital pass indicates reduced active hotspots along Pacheco Ridge while telecom relay relies on backup generation.',
    'Thermal hotspot count along Pacheco Ridge decreased noticeably overnight... ridge relay repeater running on generator backup.',
    'observation', 'verified',
    'Consistent with orbital pass file EO-PASS-441 (sample). Utility restoration status remains separate open check.',
    '2026-12-05T03:40:00.000Z', '2026-12-05T04:22:00.000Z', '2026-12-05T06:15:00.000Z',
    'Sample Scenario Seed', 'Duty Intelligence Officer'
  );

  const insertVer = db.prepare(`
    INSERT OR REPLACE INTO verification_records
    (id, evidence_id, previous_status, new_status, verifier_name, verifier_role, rationale, corroborating_source_ids_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertVer.run('VER-DEMO-01', 'EVD-DEMO-01', null, 'unreviewed', 'Sample Scenario Seed', 'System Seed', 'Initial registration from Bulletin 14.', '[]', '2026-12-04T18:25:00.000Z');
  insertVer.run('VER-DEMO-02', 'EVD-DEMO-01', 'unreviewed', 'verified', 'Duty Intelligence Officer', 'Operations & Verification Lead', 'Confirmed directly against Tier 1 meteorological bulletin DEMO-MET-2026-14 (sample).', '["SRC-DEMO-01"]', '2026-12-04T19:02:00.000Z');
  insertVer.run('VER-DEMO-03', 'EVD-DEMO-02', null, 'unreviewed', 'Duty Intelligence Officer', 'Operations & Verification Lead', 'Logged from Unit Bravo radio check-in.', '[]', '2026-12-05T06:48:00.000Z');
  insertVer.run('VER-DEMO-04', 'EVD-DEMO-02', 'unreviewed', 'pending_verification', 'Duty Intelligence Officer', 'Operations & Verification Lead', 'Escalated for civil engineering visual verification before next high tide.', '[]', '2026-12-05T07:05:00.000Z');
  insertVer.run('VER-DEMO-05', 'EVD-DEMO-03', null, 'unreviewed', 'Duty Intelligence Officer', 'Operations & Verification Lead', 'Captured social channel claim for tracking.', '[]', '2026-12-05T09:24:00.000Z');
  insertVer.run('VER-DEMO-06', 'EVD-DEMO-03', 'unreviewed', 'disputed', 'Duty Intelligence Officer', 'Operations & Verification Lead', 'Uncorroborated Tier 3 claim with no dated imagery; contradicts active port gauge telemetry.', '["SRC-DEMO-01"]', '2026-12-05T10:02:00.000Z');
  insertVer.run('VER-DEMO-07', 'EVD-DEMO-04', null, 'verified', 'Duty Intelligence Officer', 'Operations & Verification Lead', 'Verified via revised observatory solution.', '["SRC-DEMO-04"]', '2026-12-04T12:30:00.000Z');
  insertVer.run('VER-DEMO-08', 'EVD-DEMO-06', 'verified', 'outdated', 'Duty Intelligence Officer', 'Operations & Verification Lead', 'Superseded by revised trajectory in Bulletin 14.', '["SRC-DEMO-01"]', '2026-12-04T19:05:00.000Z');

  const insertClaim = db.prepare(`
    INSERT OR REPLACE INTO extracted_claims
    (id, evidence_id, report_id, event_id, claim_text, claim_category, quantitative_value, unit, extraction_method, confidence_note, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'manual', ?, ?, ?)
  `);

  insertClaim.run('CLM-DEMO-01', 'EVD-DEMO-01', 'RPT-DEMO-01', 'EVT-DEMO-01', 'Jagatsinghpur tide anomaly reached +1.4m above astronomical tide', 'hazard_measurement', '1.4', 'meters', 'Automated gauge reading (sample)', 'corroborated', '2026-12-04T18:30:00.000Z');
  insertClaim.run('CLM-DEMO-02', 'EVD-DEMO-02', 'RPT-DEMO-02', 'EVT-DEMO-01', 'Kendrapara Ward 7 embankment displays ~40m seepage zone', 'infrastructure', '40', 'meters', 'Single visual observation', 'unassessed', '2026-12-05T06:50:00.000Z');
  insertClaim.run('CLM-DEMO-03', 'EVD-DEMO-03', 'RPT-DEMO-03', 'EVT-DEMO-01', 'Paradip crane jetty allegedly collapsed', 'damage', '', '', 'Uncorroborated social claim', 'conflicting', '2026-12-05T09:26:00.000Z');
  insertClaim.run('CLM-DEMO-04', 'EVD-DEMO-04', 'RPT-DEMO-04', 'EVT-DEMO-02', 'Revised offshore moment magnitude M5.9 at 24 km depth', 'seismic', '5.9', 'Mw', 'Revised sensor solution (sample)', 'corroborated', '2026-12-04T12:12:00.000Z');

  const insertForecast = db.prepare(`
    INSERT OR REPLACE INTO forecasts
    (id, event_id, source_id, location_id, model_name, hazard_metric, summary, valid_from, valid_to, issued_at, confidence_band, is_sample, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  insertForecast.run('FCT-DEMO-01', 'EVT-DEMO-01', 'SRC-DEMO-01', 'LOC-DEMO-01', 'Ensemble Track A (Sample)', 'Coastal Landfall Window', 'Illustrative track guidance crossing near Paradip–Kendrapara corridor with 1.8–2.4m peak surge window.', '2026-12-05T12:00:00.000Z', '2026-12-06T06:00:00.000Z', '2026-12-05T06:00:00.000Z', 'Moderate spread (±45 km cross-track)', '2026-12-05T06:10:00.000Z');
  insertForecast.run('FCT-DEMO-02', 'EVT-DEMO-01', 'SRC-DEMO-01', 'LOC-DEMO-02', 'Hydro-Inland Model B (Sample)', '24h Cumulative Rainfall', 'Diverging inland rainfall band projecting heavier accumulation across Kendrapara tidal basin (180–240 mm).', '2026-12-05T12:00:00.000Z', '2026-12-06T12:00:00.000Z', '2026-12-05T06:00:00.000Z', 'Wide spread — Stage 2 disagreement module ready', '2026-12-05T06:12:00.000Z');

  const insertInfra = db.prepare(`
    INSERT OR REPLACE INTO infrastructure_assets
    (id, event_id, location_id, name, asset_type, operational_status, dependency_notes, capacity_note, is_sample, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  insertInfra.run('INF-DEMO-01', 'EVT-DEMO-01', 'LOC-DEMO-03', 'Paradip Port Control & Gauge Pier (Sample)', 'port', 'operational', 'Depends on coastal grid feeder B2 and VHF relay link.', 'Automated tide telemetry online', '2026-12-05T08:00:00.000Z');
  insertInfra.run('INF-DEMO-02', 'EVT-DEMO-01', 'LOC-DEMO-08', 'Bhubaneswar North 220kV Substation (Sample)', 'power_substation', 'operational', 'Feeds coastal pumping stations and regional telecom hubs.', 'Reserve transformers staged', '2026-12-05T07:30:00.000Z');
  insertInfra.run('INF-DEMO-03', 'EVT-DEMO-02', 'LOC-DEMO-09', 'Mati District General Hospital (Sample)', 'hospital', 'operational', 'Access dependent on Mati Provincial Highway Km 14 corridor.', 'Structural inspection pending aftershocks', '2026-12-04T16:00:00.000Z');
  insertInfra.run('INF-DEMO-04', 'EVT-DEMO-03', 'LOC-DEMO-07', 'Pacheco Ridge Telecom Relay (Sample)', 'telecom_tower', 'degraded', 'On diesel backup generator; requires utility feeder check.', 'Estimated 48h reserve fuel (sample)', '2026-12-05T04:30:00.000Z');
  insertInfra.run('INF-DEMO-05', 'EVT-DEMO-03', 'LOC-DEMO-10', 'Morgan Hill Water Treatment Plant (Sample)', 'water_treatment', 'operational', 'Monitors upstream watershed ash-runoff sensors.', 'Nominal filtration capacity', '2026-12-05T05:00:00.000Z');

  const insertAssessment = db.prepare(`
    INSERT OR REPLACE INTO assessments
    (id, event_id, assessment_type, title, summary, priority, status, linked_evidence_ids_json, owner_name, is_sample, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);

  insertAssessment.run(
    'ASM-DEMO-01', 'EVT-DEMO-01', 'information_gap',
    'Unconfirmed structural integrity of Kendrapara Ward 7 embankment',
    'No geotechnical or civil engineering sign-off yet on the ~40m seepage zone prior to the next astronomical high tide. Required before escalating evacuation perimeter.',
    'critical', 'open', '["EVD-DEMO-02"]', 'Coastal Engineering Desk',
    '2026-12-05T07:12:00.000Z', '2026-12-05T07:12:00.000Z'
  );

  insertAssessment.run(
    'ASM-DEMO-02', 'EVT-DEMO-01', 'information_gap',
    'Direct confirmation needed from Paradip Port Authority',
    'Social channel claims of jetty collapse remain disputed (EVD-DEMO-03). Direct verification call or signed bulletin required to close public rumour loop.',
    'high', 'in_review', '["EVD-DEMO-03","EVD-DEMO-01"]', 'Duty Intelligence Officer',
    '2026-12-05T10:10:00.000Z', '2026-12-05T10:10:00.000Z'
  );

  insertAssessment.run(
    'ASM-DEMO-03', 'EVT-DEMO-02', 'information_gap',
    'Slope stability assessment along Mati Highway Km 14',
    'Unknown whether ongoing aftershocks could close the remaining southbound ambulance lane feeding Mati District General Hospital.',
    'high', 'open', '["EVD-DEMO-05"]', 'Provincial Transport Liaison',
    '2026-12-04T16:15:00.000Z', '2026-12-04T16:15:00.000Z'
  );

  insertAssessment.run(
    'ASM-DEMO-04', 'EVT-DEMO-03', 'risk_brief',
    'Backup generator refuelling timeline for Pacheco Ridge relay',
    'Confirm utility line restoration window before diesel reserve drops below 24 hours.',
    'medium', 'open', '["EVD-DEMO-07"]', 'Communications Ops',
    '2026-12-05T06:25:00.000Z', '2026-12-05T06:25:00.000Z'
  );

  const insertTask = db.prepare(`
    INSERT OR REPLACE INTO tasks
    (id, event_id, assessment_id, title, description, assignee_name, priority, status, due_at, is_sample, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);

  insertTask.run('TSK-DEMO-01', 'EVT-DEMO-01', 'ASM-DEMO-01', 'Dispatch civil engineer to Kendrapara Ward 7', 'Verify embankment seepage severity and photograph toe drain.', 'Field Team Bravo', 'critical', 'in_progress', '2026-12-05T18:00:00.000Z', '2026-12-05T07:15:00.000Z', '2026-12-05T07:20:00.000Z');
  insertTask.run('TSK-DEMO-02', 'EVT-DEMO-01', 'ASM-DEMO-02', 'Obtain signed status note from Paradip Port Duty Master', 'Resolve disputed social report EVD-DEMO-03.', 'Verification Desk', 'high', 'open', '2026-12-05T16:00:00.000Z', '2026-12-05T10:12:00.000Z', '2026-12-05T10:12:00.000Z');
  insertTask.run('TSK-DEMO-03', 'EVT-DEMO-02', 'ASM-DEMO-03', 'Confirm highway engineering clearance at Km 14', 'Verify alternate ambulance route if rockfall expands.', 'Logistics Cell', 'high', 'open', '2026-12-05T20:00:00.000Z', '2026-12-04T16:20:00.000Z', '2026-12-04T16:20:00.000Z');

  const insertAlert = db.prepare(`
    INSERT OR REPLACE INTO alerts
    (id, event_id, severity, title, message, category, is_read, acknowledged_by, created_at, is_sample)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  insertAlert.run('ALT-DEMO-01', 'EVT-DEMO-01', 'critical', 'Sample: Disputed damage claim requires verification', 'EVD-DEMO-03 (Paradip jetty collapse claim) flagged disputed. Do not cite in public briefings until confirmed.', 'verification', 0, null, '2026-12-05T10:02:00.000Z');
  insertAlert.run('ALT-DEMO-02', 'EVT-DEMO-01', 'warning', 'Sample: Embankment seepage pending engineering review', 'Unit Bravo reported ~40m seepage at Kendrapara Ward 7 (EVD-DEMO-02) ahead of next tidal peak.', 'infrastructure', 0, null, '2026-12-05T07:06:00.000Z');
  insertAlert.run('ALT-DEMO-03', 'EVT-DEMO-02', 'advisory', 'Sample: Unreviewed highway access report logged', 'EVD-DEMO-05 regarding Mati Highway Km 14 awaits verification review.', 'ingestion', 0, null, '2026-12-04T15:36:00.000Z');

  const insertDecision = db.prepare(`
    INSERT OR REPLACE INTO human_decisions
    (id, event_id, title, decision_summary, rationale, decision_maker, linked_evidence_ids_json, linked_forecast_ids_json, status, decided_at, is_sample)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  insertDecision.run(
    'DEC-DEMO-01', 'EVT-DEMO-01',
    'Hold public port-closure statement pending verification',
    'Withhold port-closure advisory while EVD-DEMO-03 remains disputed; continue disseminating verified Bulletin 14 surge advisory.',
    'Policy requires corroboration from Tier 1 authority before reporting critical infrastructure collapse.',
    'Duty Intelligence Officer',
    '["EVD-DEMO-01","EVD-DEMO-03"]',
    '["FCT-DEMO-01"]',
    'approved',
    '2026-12-05T10:18:00.000Z'
  );

  const insertEval = db.prepare(`
    INSERT OR REPLACE INTO model_evaluations
    (id, forecast_id, event_id, model_name, evaluation_metric, notes, evaluated_at, is_sample)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `);

  insertEval.run(
    'MEV-DEMO-01', 'FCT-DEMO-01', 'EVT-DEMO-01',
    'Ensemble Track A (Sample)',
    'Pending post-event replay',
    'Schema placeholder linked to FCT-DEMO-01 for Stage 4 Historical Replay & Model Evaluation (Capability 17).',
    '2026-12-05T06:20:00.000Z'
  );

  const insertAudit = db.prepare(`
    INSERT OR REPLACE INTO audit_records
    (id, entity_type, entity_id, event_id, action, actor_name, actor_role, summary, before_json, after_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertAudit.run('AUD-DEMO-01', 'event', 'EVT-DEMO-01', 'EVT-DEMO-01', 'seed_sample', 'Sample Scenario Seed', 'System Seed', 'Initialized sample event CYC-2026-014 (Cyclone Vayu-Delta) for Stage 1 demonstration.', null, '{"status":"active","isSample":true}', '2026-12-03T06:12:00.000Z');
  insertAudit.run('AUD-DEMO-02', 'evidence', 'EVD-DEMO-01', 'EVT-DEMO-01', 'verification_updated', 'Duty Intelligence Officer', 'Operations & Verification Lead', 'Marked EVD-DEMO-01 (Jagatsinghpur tide gauge +1.4m) as verified against Bulletin 14.', '{"verificationStatus":"unreviewed"}', '{"verificationStatus":"verified"}', '2026-12-04T19:02:00.000Z');
  insertAudit.run('AUD-DEMO-03', 'evidence', 'EVD-DEMO-06', 'EVT-DEMO-01', 'verification_updated', 'Duty Intelligence Officer', 'Operations & Verification Lead', 'Marked EVD-DEMO-06 (Early Track Bulletin 06) as outdated; superseded by Bulletin 14.', '{"verificationStatus":"verified"}', '{"verificationStatus":"outdated"}', '2026-12-04T19:05:00.000Z');
  insertAudit.run('AUD-DEMO-04', 'report', 'RPT-DEMO-02', 'EVT-DEMO-01', 'report_ingested', 'Sample Scenario Seed', 'System Seed', 'Ingested immutable report RPT-DEMO-02 from Coastal Field Recon Unit Bravo (Sample).', null, '{"ingestionChannel":"manual_entry"}', '2026-12-05T06:42:00.000Z');
  insertAudit.run('AUD-DEMO-05', 'evidence', 'EVD-DEMO-02', 'EVT-DEMO-01', 'verification_updated', 'Duty Intelligence Officer', 'Operations & Verification Lead', 'Escalated EVD-DEMO-02 (Kendrapara seepage) to pending_verification.', '{"verificationStatus":"unreviewed"}', '{"verificationStatus":"pending_verification"}', '2026-12-05T07:05:00.000Z');
  insertAudit.run('AUD-DEMO-06', 'evidence', 'EVD-DEMO-03', 'EVT-DEMO-01', 'verification_updated', 'Duty Intelligence Officer', 'Operations & Verification Lead', 'Flagged EVD-DEMO-03 (Paradip jetty claim) as disputed pending port authority confirmation.', '{"verificationStatus":"unreviewed"}', '{"verificationStatus":"disputed"}', '2026-12-05T10:02:00.000Z');
}
