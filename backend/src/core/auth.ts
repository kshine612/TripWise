/** Password hashing, signed session cookies, login throttling. Uses only node:crypto. */
import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { Request, RequestHandler, Response } from 'express';
import { config } from './config';
import { AppError } from './exceptions';

declare global { namespace Express { interface Request { userId?: number } } }

export const COOKIE = 'tw_session';
const WEEK = 7 * 24 * 3600;
const hash = (password: string, salt: Buffer) => new Promise<Buffer>((ok, fail) => scrypt(password, salt, 64, (e, k) => (e ? fail(e) : ok(k))));

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString('base64')}$${(await hash(password, salt)).toString('base64')}`;
}
export async function verifyPassword(password: string, stored: string | null) {
  const [kind, salt, key] = (stored ?? 'scrypt$AAAAAAAAAAAAAAAAAAAAAA==$').split('$');
  const expected = Buffer.from(key ?? '', 'base64');
  const actual = await hash(password, Buffer.from(salt ?? '', 'base64')); // always hash, so unknown emails cost the same time
  return !!stored && kind === 'scrypt' && expected.length === actual.length && timingSafeEqual(expected, actual);
}

const sign = (payload: string) => createHmac('sha256', config.sessionSecret).update(payload).digest('base64url');
export function createToken(userId: number, now = Date.now()) {
  const payload = `${userId}.${Math.floor(now / 1000) + WEEK}`;
  return `${payload}.${sign(payload)}`;
}
export function readToken(token: string | undefined, now = Date.now()): number | null {
  const [id, exp, sig, extra] = (token ?? '').split('.');
  if (!id || !exp || !sig || extra !== undefined) return null;
  const good = Buffer.from(sign(`${id}.${exp}`)), given = Buffer.from(sig);
  if (good.length !== given.length || !timingSafeEqual(good, given) || Number(exp) * 1000 < now) return null;
  return Number.isInteger(Number(id)) ? Number(id) : null;
}

const cookieOf = (req: Request, name: string) => req.headers.cookie?.split(';').map((c) => c.trim().split('=')).find(([k]) => k === name)?.[1];
const secure = (req: Request) => config.secureCookies || req.headers['x-forwarded-proto'] === 'https';
export function setSession(req: Request, res: Response, userId: number) {
  res.cookie(COOKIE, createToken(userId), { httpOnly: true, sameSite: 'lax', secure: secure(req), maxAge: WEEK * 1000, path: '/' });
}
export const clearSession = (res: Response) => { res.clearCookie(COOKIE, { path: '/' }); };

/** Everything after this middleware needs a signed-in user. */
export const requireAuth: RequestHandler = (req, _res, next) => {
  const id = readToken(cookieOf(req, COOKIE));
  if (!id) return next(new AppError(401, 'Please sign in'));
  req.userId = id;
  next();
};
export const me = (req: Request) => req.userId!;

const attempts = new Map<string, { n: number; until: number }>();
/** At most 10 failed sign-ins per address and email per 15 minutes. */
export const throttle = {
  check(key: string) { const a = attempts.get(key); if (a && a.until > Date.now() && a.n >= 10) throw new AppError(429, 'Too many attempts. Try again in a few minutes.'); },
  fail(key: string) {
    if (attempts.size > 5000) for (const [k, v] of attempts) if (v.until < Date.now()) attempts.delete(k);
    const a = attempts.get(key);
    attempts.set(key, a && a.until > Date.now() ? { n: a.n + 1, until: a.until } : { n: 1, until: Date.now() + 15 * 60_000 });
  },
  clear(key: string) { attempts.delete(key); },
};
