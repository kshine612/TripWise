/** Domain types shared by the engines. Money is INR; times are minutes from 00:00 of day 1. */
export type Category = 'adventure'|'movies'|'food'|'shopping'|'sightseeing'|'nature'|'photography'|'culture'|'gaming'|'wellness';
export const CATEGORIES: Category[] = ['adventure','movies','food','shopping','sightseeing','nature','photography','culture','gaming','wellness'];
export type Mode = 'bike'|'car'|'cab'|'bus'|'train'|'flight';
export type FoodPref = 'any'|'veg'|'jain'|'nonveg';

export interface Location {
  id: number; name: string; kind: 'hotel'|'activity'|'theatre'|'restaurant'|'attraction'|'station';
  city: string; address: string; lat: number; lng: number;
  opens: number; closes: number; reliability: number; popularity: number; wheelchair: boolean; isDemo: boolean;
}
export interface Activity {
  id: number; locationId: number; category: Category; price: number; premiumPrice: number | null;
  duration: number; quality: number; intensity: 1|2|3; uniqueness: number; groupSuitability: number; indoor: boolean; tags: string[];
}
export interface Show { id: number; locationId: number; movie: string; showtime: number; ticketPrice: number; duration: number; quality: number }
export interface Attraction { id: number; locationId: number; category: Category; entryFee: number; duration: number; quality: number; uniqueness: number; indoor: boolean }
export interface Hotel { id: number; locationId: number; roomPrice: number; capacity: number; mealInclusions: string[]; comfort: number; quality: number }
export interface Restaurant { id: number; locationId: number; cuisine: string; averageCost: number; foodTypes: string[]; quality: number }
export interface TransportOption {
  id: number; mode: Mode; name: string; pricingModel: 'fuel'|'metered'|'schedule'|'frequency'; reliability: number;
  params: Record<string, number>;
}
export interface Schedule { id: number; optionId: number; originId: number; destinationId: number; departure: number; arrival: number; fare: number }
export interface RouteConnection { originId: number; destinationId: number; distance: number; duration: number }
export interface Crowd { locationId: number; fromMin: number; toMin: number; level: number }
export interface Weather { city: string; fromMin: number; toMin: number; condition: 'clear'|'rain'|'heat' }
export type DisruptionType = 'activity_delay'|'transport_delay'|'cancelled_show'|'restaurant_unavailable'|'unexpected_expense'|'weather_change'|'skip_activity'|'deadline_change';
export interface DisruptionScenario { id: number; name: string; type: DisruptionType; params: Record<string, unknown> }

export interface Catalog {
  locations: Map<number, Location>;
  activities: Activity[]; shows: Show[]; attractions: Attraction[]; hotels: Hotel[]; restaurants: Restaurant[];
  transportOptions: TransportOption[]; schedules: Schedule[]; routes: RouteConnection[];
  crowd: Crowd[]; weather: Weather[]; scenarios: DisruptionScenario[];
}

export interface Point { name: string; lat: number; lng: number; city: string }
export interface Weights { preference: number; quality: number; uniqueness: number; group: number; duration: number; convenience: number }
export interface QualityWeights { E: number; B: number; T: number; X: number; D: number; R: number }

export interface Advanced {
  maxDistanceKm?: number; setting: 'any'|'indoor'|'outdoor'; food: FoodPref; minComfort: number;
  maxIntensity: 1|2|3; wheelchair: boolean; spendingStyle: 'frugal'|'balanced'|'premium';
  premiumWillingness: number; pace: 'relaxed'|'normal'|'packed'; avoid: Category[];
}
export interface TripRequest {
  origin: Point; destination: string | null; budget: number; people: number; date: string;
  startTime: string; returnDeadline: string; days: number;
  interests: Partial<Record<Category, number>>;
  transport: Mode | 'any';
  accommodation: 'required'|'optional'|'none';
  mode: 'auto'|'manual';
  advanced: Advanced;
  weights?: Partial<Weights>;
  qualityWeights?: Partial<QualityWeights>;
  excludeKeys?: string[];
}

/** One bookable experience option: an activity tier, a movie show, or an attraction. */
export interface Experience {
  key: string; refType: 'activity'|'movie'|'attraction'; refId: number; locationId: number; name: string;
  category: Category; tier: 'base'|'premium'; price: number; duration: number; quality: number; uniqueness: number;
  intensity: 1|2|3; groupSuitability: number; indoor: boolean; showtimes?: number[];
}
export interface ScoredExperience extends Experience { score: number; features: Weights }

export interface Leg {
  mode: Mode | 'walk'; service: string; from: string; to: string; fromId?: number; toId?: number;
  distanceKm: number; depart: number; arrive: number; waitMin: number; cost: number; carbonKg: number; path: [number, number][];
}
export interface Stop {
  type: 'activity'|'meal'|'hotel'|'rest'; key: string; name: string; category?: Category; tier?: string;
  locationId: number; lat: number; lng: number; arrival: number; start: number; departure: number; cost: number; note?: string;
}
export interface Costs { accommodation: number; transport: number; food: number; activities: number; other: number }
export interface QualityBreakdown { E: number; B: number; T: number; X: number; D: number; R: number; total: number; band: string }

export interface Itinerary {
  type: string; feasible: boolean; violations: string[];
  mode: Mode; stops: Stop[]; legs: Leg[]; costs: Costs; totalCost: number; costPerPerson: number; remainingBudget: number;
  experienceScore: number; quality: QualityBreakdown; travelMinutes: number; waitMinutes: number;
  startTime: number; returnTime: number; deadline: number; carbonKg: number; reliability: number; fatigue: number; diversity: number;
  experienceKeys: string[]; hotelId?: number; explanation: string[]; objective?: number; city: string;
}
export interface Disruption {
  type: DisruptionType; stopIndex?: number; delayMinutes?: number; amount?: number; newDeadline?: string; condition?: 'rain'|'heat';
}
