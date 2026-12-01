import { Redis } from 'ioredis';
import { env } from './env.js';

export const redis = new Redis({
  host: env.redis.host,
  port: env.redis.port,
  password: env.redis.password,
  maxRetriesPerRequest: 3,
  lazyConnect: false,
});

redis.on('error', (err: Error) => {
  console.error('[Redis] connection error:', err.message);
});
