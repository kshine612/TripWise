import { describe, expect, it } from 'vitest';
import { cabFare, fuelCost, hotelCost, surchargeRate, validateBudget, vehicleCost } from '../engines/budget_engine';
import { bestCombination, comboScore, compareUpgrade, DEFAULT_WEIGHTS, weightedScore } from '../engines/experience_engine';
import { splitExpenses } from '../engines/group_engine';
import { qualityScore } from '../engines/quality_engine';
import { haversine, orderStops, shortestPath, type Graph } from '../engines/route_engine';
import { fitWindow } from '../engines/time_engine';
import { cat } from './fixtures';

const option = (name: string) => cat.transportOptions.find((o) => o.name === name)!;

describe('transport and accommodation costs', () => {
  it('fuel = distance / mileage × price', () => expect(fuelCost(90, 45, 96)).toBe(192));
  it('personal vehicle adds tolls and parking per vehicle', () => {
    expect(vehicleCost(150, option('Own petrol car'), 4, true, 1)).toBe(Math.round(150 / 15 * 96 + 150 * 1.4 + 50));
    expect(vehicleCost(45, option('Own motorbike'), 3, false, 0)).toBe(2 * 96);
  });
  it('cab = base + km × rate + waiting, plus surcharges', () => {
    expect(cabFare(10, option('Mini cab'), 2, 12 * 60, false)).toBe(60 + 130 + 6);
    expect(cabFare(10, option('Mini cab'), 2, 23 * 60 + 30, false)).toBe(Math.round(196 * 1.25));
    expect(surchargeRate(9 * 60)).toBe(0.1);
  });
  it('hotel = rooms × price × nights', () => expect(hotelCost({ roomPrice: 1500, capacity: 2 }, 5, 2)).toBe(9000));
  it('budget validation', () => {
    const costs = { accommodation: 0, transport: 300, food: 400, activities: 1500, other: 0 };
    expect(validateBudget(costs, 2000)).toEqual({ total: 2200, remaining: -200, withinBudget: false });
  });
});

describe('experience value engine', () => {
  it('E = Σ wᵢsᵢ with weights summing to 1', () => {
    expect(Object.values(DEFAULT_WEIGHTS).reduce((a, b) => a + b)).toBeCloseTo(1);
    expect(weightedScore({ preference: 100, quality: 90, uniqueness: 80, group: 70, duration: 60, convenience: 50 }, DEFAULT_WEIGHTS)).toBeCloseTo(81.5);
  });
  it('blueprint example: ₹500 more for 25 points is worthwhile', () => {
    const r = compareUpgrade({ label: 'Movie + trampoline', cost: 1000, score: 65 }, { label: 'Premium trampoline', cost: 1500, score: 90 }, 2000);
    expect(r).toMatchObject({ extraCost: 500, extraScore: 25, incrementalPer100: 5, worthwhile: true, remainingProposed: 500 });
  });
  it('says when paying extra is not worthwhile or not affordable', () => {
    expect(compareUpgrade({ label: 'A', cost: 1000, score: 80 }, { label: 'B', cost: 1500, score: 82 }, 2000).worthwhile).toBe(false);
    expect(compareUpgrade({ label: 'A', cost: 1000, score: 60 }, { label: 'B', cost: 2500, score: 95 }, 2000).affordable).toBe(false);
  });
  it('dynamic programming matches exhaustive enumeration', () => {
    let seed = 3; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
    for (let trial = 0; trial < 60; trial++) {
      const items = Array.from({ length: 9 }, (_, i) => ({ key: `k${i}`, refType: 'activity', refId: i % 7, price: 50 * (1 + Math.floor(rnd() * 16)), score: 40 + Math.floor(rnd() * 60) }));
      const budget = 200 + Math.floor(rnd() * 1500);
      let brute = -1;
      for (let mask = 1; mask < 1 << items.length; mask++) {
        const pick = items.filter((_, i) => mask & (1 << i));
        if (pick.length > 3 || new Set(pick.map((p) => p.refId)).size < pick.length || pick.reduce((s, p) => s + p.price, 0) > budget) continue;
        brute = Math.max(brute, comboScore(pick));
      }
      expect(bestCombination(items, budget, 3)?.score ?? -1).toBe(brute);
    }
  });
});

describe('route, time, quality and group helpers', () => {
  it('haversine distance Ahmedabad–Vadodara is about 100 km', () => expect(haversine({ lat: 23.0225, lng: 72.5714 }, { lat: 22.3072, lng: 73.1812 })).toBeCloseTo(101, -1));
  it('Dijkstra and A* find the shortest path', () => {
    const g: Graph = new Map([[1, [{ to: 2, weight: 4 }, { to: 3, weight: 1 }]], [3, [{ to: 2, weight: 1 }]], [2, [{ to: 4, weight: 2 }]]]);
    expect(shortestPath(g, 1, 4)).toEqual({ distance: 4, path: [1, 3, 2, 4] });
    expect(shortestPath(g, 1, 4, () => 0)!.distance).toBe(4);
    expect(shortestPath(g, 4, 1)).toBeNull();
  });
  it('nearest neighbour + 2-opt orders stops along the way', () => {
    const p = (n: number) => ({ lat: 23 + n / 100, lng: 72, n });
    expect(orderStops(p(0), [p(3), p(1), p(2)], p(4)).map((x) => x.n)).toEqual([1, 2, 3]);
  });
  it('rejects a visit that would run past closing time', () => {
    const loc = { ...[...cat.locations.values()][0], opens: 600, closes: 1080 };
    expect(fitWindow(loc, 500, 120)).toBe(600);
    expect(fitWindow(loc, 1000, 120)).toBeNull();
    expect(fitWindow(loc, 700, 135, [570, 765])).toBe(765);
    expect(fitWindow(loc, 800, 135, [570, 765])).toBeNull();
  });
  it('Trip Quality Score uses the 30/20/15/15/10/10 weights', () => {
    const q = qualityScore({ preference: 100, budget: 1000, cost: 700, activityMinutes: 300, travelMinutes: 60, waitMinutes: 0, itemQuality: [80, 90], categories: ['adventure', 'food'], reliability: 0.9 }, true);
    expect(q.total).toBe(Math.round(0.3 * q.E + 0.2 * q.B + 0.15 * q.T + 0.15 * q.X + 0.1 * q.D + 0.1 * q.R));
    expect(q.band).toBe('Excellent');
  });
  it('splits expenses without losing a rupee', () => {
    const s = splitExpenses(1000, [{ id: 1 }, { id: 2 }, { id: 3 }], { 2: 100 });
    expect(s.map((x) => x.total)).toEqual([300, 400, 300]);
  });
});
