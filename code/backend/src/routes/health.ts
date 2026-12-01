import { Router } from 'express';
import { db } from '../config/db.js';
import { redis } from '../config/redis.js';
import { ok } from '../utils/response.js';

export const healthRouter = Router();

healthRouter.get('/health', async (_req, res, next) => {
  try {
    await db.query('SELECT 1');
    const pong = await redis.ping();
    ok(res, {
      status: 'ok',
      mysql: 'connected',
      redis: pong === 'PONG' ? 'connected' : pong,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});
