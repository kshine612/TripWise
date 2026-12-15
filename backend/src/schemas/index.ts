/** Request validation (zod plays the role Pydantic had in the blueprint). */
import { z } from 'zod';
import { CATEGORIES } from '../models/types';

export const category = z.enum(CATEGORIES as [typeof CATEGORIES[number], ...typeof CATEGORIES]);
export const mode = z.enum(['bike', 'car', 'cab', 'bus', 'train', 'flight']);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');
const interests = z.partialRecord(category, z.number().min(0).max(100));
const unit = z.number().min(0).max(1);

export const point = z.object({ name: z.string().min(1).max(120), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), city: z.string().min(1) });
export const advanced = z.object({
  maxDistanceKm: z.number().positive().optional(), setting: z.enum(['any', 'indoor', 'outdoor']).default('any'),
  food: z.enum(['any', 'veg', 'jain', 'nonveg']).default('any'), minComfort: z.number().int().min(1).max(5).default(1),
  maxIntensity: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(3), wheelchair: z.boolean().default(false),
  spendingStyle: z.enum(['frugal', 'balanced', 'premium']).default('balanced'), premiumWillingness: unit.default(0.5),
  pace: z.enum(['relaxed', 'normal', 'packed']).default('normal'), avoid: z.array(category).default([]),
});

export const tripRequest = z.object({
  origin: point, destination: z.string().nullable().default(null), budget: z.number().positive().max(10_000_000),
  people: z.number().int().min(1).max(20), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), startTime: time, returnDeadline: time,
  days: z.number().int().min(1).max(4).default(1), interests: interests.default({}), transport: z.union([mode, z.literal('any')]).default('any'),
  accommodation: z.enum(['required', 'optional', 'none']).default('none'), mode: z.enum(['auto', 'manual']).default('auto'),
  advanced: advanced.prefault({}), weights: z.record(z.string(), z.number().min(0)).optional(), qualityWeights: z.record(z.string(), z.number().min(0)).optional(),
  excludeKeys: z.array(z.string()).optional(), userId: z.number().int().optional(),
});

export const selections = z.object({ experienceKeys: z.array(z.string()).max(12), hotelId: z.number().int().optional(), transportMode: mode.optional(), restaurantIds: z.array(z.number().int()).max(8).optional() });
export const changes = z.object({
  budgetDelta: z.number().optional(), startShiftMinutes: z.number().int().optional(), deadlineShiftMinutes: z.number().int().optional(),
  peopleDelta: z.number().int().optional(), transport: z.union([mode, z.literal('any')]).optional(),
  replaceActivity: z.object({ removeKey: z.string().optional(), addCategory: category }).optional(), hotelUpgrade: z.boolean().optional(),
});
export const disruption = z.object({
  type: z.enum(['activity_delay', 'transport_delay', 'cancelled_show', 'restaurant_unavailable', 'unexpected_expense', 'weather_change', 'skip_activity', 'deadline_change']),
  stopIndex: z.number().int().min(0).optional(), delayMinutes: z.number().int().min(1).max(600).optional(), amount: z.number().min(0).optional(),
  newDeadline: time.optional(), condition: z.enum(['rain', 'heat']).optional(),
});
export const user = z.object({ name: z.string().min(1).max(80), email: z.email() });
export const userPreferences = z.object({ interests, weights: z.record(z.string(), z.number().min(0)).optional(), preferences: z.record(z.string(), z.unknown()).optional() });
export const member = z.object({
  name: z.string().min(1).max(80), email: z.email().optional(), budget: z.number().positive(), interests: interests.default({}),
  transport: z.union([mode, z.literal('any')]).default('any'), food: z.enum(['any', 'veg', 'jain', 'nonveg']).default('any'),
  dislikes: z.array(category).default([]), flexibility: unit.default(0),
});
