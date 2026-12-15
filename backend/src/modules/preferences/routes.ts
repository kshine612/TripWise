import { Router } from 'express';
import { db } from '../../core/database';
import { notFound } from '../../core/exceptions';
import { handle, idParam, parse } from '../../dependencies';
import { userPreferences } from '../../schemas';

export const preferences = Router();
const requireUser = async (id: number) => { if (!(await db('users').where({ id }).first())) throw notFound('User'); };

preferences.put('/users/:id/preferences', handle(async (req) => {
  const id = idParam(req.params.id); await requireUser(id);
  const b = parse(userPreferences, req.body);
  await db.transaction(async (trx) => {
    await trx('user_preferences').insert({ user_id: id, interests: JSON.stringify(b.interests), weights: JSON.stringify(b.weights ?? null), preferences: JSON.stringify(b.preferences ?? null) }).onConflict('user_id').merge();
    await trx('preference_weights').where({ user_id: id }).del();
    const w = Object.entries(b.weights ?? {});
    if (w.length) await trx('preference_weights').insert(w.map(([factor, weight]) => ({ user_id: id, factor, weight })));
  });
  return db('user_preferences').where({ user_id: id }).first();
}));
preferences.get('/users/:id/preferences', handle(async (req) => {
  const id = idParam(req.params.id); await requireUser(id);
  return (await db('user_preferences').where({ user_id: id }).first()) ?? { user_id: id, interests: {}, weights: null, preferences: null };
}));
