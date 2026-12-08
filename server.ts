import path from 'path';
import http from 'http';
import { fileURLToPath } from 'url';
import express from 'express';
import mongoose from 'mongoose';
import { createApp } from './backend/src/app.js';
import { connectDatabase, ConnectDatabaseOptions } from './backend/src/config/db.js';
import {
  seedDevelopmentData,
  initializeProductionBaseline,
} from './backend/src/services/seed.service.js';
import { validateEnvironment } from './backend/src/config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface StartServerOptions {
  env?: NodeJS.ProcessEnv;
  connectFn?: ConnectDatabaseOptions['connectFn'];
  skipListen?: boolean;
}

export async function startServer(options: StartServerOptions = {}): Promise<http.Server | null> {
  const targetEnv = options.env ?? process.env;
  validateEnvironment(targetEnv);

  const isProduction = targetEnv.NODE_ENV === 'production';

  // Connect Database before starting HTTP server or initializing data.
  // In production, connectDatabase throws on failure (no MemoryStore fallback).
  await connectDatabase({ env: targetEnv, connectFn: options.connectFn });

  if (isProduction) {
    await initializeProductionBaseline();
  } else {
    await seedDevelopmentData(targetEnv);
  }

  const app = createApp();
  const port = Number(targetEnv.PORT) || 3000;

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  if (options.skipListen) {
    return null;
  }

  return new Promise<http.Server>((resolve) => {
    const server = app.listen(port, '0.0.0.0', () => {
      console.log(`[CampusPulse] Web application running at http://0.0.0.0:${port}`);
      resolve(server);
    });
  });
}

const isDirectExecution =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === __filename;

if (isDirectExecution) {
  startServer().catch((err: unknown) => {
    const raw = err instanceof Error ? err.message : String(err);
    const sanitized = raw.replace(/(mongodb(?:\+srv)?:\/\/)([^@\s]+)@/gi, '$1***:***@');
    console.error('[CampusPulse] Fatal startup error:', sanitized);
    if (mongoose.connection.readyState !== 0) {
      mongoose.disconnect().catch(() => undefined);
    }
    process.exit(1);
  });
}
