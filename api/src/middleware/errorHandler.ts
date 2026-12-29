import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';

export class AppError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ error: 'Route not found' });
}

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const statusCode = err instanceof AppError ? err.statusCode : 500;
  const isProd = env.NODE_ENV === 'production';

  if (statusCode >= 500) {
    console.error(`[Error] ${req.method} ${req.originalUrl}`, err);
  }

  res.status(statusCode).json({
    error: statusCode >= 500 && isProd ? 'Internal server error' : err.message || 'Request failed',
    requestId: req.requestId,
  });
}
