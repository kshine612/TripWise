/** API integration tests. Needs PostgreSQL: run with TEST_DATABASE_URL pointing at a throwaway database. */
import { execSync } from 'node:child_process';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { milestone } from './fixtures';

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('REST API', () => {
  let api: ReturnType<typeof request>, close: () => Promise<void>;
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    execSync('npm run db:setup', { env: { ...process.env, DATABASE_URL: url }, stdio: 'ignore' });
    const { createApp } = await import('../app');
    const { db } = await import('../core/database');
    api = request(createApp()); close = () => db.destroy();
  }, 60000);
  afterAll(async () => { await close(); });

  it('serves every discovery endpoint', async () => {
    for (const p of ['hotels', 'activities', 'theatres', 'restaurants', 'attractions', 'cities', 'experiences', 'locations/nearby?lat=23.03&lng=72.56']) {
      const r = await api.get(`/api/v1/${p}`);
      expect(r.status, p).toBe(200);
      expect(r.body.length).toBeGreaterThan(0);
    }
  });
  it('validates input', async () => {
    const r = await api.post('/api/v1/planner/auto').send({ budget: -1 });
    expect(r.status).toBe(400);
    expect(r.body.details.length).toBeGreaterThan(0);
  });
  it('manages users and preferences', async () => {
    const u = (await api.post('/api/v1/users').send({ name: 'Demo', email: 'demo@example.com' })).body;
    expect((await api.put(`/api/v1/users/${u.id}/preferences`).send({ interests: { adventure: 90 }, weights: { preference: 0.5 } })).status).toBe(200);
    expect((await api.get(`/api/v1/users/${u.id}/preferences`)).body.interests.adventure).toBe(90);
  });
  it('plans, saves, edits, replans and simulates', async () => {
    const body = milestone({ budget: 3000, startTime: '09:00', returnDeadline: '18:00' });
    const planned = (await api.post('/api/v1/planner/auto').send(body)).body;
    const chosen = planned.plans.at(-1).itinerary;
    expect((await api.get(`/api/v1/itineraries/${chosen.id}`)).body.totalCost).toBe(chosen.totalCost);
    expect((await api.get(`/api/v1/trips/${planned.tripId}`)).body.itineraries.length).toBeGreaterThanOrEqual(3);
    const edited = await api.put(`/api/v1/itineraries/${chosen.id}`).send({ experienceKeys: ['activity:1:base'] });
    expect(edited.body.experienceKeys).toEqual(['activity:1:base']);
    const disrupted = await api.post('/api/v1/replanning/disrupt').send({ itineraryId: chosen.id, disruption: { type: 'activity_delay', delayMinutes: 45 } });
    expect(disrupted.status).toBe(200);
    const applied = await api.post('/api/v1/replanning/optimize').send({ itineraryId: chosen.id, disruption: { type: 'skip_activity' } });
    expect(applied.body.updated.id).not.toBe(chosen.id);
    const sim = (await api.post('/api/v1/simulations').send({ request: body, changes: { budgetDelta: 500 } })).body;
    expect((await api.get(`/api/v1/simulations/${sim.id}`)).body.verdict).toBe(sim.verdict);
    expect((await api.delete(`/api/v1/trips/${planned.tripId}`)).status).toBe(204);
  }, 60000);
  it('never issues an invite code that looks like a trip id', async () => {
    const { newCode } = await import('../repositories/tripRepository');
    for (let i = 0; i < 2000; i++) expect(newCode()).toMatch(/^T[0-9A-F]{7}$/);
  });
  it('runs the group flow: create, join by code, optimise, vote, split', async () => {
    const g = (await api.post('/api/v1/groups').send({ request: milestone({ budget: 6000, startTime: '09:00', returnDeadline: '19:00' }), owner: { name: 'A', budget: 2000, interests: { adventure: 100 } } })).body;
    await api.post(`/api/v1/groups/${g.code}/members`).send({ name: 'B', budget: 1500, interests: { movies: 100 } });
    const joined = (await api.get(`/api/v1/groups/${g.code}`)).body;
    expect(joined.members.length).toBe(2);
    await api.put(`/api/v1/groups/${g.id}/preferences`).send({ memberId: joined.members[1].id, preferences: { budget: 1800 } });
    const o = (await api.post(`/api/v1/groups/${g.id}/optimize`)).body;
    const optionId = o.options[0].itinerary.id;
    const voted = (await api.post(`/api/v1/groups/${g.id}/vote`).send({ memberId: joined.members[0].id, optionId })).body;
    expect(voted.options.find((x: { id: number }) => x.id === optionId).votes).toBe(1);
    const e = (await api.get(`/api/v1/groups/${g.id}/expenses`)).body;
    expect(e.shares.reduce((s: number, x: { total: number }) => s + x.total, 0)).toBe(e.total);
    expect(e.shares[1].budget).toBe(1800);
  }, 60000);
  it('covers the remaining intelligence, transport and surprise endpoints', async () => {
    const body = milestone();
    const a = { name: 'Home', lat: 23.03, lng: 72.56, city: 'Ahmedabad' }, b = { name: 'Far', lat: 24.58, lng: 73.71, city: 'Udaipur' };
    const calls: [string, object][] = [
      ['experience/evaluate', { request: body, keys: ['activity:1:base'] }], ['experience/compare', { request: body, a: ['movie:1:base', 'activity:1:base'], b: ['activity:1:premium'] }],
      ['optimizer/generate', body], ['optimizer/rank', { request: body }], ['quality/evaluate', { preference: 90, budget: 100, cost: 50, activityMinutes: 60, travelMinutes: 10, waitMinutes: 0, itemQuality: [80], categories: ['food'], reliability: 0.9 }],
      ['budget/estimate', { budget: 5000, people: 2, nights: 1, hotelId: 1, activityCosts: [300] }], ['transport/estimate', { from: a, to: b, people: 2, mode: 'train' }], ['transport/compare', { from: a, to: b, people: 2 }],
      ['routes/calculate', { start: a, stops: [b] }], ['planner/manual', { request: body, selections: { experienceKeys: ['activity:1:base'] } }], ['planner/validate', { request: body, selections: { experienceKeys: ['activity:1:base'] } }], ['planner/surprise', body],
    ];
    for (const [p, payload] of calls) expect((await api.post(`/api/v1/${p}`).send(payload)).status, p).toBe(200);
  }, 60000);
});
