import bcrypt from 'bcryptjs';
import { Router } from 'express';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { db } from '../config/db.js';
import { env } from '../config/env.js';
import { redis } from '../config/redis.js';
import { getClientIp, signJwt } from '../middleware/auth.js';
import { buildUserProfile } from '../services/profileService.js';
import { generateSyncToken } from '../utils/crypto.js';
import { assertAllowedEmail, normalizeEmail, sendVerificationEmail } from '../utils/email.js';
import { AppError, ok } from '../utils/response.js';
import { verifyTurnstile } from '../utils/turnstile.js';

export const authRouter = Router();

const USERNAME_RE = /^[a-zA-Z0-9_]{3,24}$/;

/**
 * POST /api/auth/send-email-code
 * 五层防随机邮箱批量注册门禁：
 * 1) Turnstile 人机校验前置
 * 2) 主流可信邮箱后缀白名单 + 别名归一化
 * 3) CF-Connecting-IP 每小时最多 5 次发码
 * 4) 全站每日发信熔断（默认 90 封/天，死守 Resend 100 封免费额度）
 * 5) 单完整邮箱 60 秒冷却 + 5 分钟 6 位一次性验证码
 */
authRouter.post('/send-email-code', async (req, res, next) => {
  try {
    const rawEmail = String(req.body?.email || '');
    const turnstileToken = req.body?.turnstileToken as string | undefined;
    const clientIp = getClientIp(req);

    // 1. 邮箱格式与主流白名单校验
    const cleanEmail = assertAllowedEmail(rawEmail);
    const normEmail = normalizeEmail(cleanEmail);

    // 2. Cloudflare Turnstile 人机校验
    await verifyTurnstile(turnstileToken, clientIp);

    // 3. 查重：已注册邮箱直接提示
    const [existing] = await db.query<RowDataPacket[]>(
      'SELECT id FROM users WHERE email = ? LIMIT 1',
      [normEmail],
    );
    if (existing.length > 0) {
      throw new AppError(400, 40004, '该邮箱已被注册，请直接登录');
    }

    // 4. 单邮箱 60 秒冷却检查
    const cooldownKey = `mail:cd:${normEmail}`;
    const cdTtl = await redis.ttl(cooldownKey);
    if (cdTtl > 0) {
      throw new AppError(429, 42901, `请 ${cdTtl} 秒后再重新发送验证码`);
    }

    // 5. 同 IP 每小时最多发 5 次（专防换随机邮箱猛刷）
    const ipHourKey = `mail:ip:hour:${clientIp}`;
    const ipCount = await redis.incr(ipHourKey);
    if (ipCount === 1) await redis.expire(ipHourKey, 3600);
    if (ipCount > 5) {
      throw new AppError(429, 42902, '当前网络请求过于频繁，请 1 小时后再试');
    }

    // 6. 全站每日发信配额熔断（保护 Resend 100封/天免费额度）
    const today = new Date().toISOString().slice(0, 10);
    const dailyKey = `mail:daily:${today}`;
    const dailyCount = await redis.incr(dailyKey);
    if (dailyCount === 1) await redis.expire(dailyKey, 86400);
    if (dailyCount > env.resend.dailyLimit) {
      throw new AppError(429, 42903, '今日全站邮件发送已达安全上限，请明日再试');
    }

    // 7. 生成 6 位验证码并发送邮件
    const code = String(Math.floor(100000 + Math.random() * 900000));
    await sendVerificationEmail(cleanEmail, code);

    // 写入 Redis（5 分钟过期 + 60 秒冷却 + 错误尝试计数清零）
    await redis.set(`mail:otp:${normEmail}`, code, 'EX', 300);
    await redis.del(`mail:otp:fail:${normEmail}`);
    await redis.set(cooldownKey, '1', 'EX', 60);

    ok(res, { cooldownSec: 60, expiresInSec: 300 }, '验证码已发送');
  } catch (err) {
    next(err);
  }
});

