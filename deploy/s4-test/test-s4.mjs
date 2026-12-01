/**
 * 缤纷云（Bitiful）S4 私有存储桶连通性测试脚本
 * 验证流程：生成短时效 PUT 预签名 URL -> 直传测试文件 -> 生成 GET 预签名 URL -> 下载校验内容
 *
 * 使用方法：
 *   1. 在 deploy/ 目录下把 .env.example 复制为 .env 并填好 S4_* 配置
 *   2. cd deploy/s4-test && npm install && npm test
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvFile(path.resolve(__dirname, '../.env'));

const required = ['S4_ENDPOINT', 'S4_REGION', 'S4_BUCKET', 'S4_ACCESS_KEY_ID', 'S4_SECRET_ACCESS_KEY'];
const missing = required.filter((k) => !process.env[k] || process.env[k].startsWith('replace_with_'));
if (missing.length > 0) {
  console.error('❌ 缺少或未填写环境变量:', missing.join(', '));
  console.error('请先复制 deploy/.env.example 为 deploy/.env 并填入真实缤纷云 S4 密钥。');
  process.exit(1);
}

const client = new S3Client({
  endpoint: process.env.S4_ENDPOINT,
  region: process.env.S4_REGION,
  forcePathStyle: false,
  credentials: {
    accessKeyId: process.env.S4_ACCESS_KEY_ID,
    secretAccessKey: process.env.S4_SECRET_ACCESS_KEY,
  },
});

const testKey = `healthcheck/aw-next-s4-test-${Date.now()}.txt`;
const payload = `AW Next S4 connectivity check @ ${new Date().toISOString()}`;

async function main() {
  console.log('1) 生成 PUT 预签名 URL...');
  const putUrl = await getSignedUrl(
    client,
    new PutObjectCommand({
      Bucket: process.env.S4_BUCKET,
      Key: testKey,
      ContentType: 'text/plain; charset=utf-8',
    }),
    { expiresIn: 120 },
  );

  console.log('2) 通过预签名 URL 直传测试文件...');
  const uploadRes = await fetch(putUrl, {
    method: 'PUT',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    body: payload,
  });
  if (!uploadRes.ok) {
    throw new Error(`上传失败: HTTP ${uploadRes.status} ${await uploadRes.text()}`);
  }
  console.log('   上传成功:', testKey);

  console.log('3) 生成 GET 预签名 URL 并下载校验...');
  const getUrl = await getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: process.env.S4_BUCKET,
      Key: testKey,
    }),
    { expiresIn: 120 },
  );

  const downloadRes = await fetch(getUrl);
  if (!downloadRes.ok) {
    throw new Error(`下载失败: HTTP ${downloadRes.status}`);
  }
  const downloaded = await downloadRes.text();
  if (downloaded !== payload) {
    throw new Error(`校验不一致: 期望 "${payload}"，实际 "${downloaded}"`);
  }
  console.log('   下载校验通过:', downloaded);

  console.log('4) 清理测试对象...');
  await client.send(
    new DeleteObjectCommand({
      Bucket: process.env.S4_BUCKET,
      Key: testKey,
    }),
  );
  console.log('✅ 缤纷云 S4 私有存储桶全链路测试通过！');
}

main().catch((err) => {
  console.error('❌ 测试失败:', err);
  process.exit(1);
});
