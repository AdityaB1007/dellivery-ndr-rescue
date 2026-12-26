import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export function vault(secret) {
  if (typeof secret !== 'string' || secret.length < 32) throw new Error('APP_SECRET must contain at least 32 characters');
  const key = createHash('sha256').update(secret).digest();
  return {
    id(...values) {
      return createHmac('sha256', key).update(JSON.stringify(values)).digest('base64url');
    },
    seal(value) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      const encrypted = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
    },
    open(encoded) {
      const data = Buffer.from(encoded, 'base64url');
      const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
      decipher.setAuthTag(data.subarray(12, 28));
      return JSON.parse(Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]));
    }
  };
}

export function equal(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  return timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
}

export function contactNumber(value) {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits.length >= 11 && digits.length <= 15 ? digits.replace(/^00/, '') : null;
}

export class AppError extends Error {
  constructor(code, status = 400, retryAfter) {
    super(code);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}
