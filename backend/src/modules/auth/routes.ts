import { Router } from 'express';
import { z } from 'zod';
import { clearSession, hashPassword, me, requireAuth, setSession, throttle, verifyPassword } from '../../core/auth';
import { db } from '../../core/database';
import { AppError, notFound } from '../../core/exceptions';
import { handle, parse } from '../../dependencies';
import { createUser, userByEmail } from '../../repositories/tripRepository';

export const auth = Router();
const credentials = z.object({ email: z.email().max(200), password: z.string().min(8, 'Use at least 8 characters').max(128) });
export const register = z.object({ name: z.string().trim().min(1).max(80) }).extend(credentials.shape);
const publicUser = (u: { id: number; name: string; email: string }) => ({ id: u.id, name: u.name, email: u.email });

const signUp = handle(async (req, res) => {
  const b = parse(register, req.body);
  if (await userByEmail(b.email)) throw new AppError(409, 'An account with this email already exists');
  const user = await createUser(b.name, b.email, await hashPassword(b.password)).catch((e) => { if (e.code === '23505') throw new AppError(409, 'An account with this email already exists'); throw e; });
  setSession(req, res, user.id);
  res.status(201); return publicUser(user);
});
auth.post('/auth/register', signUp);
auth.post('/users', signUp); // blueprint endpoint: creating a user means registering

auth.post('/auth/login', handle(async (req, res) => {
  const b = parse(credentials, req.body);
  const key = `${req.ip}|${b.email.toLowerCase()}`;
  throttle.check(key);
  const user = await userByEmail(b.email);
  if (!(await verifyPassword(b.password, user?.password_hash ?? null)) || !user) { throttle.fail(key); throw new AppError(401, 'Wrong email or password'); }
  throttle.clear(key);
  setSession(req, res, user.id);
  return publicUser(user);
}));
auth.post('/auth/logout', handle(async (_req, res) => { clearSession(res); res.status(204).end(); }));

export const account = Router();
account.get('/auth/me', handle(async (req) => {
  const u = await db('users').where({ id: me(req) }).first();
  if (!u) throw new AppError(401, 'Please sign in');
  return publicUser(u);
}));
