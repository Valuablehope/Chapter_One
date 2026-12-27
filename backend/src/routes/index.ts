import { APP_VERSION } from '../utils/appVersion';
import { Router, Request, Response } from 'express';

const router = Router();

// API routes will be added here in later phases
router.get('/', (req: Request, res: Response) => {
  res.json({
    message: 'Chapter One POS API v4.0',
    version: APP_VERSION,
    endpoints: {
      health: '/health',
      api: '/api',
    },
  });
});

export default router;

