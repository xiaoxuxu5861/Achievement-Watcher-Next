import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env.js';
import { AppError } from './response.js';

export interface S3BucketConfig {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle?: boolean;
}

export function getPlatformS4Config(): S3BucketConfig {
  const cfg = env.platformS4;
  if (
    !cfg.bucket ||
    !cfg.accessKeyId ||
    !cfg.secretAccessKey ||
    cfg.bucket.startsWith('replace_with_')
  ) {
    throw new AppError(500, 50003, '平台分享存储桶（S4）尚未配置');
  }
  return {
    endpoint: cfg.endpoint,
    region: cfg.region,
    bucket: cfg.bucket,
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
    forcePathStyle: false,
  };
}

export function createS3Client(cfg: S3BucketConfig): S3Client {
  return new S3Client({
    endpoint: cfg.endpoint,
    region: cfg.region,
    forcePathStyle: Boolean(cfg.forcePathStyle),
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  });
}

export async function signPutUrl(
  cfg: S3BucketConfig,
  key: string,
  contentType: string,
  expiresIn = 300,
): Promise<string> {
  const client = createS3Client(cfg);
  return getSignedUrl(
    client,
    new PutObjectCommand({
      Bucket: cfg.bucket,
      Key: key,
      ContentType: contentType,
    }),
    { expiresIn },
  );
}

export async function signGetUrl(
  cfg: S3BucketConfig,
  key: string,
  expiresIn = 900,
): Promise<string> {
  const client = createS3Client(cfg);
  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: cfg.bucket,
      Key: key,
    }),
    { expiresIn },
  );
}

/** 测试任意 S3 兼容私有桶的 PUT -> GET -> DELETE 全链路连通性 */
export async function testBucketConnectivity(cfg: S3BucketConfig): Promise<{ latencyMs: number }> {
  const started = Date.now();
  const client = createS3Client(cfg);
  const key = `healthcheck/aw-byos-test-${Date.now()}.txt`;
  const payload = `aw-next-byos-check-${Date.now()}`;

  const putUrl = await getSignedUrl(
    client,
    new PutObjectCommand({
      Bucket: cfg.bucket,
      Key: key,
      ContentType: 'text/plain; charset=utf-8',
    }),
    { expiresIn: 120 },
  );

  const putRes = await fetch(putUrl, {
    method: 'PUT',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    body: payload,
  });
  if (!putRes.ok) {
    throw new AppError(400, 40010, `存储桶 PUT 上传失败（HTTP ${putRes.status}），请检查桶名、密钥和权限`);
  }

  const getUrl = await getSignedUrl(
    client,
    new GetObjectCommand({ Bucket: cfg.bucket, Key: key }),
    { expiresIn: 120 },
  );
  const getRes = await fetch(getUrl);
  if (!getRes.ok || (await getRes.text()) !== payload) {
    throw new AppError(400, 40011, '存储桶 GET 读取校验失败，请检查 Endpoint 与 Region 配置');
  }

  await client.send(new DeleteObjectCommand({ Bucket: cfg.bucket, Key: key })).catch(() => {});
  return { latencyMs: Date.now() - started };
}

/** 跨桶转存：用户主动公开分享时，从用户 BYOS 私有桶读取并复制一份到平台缤纷云 S4 分享桶 */
export async function copyObjectBetweenBuckets(
  sourceCfg: S3BucketConfig,
  sourceKey: string,
  targetCfg: S3BucketConfig,
  targetKey: string,
): Promise<void> {
  const srcClient = createS3Client(sourceCfg);
  const dstClient = createS3Client(targetCfg);

  const srcObj = await srcClient.send(
    new GetObjectCommand({ Bucket: sourceCfg.bucket, Key: sourceKey }),
  );
  if (!srcObj.Body) {
    throw new AppError(404, 40402, '未能从用户个人存储桶读取到源高光文件');
  }
  const bytes = await srcObj.Body.transformToByteArray();
  if (bytes.byteLength > 20 * 1024 * 1024) {
    throw new AppError(400, 40012, '公开分享到社区的单个媒体文件不能超过 20 MB');
  }

  await dstClient.send(
    new PutObjectCommand({
      Bucket: targetCfg.bucket,
      Key: targetKey,
      Body: bytes,
      ContentType: srcObj.ContentType || 'application/octet-stream',
    }),
  );
}
