import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

const DATA_ROOT = path.resolve(process.cwd(), 'data');

function resolveDatabasePath(): string {
  const configured = process.env.RESCUELEDGER_DB_FILE?.trim();
  if (!configured) {
    return path.join(DATA_ROOT, 'rescueledger.db');
  }
  const safeBaseName = path.basename(configured);
  const resolved = path.resolve(DATA_ROOT, safeBaseName);
  if (!resolved.startsWith(DATA_ROOT + path.sep)) {
    throw new Error('Invalid database file path configuration');
  }
  return resolved;
}

export const serverConfig = {
  port: Number(process.env.PORT || 3000),
  isProduction: process.env.NODE_ENV === 'production',
  dataRoot: DATA_ROOT,
  databasePath: resolveDatabasePath(),
  // Secret remains strictly server-side; never serialise into API responses.
  get aiProviderConfigured(): boolean {
    return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
  },
  stage: 'Stage 1 — Platform Foundation',
  storageEngine: 'SQLite (WAL, local persistent file)',
};
