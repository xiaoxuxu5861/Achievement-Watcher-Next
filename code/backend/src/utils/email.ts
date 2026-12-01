import { env } from '../config/env.js';
import { AppError } from './response.js';

export const ALLOWED_EMAIL_DOMAINS = new Set([
  'qq.com',
  'foxmail.com',
  '163.com',
  '126.com',
  'yeah.net',
  'gmail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'icloud.com',
  'me.com',
  'sina.com',
  'aliyun.com',
]);

export function normalizeEmail(raw: string): string {
  const cleaned = raw.trim().toLowerCase();
  const atIdx = cleaned.indexOf('@');
  if (atIdx <= 0) return cleaned;
  let local = cleaned.slice(0, atIdx);
  const domain = cleaned.slice(atIdx + 1);
  // 防止 Gmail / Outlook 等通过 +alias 无限派生假邮箱绕过唯一性校验
  const plusIdx = local.indexOf('+');
  if (plusIdx !== -1) {
    local = local.slice(0, plusIdx);
  }
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    local = local.replace(/\./g, '');
  }
  return `${local}@${domain}`;
}

export function assertAllowedEmail(rawEmail: string): string {
  const cleaned = rawEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
    throw new AppError(400, 40001, '请输入有效的电子邮箱地址');
  }
  const domain = cleaned.split('@')[1] || '';
  if (!ALLOWED_EMAIL_DOMAINS.has(domain) && !domain.endsWith('.edu.cn')) {
    throw new AppError(
      400,
      40002,
      '为防止垃圾批量注册，目前仅支持 QQ / 163 / 126 / Gmail / Outlook / iCloud / 阿里云及高校 .edu.cn 邮箱',
    );
  }
  return cleaned;
}

export async function sendVerificationEmail(toEmail: string, code: string): Promise<void> {
  if (!env.resend.apiKey || env.resend.apiKey.startsWith('replace_with_')) {
    throw new AppError(500, 50001, '后端未配置 RESEND_API_KEY，无法发送验证邮件');
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.resend.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.resend.mailFrom,
      to: [toEmail],
      subject: `[AW Next Cloud] 你的注册验证码：${code}`,
      html: `
        <div style="font-family: 'Segoe UI', 'PingFang SC', sans-serif; background:#142236; color:#e7edf6; padding:28px; border-radius:10px; max-width:480px;">
          <h2 style="margin:0 0 12px; color:#ffffff;">AW Next Cloud 邮箱验证</h2>
          <p style="margin:0 0 16px; color:#94a5ba; font-size:14px;">你正在注册 AW Next Cloud 玩家账号，本次 6 位一次性验证码如下（5 分钟内有效）：</p>
          <div style="background:#101d2d; border:1px solid #3e5065; border-radius:8px; padding:16px; text-align:center; font-size:28px; font-weight:700; letter-spacing:8px; color:#6c91ff;">
            ${code}
          </div>
          <p style="margin:16px 0 0; color:#94a5ba; font-size:12px;">如非本人操作，请忽略此邮件。</p>
        </div>
      `,
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    console.error('[Resend] send failed:', res.status, errBody);
    throw new AppError(502, 50201, '验证码邮件发送失败，请稍后重试');
  }
}
