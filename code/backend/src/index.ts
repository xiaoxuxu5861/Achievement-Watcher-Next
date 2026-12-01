import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { authRouter } from './routes/auth.js';
import { communityRouter } from './routes/community.js';
import { gamesRouter } from './routes/games.js';
import { healthRouter } from './routes/health.js';
import { mediaRouter } from './routes/media.js';
import { syncRouter } from './routes/sync.js';
import { userRouter } from './routes/user.js';

const app = express();

// 信任 Cloudflare Tunnel 代理，确保 req.ip 正确解析
app.set('trust proxy', 1);

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || env.corsOrigins.includes(origin) || env.corsOrigins.includes('*')) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Sync-Token'],
  }),
);
app.use(express.json({ limit: '4mb' }));

// 路由注册
app.use('/', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/user', userRouter);
app.use('/api/games', gamesRouter);
app.use('/api/media', mediaRouter);
app.use('/api/community', communityRouter);
app.use('/api/sync', syncRouter);

app.use((_req, res) => {
  res.status(404).json({ code: 40400, message: '接口不存在', data: null });
});

app.use(errorHandler);

app.listen(env.port, '0.0.0.0', () => {
  console.log(`[AW Next Backend] listening on :${env.port} (${env.nodeEnv})`);
});
