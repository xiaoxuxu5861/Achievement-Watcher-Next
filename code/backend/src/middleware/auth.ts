import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { RowDataPacket } from 'mysql2';
import { db } from '../config/db.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/response.js';

export interface AuthPayload {
  userId: number;
  username: string;
  role: 'USER' | 'ADMIN';
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthPayload;
    }
  }
}

export function getClientIp(req: Request): string {
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) return cfIp.trim();
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) return xff.split(',')[0].trim();
  return req.ip || '127.0.0.1';
}

export function signJwt(payload: AuthPayload): string {
  return jwt.sign(payload, env.jwt.secret, {
    expiresIn: env.jwt.expiresIn as jwt.SignOptions['expiresIn'],
  });
}

function parseBearer(req: Request): AuthPayload | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  try {
    return jwt.verify(token, env.jwt.secret) as AuthPayload;
  } catch {
    return null;
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const payload = parseBearer(req);
  if (!payload) {
    return next(new AppError(401, 40101, '未登录或登录凭据已过期，请重新登录'));
  }
  req.auth = payload;
  next();
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const payload = parseBearer(req);
  if (payload) req.auth = payload;
  next();
}

export async function requireSyncOrJwt(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const jwtPayload = parseBearer(req);
  if (jwtPayload) {
    req.auth = jwtPayload;
    return next();
  }

  const syncToken = req.headers['x-sync-token'];
  if (typeof syncToken !== 'string' || !syncToken.trim()) {
    return next(new AppError(401, 40101, '缺少登录凭据或 X-Sync-Token'));
  }

  try {
    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT id, username, role, status FROM users WHERE sync_token = ? LIMIT 1',
      [syncToken.trim()],
    );
    const user = rows[0];
    if (!user) {
      return next(new AppError(401, 40101, '无效的 Sync Token'));
    }
    if (user.status === 'BANNED') {
      return next(new AppError(403, 40301, '该账号已被封禁'));
    }
    req.auth = {
      userId: Number(user.id),
      username: String(user.username),
      role: user.role === 'ADMIN' ? 'ADMIN' : 'USER',
    };
    next();
  } catch (err) {
    next(err);
  }
}
