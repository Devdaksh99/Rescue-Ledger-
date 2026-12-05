import { z } from 'zod';
import {
  ASSESSMENT_TYPES,
  DISASTER_TYPES,
  EVENT_STATUSES,
  EVIDENCE_TYPES,
  INGESTION_CHANNELS,
  PRIORITY_LEVELS,
  RELIABILITY_TIERS,
  REPORT_STATUSES,
  SEVERITY_LEVELS,
  SOURCE_TYPES,
  VERIFICATION_STATUSES,
} from './types.ts';

const safeIsoDate = z
  .string()
  .trim()
  .min(8, 'Valid date/time is required')
  .max(64)
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'Must be a valid date/time',
  });

const optionalSafeUrlOrContact = z
  .string()
  .trim()
  .max(300)
  .optional()
  .default('')
  .refine(
    (val) => {
      if (!val) return true;
      const lower = val.toLowerCase();
      if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) {
        return false;
      }
      return true;
    },
    { message: 'Unsafe URL protocol is not permitted' }
  );

export const locationInputSchema = z.object({
  name: z.string().trim().min(2, 'Location name is required').max(140),
  region: z.string().trim().max(120).optional().default(''),
  country: z.string().trim().min(2, 'Country or territory is required').max(100),
  latitude: z.coerce.number().min(-90, 'Latitude must be between -90 and 90').max(90),
  longitude: z.coerce.number().min(-180, 'Longitude must be between -180 and 180').max(180),
  radiusKm: z.coerce.number().min(0.5).max(3000).nullable().optional().default(null),
  precisionLevel: z.enum(['exact', 'district', 'regional', 'approximate']).optional().default('district'),
});

export const createEventSchema = z.object({
  name: z.string().trim().min(3, 'Event name must be at least 3 characters').max(160),
  disasterType: z.enum(DISASTER_TYPES),
  severity: z.enum(SEVERITY_LEVELS).default('moderate'),
  status: z.enum(EVENT_STATUSES).default('monitoring'),
  description: z.string().trim().min(10, 'Provide a brief operational description (min 10 characters)').max(4000),
  startedAt: safeIsoDate,
  location: locationInputSchema,
  isSample: z.boolean().optional().default(false),
});

export const updateEventSchema = z
  .object({
    name: z.string().trim().min(3).max(160).optional(),
    disasterType: z.enum(DISASTER_TYPES).optional(),
    severity: z.enum(SEVERITY_LEVELS).optional(),
    status: z.enum(EVENT_STATUSES).optional(),
    description: z.string().trim().min(10).max(4000).optional(),
    startedAt: safeIsoDate.optional(),
    location: locationInputSchema.optional(),
    statusNote: z.string().trim().max(500).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be supplied to update the event',
  });

export const createSourceSchema = z.object({
  name: z.string().trim().min(2, 'Source name is required').max(160),
  sourceType: z.enum(SOURCE_TYPES),
  organization: z.string().trim().max(160).optional().default(''),
  contactOrUrl: optionalSafeUrlOrContact,
  reliabilityTier: z.enum(RELIABILITY_TIERS).optional().default('unknown'),
  notes: z.string().trim().max(1000).optional().default(''),
});

export const createReportSchema = z.object({
  eventId: z.string().trim().min(3, 'Select a disaster event').max(64),
  title: z.string().trim().min(3, 'Report title is required').max(200),
  rawContent: z.string().trim().min(10, 'Original report content must be at least 10 characters').max(20000),
  sourceId: z.string().trim().max(64).optional(),
  newSource: createSourceSchema.optional(),
  location: locationInputSchema,
  observationAt: safeIsoDate,
  publishedAt: safeIsoDate.nullable().optional().default(null),
  ingestionChannel: z.enum(INGESTION_CHANNELS).optional().default('manual_entry'),
  externalRef: z.string().trim().max(240).optional().default(''),
  language: z.string().trim().min(2).max(16).optional().default('en'),
  createEvidenceRecord: z.boolean().optional().default(false),
  evidenceType: z.enum(EVIDENCE_TYPES).optional().default('observation'),
  isSample: z.boolean().optional().default(false),
}).refine((val) => Boolean(val.sourceId) || Boolean(val.newSource), {
  message: 'Select an existing source or enter new source details',
  path: ['sourceId'],
});

export const updateReportSchema = z.object({
  status: z.enum(REPORT_STATUSES),
  note: z.string().trim().max(400).optional(),
});

export const createEvidenceSchema = z.object({
  eventId: z.string().trim().min(3, 'Event reference is required').max(64),
  reportId: z.string().trim().min(3, 'Original report reference is required').max(64),
  title: z.string().trim().min(3, 'Evidence title is required').max(200),
  content: z.string().trim().min(10, 'Evidence content is required').max(8000),
  excerptFromReport: z.string().trim().max(4000).optional().default(''),
  evidenceType: z.enum(EVIDENCE_TYPES).default('observation'),
  verificationStatus: z.enum(VERIFICATION_STATUSES).default('unreviewed'),
  statusRationale: z.string().trim().max(1200).optional().default('Initial ledger registration; awaiting review.'),
  observedAt: safeIsoDate.optional(),
  location: locationInputSchema.optional(),
  initialClaim: z
    .object({
      claimText: z.string().trim().min(5).max(600),
      claimCategory: z.string().trim().max(80).default('general'),
      quantitativeValue: z.string().trim().max(80).optional().default(''),
      unit: z.string().trim().max(40).optional().default(''),
    })
    .optional(),
});

export const updateEvidenceSchema = z
  .object({
    title: z.string().trim().min(3).max(200).optional(),
    content: z.string().trim().min(10).max(8000).optional(),
    evidenceType: z.enum(EVIDENCE_TYPES).optional(),
    verificationStatus: z.enum(VERIFICATION_STATUSES).optional(),
    statusRationale: z.string().trim().min(3, 'Provide a short verification rationale').max(1200),
    corroboratingSourceIds: z.array(z.string().trim().max(64)).max(20).optional().default([]),
  });

export const createClaimSchema = z.object({
  claimText: z.string().trim().min(5, 'Claim text must be at least 5 characters').max(600),
  claimCategory: z.string().trim().min(2).max(80).default('operational'),
  quantitativeValue: z.string().trim().max(80).optional().default(''),
  unit: z.string().trim().max(40).optional().default(''),
  confidenceNote: z.string().trim().max(300).optional().default(''),
});

export const createAssessmentSchema = z.object({
  eventId: z.string().trim().min(3, 'Select a disaster event').max(64),
  assessmentType: z.enum(ASSESSMENT_TYPES).default('information_gap'),
  title: z.string().trim().min(4, 'Title is required').max(180),
  summary: z.string().trim().min(10, 'Provide context on the gap or assessment').max(2000),
  priority: z.enum(PRIORITY_LEVELS).default('high'),
  ownerName: z.string().trim().max(100).optional().default('Unassigned'),
  linkedEvidenceIds: z.array(z.string().trim().max(64)).max(20).optional().default([]),
});

export const updateAssessmentSchema = z.object({
  status: z.enum(['open', 'in_review', 'resolved']),
  priority: z.enum(PRIORITY_LEVELS).optional(),
  summary: z.string().trim().min(10).max(2000).optional(),
});

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2, 'Name is required').max(100),
  roleTitle: z.string().trim().min(2, 'Role is required').max(120),
  organization: z.string().trim().min(2, 'Organization is required').max(160),
  timezone: z.string().trim().min(2).max(64),
  showSampleData: z.boolean(),
  mapBasemap: z.enum(['dark_tiles', 'vector_only']),
});
