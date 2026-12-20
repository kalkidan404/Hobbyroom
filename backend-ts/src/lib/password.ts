import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

/**
 * Hash a new password using bcryptjs (cost 12).
 */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

/**
 * Verify a password against:
 * 1. bcrypt hashes ($2a$, $2b$, $2y$)
 * 2. Werkzeug scrypt hashes (scrypt:N:r:p$salt$hexDigest)
 * 3. Werkzeug pbkdf2 hashes (pbkdf2:sha256:iterations$salt$hexDigest)
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash) return false;

  if (
    storedHash.startsWith('$2a$') ||
    storedHash.startsWith('$2b$') ||
    storedHash.startsWith('$2y$')
  ) {
    return bcrypt.compare(password, storedHash);
  }

  if (storedHash.startsWith('scrypt:')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    const [method, salt, expectedHex] = parts;
    const params = method.split(':');
    const N = Number(params[1] || 32768);
    const r = Number(params[2] || 8);
    const p = Number(params[3] || 1);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const derived = crypto.scryptSync(password, salt, expectedBuf.length, {
      N,
      r,
      p,
      maxmem: 128 * 1024 * 1024,
    });
    return (
      derived.length === expectedBuf.length &&
      crypto.timingSafeEqual(derived, expectedBuf)
    );
  }

  if (storedHash.startsWith('pbkdf2:')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    const [method, salt, expectedHex] = parts;
    const params = method.split(':');
    const digest = params[1] || 'sha256';
    const iterations = Number(params[2] || 600000);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const derived = crypto.pbkdf2Sync(password, salt, iterations, expectedBuf.length, digest);
    return (
      derived.length === expectedBuf.length &&
      crypto.timingSafeEqual(derived, expectedBuf)
    );
  }

  return false;
}
