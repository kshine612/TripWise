import { Router } from 'express';
import { me } from '../../core/auth';
import { db } from '../../core/database';
import { notFound } from '../../core/exceptions';
import { handle, idParam } from '../../dependencies';

/** Account data is private: you can only read your own. (Creating a user is POST /users in the auth module.) */
export const users = Router();
users.get('/users/:id', handle(async (req) => {
  if (idParam(req.params.id) !== me(req)) throw notFound('User');
  const u = await db('users').where({ id: me(req) }).first();
  if (!u) throw notFound('User');
  return { id: u.id, name: u.name, email: u.email };
}));
