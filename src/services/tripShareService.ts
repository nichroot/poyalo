import { ItineraryDay, ItineraryStop, SavedTrip } from '../types/itinerary';
import { annotateDayTransit } from '../engines/itineraryOptimizer';

interface CompactStop {
  n: string; // name
  c: ItineraryStop['category'];
  st: string; // startTime
  et: string; // endTime
  d: number; // durationMinutes
  la: number; // lat
  ln: number; // lng
  o?: 1; // isOutdoor
  su?: 1; // idealForSunset
  op?: string; // openTime
  cl?: string; // closeTime
  cd?: number[]; // closedDays
  ec?: number; // entryCost
  ds?: ItineraryStop['dataSource'];
}

interface CompactTripPayload {
  v: 1;
  ci: string;
  co: string;
  th: string;
  cu: string;
  sd?: string;
  da: {
    dn: number;
    th: string;
    dow?: number;
    st: CompactStop[];
  }[];
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeTripToUrlParam(trip: SavedTrip): string {
  const payload: CompactTripPayload = {
    v: 1,
    ci: trip.city,
    co: trip.country,
    th: trip.theme,
    cu: trip.currency || 'USD',
    ...(trip.startDateISO ? { sd: trip.startDateISO } : {}),
    da: trip.days.map((d) => ({
      dn: d.dayNumber,
      th: d.theme,
      ...(typeof d.dayOfWeek === 'number' ? { dow: d.dayOfWeek } : {}),
      st: d.stops.map((s) => ({
        n: s.name.slice(0, 80),
        c: s.category,
        st: s.startTime,
        et: s.endTime,
        d: s.durationMinutes,
        la: Number((s.lat || 0).toFixed(4)),
        ln: Number((s.lng || 0).toFixed(4)),
        ...(s.isOutdoor ? { o: 1 as const } : {}),
        ...(s.idealForSunset ? { su: 1 as const } : {}),
        ...(s.openTime ? { op: s.openTime } : {}),
        ...(s.closeTime ? { cl: s.closeTime } : {}),
        ...(s.closedDays?.length ? { cd: s.closedDays } : {}),
        ...(typeof s.entryCost === 'number' && s.entryCost > 0 ? { ec: s.entryCost } : {}),
        ...(s.dataSource ? { ds: s.dataSource } : {})
      }))
    }))
  };

  return toBase64Url(JSON.stringify(payload));
}

export function decodeTripFromUrlParam(encoded: string): SavedTrip | null {
  if (!encoded || encoded.length > 16000) return null;
  try {
    const parsed = JSON.parse(fromBase64Url(encoded)) as CompactTripPayload;
    if (!parsed || parsed.v !== 1 || typeof parsed.ci !== 'string' || !Array.isArray(parsed.da)) {
      return null;
    }

    const validCategories = new Set<ItineraryStop['category']>([
      'heritage',
      'viewpoint',
      'souk',
      'food',
      'beach',
      'museum'
    ]);

    const days: ItineraryDay[] = parsed.da.slice(0, 7).map((d, dIdx) => {
      const rawStops: ItineraryStop[] = (d.st || []).slice(0, 12).map((s, sIdx) => ({
        id: `shared-${dIdx + 1}-${sIdx}-${Date.now()}`,
        poiId: `poi-shared-${dIdx + 1}-${sIdx}`,
        name: String(s.n || 'Stop').slice(0, 80),
        category: validCategories.has(s.c) ? s.c : 'heritage',
        startTime: /^\d{2}:\d{2}$/.test(s.st) ? s.st : '10:00',
        endTime: /^\d{2}:\d{2}$/.test(s.et) ? s.et : '11:30',
        durationMinutes: Math.min(480, Math.max(15, Number(s.d) || 75)),
        lat: Number.isFinite(s.la) ? s.la : 0,
        lng: Number.isFinite(s.ln) ? s.ln : 0,
        isOutdoor: s.o === 1,
        idealForSunset: s.su === 1,
        openTime: s.op,
        closeTime: s.cl,
        closedDays: Array.isArray(s.cd) ? s.cd : undefined,
        entryCost: typeof s.ec === 'number' ? s.ec : 0,
        currency: String(parsed.cu || 'USD').slice(0, 6),
        dataSource: s.ds || 'verified'
      }));

      const annotated = annotateDayTransit(rawStops);
      return {
        dayNumber: Number(d.dn) || dIdx + 1,
        theme: String(d.th || `Day ${dIdx + 1}`).slice(0, 100),
        dayOfWeek: typeof d.dow === 'number' ? d.dow : undefined,
        stops: annotated.stops,
        totalDistanceKm: annotated.totalDistanceKm
      };
    });

    if (days.length === 0) return null;

    return {
      id: `shared-${Date.now()}`,
      city: String(parsed.ci).slice(0, 60),
      country: String(parsed.co || 'Worldwide').slice(0, 60),
      theme: String(parsed.th || `${parsed.ci} Shared Trip`).slice(0, 120),
      currency: String(parsed.cu || 'USD').slice(0, 6),
      startDateISO: parsed.sd,
      days,
      score: 90,
      dataSource: 'verified',
      updatedAt: Date.now()
    };
  } catch {
    return null;
  }
}

export function buildShareUrl(trip: SavedTrip): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://poyaloo.vercel.app';
  const param = encodeTripToUrlParam(trip);
  return `${origin}/?trip=${param}#planner`;
}

export async function shareTripNativeOrCopy(trip: SavedTrip): Promise<'shared' | 'copied' | 'failed'> {
  const url = buildShareUrl(trip);
  const text = `Check out my ${trip.days.length}-day ${trip.city} itinerary on POYALO (Reality Score: ${trip.score}%)!`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: `${trip.city} Trip Plan — POYALO`,
        text,
        url
      });
      return 'shared';
    } catch {
      // User dismissed or share unavailable; try clipboard
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(url);
      return 'copied';
    } catch {}
  }

  return 'failed';
}
