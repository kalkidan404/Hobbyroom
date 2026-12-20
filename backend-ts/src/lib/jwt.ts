import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';

export interface TokenPayload {
  sub: string;
  type: 'access' | 'refresh';
}

export function signAccessToken(userId: number): string {
  return jwt.sign({ sub: String(userId), type: 'access' }, config.jwtSecretKey, {
    expiresIn: '12h',
  });
}

export function signRefreshToken(userId: number): string {
  return jwt.sign({ sub: String(userId), type: 'refresh' }, config.jwtSecretKey, {
    expiresIn: '30d',
  });
}

export function verifyToken(token: string): TokenPayload {
  return jwt.verify(token, config.jwtSecretKey) as TokenPayload;
}
