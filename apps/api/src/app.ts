import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { AUDIT_MODULES, PLAN_ENTITLEMENTS } from '@aua/shared';
import { getDb } from './db/adapter';
import { createRateLimiter } from './security/rate-limit';
import { authRouter } from './routes/auth.routes';
import { projectsRouter } from './routes/projects.routes';
import { auditsRouter } from './routes/audits.routes';
import { reportsOpsRouter, syncCustomPricingFromDb } from './routes/reports-ops.routes';
import { getWorkerRuntimeStats } from './services/queue.service';

export function createApiApp() {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' }
    })
  );
  app.use(
    cors({
      origin: true,
      credentials: true
    })
  );
  app.use(express.json({ limit: '2mb' }));

  const globalApiLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 240,
    keyPrefix: 'api'
  });
  app.use('/api/v1', globalApiLimiter);

  app.get('/api/v1/health', async (_req, res) => {
    const db = await getDb();
    res.json({
      status: 'ok',
      service: 'ai-universal-auditor-api',
      databaseDialect: db.dialect,
      worker: getWorkerRuntimeStats(),
      timestamp: new Date().toISOString()
    });
  });

  app.get('/api/v1/catalog', async (_req, res) => {
    await syncCustomPricingFromDb();
    res.json({
      modules: AUDIT_MODULES,
      plans: PLAN_ENTITLEMENTS
    });
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1', projectsRouter);
  app.use('/api/v1', auditsRouter);
  app.use('/api/v1', reportsOpsRouter);

  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const status = typeof err?.status === 'number' ? err.status : 500;
    if (status >= 500) {
      console.error('[API Error]', err);
    }
    res.status(status).json({
      error: status < 500 ? err?.message || 'Bad request.' : 'Internal server error.'
    });
  });

  return app;
}
