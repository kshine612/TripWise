/** Time parsing, opening hours, showtimes, crowd/weather lookups. */
import type { Catalog, Experience, Location, TripRequest } from '../models/types';

export const toMinutes = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
export const fmtTime = (min: number) => {
  const day = Math.floor(min / 1440), m = ((min % 1440) + 1440) % 1440, h = Math.floor(m / 60);
  return `${day > 0 ? `Day ${day + 1} ` : ''}${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
export const tripWindow = (r: Pick<TripRequest, 'startTime' | 'returnDeadline' | 'days'>) => ({
  start: toMinutes(r.startTime), deadline: (r.days - 1) * 1440 + toMinutes(r.returnDeadline),
});

/** Earliest start at or after `arrival` that fits opening hours (and showtimes) on the same day; null if none. */
export function fitWindow(loc: Location, arrival: number, duration: number, showtimes?: number[]): number | null {
  const day = Math.floor(arrival / 1440) * 1440, t = arrival - day;
  if (showtimes) {
    const next = [...showtimes].sort((a, b) => a - b).find((s) => s >= t);
    return next === undefined ? null : day + next;
  }
  const start = Math.max(t, loc.opens);
  return start + duration <= loc.closes ? day + start : null;
}

export const crowdLevel = (cat: Catalog, locationId: number, min: number) =>
  cat.crowd.find((c) => c.locationId === locationId && min % 1440 >= c.fromMin && min % 1440 < c.toMin)?.level ?? 1;

export const weatherAt = (cat: Catalog, city: string, min: number) =>
  cat.weather.find((w) => w.city === city && min % 1440 >= w.fromMin && min % 1440 < w.toMin)?.condition ?? 'clear';

export const openAtSomePoint = (loc: Location, e: Experience, from: number, to: number, days: number) =>
  Array.from({ length: days }, (_, d) => d * 1440).some((day) => {
    const s = fitWindow(loc, Math.max(from, day), e.duration, e.showtimes);
    return s !== null && s + e.duration <= to;
  });
