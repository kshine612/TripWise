import { Router } from 'express';
import { db } from '../../core/database';
import { notFound } from '../../core/exceptions';
import { handle, idParam, parse } from '../../dependencies';
import { user } from '../../schemas';
import { upsertUser } from '../../repositories/tripRepository';

export const users = Router();
users.post('/users', handle(async (req, res) => { const b = parse(user, req.body); res.status(201); return upsertUser(b.name, b.email); }));
users.get('/users/:id', handle(async (req) => { const u = await db('users').where({ id: idParam(req.params.id) }).first(); if (!u) throw notFound('User'); return u; }));
