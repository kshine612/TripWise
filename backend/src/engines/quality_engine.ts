/** Trip Quality Score: Q = 0.30E + 0.20B + 0.15T + 0.15X + 0.10D + 0.10R (weights personalisable). */
import type { QualityBreakdown, QualityWeights } from '../models/types';
import { normaliseWeights } from './experience_engine';

export const QUALITY_WEIGHTS: QualityWeights = { E: 0.3, B: 0.2, T: 0.15, X: 0.15, D: 0.1, R: 0.1 };

export const band = (q: number) => q >= 90 ? 'Excellent' : q >= 80 ? 'Very good' : q >= 70 ? 'Good' : q >= 60 ? 'Moderate' : 'Consider alternatives';

export interface QualityInput {
  preference: number; budget: number; cost: number; activityMinutes: number; travelMinutes: number; waitMinutes: number;
  itemQuality: number[]; categories: string[]; reliability: number;
}

export function qualityScore(i: QualityInput, feasible: boolean, weights?: Partial<QualityWeights>): QualityBreakdown {
  const clamp = (v: number) => Math.round(Math.max(0, Math.min(100, v)));
  const busy = i.activityMinutes + i.travelMinutes + i.waitMinutes;
  const parts = {
    E: clamp(i.preference),
    // Within budget scores 60+, rising to 100 when a quarter or more is left over.
    B: clamp(i.cost > i.budget ? 0 : 60 + 40 * Math.min(1, (i.budget - i.cost) / (0.25 * i.budget || 1))),
    // Full marks when three quarters of the occupied time is spent on experiences.
    T: clamp(busy ? (i.activityMinutes / busy / 0.75) * 100 : 0),
    X: clamp(i.itemQuality.length ? i.itemQuality.reduce((a, b) => a + b, 0) / i.itemQuality.length : 0),
    D: clamp(i.categories.length ? (new Set(i.categories).size / i.categories.length) * 100 : 0),
    R: clamp(i.reliability * 100),
  };
  const w = normaliseWeights(QUALITY_WEIGHTS, weights);
  const total = clamp((Object.keys(parts) as (keyof QualityWeights)[]).reduce((s, k) => s + w[k] * parts[k], 0));
  return { ...parts, total, band: feasible ? band(total) : 'Infeasible' };
}
