import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../core/database';
import { badRequest, notFound } from '../../core/exceptions';
import { handle, parse } from '../../dependencies';
import { optimizeGroup, splitExpenses } from '../../engines/group_engine';
import { getCatalog } from '../../repositories/catalogRepository';
import { getItinerary, itinerariesFor, saveItinerary } from '../../repositories/itineraryRepository';
import { addMember, createTrip, findGroup, getTripFor, grantAccess, members, updateTrip } from '../../repositories/tripRepository';
import { me } from '../../core/auth';
import { member, tripRequest } from '../../schemas';

export const groups = Router();
const param = (v: unknown) => String(v);

/** A group is opened by its invite code (which also grants access) or, once you have access, by id. */
async function open(idOrCode: string, userId: number) {
  const trip = await findGroup(idOrCode);
  if (/^\d+$/.test(idOrCode)) await getTripFor(trip.id, userId); else await grantAccess(trip.id, userId);
  return trip;
}
async function view(idOrCode: string, userId: number) {
  const trip = await open(idOrCode, userId);
  const options = (await itinerariesFor(trip.id)).filter((i) => ['fairest', 'average', 'affordable'].includes(i.type));
  const votes = await db('trip_votes').where({ trip_id: trip.id });
  return { id: trip.id, code: trip.code, request: trip.request, members: await members(trip.id),
    options: options.map((o) => ({ ...o, votes: votes.filter((v) => v.option_id === o.id).reduce((s, v) => s + v.vote, 0), voters: votes.filter((v) => v.option_id === o.id && v.vote > 0).map((v) => v.member_id) })) };
}

groups.post('/groups', handle(async (req, res) => {
  const b = parse(z.object({ request: tripRequest, owner: member.optional() }), req.body);
  const trip = await createTrip(b.request, me(req), 'group');
  if (b.owner) await addMember(trip.id, b.owner);
  res.status(201); return view(String(trip.id), me(req));
}));
groups.get('/groups/:id', handle(async (req) => view(param(req.params.id), me(req))));
groups.post('/groups/:id/members', handle(async (req, res) => {
  const trip = await open(param(req.params.id), me(req));
  if ((await members(trip.id)).length >= 20) throw badRequest('A group can have at most 20 members.');
  const memberId = await addMember(trip.id, parse(member, req.body));
  res.status(201); return { memberId, ...(await view(String(trip.id), me(req))) };
}));
/** Update one member's preferences, or the shared trip settings. */
groups.put('/groups/:id/preferences', handle(async (req) => {
  const trip = await open(param(req.params.id), me(req));
  const b = parse(z.object({ memberId: z.number().int().optional(), preferences: member.partial().optional(), request: tripRequest.optional(),
    individualCost: z.object({ optionId: z.number().int(), memberId: z.number().int(), amount: z.number().int().min(0) }).optional() }), req.body);
  if (b.individualCost) { // a cost one member pays alone (optional activity, personal purchase)
    const { optionId, memberId, amount } = b.individualCost;
    const n = await db('expense_shares').where({ itinerary_id: optionId, member_id: memberId }).whereIn('itinerary_id', db('itineraries').select('id').where({ trip_id: trip.id })).update({ individual: amount });
    if (!n) throw notFound('Expense share');
  }
  if (b.request) await updateTrip(trip.id, b.request);
  if (b.memberId) {
    const current = (await members(trip.id)).find((m) => m.id === b.memberId);
    if (!current) throw notFound('Member');
    const next = { ...current, ...Object.fromEntries(Object.entries(b.preferences ?? {}).filter(([k]) => k in (req.body.preferences ?? {}))) };
    await db('member_preferences').where({ trip_member_id: b.memberId }).update({ budget: Math.round(next.budget), interests: JSON.stringify(next.interests), constraints: JSON.stringify({ transport: next.transport, food: next.food, dislikes: next.dislikes, flexibility: next.flexibility }) });
  }
  return view(String(trip.id), me(req));
}));
groups.post('/groups/:id/optimize', handle(async (req) => {
  const trip = await open(param(req.params.id), me(req));
  const list = await members(trip.id);
  if (list.length < 2) throw badRequest('Add at least two members before optimising for the group.');
  const result = optimizeGroup(await getCatalog(), trip.request, list);
  await db('itineraries').where({ trip_id: trip.id }).del(); // old options and their votes are obsolete
  for (const o of result.options) {
    const id = await saveItinerary(trip.id, o.itinerary);
    Object.assign(o.itinerary, { id, tripId: trip.id });
    await db('expense_shares').insert(splitExpenses(o.itinerary.totalCost, list).map((s) => ({ itinerary_id: id, member_id: s.memberId, shared: s.shared, individual: s.individual })));
  }
  return result;
}));
groups.post('/groups/:id/vote', handle(async (req) => {
  const trip = await open(param(req.params.id), me(req));
  const b = parse(z.object({ memberId: z.number().int(), optionId: z.number().int(), vote: z.number().int().min(-1).max(1).default(1) }), req.body);
  if (!(await members(trip.id)).some((m) => m.id === b.memberId)) throw notFound('Member');
  if ((await getItinerary(b.optionId)).tripId !== trip.id) throw notFound('Option');
  await db('trip_votes').insert({ trip_id: trip.id, member_id: b.memberId, option_id: b.optionId, vote: b.vote }).onConflict(['member_id', 'option_id']).merge();
  return view(String(trip.id), me(req));
}));
/** Shared and individual costs for the leading option (or ?optionId=). */
groups.get('/groups/:id/expenses', handle(async (req) => {
  const trip = await open(param(req.params.id), me(req));
  const v = await view(String(trip.id), me(req));
  const chosen = req.query.optionId ? v.options.find((o) => o.id === Number(req.query.optionId)) : [...v.options].sort((a, b) => b.votes - a.votes)[0];
  if (!chosen) throw badRequest('Optimise the group first.');
  const rows = await db('expense_shares').where({ itinerary_id: chosen.id });
  return { optionId: chosen.id, total: chosen.totalCost + rows.reduce((s, r) => s + r.individual, 0), sharedPlanCost: chosen.totalCost, shares: v.members.map((m) => {
    const r = rows.find((x) => x.member_id === m.id);
    const total = (r?.shared ?? 0) + (r?.individual ?? 0);
    return { memberId: m.id, name: m.name, shared: r?.shared ?? 0, individual: r?.individual ?? 0, total, budget: m.budget, overBudgetBy: Math.max(0, total - Math.round(m.budget * (1 + m.flexibility))) };
  }) };
}));
