import type { Response } from 'express';

export class AppError extends Error {
  status: number;
  code: number;

  constructor(status: number, code: number, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function ok<T>(res: Response, data: T, message = 'ok') {
  return res.json({ code: 0, message, data });
}
