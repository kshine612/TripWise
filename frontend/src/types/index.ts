// The API contract is shared with the backend; these are type-only imports.
export type * from '../../../backend/src/models/types';
export type { Member, GroupOption } from '../../../backend/src/engines/group_engine';
import type { Itinerary, TripRequest } from '../../../backend/src/models/types';

export type SavedItinerary = Itinerary & { id: number; tripId: number };
export interface Comparison {
  current: { label: string; cost: number; score: number }; proposed: { label: string; cost: number; score: number };
  extraCost: number; extraScore: number; incrementalPer100: number | null; threshold: number; affordable: boolean; worthwhile: boolean;
  opportunityCost: string | null; remainingCurrent: number; remainingProposed: number; reason: string;
}
export interface Trip {
  id: number; code: string; status: string; budget: number; request: TripRequest; created_at: string; itineraries: SavedItinerary[];
  comparison: { upgrade: Comparison | null; extraSpend: Comparison | null; notices: string[]; infeasibility: string[] } | null;
}
