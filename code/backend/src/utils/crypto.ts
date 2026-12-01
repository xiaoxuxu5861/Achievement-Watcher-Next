import crypto from 'node:crypto';
import { env } from '../config/env.js';

function getKeyBuffer(): Buffer {
  return crypto.createHash('sha256').update(env.storageEncryptionKey).digest();
}

/** 使用 AES-256-GCM 加密用户 BYOS 存储桶 SecretKey */
export function encryptSecret(plainText: string): string {
  const key = getKeyBuffer();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/** 解密用户 BYOS 存储桶 SecretKey */
export function decryptSecret(cipherPayload: string): string {
  const parts = cipherPayload.split(':');
  if (parts.length !== 3) {
    throw new Error('存储桶密钥密文格式损坏，请重新保存配置');
  }
  const [ivHex, tagHex, dataHex] = parts;
  const key = getKeyBuffer();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function generateSyncToken(): string {
  return `aw_sync_live_${crypto.randomBytes(16).toString('hex')}`;
}
