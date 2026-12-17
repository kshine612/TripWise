import { randomBytes } from 'node:crypto';
import { db } from '../core/database';
import { notFound } from '../core/exceptions';
import type { TripRequest } from '../models/types';
import type { Member } from '../engines/group_engine';

/** Starts with a letter so an invite code can never be mistaken for a numeric trip id. */
export const newCode = () => `T${randomBytes(4).toString('hex').slice(0, 7).toUpperCase()}`;
const columns = (r: TripRequest) => ({ budget: Math.round(r.budget), start_time: `${r.date} ${r.startTime}`, deadline: `day ${r.days} ${r.returnDeadline}`, request: JSON.stringify(r) });

export async function createTrip(request: TripRequest, creatorId?: number, status = 'draft') {
  const [row] = await db('trips').insert({ ...columns(request), creator_id: creatorId ?? null, status, code: newCode() }).returning('*');
  return row;
}
export async function getTrip(id: number) {
  const row = await db('trips').where({ id }).first();
  if (!row) throw notFound('Trip');
  return row;
}
/** A group can be addressed by numeric trip id or by its invite code. */
export async function findGroup(idOrCode: string) {
  const row = /^\d{1,9}$/.test(idOrCode) ? await db('trips').where({ id: Number(idOrCode) }).first() : await db('trips').where({ code: idOrCode.toUpperCase() }).first();
  if (!row) throw notFound('Group');
  return row;
}
export async function grantAccess(tripId: number, userId: number) {
  await db('trip_access').insert({ trip_id: tripId, user_id: userId }).onConflict(['trip_id', 'user_id']).ignore();
}
/** The trip, if this user created it or joined it. Otherwise it "does not exist" for them. */
export async function getTripFor(id: number, userId: number) {
  const row = await db('trips').where({ id }).first();
  if (!row || (row.creator_id !== userId && !(await db('trip_access').where({ trip_id: id, user_id: userId }).first()))) throw notFound('Trip');
  return row;
}
export async function updateTrip(id: number, request: TripRequest, status?: string) {
  await getTrip(id);
  const [row] = await db('trips').where({ id }).update({ ...columns(request), ...(status ? { status } : {}) }).returning('*');
  return row;
}
export const listTrips = (userId: number) => db('trips').where({ creator_id: userId }).orderBy('id', 'desc').limit(50);
export async function deleteTrip(id: number, userId: number) { if (!(await db('trips').where({ id, creator_id: userId }).del())) throw notFound('Trip'); }

export const userByEmail = (email: string) => db('users').whereRaw('lower(email) = ?', [email.toLowerCase()]).first();
export async function createUser(name: string, email: string, passwordHash: string) {
  const [row] = await db('users').insert({ name, email: email.toLowerCase(), password_hash: passwordHash }).returning(['id', 'name', 'email']);
  return row as { id: number; name: string; email: string };
}

export async function addMember(tripId: number, m: Omit<Member, 'id'> & { email?: string }) {
  return db.transaction(async (trx) => {
    const email = `member-${randomBytes(6).toString('hex')}@trip${tripId}.demo`; // group members entered by someone else are placeholders, never real accounts
    const [u] = await trx('users').insert({ name: m.name, email }).returning('*');
    const count = await trx('trip_members').where({ trip_id: tripId }).count<{ count: number }[]>('* as count');
    const [tm] = await trx('trip_members').insert({ trip_id: tripId, user_id: u.id, role: Number(count[0].count) ? 'member' : 'owner' }).onConflict(['trip_id', 'user_id']).merge(['user_id']).returning('*');
    await trx('member_preferences').insert({ trip_member_id: tm.id, budget: Math.round(m.budget), interests: JSON.stringify(m.interests), constraints: JSON.stringify({ transport: m.transport, food: m.food, dislikes: m.dislikes, flexibility: m.flexibility }) })
      .onConflict('trip_member_id').merge();
    return tm.id as number;
  });
}
export async function members(tripId: number): Promise<(Member & { role: string })[]> {
  const rows = await db('trip_members as tm').join('users as u', 'u.id', 'tm.user_id').join('member_preferences as p', 'p.trip_member_id', 'tm.id')
    .where('tm.trip_id', tripId).orderBy('tm.id').select('tm.id', 'tm.role', 'u.name', 'p.budget', 'p.interests', 'p.constraints');
  return rows.map((r) => ({ id: r.id, role: r.role, name: r.name, budget: r.budget, interests: r.interests, ...r.constraints }));
}
