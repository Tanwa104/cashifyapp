import crypto from 'crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import {
  generateNumericOtp,
  hmacSha256,
  signAccessToken,
  signRefreshToken,
  timingSafeEqualHex,
  verifyRefreshToken,
} from '../lib/crypto';
import { recordAuditLog } from '../lib/audit';
import { requireAuth } from '../middleware/auth';
import { generateCsrfToken, setCsrfCookie } from '../middleware/csrf';
import { otpRequestLimiter, otpVerifyLimiter, staffLoginLimiter } from '../middleware/rateLimit';
import { validateBody } from '../middleware/validate';

const router = Router();

const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+91[6-9]\d{9}$/, 'Phone must be a valid Indian number (+91XXXXXXXXXX)');

const requestOtpSchema = z.object({
  phone: phoneSchema,
});

const verifyOtpSchema = z.object({
  phone: phoneSchema,
  otp: z.string().regex(/^\d{6}$/, 'OTP must be 6 digits'),
  name: z.string().trim().min(2).max(80).optional(),
});

const staffLoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(6).max(128),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(10).optional(),
});

function setAuthCookies(
  res: import('express').Response,
  accessToken: string,
  refreshToken: string,
) {
  res.cookie('access_token', accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    domain: env.COOKIE_DOMAIN || undefined,
    path: '/',
    maxAge: 15 * 60 * 1000,
  });

  res.cookie('refresh_token', refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    domain: env.COOKIE_DOMAIN || undefined,
    path: `${env.API_PREFIX}/auth`,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  setCsrfCookie(res, generateCsrfToken());
}

async function issueSessionTokens(
  user: { id: string; role: UserRole; name: string; customerId: string | null },
  res: import('express').Response,
  isMobileClient: boolean,
) {
  const accessToken = signAccessToken({
    sub: user.id,
    role: user.role,
    customerId: user.customerId,
    name: user.name,
  });

  const jti = crypto.randomUUID();
  const refreshToken = signRefreshToken({ sub: user.id, jti });
  const tokenHash = hmacSha256(refreshToken, env.JWT_REFRESH_SECRET);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt,
    },
  });

  if (!isMobileClient) {
    setAuthCookies(res, accessToken, refreshToken);
  }

  return { accessToken, refreshToken };
}

router.get('/csrf-token', (_req, res) => {
  const token = generateCsrfToken();
  setCsrfCookie(res, token);
  res.json({ csrfToken: token });
});

