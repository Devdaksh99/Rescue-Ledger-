import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import {
  createAssessmentSchema,
  createClaimSchema,
  createEventSchema,
  createEvidenceSchema,
  createReportSchema,
  createSourceSchema,
  updateAssessmentSchema,
  updateEventSchema,
  updateEvidenceSchema,
  updateProfileSchema,
  updateReportSchema,
} from '../../shared/validation.ts';
import { ApiError, type RescueLedgerRepository } from '../repositories/rescueLedgerRepo.ts';
import { INGESTION_ADAPTERS } from '../services/ingestionAdapters.ts';

function parseIncludeSample(raw: unknown): boolean {
  if (raw === 'false' || raw === '0') return false;
  return true;
}

function getQueryString(raw: unknown): string | undefined {
  return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : undefined;
}

function getParamId(req: Request): string {
  const id = req.params.id;
  if (typeof id !== 'string' || !/^[A-Z0-9-]{3,64}$/i.test(id)) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid record identifier format');
  }
  return id;
}

export function createApiRouter(repo: RescueLedgerRepository): express.Router {
  const router = express.Router();

  // Health & non-secret server diagnostics
  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Command Dashboard overview
  router.get('/overview', (req, res) => {
    const eventId = getQueryString(req.query.eventId);
    const includeSample = parseIncludeSample(req.query.includeSample);
    res.json(repo.getOverview({ eventId, includeSample }));
  });

  // Global search
  router.get('/search', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : '';
    const includeSample = parseIncludeSample(req.query.includeSample);
    res.json(repo.search(q, includeSample));
  });

  // Platform architecture (6 systems, 25 capabilities, 15 entity counts)
  router.get('/architecture', (_req, res) => {
    res.json(repo.getArchitectureSummary());
  });

  // Ingestion adapters metadata
  router.get('/ingestion/adapters', (_req, res) => {
    res.json({ adapters: INGESTION_ADAPTERS });
  });

  // Operator profile & settings
  router.get('/profile', (_req, res) => {
    res.json(repo.getProfile());
  });

  router.patch('/profile', (req, res) => {
    const parsed = updateProfileSchema.parse(req.body);
    res.json(repo.updateProfile(parsed));
  });

  // Restore sample dataset (keeps user-created records intact)
  router.post('/demo/reset', (_req, res) => {
    res.json(repo.resetSampleData());
  });

  // ── Disaster Events ───────────────────────────────────────────────────────

  router.get('/events', (req, res) => {
    const events = repo.listEvents({
      status: getQueryString(req.query.status),
      disasterType: getQueryString(req.query.disasterType),
      includeSample: parseIncludeSample(req.query.includeSample),
    });
    res.json({ events });
  });

  router.post('/events', (req, res) => {
    const parsed = createEventSchema.parse(req.body);
    const created = repo.createEvent(parsed);
    res.status(201).json(created);
  });

  router.get('/events/:id', (req, res) => {
    const event = repo.getEventById(getParamId(req));
    if (!event) {
      throw new ApiError(404, 'EVENT_NOT_FOUND', 'Disaster event not found');
    }
    res.json(event);
  });

  router.patch('/events/:id', (req, res) => {
    const parsed = updateEventSchema.parse(req.body);
    const updated = repo.updateEvent(getParamId(req), parsed);
    res.json(updated);
  });

  router.get('/events/:id/workspace', (req, res) => {
    const workspace = repo.getEventWorkspace(getParamId(req));
    res.json(workspace);
  });

  // ── Sources ───────────────────────────────────────────────────────────────

  router.get('/sources', (req, res) => {
    const includeSample = parseIncludeSample(req.query.includeSample);
    res.json({ sources: repo.listSources(includeSample) });
  });

  router.post('/sources', (req, res) => {
    const parsed = createSourceSchema.parse(req.body);
    const created = repo.createSource(parsed);
    res.status(201).json(created);
  });

  // ── Reports (Immutable raw_content) ───────────────────────────────────────

  router.get('/reports', (req, res) => {
    const reports = repo.listReports({
      eventId: getQueryString(req.query.eventId),
      status: getQueryString(req.query.status),
      channel: getQueryString(req.query.channel),
      includeSample: parseIncludeSample(req.query.includeSample),
    });
    res.json({ reports });
  });

  router.post('/reports', (req, res) => {
    const parsed = createReportSchema.parse(req.body);
    const result = repo.createReport(parsed);
    res.status(201).json(result);
  });

  router.get('/reports/:id', (req, res) => {
    const report = repo.getReportById(getParamId(req));
    if (!report) {
      throw new ApiError(404, 'REPORT_NOT_FOUND', 'Report not found');
    }
    res.json(report);
  });

  router.patch('/reports/:id', (req, res) => {
    const parsed = updateReportSchema.parse(req.body);
    const updated = repo.updateReportStatus(getParamId(req), parsed.status, parsed.note);
    res.json(updated);
  });

  // ── Evidence Ledger ───────────────────────────────────────────────────────

  router.get('/evidence', (req, res) => {
    const evidence = repo.listEvidence({
      eventId: getQueryString(req.query.eventId),
      reportId: getQueryString(req.query.reportId),
      verificationStatus: getQueryString(req.query.verificationStatus),
      evidenceType: getQueryString(req.query.evidenceType),
      includeSample: parseIncludeSample(req.query.includeSample),
    });
    res.json({ evidence });
  });

  router.post('/evidence', (req, res) => {
    const parsed = createEvidenceSchema.parse(req.body);
    const created = repo.createEvidence(parsed);
    res.status(201).json(created);
  });

  router.get('/evidence/:id', (req, res) => {
    const record = repo.getEvidenceById(getParamId(req));
    if (!record) {
      throw new ApiError(404, 'EVIDENCE_NOT_FOUND', 'Evidence record not found');
    }
    res.json(record);
  });

  router.patch('/evidence/:id', (req, res) => {
    const parsed = updateEvidenceSchema.parse(req.body);
    const updated = repo.updateEvidence(getParamId(req), parsed);
    res.json(updated);
  });

  router.post('/evidence/:id/claims', (req, res) => {
    const parsed = createClaimSchema.parse(req.body);
    const created = repo.addClaimToEvidence(getParamId(req), parsed);
    res.status(201).json(created);
  });

  // ── Assessments & Critical Information Gaps ───────────────────────────────

  router.get('/assessments', (req, res) => {
    const assessments = repo.listAssessments({
      eventId: getQueryString(req.query.eventId),
      includeSample: parseIncludeSample(req.query.includeSample),
    });
    res.json({ assessments });
  });

  router.post('/assessments', (req, res) => {
    const parsed = createAssessmentSchema.parse(req.body);
    const created = repo.createAssessment(parsed);
    res.status(201).json(created);
  });

  router.patch('/assessments/:id', (req, res) => {
    const parsed = updateAssessmentSchema.parse(req.body);
    const updated = repo.updateAssessment(getParamId(req), parsed);
    res.json(updated);
  });

  // ── Alerts / Notifications ────────────────────────────────────────────────

  router.get('/alerts', (req, res) => {
    const includeSample = parseIncludeSample(req.query.includeSample);
    res.json({ alerts: repo.listAlerts(includeSample) });
  });

  router.patch('/alerts/:id/read', (req, res) => {
    res.json(repo.markAlertRead(getParamId(req)));
  });

  router.post('/alerts/read-all', (_req, res) => {
    res.json(repo.markAllAlertsRead());
  });

  // ── Audit Log ─────────────────────────────────────────────────────────────

  router.get('/audit', (req, res) => {
    const rawLimit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 100;
    const limit = Number.isFinite(rawLimit) ? rawLimit : 100;
    const records = repo.listAuditRecords({
      entityType: getQueryString(req.query.entityType),
      eventId: getQueryString(req.query.eventId),
      limit,
    });
    res.json({ records });
  });

  // Catch unmatched /api routes as structured JSON 404
  router.use((_req, res) => {
    res.status(404).json({
      error: {
        code: 'ENDPOINT_NOT_FOUND',
        message: 'API route not found',
      },
    });
  });

  // Structured error handler
  router.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ZodError) {
      const issues = err.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      }));
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: issues[0]?.message || 'Validation failed',
          issues,
        },
      });
      return;
    }

    if (err instanceof ApiError) {
      res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: err.message,
        },
      });
      return;
    }

    const message = err instanceof Error ? err.message : 'Unexpected server error';
    console.error('[RescueLedger API Error]', message);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected server error occurred. Please retry.',
      },
    });
  });

  return router;
}
