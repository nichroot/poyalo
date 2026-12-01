import { describe, expect, it } from 'vitest';
import { VERIFIED_CITIES, findVerifiedCity } from '../data/verifiedPlaces';
import {
  calculateTripBudget,
  estimateTransitLeg,
  hasValidCoords,
  optimizeDayRoute
} from '../engines/itineraryOptimizer';
import { auditItinerary } from '../engines/realityCheckEngine';
import { generateDeterministicPlan, validateAndEnrichPlan } from '../services/aiService';
import { decodeTripFromUrlParam, encodeTripToUrlParam } from '../services/tripShareService';
import { ItineraryStop, SavedTrip } from '../types/itinerary';

describe('Verified Place Catalog', () => {
  it('has 17 verified cities with valid coordinates, hours, and durations', () => {
    const keys = Object.keys(VERIFIED_CITIES);
    expect(keys.length).toBe(17);

    for (const city of Object.values(VERIFIED_CITIES)) {
      expect(hasValidCoords(city.lat, city.lng)).toBe(true);
      expect(city.landmarks.length).toBeGreaterThanOrEqual(4);
      for (const lm of city.landmarks) {
        expect(hasValidCoords(lm.lat, lm.lng)).toBe(true);
        expect(lm.openTime).toMatch(/^\d{2}:\d{2}$/);
        expect(lm.closeTime).toMatch(/^\d{2}:\d{2}$/);
        expect(lm.durationMinutes).toBeGreaterThanOrEqual(30);
      }
    }
  });

  it('matches known cities cleanly from prompts', () => {
    expect(findVerifiedCity('3 days in Tokyo')?.name).toBe('Tokyo');
    expect(findVerifiedCity('Weekend in Paris')?.name).toBe('Paris');
    expect(findVerifiedCity('4 days in Kozhikode')?.name).toBe('Kozhikode');
    expect(findVerifiedCity('3 days in Atlantis')).toBeNull();
  });
});

describe('Real-World Trip Generation & Validation', () => {
  it('generates zero-overlap, verified-coordinate multi-day trips for major cities', () => {
    for (const prompt of ['3 days in Tokyo', '2 days in Paris', '2 days in Dubai', '2 days in Rome', '2 days in London']) {
      const plan = generateDeterministicPlan(prompt);
      expect(plan.dataSource).toBe('verified');
      expect(plan.days.length).toBeGreaterThanOrEqual(2);

      for (const day of plan.days) {
        const audit = auditItinerary(day.stops);
        const overlaps = audit.flags.filter((f) => f.type === 'TIME_OVERLAP');
        const unverified = audit.flags.filter((f) => f.type === 'UNVERIFIED_LOCATION');
        expect(overlaps.length).toBe(0);
        expect(unverified.length).toBe(0);
      }
    }
  });

  it('marks unlisted offline cities as unverified custom templates instead of fake coordinates', () => {
    const plan = generateDeterministicPlan('2 days in Timbuktu');
    expect(plan.dataSource).toBe('custom');
    const audit = auditItinerary(plan.days[0].stops);
    expect(audit.flags.some((f) => f.type === 'UNVERIFIED_LOCATION')).toBe(true);
  });

  it('enriches AI stops with verified hours and rejects out-of-bounds coordinates', () => {
    const enriched = validateAndEnrichPlan({
      city: 'Dubai',
      country: 'United Arab Emirates',
      theme: 'Dubai AI Test',
      totalDays: 1,
      days: [
        {
          dayNumber: 1,
          theme: 'Creek & Downtown',
          stops: [
            {
              id: 's1',
              poiId: 'p1',
              name: 'Museum of the Future',
              category: 'museum',
              startTime: '10:00',
              endTime: '12:00',
              durationMinutes: 120,
              lat: 0,
              lng: 0,
              isOutdoor: false
            },
            {
              id: 's2',
              poiId: 'p2',
              name: 'Suspicious Hallucinated Spot',
              category: 'heritage',
              startTime: '13:00',
              endTime: '14:00',
              durationMinutes: 60,
              lat: 48.8566, // Paris coord inside a Dubai trip!
              lng: 2.3522,
              isOutdoor: true
            }
          ]
        }
      ],
      stops: []
    });

    expect(enriched.days[0].stops[0].dataSource).toBe('verified');
    expect(enriched.days[0].stops[0].lat).toBeCloseTo(25.2192, 2);
    expect(enriched.days[0].stops[1].dataSource).toBe('custom');
    expect(enriched.days[0].stops[1].lat).toBe(0);
  });
});

