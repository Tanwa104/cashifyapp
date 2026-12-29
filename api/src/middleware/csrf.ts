import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { hmacSha256, timingSafeEqualHex } from '../lib/crypto';

const CSRF_COOKIE = 'csrf_token';
const CSRF_HEADER = 'x-csrf-token';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function generateCsrfToken(): string {
  const nonce = crypto.randomBytes(24).toString('hex');
  const sig = hmacSha256(nonce, env.CSRF_SECRET);
  return `${nonce}.${sig}`;
}

export function verifyCsrfToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [nonce, sig] = parts;
  if (!nonce || !sig) return false;
  const expected = hmacSha256(nonce, env.CSRF_SECRET);
  return timingSafeEqualHex(sig, expected);
}

export function setCsrfCookie(res: Response, token: string): void {
  res.cookie(CSRF_COOKIE, token, {
    httpOnly: false, // Readable by web SPA to echo in x-csrf-token header
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    domain: env.COOKIE_DOMAIN || undefined,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

/**
 * Enforces CSRF protection for cookie-authenticated web mutations.
 * Mobile clients using `Authorization: Bearer <token>` are exempt.
 */
export function csrfProtection(req: Request, res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  // Bearer token requests (React Native / API clients) are not vulnerable to cookie CSRF
  if (req.headers.authorization?.startsWith('Bearer ')) {
    next();
    return;
  }

  // If no auth cookies are present (e.g., public login/OTP request/lead creation before session),
  // still allow CSRF check only when session cookie is present OR enforce double-submit if cookie exists.
  const hasSessionCookie = Boolean(req.cookies?.access_token || req.cookies?.refresh_token);
  if (!hasSessionCookie) {
    next();
    return;
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE] as string | undefined;
  const headerToken = req.headers[CSRF_HEADER] as string | undefined;

  if (!cookieToken || !headerToken || cookieToken !== headerToken || !verifyCsrfToken(cookieToken)) {
    res.status(403).json({ error: 'Invalid or missing CSRF token' });
    return;
  }

  next();
}
