import { Router } from 'express';
import type { RowDataPacket } from 'mysql2';
import { db } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { buildUserProfile, loadUserByosConfig } from '../services/profileService.js';
import { encryptSecret, generateSyncToken } from '../utils/crypto.js';
import { AppError, ok } from '../utils/response.js';
import { testBucketConnectivity } from '../utils/s3.js';

export const userRouter = Router();

const VALID_PROVIDERS = new Set([
  'bitiful',
  'cloudflare_r2',
  'aliyun_oss',
  'tencent_cos',
  'custom_s3',
]);

/** GET /api/user/profile */
userRouter.get('/profile', requireAuth, async (req, res, next) => {
  try {
    const profile = await buildUserProfile(req.auth!.userId);
    if (!profile) throw new AppError(404, 40401, '用户不存在');
    ok(res, profile);
  } catch (err) {
    next(err);
  }
});

/** POST /api/user/sync-token/reset */
userRouter.post('/sync-token/reset', requireAuth, async (req, res, next) => {
  try {
    const newToken = generateSyncToken();
    await db.query('UPDATE users SET sync_token = ? WHERE id = ?', [newToken, req.auth!.userId]);
    ok(res, {
      syncToken: newToken,
      updatedAt: new Date().toLocaleString('zh-CN', { hour12: false }),
    });
  } catch (err) {
    next(err);
  }
});

/** GET /api/user/storage-config (脱敏返回，永不回显 SecretKey) */
userRouter.get('/storage-config', requireAuth, async (req, res, next) => {
  try {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT provider, endpoint, region, bucket, access_key_id,
              (secret_access_key_enc IS NOT NULL AND secret_access_key_enc != '') AS has_secret_key,
              force_path_style, status, last_tested_at
       FROM user_storage_configs WHERE user_id = ? LIMIT 1`,
      [req.auth!.userId],
    );
    const row = rows[0];
    if (!row) {
      return ok(res, {
        configured: false,
        consentSaveToServer: false,
        provider: 'bitiful',
        endpoint: 'https://s3.bitiful.net',
        region: 'cn-east-1',
        bucket: '',
        accessKeyId: '',
        hasSecretKey: false,
        forcePathStyle: false,
        status: 'UNVERIFIED',
      });
    }

    ok(res, {
      configured: true,
      consentSaveToServer: true,
      provider: String(row.provider),
      endpoint: String(row.endpoint),
      region: String(row.region),
      bucket: String(row.bucket),
      accessKeyId: String(row.access_key_id),
      hasSecretKey: Boolean(row.has_secret_key),
      forcePathStyle: Boolean(row.force_path_style),
      status: String(row.status),
      lastTestedAt: row.last_tested_at ? String(row.last_tested_at) : undefined,
    });
  } catch (err) {
    next(err);
  }
});

/** PUT /api/user/storage-config (仅在用户明确勾选同意后，AES-256-GCM 加密保存 BYOS 配置) */
userRouter.put('/storage-config', requireAuth, async (req, res, next) => {
  try {
    const consentSaveToServer = Boolean(req.body?.consentSaveToServer);
    if (!consentSaveToServer) {
      throw new AppError(
        400,
        40011,
        '请先勾选同意将个人桶配置加密保存至服务器；如不愿托管，请保持「仅客户端本地保存」模式',
      );
    }

    const provider = String(req.body?.provider || 'bitiful');
    const endpoint = String(req.body?.endpoint || '').trim();
    const region = String(req.body?.region || 'cn-east-1').trim();
    const bucket = String(req.body?.bucket || '').trim();
    const accessKeyId = String(req.body?.accessKeyId || '').trim();
    const secretAccessKey = String(req.body?.secretAccessKey || '').trim();
    const forcePathStyle = Boolean(req.body?.forcePathStyle);

    if (!VALID_PROVIDERS.has(provider)) {
      throw new AppError(400, 40001, '不支持的存储服务商类型');
    }
    if (!/^https?:\/\//i.test(endpoint) || !bucket || !accessKeyId) {
      throw new AppError(400, 40001, '请完整填写有效的 Endpoint、Bucket 与 AccessKey');
    }

    const [existingRows] = await db.query<RowDataPacket[]>(
      'SELECT secret_access_key_enc FROM user_storage_configs WHERE user_id = ? LIMIT 1',
      [req.auth!.userId],
    );

    let secretEnc: string;
    if (secretAccessKey) {
      secretEnc = encryptSecret(secretAccessKey);
    } else if (existingRows[0]?.secret_access_key_enc) {
      secretEnc = String(existingRows[0].secret_access_key_enc);
    } else {
      throw new AppError(400, 40001, '首次配置必须填写 Secret Access Key');
    }

    await db.query(
      `INSERT INTO user_storage_configs
         (user_id, provider, endpoint, region, bucket, access_key_id, secret_access_key_enc, force_path_style, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'UNVERIFIED')
       ON DUPLICATE KEY UPDATE
         provider = VALUES(provider),
         endpoint = VALUES(endpoint),
         region = VALUES(region),
         bucket = VALUES(bucket),
         access_key_id = VALUES(access_key_id),
         secret_access_key_enc = VALUES(secret_access_key_enc),
         force_path_style = VALUES(force_path_style),
         status = 'UNVERIFIED'`,
      [
        req.auth!.userId,
        provider,
        endpoint,
        region,
        bucket,
        accessKeyId,
        secretEnc,
        forcePathStyle ? 1 : 0,
      ],
    );

    ok(res, {
      configured: true,
      consentSaveToServer: true,
      provider,
      endpoint,
      region,
      bucket,
      accessKeyId,
      hasSecretKey: true,
      forcePathStyle,
      status: 'UNVERIFIED',
    });
  } catch (err) {
    next(err);
  }
});

/** DELETE /api/user/storage-config (撤销云端托管授权并物理销毁服务器中保存的个人桶密钥) */
userRouter.delete('/storage-config', requireAuth, async (req, res, next) => {
  try {
    await db.query('DELETE FROM user_storage_configs WHERE user_id = ?', [req.auth!.userId]);
    ok(
      res,
      {
        configured: false,
        consentSaveToServer: false,
        provider: 'bitiful',
        endpoint: 'https://s3.bitiful.net',
        region: 'cn-east-1',
        bucket: '',
        accessKeyId: '',
        hasSecretKey: false,
        forcePathStyle: false,
        status: 'UNVERIFIED',
      },
      '已撤销网页端托管授权，并从服务器物理清除个人存储桶密钥',
    );
  } catch (err) {
    next(err);
  }
});

/** POST /api/user/storage-config/test */
userRouter.post('/storage-config/test', requireAuth, async (req, res, next) => {
  try {
    const cfg = await loadUserByosConfig(req.auth!.userId);
    if (!cfg) {
      throw new AppError(400, 40009, '请先保存个人 S3 存储桶配置后再测试连通性');
    }

    try {
      const { latencyMs } = await testBucketConnectivity(cfg);
      await db.query(
        `UPDATE user_storage_configs SET status = 'VERIFIED', last_tested_at = NOW() WHERE user_id = ?`,
        [req.auth!.userId],
      );
      ok(res, {
        ok: true,
        latencyMs,
        message: `已通过 PUT/GET 预签名校验（桶：${cfg.bucket}）`,
        testedAt: new Date().toLocaleString('zh-CN', { hour12: false }),
      });
    } catch (testErr) {
      await db.query(
        `UPDATE user_storage_configs SET status = 'ERROR', last_tested_at = NOW() WHERE user_id = ?`,
        [req.auth!.userId],
      );
      throw testErr;
    }
  } catch (err) {
    next(err);
  }
});
