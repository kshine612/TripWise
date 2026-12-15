import { Router } from 'express';
import { z } from 'zod';
import { handle, parse } from '../../dependencies';
import { badRequest } from '../../core/exceptions';
import { hotelCost, totalCost } from '../../engines/budget_engine';
import { journey, orderStops, roadDistance, transportChoices, type Node } from '../../engines/route_engine';
import { toMinutes } from '../../engines/time_engine';
import { getCatalog } from '../../repositories/catalogRepository';
import { mode, point } from '../../schemas';
import type { Mode } from '../../models/types';

export const transport = Router();
const leg = z.object({ from: point, to: point, people: z.number().int().min(1).max(20).default(1), departure: z.string().default('09:00'), mode: mode.default('cab') });

async function options(from: Node, to: Node, people: number, departure: string, modes: Mode[]) {
  const cat = await getCatalog(), start = toMinutes(departure), intercity = from.city !== to.city;
  return modes.flatMap((m) => transportChoices(cat, m, intercity, people)).flatMap((t) => {
    const legs = journey({ cat, people, transport: t }, from, to, start);
    if (!legs) return [];
    return [{ mode: t.mode, service: t.option.name, legs, cost: legs.reduce((s, l) => s + l.cost, 0), durationMinutes: legs[legs.length - 1].arrive - start,
      departure: start, arrival: legs[legs.length - 1].arrive, distanceKm: +legs.reduce((s, l) => s + l.distanceKm, 0).toFixed(1),
      carbonKg: +legs.reduce((s, l) => s + l.carbonKg, 0).toFixed(1), reliability: t.option.reliability }];
  });
}

transport.post('/transport/estimate', handle(async (req) => {
  const b = parse(leg, req.body);
  const found = await options(b.from, b.to, b.people, b.departure, [b.mode]);
  if (!found.length) throw badRequest(`No ${b.mode} option exists between these places. Try /transport/compare.`);
  return found[0];
}));
transport.post('/transport/compare', handle(async (req) => {
  const b = parse(leg.omit({ mode: true }), req.body);
  return (await options(b.from, b.to, b.people, b.departure, ['bike', 'car', 'cab', 'bus', 'train', 'flight'])).sort((a, b2) => a.cost - b2.cost);
}));
transport.post('/routes/calculate', handle(async (req) => {
  const b = parse(z.object({ start: point, stops: z.array(point).min(1).max(15) }), req.body);
  const cat = await getCatalog();
  const order = orderStops(b.start, b.stops);
  const path = [b.start, ...order, b.start];
  const segments = path.slice(1).map((to, i) => ({ from: path[i].name, to: to.name, distanceKm: +roadDistance(cat, path[i], to).toFixed(2) }));
  return { order, segments, totalKm: +segments.reduce((s, x) => s + x.distanceKm, 0).toFixed(2) };
}));
transport.post('/budget/estimate', handle(async (req) => {
  const b = parse(z.object({ budget: z.number().positive(), people: z.number().int().min(1).default(1), nights: z.number().int().min(0).default(0), hotelId: z.number().int().optional(),
    activityCosts: z.array(z.number().min(0)).default([]), mealCosts: z.array(z.number().min(0)).default([]), transportCost: z.number().min(0).default(0), otherCost: z.number().min(0).default(0) }), req.body);
  const cat = await getCatalog();
  const hotel = cat.hotels.find((h) => h.id === b.hotelId);
  if (b.hotelId && !hotel) throw badRequest('Unknown hotel');
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0) * b.people;
  const costs = { accommodation: hotel ? hotelCost(hotel, b.people, b.nights) : 0, activities: sum(b.activityCosts), food: sum(b.mealCosts), transport: b.transportCost, other: b.otherCost };
  const total = totalCost(costs);
  return { costs, total, perPerson: Math.ceil(total / b.people), remaining: b.budget - total, withinBudget: total <= b.budget };
}));
