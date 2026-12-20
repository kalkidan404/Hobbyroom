import dotenv from 'dotenv';

dotenv.config();

const DEV_SECRET = 'hobbyroom-dev-secret-key-change-in-prod-32b';
const DEV_JWT_SECRET = 'hobbyroom-dev-jwt-secret-key-change-in-prod-32b';

export function parseCorsOrigins(raw?: string): string[] {
  const val = raw ?? 'http://localhost:5173,http://127.0.0.1:5173';
  return val
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export interface AppConfig {
  nodeEnv: string;
  isProduction: boolean;
  isTest: boolean;
  port: number;
  secretKey: string;
  jwtSecretKey: string;
  databaseUrl: string;
  directDatabaseUrl: string;
  corsOrigins: string[];
  storageProvider: 'local' | 'cloudinary';
  cloudinaryCloudName: string;
  cloudinaryApiKey: string;
  cloudinaryApiSecret: string;
  cloudinaryBaseFolder: string;
}

export function loadConfig(): AppConfig {
  const nodeEnv = (process.env.NODE_ENV || process.env.FLASK_ENV || 'development').toLowerCase();
  const isProduction = nodeEnv === 'production';
  const isTest = nodeEnv === 'test' || Boolean(process.env.VITEST);

  const secretKey = process.env.SECRET_KEY || DEV_SECRET;
  const jwtSecretKey = process.env.JWT_SECRET_KEY || DEV_JWT_SECRET;
  const databaseUrl = process.env.DATABASE_URL || '';
  const directDatabaseUrl = process.env.DIRECT_DATABASE_URL || databaseUrl;

  if (isProduction && !isTest) {
    if (!secretKey || secretKey === DEV_SECRET || secretKey.length < 32) {
      throw new Error('SECRET_KEY must be set to a strong 32+ char secret in production.');
    }
    if (!jwtSecretKey || jwtSecretKey === DEV_JWT_SECRET || jwtSecretKey.length < 32) {
      throw new Error('JWT_SECRET_KEY must be set to a strong 32+ char secret in production.');
    }
    if (!databaseUrl || !databaseUrl.startsWith('postgres')) {
      throw new Error('DATABASE_URL must point to PostgreSQL in production.');
    }
  }

  return {
    nodeEnv,
    isProduction,
    isTest,
    port: Number(process.env.PORT || 5000),
    secretKey,
    jwtSecretKey,
    databaseUrl,
    directDatabaseUrl,
    corsOrigins: parseCorsOrigins(process.env.CORS_ORIGINS),
    storageProvider: (process.env.STORAGE_PROVIDER || 'local').toLowerCase() === 'cloudinary'
      ? 'cloudinary'
      : 'local',
    cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    cloudinaryApiKey: process.env.CLOUDINARY_API_KEY || '',
    cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET || '',
    cloudinaryBaseFolder:
      process.env.CLOUDINARY_BASE_FOLDER ||
      (isProduction ? 'hobbyroom/prod' : 'hobbyroom/dev'),
  };
}

export const config = loadConfig();
