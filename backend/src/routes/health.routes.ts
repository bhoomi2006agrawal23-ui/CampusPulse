import { Router, Request, Response } from 'express';
import { isDbConnected } from '../config/db.js';
import { sendSuccess } from '../utils/response.js';

const router = Router();

router.get('/', (_req: Request, res: Response) => {
  const connected = isDbConnected();
  const isProduction = process.env.NODE_ENV === 'production';

  if (isProduction && !connected) {
    res.status(503).json({
      success: false,
      data: {
        status: 'error',
        service: 'CampusPulse API Gateway',
        timestamp: new Date().toISOString(),
        database: 'disconnected',
      },
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: 'Database connection is unavailable',
      },
    });
    return;
  }

  sendSuccess(res, {
    status: 'ok',
    service: 'CampusPulse API Gateway',
    timestamp: new Date().toISOString(),
    database: connected ? 'connected' : 'memory-fallback',
  });
});

export default router;