/** POST /api/auth/register */
authRouter.post('/register', async (req, res, next) => {
  try {
    const username = String(req.body?.username || '').trim();
    const rawEmail = String(req.body?.email || '');
    const emailCode = String(req.body?.emailCode || '').trim();
    const nickname = String(req.body?.nickname || username).trim();
    const password = String(req.body?.password || '');
    const clientIp = getClientIp(req);

    if (!USERNAME_RE.test(username)) {
      throw new AppError(400, 40001, '用户名需为 3–24 位字母、数字或下划线');
    }
    const cleanEmail = assertAllowedEmail(rawEmail);
    const normEmail = normalizeEmail(cleanEmail);

    if (!/^\d{6}$/.test(emailCode)) {
      throw new AppError(400, 40001, '请输入 6 位数字邮箱验证码');
    }
    if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
      throw new AppError(400, 40001, '密码至少 8 位，且需同时包含字母和数字');
    }

    // 说明：Turnstile 一次性 Token 已在 POST /send-email-code 阶段完成人机核验并消费；
    // 此处依赖 Redis 中 5 分钟有效的 6 位一次性验证码 + 同 IP 每日注册上限双重防护，
    // 避免复用单次 Turnstile Token 触发 timeout-or-duplicate 误拦。

    // 校验同 IP 每日注册上限（最多 3 个账号/天）
    const regIpKey = `reg:ip:day:${clientIp}:${new Date().toISOString().slice(0, 10)}`;
    const regCount = Number((await redis.get(regIpKey)) || 0);
    if (regCount >= 3) {
      throw new AppError(429, 42904, '今日当前网络注册账号数已达上限');
    }

    // 校验 Redis 6 位一次性验证码（连续输错 5 次自动作废）
    const otpKey = `mail:otp:${normEmail}`;
    const failKey = `mail:otp:fail:${normEmail}`;
    const savedCode = await redis.get(otpKey);
    if (!savedCode) {
      throw new AppError(400, 40005, '邮箱验证码已过期或未发送，请重新获取');
    }
    if (savedCode !== emailCode) {
      const fails = await redis.incr(failKey);
      if (fails === 1) await redis.expire(failKey, 300);
      if (fails >= 5) {
        await redis.del(otpKey, failKey);
        throw new AppError(400, 40005, '验证码错误次数过多已作废，请重新获取');
      }
      throw new AppError(400, 40005, '邮箱验证码不正确');
    }

    // 检查用户名和邮箱唯一性
    const [dups] = await db.query<RowDataPacket[]>(
      'SELECT username, email FROM users WHERE username = ? OR email = ? LIMIT 1',
      [username, normEmail],
    );
    if (dups.length > 0) {
      if (dups[0].username === username) {
        throw new AppError(400, 40006, '该用户名已被占用');
      }
      throw new AppError(400, 40004, '该邮箱已被注册');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const syncToken = generateSyncToken();

    const [insertRes] = await db.query<ResultSetHeader>(
      `INSERT INTO users (username, email, email_verified_at, password_hash, nickname, role, status, sync_token, register_ip)
       VALUES (?, ?, NOW(), ?, ?, 'USER', 'ACTIVE', ?, ?)`,
      [username, normEmail, passwordHash, nickname.slice(0, 64), syncToken, clientIp],
    );

    // 消耗验证码 + 记录当日 IP 注册数
    await redis.del(otpKey, failKey);
    const newRegCount = await redis.incr(regIpKey);
    if (newRegCount === 1) await redis.expire(regIpKey, 86400);

    const userId = insertRes.insertId;
    const token = signJwt({ userId, username, role: 'USER' });
    const profile = await buildUserProfile(userId);
    ok(res, { token, user: profile }, '注册成功');
  } catch (err) {
    next(err);
  }
});

/** POST /api/auth/login */
authRouter.post('/login', async (req, res, next) => {
  try {
    const account = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    const turnstileToken = req.body?.turnstileToken as string | undefined;
    const clientIp = getClientIp(req);

    if (!account || !password) {
      throw new AppError(400, 40001, '请输入用户名/邮箱与密码');
    }

    await verifyTurnstile(turnstileToken, clientIp);

    const normEmail = account.includes('@') ? normalizeEmail(account) : account;
    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT id, username, password_hash, role, status FROM users WHERE username = ? OR email = ? LIMIT 1',
      [account, normEmail],
    );
    const user = rows[0];
    if (!user) {
      throw new AppError(401, 40102, '用户名或密码错误');
    }
    if (user.status === 'BANNED') {
      throw new AppError(403, 40301, '该账号已被管理员封禁');
    }

    const valid = await bcrypt.compare(password, String(user.password_hash));
    if (!valid) {
      throw new AppError(401, 40102, '用户名或密码错误');
    }

    const userId = Number(user.id);
    const token = signJwt({
      userId,
      username: String(user.username),
      role: user.role === 'ADMIN' ? 'ADMIN' : 'USER',
    });
    const profile = await buildUserProfile(userId);
    ok(res, { token, user: profile }, '登录成功');
  } catch (err) {
    next(err);
  }
});
