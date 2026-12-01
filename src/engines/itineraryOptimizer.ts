import { ItineraryDay, ItineraryStop } from '../types/itinerary';

export interface TransitEstimate {
  distanceKm: number;
  minutes: number;
  mode: 'walk' | 'transit' | 'car';
  speedKmH: number;
}

export interface OptimizedDayResult {
  stops: ItineraryStop[];
  totalDistanceKm: number;
  totalTransitMinutes: number;
  previousDistanceKm: number;
  savedKm: number;
}

export interface TripBudgetBreakdown {
  currency: string;
  currencySymbol: string;
  entryTotal: number;
  transitTotal: number;
  foodTotal: number;
  totalLocal: number;
  totalUSD: number;
  perDay: { dayNumber: number; entry: number; transit: number; food: number; total: number }[];
}

export function timeToMinutes(timeStr: string): number {
  const [h, m] = (timeStr || '00:00').split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

export function minutesToTime(totalMins: number): string {
  const clamped = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function hasValidCoords(lat?: number, lng?: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat === 0 && lng === 0) return false;
  return Math.abs(lat!) <= 90 && Math.abs(lng!) <= 180;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  if (!hasValidCoords(lat1, lng1) || !hasValidCoords(lat2, lng2)) return 1.5;
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Realistic urban transit estimation using a 1.3x street-network detour factor
 * and mode-appropriate speed + station/pickup buffers.
 */
export function estimateTransitLeg(
  from: Pick<ItineraryStop, 'lat' | 'lng'>,
  to: Pick<ItineraryStop, 'lat' | 'lng'>
): TransitEstimate {
  const straightKm = haversineKm(from.lat, from.lng, to.lat, to.lng);
  const distanceKm = Number((straightKm * 1.3).toFixed(2));

  if (distanceKm <= 1.2) {
    const minutes = Math.max(5, Math.round((distanceKm / 4.5) * 60));
    return { distanceKm, minutes, mode: 'walk', speedKmH: 4.5 };
  }
  if (distanceKm <= 8) {
    const minutes = Math.round((distanceKm / 22) * 60 + 8);
    return { distanceKm, minutes, mode: 'transit', speedKmH: 22 };
  }
  const minutes = Math.round((distanceKm / 28) * 60 + 5);
  return { distanceKm, minutes, mode: 'car', speedKmH: 28 };
}

export function annotateDayTransit(stops: ItineraryStop[]): {
  stops: ItineraryStop[];
  totalDistanceKm: number;
  totalTransitMinutes: number;
} {
  let totalDistanceKm = 0;
  let totalTransitMinutes = 0;

  const annotated = stops.map((stop, idx) => {
    if (idx >= stops.length - 1) {
      return {
        ...stop,
        distanceKmToNext: undefined,
        travelTimeMinutesToNext: undefined,
        transitModeToNext: undefined,
        transitSpeedKmHToNext: undefined
      };
    }
    const leg = estimateTransitLeg(stop, stops[idx + 1]);
    totalDistanceKm += leg.distanceKm;
    totalTransitMinutes += leg.minutes;
    return {
      ...stop,
      distanceKmToNext: leg.distanceKm,
      travelTimeMinutesToNext: leg.minutes,
      transitModeToNext: leg.mode,
      transitSpeedKmHToNext: leg.speedKmH
    };
  });

  return {
    stops: annotated,
    totalDistanceKm: Number(totalDistanceKm.toFixed(1)),
    totalTransitMinutes
  };
}

function roundUpTo5(mins: number): number {
  return Math.ceil(mins / 5) * 5;
}

/**
 * Recomputes startTime / endTime sequentially for an ordered list of stops,
 * respecting each stop's openTime when possible and adding realistic transit gaps.
 */
export function recalculateScheduleTimes(
  stops: ItineraryStop[],
  dayStartTime: string = '09:30'
): ItineraryStop[] {
  if (stops.length === 0) return [];
  let cursor = timeToMinutes(dayStartTime);

  const scheduled = stops.map((stop, idx) => {
    if (idx > 0) {
      const leg = estimateTransitLeg(stops[idx - 1], stop);
      cursor += roundUpTo5(leg.minutes);
    }

    if (stop.openTime && stop.openTime !== '00:00') {
      const openMins = timeToMinutes(stop.openTime);
      if (cursor < openMins) {
        cursor = openMins;
      }
    }

    // Anchor sunset viewpoints slightly later if we arrived way too early in afternoon
    if (stop.idealForSunset && cursor < timeToMinutes('16:45')) {
      cursor = timeToMinutes('17:00');
    }

    const dur = Math.max(30, stop.durationMinutes || 75);
    const startTime = minutesToTime(cursor);
    const endTime = minutesToTime(cursor + dur);
    cursor += dur;

    return {
      ...stop,
      startTime,
      endTime
    };
  });

  return annotateDayTransit(scheduled).stops;
}

/**
 * Nearest-neighbor spatial route optimization while keeping sunset viewpoints
 * anchored at the end of the day.
 */
export function optimizeDayRoute(stops: ItineraryStop[], dayStartTime: string = '09:30'): OptimizedDayResult {
  if (stops.length <= 2) {
    const annotated = annotateDayTransit(recalculateScheduleTimes(stops, dayStartTime));
    return {
      stops: annotated.stops,
      totalDistanceKm: annotated.totalDistanceKm,
      totalTransitMinutes: annotated.totalTransitMinutes,
      previousDistanceKm: annotated.totalDistanceKm,
      savedKm: 0
    };
  }

  const prevStats = annotateDayTransit(stops);

  const sunsetStops = stops.filter((s) => s.idealForSunset);
  const regularStops = stops.filter((s) => !s.idealForSunset);

  // Pick first regular stop with earliest opening time (or original first stop)
  const ordered: ItineraryStop[] = [];
  const remaining = [...regularStops];

  if (remaining.length > 0) {
    remaining.sort((a, b) => timeToMinutes(a.openTime || '09:00') - timeToMinutes(b.openTime || '09:00'));
    ordered.push(remaining.shift()!);
  }

  while (remaining.length > 0) {
    const current = ordered[ordered.length - 1];
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = haversineKm(current.lat, current.lng, remaining[i].lat, remaining[i].lng);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    ordered.push(remaining.splice(bestIdx, 1)[0]);
  }

  const finalOrder = [...ordered, ...sunsetStops];
  const scheduled = recalculateScheduleTimes(finalOrder, dayStartTime);
  const nextStats = annotateDayTransit(scheduled);

  return {
    stops: nextStats.stops,
    totalDistanceKm: nextStats.totalDistanceKm,
    totalTransitMinutes: nextStats.totalTransitMinutes,
    previousDistanceKm: prevStats.totalDistanceKm,
    savedKm: Number(Math.max(0, prevStats.totalDistanceKm - nextStats.totalDistanceKm).toFixed(1))
  };
}

/**
 * Partitions a pool of geolocated items into `dayCount` geographically coherent buckets
 * using furthest-point seeding + balanced nearest-centroid assignment.
 */
export function clusterByProximity<T extends { lat: number; lng: number }>(
  items: T[],
  dayCount: number
): T[][] {
  if (dayCount <= 1 || items.length <= 1) return [items];
  const k = Math.min(dayCount, items.length);

  // Pick k well-separated seed centers
  const seeds: T[] = [items[0]];
  while (seeds.length < k) {
    let bestCandidate = items[0];
    let bestMinDist = -1;
    for (const item of items) {
      if (seeds.includes(item)) continue;
      const minDist = Math.min(...seeds.map((s) => haversineKm(item.lat, item.lng, s.lat, s.lng)));
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        bestCandidate = item;
      }
    }
    seeds.push(bestCandidate);
  }

  const maxPerBucket = Math.ceil(items.length / k);
  const buckets: T[][] = Array.from({ length: k }, () => []);

  for (const item of items) {
    const ranked = seeds
      .map((s, idx) => ({ idx, dist: haversineKm(item.lat, item.lng, s.lat, s.lng) }))
      .sort((a, b) => a.dist - b.dist);

    const target = ranked.find((r) => buckets[r.idx].length < maxPerBucket) || ranked[0];
    buckets[target.idx].push(item);
  }

  return buckets.filter((b) => b.length > 0);
}

export function calculateTripBudget(
  days: ItineraryDay[],
  currency: string = 'USD',
  currencySymbol: string = '$',
  dailyFoodEstimate: number = 0,
  usdRate: number = 1
): TripBudgetBreakdown {
  let entryTotal = 0;
  let transitTotal = 0;
  let foodTotal = 0;

  const perDay = days.map((day) => {
    let dayEntry = 0;
    let dayTransit = 0;
    let dayFoodFromStops = 0;

    day.stops.forEach((stop, idx) => {
      const cost = Number(stop.entryCost) || 0;
      if (stop.category === 'food') {
        dayFoodFromStops += cost;
      } else {
        dayEntry += cost;
      }
      if (idx < day.stops.length - 1) {
        const leg = estimateTransitLeg(stop, day.stops[idx + 1]);
        if (leg.mode === 'transit') {
          dayTransit += Math.round((2 / (usdRate || 1)) * 10) / 10; // ~2 USD metro/bus ride
        } else if (leg.mode === 'car') {
          dayTransit += Math.round((10 / (usdRate || 1)) * 10) / 10; // ~10 USD taxi/ride-hail
        }
      }
    });

    const dayFood = Math.max(dayFoodFromStops, dailyFoodEstimate);
    const dayTotal = Math.round((dayEntry + dayTransit + dayFood) * 100) / 100;

    entryTotal += dayEntry;
    transitTotal += dayTransit;
    foodTotal += dayFood;

    return {
      dayNumber: day.dayNumber,
      entry: Math.round(dayEntry * 100) / 100,
      transit: Math.round(dayTransit * 100) / 100,
      food: Math.round(dayFood * 100) / 100,
      total: dayTotal
    };
  });

  const totalLocal = Math.round((entryTotal + transitTotal + foodTotal) * 100) / 100;
  const totalUSD = Math.round(totalLocal * usdRate);

  return {
    currency,
    currencySymbol,
    entryTotal: Math.round(entryTotal * 100) / 100,
    transitTotal: Math.round(transitTotal * 100) / 100,
    foodTotal: Math.round(foodTotal * 100) / 100,
    totalLocal,
    totalUSD,
    perDay
  };
}
