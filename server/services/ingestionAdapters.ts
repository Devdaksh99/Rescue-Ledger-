import crypto from 'node:crypto';
import type { IngestionChannel } from '../../shared/types.ts';

export interface IngestionAdapterMetadata {
  channel: IngestionChannel;
  label: string;
  status: 'active' | 'planned';
  stageTarget: string;
  description: string;
  acceptedFormats: string[];
}

export interface NormalizedReportPayload {
  rawContent: string;
  contentHash: string;
  characterCount: number;
  wordCount: number;
  ingestionChannel: IngestionChannel;
}

/**
 * Modular ingestion adapter registry.
 * Stage 1 activates manual_entry while preserving a consistent normalization
 * and integrity-hashing contract for future Stage 2+ external connectors.
 */
export const INGESTION_ADAPTERS: IngestionAdapterMetadata[] = [
  {
    channel: 'manual_entry',
    label: 'Manual Operator Entry',
    status: 'active',
    stageTarget: 'Stage 1',
    description: 'Direct structured submission of field logs, situation bulletins, radio check-ins, and media observations with immutable SHA-256 content hashing.',
    acceptedFormats: ['Plain text', 'Structured form fields'],
  },
  {
    channel: 'api_feed',
    label: 'Institutional API Feeds (CAP / GDACS / USGS)',
    status: 'planned',
    stageTarget: 'Stage 2',
    description: 'Scheduled polling & webhook connectors for Common Alerting Protocol (CAP) XML/JSON feeds and meteorological advisories.',
    acceptedFormats: ['CAP 1.2 XML', 'GeoJSON', 'REST JSON'],
  },
  {
    channel: 'document_upload',
    label: 'Document & SitRep Parser',
    status: 'planned',
    stageTarget: 'Stage 2',
    description: 'Preserve raw PDF/DOCX/TXT situation reports while extracting source-linked text excerpts into review queues.',
    acceptedFormats: ['PDF', 'DOCX', 'CSV', 'TXT'],
  },
  {
    channel: 'email_gateway',
    label: 'Bulletin Mail Gateway',
    status: 'planned',
    stageTarget: 'Stage 3',
    description: 'Ingest verified partner bulletins with sender authentication headers preserved for provenance.',
    acceptedFormats: ['RFC 5322 Email', 'MIME attachments'],
  },
  {
    channel: 'sensor_stream',
    label: 'Sensor & Gauge Telemetry',
    status: 'planned',
    stageTarget: 'Stage 3',
    description: 'Automated ingestion of tide gauges, river-level stations, seismic arrival feeds, and weather buoys.',
    acceptedFormats: ['Time-series JSON', 'OGC SensorThings'],
  },
];

export function normalizeIncomingReport(
  rawContent: string,
  channel: IngestionChannel
): NormalizedReportPayload {
  // Never mutate or rewrite the original author text except trimming trailing line-ending normalization.
  const preserved = rawContent.replace(/\r\n/g, '\n');
  const contentHash = crypto.createHash('sha256').update(preserved, 'utf8').digest('hex');
  const trimmed = preserved.trim();
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;

  return {
    rawContent: preserved,
    contentHash,
    characterCount: preserved.length,
    wordCount,
    ingestionChannel: channel,
  };
}
