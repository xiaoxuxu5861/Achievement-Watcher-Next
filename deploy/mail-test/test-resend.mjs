/**
 * Resend 验证码发信连通性测试脚本（零依赖，直接使用 Node 20 内置 fetch）
 *
 * 使用方法：
 *   1. 在 deploy/.env 末尾填入 RESEND_API_KEY 和 MAIL_FROM
 *   2. 在仓库根目录或 deploy/mail-test 运行：
 *      node deploy/mail-test/test-resend.mjs 你的测试邮箱@qq.com
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

const toEmail = process.argv[2];
const apiKey = process.env.RESEND_API_KEY;
const mailFrom = process.env.MAIL_FROM || 'AW Next Cloud <noreply@99131499.xyz>';

if (!apiKey || apiKey.startsWith('replace_with_')) {
  console.error('❌ 请先在 deploy/.env 末尾填入真实的 RESEND_API_KEY（以 re_ 开头）。');
  process.exit(1);
}

if (!toEmail) {
  console.error('❌ 请在命令后传入收件邮箱，例如：node deploy/mail-test/test-resend.mjs yourname@qq.com');
  process.exit(1);
}

const demoCode = String(Math.floor(100000 + Math.random() * 900000));

async function main() {
  console.log(`正在通过 Resend 向 ${toEmail} 发送测试验证码（发件人: ${mailFrom}）...`);
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: mailFrom,
      to: [toEmail],
      subject: `[AW Next Cloud] 你的注册验证码：${demoCode}`,
      html: `
        <div style="font-family: 'Segoe UI', sans-serif; background:#142236; color:#e7edf6; padding:28px; border-radius:10px; max-width:480px;">
          <h2 style="margin:0 0 12px; color:#ffffff;">AW Next Cloud 邮箱验证</h2>
          <p style="margin:0 0 16px; color:#94a5ba; font-size:14px;">你正在注册 AW Next Cloud 账号，本次 6 位一次性验证码如下（5 分钟内有效）：</p>
          <div style="background:#101d2d; border:1px solid #3e5065; border-radius:8px; padding:16px; text-align:center; font-size:28px; font-weight:700; letter-spacing:8px; color:#6c91ff;">
            ${demoCode}
          </div>
          <p style="margin:16px 0 0; color:#94a5ba; font-size:12px;">如非本人操作，请忽略此邮件。</p>
        </div>
      `,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`❌ 发送失败（HTTP ${res.status}）:`, JSON.stringify(data, null, 2));
    process.exit(1);
  }

  console.log('✅ 验证码邮件发送成功！Resend Email ID:', data.id);
  console.log('   本次测试验证码:', demoCode);
}

main().catch((err) => {
  console.error('❌ 网络或脚本异常:', err);
  process.exit(1);
});
