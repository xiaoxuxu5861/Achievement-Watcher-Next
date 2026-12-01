import crypto from 'node:crypto';
import path from 'node:path';
import { Router } from 'express';
import { requireSyncOrJwt } from '../middleware/auth.js';
import { loadUserByosConfig } from '../services/profileService.js';
import { AppError, ok } from '../utils/response.js';
import { getPlatformS4Config, signGetUrl, signPutUrl } from '../utils/s3.js';

export const mediaRouter = Router();

/**
 * POST /api/media/presign-upload
 * 双桶路由：
 * - scene = 'personal_capture' -> 签发用户自己的 BYOS 私有桶预签名 URL
 * - scene = 'community'        -> 签发平台缤纷云 S4 分享桶预签名 URL（限制大小 <= 10MB/20MB）
 */
mediaRouter.post('/presign-upload', requireSyncOrJwt, async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    const scene = String(req.body?.scene || 'community');
    const fileName = String(req.body?.fileName || 'upload.bin');
    const contentType = String(req.body?.contentType || 'application/octet-stream');
    const size = Number(req.body?.size || 0);

    const ext = path.extname(fileName).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 10) || '.bin';
    const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const rand = crypto.randomBytes(6).toString('hex');

    if (scene === 'personal_capture') {
      const userCfg = await loadUserByosConfig(userId);
      if (!userCfg) {
        throw new AppError(
          400,
          40009,
          '你尚未绑定个人 S3 存储桶，请先在网页端「设置 → Personal Storage (BYOS)」配置后再同步个人截图与录屏',
        );
      }
      const objectKey = `captures/u${userId}/${day}/${rand}${ext}`;
      const [uploadUrl, previewUrl] = await Promise.all([
        signPutUrl(userCfg, objectKey, contentType, 300),
        signGetUrl(userCfg, objectKey, 900),
      ]);
      return ok(res, { storageScope: 'USER_BYOS', objectKey, uploadUrl, previewUrl });
    }

    // 默认社区公开分享：上传到平台缤纷云 S4 分享桶（严格控体积）
    const maxBytes = contentType.startsWith('video/') ? 20 * 1024 * 1024 : 10 * 1024 * 1024;
    if (size > maxBytes) {
      throw new AppError(400, 40012, '公开分享的媒体文件过大（图片上限 10MB，视频上限 20MB）');
    }

    const platformCfg = getPlatformS4Config();
    const objectKey = `community/u${userId}/${day}/${rand}${ext}`;
    const [uploadUrl, previewUrl] = await Promise.all([
      signPutUrl(platformCfg, objectKey, contentType, 300),
      signGetUrl(platformCfg, objectKey, 900),
    ]);

    ok(res, { storageScope: 'PLATFORM_PUBLIC', objectKey, uploadUrl, previewUrl });
  } catch (err) {
    next(err);
  }
});
