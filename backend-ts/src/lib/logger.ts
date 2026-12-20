import pino from 'pino';

export function redactSecrets(text: string): string {
  return text.replace(/:\/\/[^@\s]+@/g, '://***:***@');
}

export const logger = pino({
  level: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'test' ? 'silent' : 'info'),
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'password',
      'passwordHash',
      'SECRET_KEY',
      'JWT_SECRET_KEY',
      'DATABASE_URL',
      'DIRECT_DATABASE_URL',
      'CLOUDINARY_API_SECRET',
    ],
    censor: '[REDACTED]',
  },
});
