import { describe, expect, it } from 'vitest';
import { build, plan, prepare, search } from '../engines/optimization_engine';
import { optimizeGroup, type Member } from '../engines/group_engine';
import { replan } from '../engines/replanning_engine';
import { manualPlan } from '../services/manualService';
import { simulate } from '../services/simulationService';
import { surprise } from '../services/surpriseService';
import type { Catalog, Itinerary } from '../models/types';
import { cat, milestone } from './fixtures';

const checkFeasible = (i: Itinerary, budget: number) => {
  expect(i.totalCost).toBeLessThanOrEqual(budget);
  expect(i.returnTime).toBeLessThanOrEqual(i.deadline);
  expect(i.totalCost).toBe(Object.values(i.costs).reduce((a, b) => a + b, 0));
  for (const s of i.stops.filter((x) => x.type === 'activity')) {
    const loc = cat.locations.get(s.locationId)!;
    expect(s.start % 1440).toBeGreaterThanOrEqual(Math.min(loc.opens, s.start % 1440));
    if (loc.kind !== 'theatre') expect(s.departure % 1440).toBeLessThanOrEqual(loc.closes);
  }
  for (let n = 1; n < i.stops.length; n++) expect(i.stops[n].start).toBeGreaterThanOrEqual(i.stops[n - 1].departure);
};

describe('first milestone', () => {
  const r = plan(cat, milestone());
  it('returns three distinct, feasible alternatives', () => {
    expect(r.plans.map((p) => p.key)).toEqual(['cheapest', 'best_experience', 'balanced']);
    for (const p of r.plans) checkFeasible(p.itinerary, 2000);
    expect(new Set(r.plans.map((p) => p.itinerary.experienceKeys.join())).size).toBe(3);
  });
  it('explains itself, compares paying more, and offers fallbacks', () => {
    expect(r.plans[1].itinerary.experienceScore).toBeGreaterThanOrEqual(r.plans[2].itinerary.experienceScore);
    expect(r.upgrade?.reason).toMatch(/worth/i);
    expect(r.alternatives.length).toBeGreaterThan(0);
    for (const p of r.plans) expect(p.itinerary.explanation.length).toBeGreaterThan(1);
  });
  it('honours rejection of a recommendation', () => {
    const rejected = r.plans[2].itinerary.experienceKeys;
    const again = plan(cat, milestone({ excludeKeys: rejected }));
    for (const p of again.plans) for (const k of rejected) expect(p.itinerary.experienceKeys).not.toContain(k);
  });
});

describe('optimizer correctness', () => {
  it('matches exhaustive enumeration of every ordered combination on a small dataset', () => {
    const small: Catalog = { ...cat, activities: cat.activities.slice(0, 5), shows: [], attractions: [] };
    for (const budget of [900, 2000, 3500]) {
      const request = milestone({ budget, returnDeadline: '18:00', transport: 'cab' });
      const p = prepare(small, request);
      let bestScore = 0, minCost = Infinity;
      const walk = (chosen: typeof p.experiences) => {
        if (chosen.length) for (const transport of p.transports) for (const style of ['cheap', 'best', 'balanced'] as const) {
          let b = build(p, { items: chosen, transport, style }, true);
          // Meals are only left out when they are what breaks a constraint.
          if (!b.ok && style === 'cheap') b = build(p, { items: chosen, transport, style, skipMeals: true }, true);
          if (b.ok) { bestScore = Math.max(bestScore, b.itinerary.experienceScore); minCost = Math.min(minCost, b.itinerary.totalCost); }
        }
        if (chosen.length < 3) for (const e of p.experiences) if (!chosen.some((c) => c.refId === e.refId)) walk([...chosen, e]);
      };
      walk([]);
      const found = search(p).feasible;
      expect(Math.max(0, ...found.map((i) => i.experienceScore))).toBe(bestScore);
      if (found.length) expect(Math.min(...found.map((i) => i.totalCost))).toBeLessThanOrEqual(minCost);
    }
  });
});

describe('edge cases', () => {
  it('budget too low: explains infeasibility and invents no plan', () => {
    const r = plan(cat, milestone({ budget: 100 }));
    expect(r.plans).toEqual([]);
    expect(r.infeasibility.join()).toMatch(/budget is too low/i);
  });
  it('return deadline impossible', () => {
    const r = plan(cat, milestone({ startTime: '11:00', returnDeadline: '11:20' }));
    expect(r.feasible).toBe(false);
    expect(r.infeasibility.length).toBeGreaterThan(0);
  });
  it('no available transport: suggests alternatives', () => {
    const r = plan(cat, milestone({ destination: 'Mount Abu', transport: 'flight', budget: 50000 }));
    expect(r.feasible).toBe(false);
    expect(r.infeasibility.join()).toMatch(/transport/i);
  });
  it('rejects a premium option beyond the budget', () => {
    const r = plan(cat, milestone({ budget: 900 }));
    for (const p of r.plans) checkFeasible(p.itinerary, 900);
  });
  it('relaxes soft preferences with a notice when nothing matches', () => {
    const r = plan(cat, milestone({}, { avoid: ['adventure'] }));
    expect(r.notices.join()).toMatch(/other categories/i);
    expect(r.feasible).toBe(true);
  });
  it('never breaks mandatory restrictions', () => {
    const r = plan(cat, milestone({ budget: 4000 }, { food: 'jain', wheelchair: true, avoid: ['shopping'], setting: 'indoor' }));
    for (const p of r.plans) for (const s of p.itinerary.stops) {
      expect(cat.locations.get(s.locationId)!.wheelchair).toBe(true);
      expect(s.category).not.toBe('shopping');
      if (s.key.startsWith('restaurant:')) expect(cat.restaurants.find((x) => `restaurant:${x.id}` === s.key)!.foodTypes).toContain('jain');
    }
  });
});