router.post(
  '/customer/otp/request',
  otpRequestLimiter,
  validateBody(requestOtpSchema),
  async (req, res, next) => {
    try {
      const { phone } = req.body as z.infer<typeof requestOtpSchema>;
      const otp = generateNumericOtp();
      const otpHash = hmacSha256(`${phone}:${otp}`, env.OTP_HMAC_SECRET);
      const expiresAt = new Date(Date.now() + env.OTP_TTL_SECONDS * 1000);

      // Invalidate any prior unused OTPs for this phone
      await prisma.otpToken.updateMany({
        where: { phone, usedAt: null },
        data: { usedAt: new Date() },
      });

      await prisma.otpToken.create({
        data: {
          phone,
          otpHash,
          expiresAt,
        },
      });

      await recordAuditLog({
        action: 'auth.otp_requested',
        entityType: 'customer_auth',
        metadata: { phoneMasked: `******${phone.slice(-4)}` },
        ipAddress: req.ip,
      });

      res.json({
        message: 'OTP sent successfully',
        expiresInSeconds: env.OTP_TTL_SECONDS,
        ...(env.OTP_DEV_ECHO ? { devOtp: otp } : {}),
      });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/customer/otp/verify',
  otpVerifyLimiter,
  validateBody(verifyOtpSchema),
  async (req, res, next) => {
    try {
      const { phone, otp, name } = req.body as z.infer<typeof verifyOtpSchema>;
      const record = await prisma.otpToken.findFirst({
        where: {
          phone,
          usedAt: null,
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: 'desc' },
      });

      if (!record) {
        res.status(400).json({ error: 'OTP expired or invalid' });
        return;
      }

      if (record.attempts >= env.OTP_MAX_ATTEMPTS) {
        await prisma.otpToken.update({
          where: { id: record.id },
          data: { usedAt: new Date() },
        });
        res.status(429).json({ error: 'Maximum OTP attempts exceeded. Request a new OTP.' });
        return;
      }

      const candidateHash = hmacSha256(`${phone}:${otp}`, env.OTP_HMAC_SECRET);
      const isValid = timingSafeEqualHex(candidateHash, record.otpHash);

      if (!isValid) {
        await prisma.otpToken.update({
          where: { id: record.id },
          data: { attempts: { increment: 1 } },
        });
        res.status(401).json({ error: 'Invalid OTP' });
        return;
      }

      await prisma.otpToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      });

      let user = await prisma.user.findUnique({
        where: { phone },
        include: { customer: true },
      });

      if (!user) {
        const displayName = name || `Customer ${phone.slice(-4)}`;
        user = await prisma.user.create({
          data: {
            phone,
            name: displayName,
            role: UserRole.customer,
            customer: {
              create: {
                phone,
                name: displayName,
              },
            },
          },
          include: { customer: true },
        });
      } else if (!user.customer) {
        const createdCustomer = await prisma.customer.create({
          data: {
            userId: user.id,
            phone,
            name: user.name,
          },
        });
        user.customer = createdCustomer;
      }

      const isMobile = req.headers['x-client-type'] === 'mobile';
      const tokens = await issueSessionTokens(
        {
          id: user.id,
          role: user.role,
          name: user.name,
          customerId: user.customer?.id ?? null,
        },
        res,
        isMobile,
      );

      await recordAuditLog({
        actorId: user.id,
        actorRole: user.role,
        action: 'auth.customer_login',
        entityType: 'user',
        entityId: user.id,
        ipAddress: req.ip,
      });

      res.json({
        user: {
          id: user.id,
          role: user.role,
          name: user.name,
          phone: user.phone,
          customerId: user.customer?.id ?? null,
        },
        ...(isMobile ? tokens : {}),
      });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/staff/login',
  staffLoginLimiter,
  validateBody(staffLoginSchema),
  async (req, res, next) => {
    try {
      const { email, password } = req.body as z.infer<typeof staffLoginSchema>;
      const user = await prisma.user.findUnique({
        where: { email: email.toLowerCase() },
      });

      if (!user || !user.passwordHash || user.role === UserRole.customer || !user.isActive) {
        await recordAuditLog({
          action: 'auth.staff_login_failed',
          entityType: 'user',
          metadata: { email: email.toLowerCase() },
          ipAddress: req.ip,
        });
        res.status(401).json({ error: 'Invalid credentials' });
        return;
      }

      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) {
        await recordAuditLog({
          actorId: user.id,
          actorRole: user.role,
          action: 'auth.staff_login_failed',
          entityType: 'user',
          entityId: user.id,
          ipAddress: req.ip,
        });
        res.status(401).json({ error: 'Invalid credentials' });
        return;
      }

      const isMobile = req.headers['x-client-type'] === 'mobile';
      const tokens = await issueSessionTokens(
        { id: user.id, role: user.role, name: user.name, customerId: null },
        res,
        isMobile,
      );

      await recordAuditLog({
        actorId: user.id,
        actorRole: user.role,
        action: 'auth.staff_login',
        entityType: 'user',
        entityId: user.id,
        ipAddress: req.ip,
      });

      res.json({
        user: {
          id: user.id,
          role: user.role,
          name: user.name,
          email: user.email,
          staffStatus: user.staffStatus,
        },
        ...(isMobile ? tokens : {}),
      });
    } catch (err) {
      next(err);
    }
  },
);

router.post('/refresh', validateBody(refreshSchema), async (req, res, next) => {
  try {
    const incomingToken =
      (req.body as z.infer<typeof refreshSchema>).refreshToken ||
      (req.cookies?.refresh_token as string | undefined);

    if (!incomingToken) {
      res.status(401).json({ error: 'Refresh token required' });
      return;
    }

    const decoded = verifyRefreshToken(incomingToken);
    const tokenHash = hmacSha256(incomingToken, env.JWT_REFRESH_SECRET);

    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: { include: { customer: true } } },
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date() || !stored.user.isActive) {
      res.status(401).json({ error: 'Invalid or expired refresh token' });
      return;
    }

    // Rotate refresh token
    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const isMobile = Boolean((req.body as z.infer<typeof refreshSchema>).refreshToken);
    const tokens = await issueSessionTokens(
      {
        id: stored.user.id,
        role: stored.user.role,
        name: stored.user.name,
        customerId: stored.user.customer?.id ?? null,
      },
      res,
      isMobile,
    );

    res.json({
      user: {
        id: stored.user.id,
        role: stored.user.role,
        name: stored.user.name,
        customerId: stored.user.customer?.id ?? null,
      },
      ...(isMobile ? tokens : {}),
    });
  } catch {
    res.status(401).json({ error: 'Invalid refresh token' });
  }
});

router.post('/logout', async (req, res) => {
  const token =
    (req.body?.refreshToken as string | undefined) ||
    (req.cookies?.refresh_token as string | undefined);

  if (token) {
    const tokenHash = hmacSha256(token, env.JWT_REFRESH_SECRET);
    await prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  res.clearCookie('access_token', { path: '/' });
  res.clearCookie('refresh_token', { path: `${env.API_PREFIX}/auth` });
  res.clearCookie('csrf_token', { path: '/' });
  res.json({ message: 'Logged out' });
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        staffStatus: true,
        customer: { select: { id: true, area: true, pincode: true } },
      },
    });
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

export default router;
