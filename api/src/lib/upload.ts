import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import multer from 'multer';
import { env } from '../config/env';

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_UPLOAD_BYTES,
    files: 6,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      cb(new Error('Only JPEG, PNG, and WebP images are allowed'));
      return;
    }
    cb(null, true);
  },
});

function detectImageExtensionFromMagicBytes(buf: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'png';
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }

  return null;
}

export async function saveValidatedInspectionPhoto(file: Express.Multer.File): Promise<string> {
  const ext = detectImageExtensionFromMagicBytes(file.buffer);
  if (!ext) {
    throw new Error('Invalid image file signature (magic bytes mismatch)');
  }

  const uploadRoot = path.resolve(process.cwd(), env.UPLOAD_DIR);
  await fs.mkdir(uploadRoot, { recursive: true });

  const safeFilename = `${crypto.randomUUID()}.${ext}`;
  const fullPath = path.join(uploadRoot, safeFilename);

  await fs.writeFile(fullPath, file.buffer, { flag: 'wx' });
  return safeFilename;
}

export function resolveUploadPath(filename: string): string | null {
  // Prevent path traversal; only allow UUID.ext
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(filename)) {
    return null;
  }
  const uploadRoot = path.resolve(process.cwd(), env.UPLOAD_DIR);
  return path.join(uploadRoot, filename);
}
