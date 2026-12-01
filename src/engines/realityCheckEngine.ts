import SunCalc from 'suncalc';
import { ItineraryStop, RealityCheckFlag, RealityCheckResult } from '../types/itinerary';
import {
  annotateDayTransit,
  estimateTransitLeg,
  hasValidCoords,
  haversineKm,
  minutesToTime,
  timeToMinutes
} from './itineraryOptimizer';

export { timeToMinutes, minutesToTime };

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function calculateHaversineDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  return haversineKm(lat1, lng1, lat2, lng2);
}

export function auditItinerary(
  stops: ItineraryStop[],
  isMurphyActive: boolean = false,
  dayOfWeek?: number // 0=Sunday..6=Saturday
): RealityCheckResult {
  const flags: RealityCheckFlag[] = [];
  let score = 100;

  if (!stops || stops.length === 0) {
    return {
      score: 100,
      status: 'approved',
      flags: [],
      roastVerdict: 'Empty slate. Add stops to unleash the reality check!',
      professorVerdict: 'Ready to evaluate spatial geography and temporal constraints.',
      goldenHourTime: '18:15',
      totalDistanceKm: 0,
      totalTransitMinutes: 0,
      estimatedDayCostLocal: 0
    };
  }

  // Determine Golden Hour using SunCalc from first valid coordinates (fallback Dubai)
  const firstValid = stops.find((s) => hasValidCoords(s.lat, s.lng));
  const targetLat = firstValid ? firstValid.lat : 25.2048;
  const targetLng = firstValid ? firstValid.lng : 55.2708;

  let goldenHourTime = '18:15';
  let goldenHourMinutes = timeToMinutes(goldenHourTime);
  try {
    const times = SunCalc.getTimes(new Date(), targetLat, targetLng);
    if (times && times.goldenHour && !isNaN(times.goldenHour.getTime())) {
      const ghHours = times.goldenHour.getHours();
      const ghMins = times.goldenHour.getMinutes();
      goldenHourTime = `${String(ghHours).padStart(2, '0')}:${String(ghMins).padStart(2, '0')}`;
      goldenHourMinutes = ghHours * 60 + ghMins;
    }
  } catch {
    // Keep 18:15 default
  }

  let sunsetViewpointId: string | undefined;

  // 1. Validate coordinates & opening-hours / closed-days per stop
  stops.forEach((stop) => {
    const startMins = timeToMinutes(stop.startTime);
    const endMins = timeToMinutes(stop.endTime);

    if (!hasValidCoords(stop.lat, stop.lng) || stop.dataSource === 'custom') {
      flags.push({
        id: `flag-unverified-${stop.id}`,
        type: 'UNVERIFIED_LOCATION',
        severity: 'warning',
        stopId: stop.id,
        stopName: stop.name,
        title: `Unverified Coordinates: ${stop.name}`,
        message: 'Location coordinates or local opening hours could not be matched to a verified place.',
        roastComment: 'Your GPS is guessing in the dark. Double-check this pin before heading out!',
        fixSuggestion: 'Verify the exact landmark address and opening hours online before travel.'
      });
      score -= 8;
    }

    // Closed weekday check
    if (typeof dayOfWeek === 'number' && Array.isArray(stop.closedDays) && stop.closedDays.includes(dayOfWeek)) {
      const dayLabel = WEEKDAY_NAMES[dayOfWeek] || 'this day';
      flags.push({
        id: `flag-closed-day-${stop.id}`,
        type: 'CLOSED_VENUE',
        severity: 'error',
        stopId: stop.id,
        stopName: stop.name,
        title: `Closed on ${dayLabel}s: ${stop.name}`,
        message: `${stop.name} is normally closed on ${dayLabel}s.`,
        roastComment: `Showing up on a ${dayLabel} only gets you a photo of a locked padlock.`,
        fixSuggestion: `Move ${stop.name} to another day of your trip or swap in an open alternative.`
      });
      score -= 22;
    }

    // Specific hours first; fall back to category defaults only when missing
    const isMuseum = stop.category === 'museum';
    const isFood = stop.category === 'food';
    const isViewpoint = stop.category === 'viewpoint';

    const openTime = stop.openTime || (isMuseum ? '09:00' : isFood ? '11:00' : '08:30');
    const closeTime = stop.closeTime || (isMuseum ? '18:00' : isViewpoint ? '23:30' : isFood ? '23:00' : '21:00');
    const openMins = timeToMinutes(openTime);
    const closeMins = timeToMinutes(closeTime);

    // Handle overnight closing (e.g., "01:00") cleanly
    const effectiveCloseMins = closeMins < openMins ? closeMins + 1440 : closeMins;
    const effectiveEndMins = endMins < startMins ? endMins + 1440 : endMins;

    if (startMins < openMins) {
      const shiftedEnd = minutesToTime(openMins + (stop.durationMinutes || 75));
      flags.push({
        id: `flag-early-${stop.id}`,
        type: 'CLOSED_VENUE',
        severity: 'error',
        stopId: stop.id,
        stopName: stop.name,
        title: `Early Arrival: ${stop.name} Closed`,
        message: `Scheduled at ${stop.startTime}, but ${stop.name} opens at ${openTime}.`,
        roastComment: `You're paying a taxi to stare at locked shutters at ${stop.startTime}!`,
        fixSuggestion: `Shift ${stop.name} to ${openTime} or later.`,
        suggestedFix: {
          type: 'shift-time',
          label: `Shift to ${openTime}`,
          targetStartTime: openTime,
          targetEndTime: shiftedEnd
        }
      });
      score -= 20;
    } else if (effectiveEndMins > effectiveCloseMins) {
      const latestStart = minutesToTime(Math.max(openMins, effectiveCloseMins - (stop.durationMinutes || 75)));
      const latestEnd = closeTime;
      flags.push({
        id: `flag-late-${stop.id}`,
        type: 'CLOSED_VENUE',
        severity: 'error',
        stopId: stop.id,
        stopName: stop.name,
        title: `After Closing: ${stop.name}`,
        message: `Ends at ${stop.endTime}, past closing time (${closeTime}).`,
        roastComment: `Security will be ushering you out before you take your first photo!`,
        fixSuggestion: `Move ${stop.name} earlier (e.g. ${latestStart}–${latestEnd}).`,
        suggestedFix: {
          type: 'shift-time',
          label: `Move to ${latestStart}`,
          targetStartTime: latestStart,
          targetEndTime: latestEnd
        }
      });
      score -= 18;
    }
  });

  // 2. Check consecutive transit feasibility using mode-aware urban travel times
  for (let i = 0; i < stops.length - 1; i++) {
    const stop = stops[i];
    const nextStop = stops[i + 1];

    const leg = estimateTransitLeg(stop, nextStop);
    const stopEndMins = timeToMinutes(stop.endTime);
    const nextStartMins = timeToMinutes(nextStop.startTime);
    const availableTransitMinutes = nextStartMins - stopEndMins;

    if (availableTransitMinutes < 0) {
      flags.push({
        id: `flag-overlap-${stop.id}-${nextStop.id}`,
        type: 'TIME_OVERLAP',
        severity: 'error',
        stopId: nextStop.id,
        stopName: nextStop.name,
        title: `Schedule Overlap: ${stop.name} → ${nextStop.name}`,
        message: `${stop.name} ends at ${stop.endTime}, overlapping ${nextStop.name} starting at ${nextStop.startTime}.`,
        roastComment: `Unless you invented cloning, you can't be in two places at ${nextStop.startTime}.`,
        fixSuggestion: `Recalculate sequential times with a ${leg.minutes}m transit buffer.`,
        suggestedFix: {
          type: 'reorder-day',
          label: 'Auto-fix day schedule'
        }
      });
      score -= 22;
    } else if (availableTransitMinutes < leg.minutes) {
      const modeLabel = leg.mode === 'walk' ? 'walk' : leg.mode === 'transit' ? 'metro/transit' : 'taxi/car';
      flags.push({
        id: `flag-transit-${stop.id}-${nextStop.id}`,
        type: 'TRANSIT_SPEED',
        severity: availableTransitMinutes === 0 || leg.minutes - availableTransitMinutes >= 15 ? 'error' : 'warning',
        stopId: nextStop.id,
        stopName: nextStop.name,
        title: `Tight Transfer (${availableTransitMinutes}m vs ~${leg.minutes}m needed)`,
        message: `${leg.distanceKm} km by ${modeLabel} from ${stop.name} to ${nextStop.name} takes ~${leg.minutes} mins, but only ${availableTransitMinutes} mins are budgeted.`,
        roastComment: `That's a ${leg.distanceKm} km urban sprint! Give your legs (and traffic) realistic breathing room.`,
        fixSuggestion: `Allow at least ${leg.minutes} mins between ${stop.name} and ${nextStop.name}.`,
        suggestedFix: {
          type: 'reorder-day',
          label: 'Recalculate transit buffers'
        }
      });
      score -= availableTransitMinutes === 0 ? 20 : 12;
    }
  }

  // 3. Golden Hour Sunset Check
  const sunsetStops = stops.filter((s) => s.idealForSunset);
  if (sunsetStops.length > 0) {
    const primarySunset = sunsetStops[0];
    sunsetViewpointId = primarySunset.id;
    const startMins = timeToMinutes(primarySunset.startTime);
    const endMins = timeToMinutes(primarySunset.endTime);

    if (endMins < goldenHourMinutes - 45 || startMins > goldenHourMinutes + 60) {
      const idealStart = minutesToTime(goldenHourMinutes - 30);
      const idealEnd = minutesToTime(goldenHourMinutes + (primarySunset.durationMinutes || 60) - 15);
      flags.push({
        id: `flag-sunset-${primarySunset.id}`,
        type: 'GOLDEN_HOUR_MISSED',
        severity: 'warning',
        stopId: primarySunset.id,
        stopName: primarySunset.name,
        title: `Golden Hour Missed at ${primarySunset.name}`,
        message: `Scheduled at ${primarySunset.startTime}–${primarySunset.endTime}, while sunset golden hour is around ${goldenHourTime}.`,
        roastComment: `Why visit a sunset viewpoint at noon? Move it near ${goldenHourTime} for the magic light!`,
        fixSuggestion: `Reschedule ${primarySunset.name} to ${idealStart}–${idealEnd}.`,
        suggestedFix: {
          type: 'shift-time',
          label: `Pin to ${idealStart}`,
          targetStartTime: idealStart,
          targetEndTime: idealEnd
        }
      });
      score -= 8;
    }
  }

  // 4. Midday outdoor heat warning in warm regions (latitude < 32)
  if (Math.abs(targetLat) < 32) {
    stops.forEach((stop) => {
      if (stop.isOutdoor && stop.category !== 'food') {
        const sMins = timeToMinutes(stop.startTime);
        if (sMins >= 720 && sMins <= 900) {
          flags.push({
            id: `flag-heat-${stop.id}`,
            type: 'WEATHER_CLASH',
            severity: 'warning',
            stopId: stop.id,
            stopName: stop.name,
            title: `Midday Sun Warning: ${stop.name}`,
            message: `${stop.name} is an outdoor stop scheduled during peak afternoon UV (${stop.startTime}).`,
            roastComment: `Walking outside at ${stop.startTime} in this latitude will slow anyone down!`,
            fixSuggestion: `Swap ${stop.name} to early morning or late afternoon and put an indoor museum in the midday slot.`
          });
          score -= 5;
        }
      }
    });
  }

  // 5. Murphy chaos disruption mode
  let activeDisruption: string | undefined;
  if (isMurphyActive) {
    score -= 20;
    activeDisruption = 'Coastal Sandstorm & Metro Maintenance — +25 min transit delays active';
    flags.push({
      id: 'flag-murphy',
      type: 'WEATHER_CLASH',
      severity: 'error',
      title: 'Murphy Chaos Mode: Transit Disruption',
      message: activeDisruption,
      roastComment: 'Your pristine schedule just met reality. Add +25 min buffers and indoor backups.',
      fixSuggestion: 'Switch outdoor afternoon stops to indoor museums.'
    });
  }

  const finalScore = Math.max(15, Math.min(100, score));
  const status: RealityCheckResult['status'] =
    finalScore >= 85 ? 'approved' : finalScore >= 60 ? 'caution' : 'critical';

  const stats = annotateDayTransit(stops);
  const estimatedDayCostLocal = stops.reduce((sum, s) => sum + (Number(s.entryCost) || 0), 0);
  const currency = stops.find((s) => s.currency)?.currency;

  let roastVerdict = '';
  let professorVerdict = '';

  if (status === 'approved') {
    roastVerdict = 'Solid plan! Realistic transit buffers, valid opening hours, and smart pacing.';
    professorVerdict = 'Temporal windows, spatial distances, and venue schedules are well aligned.';
  } else if (status === 'caution') {
    roastVerdict = 'Mostly doable, but a couple of tight transfers or hours need tweaking.';
    professorVerdict = 'Moderate timing friction detected. Apply the highlighted fixes to smooth the day.';
  } else {
    roastVerdict = 'Time-warp alert! Locked doors, overlapping times, or impossible transfers detected.';
    professorVerdict = 'Critical schedule conflicts detected. Optimize route and opening windows before booking.';
  }

  return {
    score: finalScore,
    status,
    flags,
    roastVerdict,
    professorVerdict,
    goldenHourTime,
    sunsetViewpointId,
    isMurphyActive,
    activeDisruption,
    totalDistanceKm: stats.totalDistanceKm,
    totalTransitMinutes: stats.totalTransitMinutes,
    estimatedDayCostLocal,
    currency
  };
}
