import rateLimit from 'express-rate-limit';
import { Request } from 'express';

const isTest = process.env.NODE_ENV === 'test';

function ipAndPhoneKey(req: Request): string {
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : 'no-phone';
  return `${req.ip}:${phone}`;
}

export const otpRequestLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: isTest ? 1000 : 5,
  keyGenerator: ipAndPhoneKey,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many OTP requests. Please try again later.' },
});

export const otpVerifyLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: isTest ? 1000 : 10,
  keyGenerator: ipAndPhoneKey,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many OTP verification attempts. Please try again later.' },
});

export const staffLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTest ? 1000 : 10,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.toLowerCase().trim() : 'no-email';
    return `${req.ip}:${email}`;
  },
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please wait 15 minutes.' },
});

export const createLeadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTest ? 1000 : 10,
  keyGenerator: ipAndPhoneKey,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many buyback requests. Please try again shortly.' },
});

export const claimLeadLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: isTest ? 1000 : 30,
  keyGenerator: (req) => `${req.ip}:${req.user?.id ?? 'anon'}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many claim attempts. Slow down.' },
});
