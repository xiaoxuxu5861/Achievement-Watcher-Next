import dotenv from 'dotenv';

dotenv.config();

function parseOrigins(raw: string | undefined): string[] {
  if (!raw) {
    return [
      'https://awn.99131499.xyz',
      'https://awn-admin.99131499.xyz',
      'http://localhost:5173',
      'http://localhost:5174',
    ];
  }
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export const env = {
  port: Number(process.env.PORT || 8080),
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigins: parseOrigins(process.env.CORS_ORIGINS),

  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    database: process.env.DB_NAME || process.env.MYSQL_DATABASE || 'achievement_system',
    user: process.env.DB_USER || process.env.MYSQL_USER || 'aw_app',
    password: process.env.DB_PASSWORD || process.env.MYSQL_PASSWORD || '',
  },

  redis: {
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: Number(process.env.REDIS_PORT || 6379),
    password: process.env.REDIS_PASSWORD || undefined,
  },

  jwt: {
    secret: process.env.JWT_SECRET || 'aw-next-dev-jwt-secret-change-in-prod',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },

  storageEncryptionKey:
    process.env.STORAGE_ENCRYPTION_KEY || 'aw-next-dev-storage-aes256-key-32b',

  turnstileSecretKey: process.env.CF_TURNSTILE_SECRET_KEY || '',

  platformS4: {
    endpoint: process.env.S4_ENDPOINT || 'https://s3.bitiful.net',
    region: process.env.S4_REGION || 'cn-east-1',
    bucket: process.env.S4_BUCKET || '',
    accessKeyId: process.env.S4_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.S4_SECRET_ACCESS_KEY || '',
  },

  resend: {
    apiKey: process.env.RESEND_API_KEY || '',
    mailFrom: process.env.MAIL_FROM || 'AW Next Cloud <noreply@mail.99131499.xyz>',
    dailyLimit: Number(process.env.MAIL_DAILY_LIMIT || 90),
  },
};