describe('Reality Check Engine: Hours, Closed Days & Transit', () => {
  it('flags closed weekday (Vatican Museums on Sunday)', () => {
    const rome = VERIFIED_CITIES.rome;
    const vatican = rome.landmarks.find((l) => l.name.includes('Vatican'))!;
    const stop: ItineraryStop = {
      id: 'vat-1',
      poiId: 'vat',
      name: vatican.name,
      category: vatican.category,
      startTime: '10:00',
      endTime: '12:30',
      durationMinutes: vatican.durationMinutes,
      lat: vatican.lat,
      lng: vatican.lng,
      openTime: vatican.openTime,
      closeTime: vatican.closeTime,
      closedDays: vatican.closedDays,
      isOutdoor: vatican.isOutdoor
    };

    const sundayAudit = auditItinerary([stop], false, 0);
    expect(sundayAudit.flags.some((f) => f.type === 'CLOSED_VENUE')).toBe(true);

    const wednesdayAudit = auditItinerary([stop], false, 3);
    expect(wednesdayAudit.flags.some((f) => f.type === 'CLOSED_VENUE')).toBe(false);
  });

  it('flags early arrival before opening hours and provides shift-time fix', () => {
    const stop: ItineraryStop = {
      id: 'mus-1',
      poiId: 'mus',
      name: 'Rijksmuseum Dutch Masters Gallery',
      category: 'museum',
      startTime: '07:30',
      endTime: '09:30',
      durationMinutes: 120,
      lat: 52.36,
      lng: 4.8852,
      openTime: '09:00',
      closeTime: '17:00',
      isOutdoor: false
    };

    const audit = auditItinerary([stop]);
    const earlyFlag = audit.flags.find((f) => f.type === 'CLOSED_VENUE');
    expect(earlyFlag).toBeDefined();
    expect(earlyFlag?.suggestedFix?.targetStartTime).toBe('09:00');
  });

  it('calculates mode-aware transit (walk vs transit) and handles non-zero equator coords', () => {
    expect(hasValidCoords(0, 0)).toBe(false);
    expect(hasValidCoords(0.1, 0.1)).toBe(true);

    const louvre = VERIFIED_CITIES.paris.landmarks.find((l) => l.name.includes('Louvre'))!;
    const sainte = VERIFIED_CITIES.paris.landmarks.find((l) => l.name.includes('Sainte-Chapelle'))!;
    const walkLeg = estimateTransitLeg(louvre, sainte);
    expect(walkLeg.mode).toBe('walk');
    expect(walkLeg.minutes).toBeGreaterThanOrEqual(5);

    const montmartre = VERIFIED_CITIES.paris.landmarks.find((l) => l.name.includes('Montmartre'))!;
    const transitLeg = estimateTransitLeg(louvre, montmartre);
    expect(transitLeg.mode).toBe('transit');
    expect(transitLeg.minutes).toBeGreaterThan(10);
  });
});

describe('Route Optimizer, Budget & Share Links', () => {
  it('optimizes a scrambled Tokyo day to reduce distance and anchor sunset last', () => {
    const tokyo = VERIFIED_CITIES.tokyo;
    const sensoji = tokyo.landmarks.find((l) => l.name.includes('Senso-ji'))!;
    const shibuyaSky = tokyo.landmarks.find((l) => l.name.includes('Shibuya Sky'))!;
    const ueno = tokyo.landmarks.find((l) => l.name.includes('Western Art'))!;
    const meiji = tokyo.landmarks.find((l) => l.name.includes('Meiji'))!;

    // Deliberately zigzag: Senso-ji (NE) -> Shibuya Sky (SW) -> Ueno (NE) -> Meiji (SW)
    const scrambled: ItineraryStop[] = [sensoji, shibuyaSky, ueno, meiji].map((lm, i) => ({
      id: `s-${i}`,
      poiId: `p-${i}`,
      name: lm.name,
      category: lm.category,
      startTime: '09:30',
      endTime: '11:00',
      durationMinutes: lm.durationMinutes,
      lat: lm.lat,
      lng: lm.lng,
      openTime: lm.openTime,
      closeTime: lm.closeTime,
      isOutdoor: lm.isOutdoor,
      idealForSunset: lm.idealForSunset
    }));

    const res = optimizeDayRoute(scrambled, '09:30');
    expect(res.savedKm).toBeGreaterThan(5);
    expect(res.stops[res.stops.length - 1].idealForSunset).toBe(true);
  });

  it('calculates daily & total budget in local currency and USD', () => {
    const plan = generateDeterministicPlan('2 days in Tokyo');
    const budget = calculateTripBudget(
      plan.days,
      plan.currency,
      plan.currencySymbol,
      plan.dailyFoodEstimate,
      plan.usdRate
    );
    expect(budget.currency).toBe('JPY');
    expect(budget.totalLocal).toBeGreaterThan(0);
    expect(budget.totalUSD).toBeGreaterThan(0);
    expect(budget.perDay.length).toBe(plan.days.length);
  });

  it('round-trips shared trips through URL params and rejects garbage input', () => {
    const plan = generateDeterministicPlan('2 days in Dubai');
    const trip: SavedTrip = {
      id: 't-1',
      city: plan.city,
      country: plan.country,
      theme: plan.theme,
      currency: plan.currency || 'AED',
      days: plan.days,
      score: 95,
      dataSource: 'verified',
      updatedAt: Date.now()
    };

    const encoded = encodeTripToUrlParam(trip);
    const decoded = decodeTripFromUrlParam(encoded);
    expect(decoded).not.toBeNull();
    expect(decoded?.city).toBe('Dubai');
    expect(decoded?.days.length).toBe(2);
    expect(decoded?.days[0].stops.length).toBe(plan.days[0].stops.length);

    expect(decodeTripFromUrlParam('not-valid-base64!!!')).toBeNull();
  });
});