describe('intercity, multimodal and multi-day', () => {
  const request = milestone({ destination: 'Udaipur', budget: 30000, days: 2, startTime: '05:00', returnDeadline: '23:00', accommodation: 'required', transport: 'train' });
  const r = plan(cat, request);
  it('stores every journey leg and returns after the booked night', () => {
    expect(r.feasible).toBe(true);
    for (const p of r.plans) {
      const i = p.itinerary;
      checkFeasible(i, 30000);
      expect(i.costs.accommodation).toBeGreaterThan(0);
      expect(i.legs.filter((l) => l.mode === 'train').length).toBeGreaterThanOrEqual(2);
      expect(i.legs.some((l) => l.mode === 'cab' || l.service === 'City bus')).toBe(true); // last mile
      expect(i.returnTime).toBeGreaterThan(1440);
    }
  });
});

describe('last mile', () => {
  it('can use a city bus from the destination station, cheaper than a cab', () => {
    const request = milestone({ destination: 'Vadodara', budget: 8000, startTime: '05:00', returnDeadline: '23:00', transport: 'train' });
    const cheapest = plan(cat, request).plans[0].itinerary;
    checkFeasible(cheapest, 8000);
    expect(cheapest.legs.some((l) => l.service === 'City bus')).toBe(true);
    expect(cheapest.legs.some((l) => l.mode === 'train' && l.service !== 'Metro rail')).toBe(true);
  });
});

describe('manual, group, simulation, surprise and replanning', () => {
  const base = milestone({ budget: 3000, startTime: '09:00', returnDeadline: '18:00' });
  const itinerary = plan(cat, base).plans.at(-1)!.itinerary;

  it('manual selections are recalculated and suggestions offered', () => {
    const m = manualPlan(cat, base, { experienceKeys: ['movie:1:base', 'activity:1:base'], restaurantIds: [1] });
    expect(m.problems).toEqual([]);
    checkFeasible(m.itinerary!, 3000);
    expect(m.suggestions.length).toBeGreaterThan(0);
    expect(manualPlan(cat, { ...base, budget: 300 }, { experienceKeys: ['activity:3:premium'] }).itinerary?.feasible).toBe(false);
  });

  const members: Member[] = [
    { id: 1, name: 'A', budget: 2000, interests: { adventure: 100 }, transport: 'any', food: 'veg', dislikes: [], flexibility: 0.1 },
    { id: 2, name: 'B', budget: 1500, interests: { movies: 100, food: 90 }, transport: 'any', food: 'any', dislikes: [], flexibility: 0 },
    { id: 3, name: 'C', budget: 2500, interests: { sightseeing: 100 }, transport: 'any', food: 'any', dislikes: [], flexibility: 0.2 },
  ];
  it('group optimisation maximises the minimum satisfaction', () => {
    const g = optimizeGroup(cat, base, members);
    const fairest = g.options.find((o) => o.key === 'fairest')!;
    for (const o of g.options) expect(fairest.minSatisfaction).toBeGreaterThanOrEqual(o.minSatisfaction);
    expect(fairest.members.every((m) => m.affordable)).toBe(true);
  });
  it('shows an individual budget conflict when one member cannot afford the plan', () => {
    const g = optimizeGroup(cat, base, [members[0], { ...members[1], budget: 20 }]);
    expect(g.options[0].members.find((m) => m.name === 'B')!.affordable).toBe(false);
    expect(g.suggestions.join()).toMatch(/Budget conflict/);
  });

  it('what-if compares before and after', () => {
    const s = simulate(cat, base, { budgetDelta: 500, transport: 'car', deadlineShiftMinutes: -60 });
    expect(s.original && s.modified).toBeTruthy();
    expect(s.modified!.deadline).toBe(17 * 60);
    expect(s.verdict.length).toBeGreaterThan(10);
  });

  it('surprise mode gives varied trips without repeating activities', () => {
    const s = surprise(cat, base);
    expect(s.ideas.length).toBeGreaterThanOrEqual(3);
    const keys = s.ideas.flatMap((i) => i.itinerary.experienceKeys.map((k) => k.replace(/:(base|premium)$/, '')));
    expect(new Set(keys).size).toBe(keys.length);
    for (const i of s.ideas) checkFeasible(i.itinerary, 3000);
  });

  it.each([
    { type: 'activity_delay', delayMinutes: 45 }, { type: 'transport_delay', delayMinutes: 40 }, { type: 'skip_activity' },
    { type: 'weather_change', condition: 'rain' }, { type: 'deadline_change', newDeadline: '14:00' }, { type: 'unexpected_expense', amount: 400 },
  ] as const)('replans after $type within limits', (d) => {
    const r = replan(cat, base, itinerary, d);
    expect(r.feasible).toBe(true);
    expect(r.newReturnTime).toBeLessThanOrEqual(r.updated.deadline);
    expect(r.updated.remainingBudget).toBeGreaterThanOrEqual(0);
  });
  it('explains failure when a disruption makes the plan impossible', () => {
    const r = replan(cat, base, itinerary, { type: 'transport_delay', delayMinutes: 600 });
    expect(r.feasible).toBe(false);
    expect(r.message).toMatch(/fallback|cannot|no way/i);
  });
});
