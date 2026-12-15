/** Cost formulas (blueprint section 10) and budget validation. */
import type { Costs, Hotel, TransportOption } from '../models/types';

export const fuelCost = (distanceKm: number, mileage: number, fuelPrice: number) => (distanceKm / mileage) * fuelPrice;

/** Personal vehicle: fuel + tolls + parking, per vehicle needed for the group. */
export function vehicleCost(distanceKm: number, o: TransportOption, people: number, intercity: boolean, parkingStops = 0) {
  const p = o.params, vehicles = Math.ceil(people / p.capacity);
  const tolls = intercity ? distanceKm * p.tollPerKm : 0;
  return Math.round(vehicles * (fuelCost(distanceKm, p.mileage, p.fuelPrice) + tolls + parkingStops * p.parking));
}

export function surchargeRate(departMin: number) {
  const h = Math.floor((departMin % 1440) / 60);
  if (h >= 23 || h < 5) return 0.25; // night
  if ((h >= 8 && h < 10) || (h >= 17 && h < 20)) return 0.1; // peak
  return 0;
}

/** Cab: base + km × rate + waiting + tolls + surcharge, per cab. */
export function cabFare(distanceKm: number, o: TransportOption, people: number, departMin: number, intercity: boolean, waitingMin = 3) {
  const p = o.params, cabs = Math.ceil(people / p.capacity);
  const ride = p.baseFare + distanceKm * p.perKm + waitingMin * p.waitingPerMin;
  const tolls = intercity ? distanceKm * (p.tollPerKm ?? 0) : 0;
  return Math.round(cabs * (ride * (1 + surchargeRate(departMin)) + tolls));
}

export const ticketCost = (fare: number, people: number, luggage = 0) => Math.round((fare + luggage) * people);

export function hotelCost(h: Pick<Hotel, 'roomPrice' | 'capacity'>, people: number, nights: number) {
  return Math.ceil(people / h.capacity) * h.roomPrice * nights;
}

export const totalCost = (c: Costs) => c.accommodation + c.transport + c.food + c.activities + c.other;

export function validateBudget(costs: Costs, budget: number) {
  const total = totalCost(costs);
  return { total, remaining: budget - total, withinBudget: total <= budget };
}
