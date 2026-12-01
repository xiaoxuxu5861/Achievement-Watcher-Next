import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/response.js';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.status).json({
      code: err.code,
      message: err.message,
      data: null,
    });
    return;
  }

  console.error('[Unhandled Error]', err);
  res.status(500).json({
    code: 50000,
    message: '服务器内部错误，请稍后重试',
    data: null,
  });
}
