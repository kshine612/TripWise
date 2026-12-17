import 'dotenv/config';
import { randomBytes } from 'node:crypto';

/** A set secret must be real. With none (or the .env.example placeholder) a random one is used and everyone is signed out on restart. */
function sessionSecret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.startsWith('change-me')) { console.warn('SESSION_SECRET is not set: using a temporary one.'); return randomBytes(32).toString('hex'); }
  if (s.length < 16) throw new Error('SESSION_SECRET must be at least 16 characters');
  return s;
}

export const config = {
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://tripwise:tripwise@localhost:5432/tripwise',
  sessionSecret: sessionSecret(),
  secureCookies: process.env.NODE_ENV === 'production',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
};
