import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { serverConfig } from './server/config.ts';
import { getDb } from './server/db/database.ts';
import { ensureSeedData } from './server/db/seed.ts';
import { RescueLedgerRepository } from './server/repositories/rescueLedgerRepo.ts';
import { createApiRouter } from './server/routes/api.ts';

async function startServer(): Promise<void> {
  const db = getDb();
  ensureSeedData(db);
  const repo = new RescueLedgerRepository(db);

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline security headers (avoid X-Frame-Options so AI Studio iframe works cleanly)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  // Handle malformed JSON payloads gracefully
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({
        error: {
          code: 'INVALID_JSON',
          message: 'Request body must be valid JSON',
        },
      });
      return;
    }
    next(err);
  });

  app.use('/api', createApiRouter(repo));

  const distDir = path.resolve(process.cwd(), 'dist');
  const shouldServeStatic = serverConfig.isProduction || fs.existsSync(path.join(distDir, 'index.html')) && process.env.npm_lifecycle_event === 'start';

  if (shouldServeStatic) {
    app.use(express.static(distDir, { index: false }));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(serverConfig.port, '0.0.0.0', () => {
    console.log(`RescueLedger 3.0 server listening on http://0.0.0.0:${serverConfig.port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RescueLedger 3.0 server:', err);
  process.exit(1);
});
