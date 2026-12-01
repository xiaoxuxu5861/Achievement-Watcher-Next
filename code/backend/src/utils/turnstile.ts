import { env } from '../config/env.js';
import { AppError } from './response.js';

export async function verifyTurnstile(token: string | undefined, clientIp?: string): Promise<void> {
  // 若服务器未配置 Secret Key（仅本地纯开发调试时），允许开发占位令牌
  if (!env.turnstileSecretKey || env.turnstileSecretKey.startsWith('replace_with_')) {
    if (env.nodeEnv !== 'production') return;
    throw new AppError(500, 50002, '服务端未配置 Cloudflare Turnstile 密钥');
  }

  if (!token || token === 'local_dev_turnstile_token') {
    throw new AppError(400, 40003, '请先完成 Cloudflare Turnstile 人机校验');
  }

  const form = new URLSearchParams();
  form.append('secret', env.turnstileSecretKey);
  form.append('response', token);
  if (clientIp) form.append('remoteip', clientIp);

  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: form,
  });

  if (!res.ok) {
    throw new AppError(502, 50202, 'Turnstile 校验服务暂时不可用，请重试');
  }

  const data = (await res.json()) as { success?: boolean; 'error-codes'?: string[] };
  if (!data.success) {
    console.warn('[Turnstile] verification failed:', data['error-codes']);
    throw new AppError(400, 40003, '人机验证未通过或已过期，请刷新人机验证框后重试');
  }
}
