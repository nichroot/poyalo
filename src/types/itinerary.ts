export interface POI {
  id: string;
  name: string;
  city: string;
  category: 'heritage' | 'viewpoint' | 'souk' | 'food' | 'beach' | 'museum';
  openTime: string; // "09:00"
  closeTime: string; // "18:00"
  closedDays: number[]; // 0=Sunday, 1=Monday, 5=Friday, 6=Saturday
  lat: number;
  lng: number;
  isOutdoor: boolean;
  idealForSunset?: boolean;
  durationMinutes: number;
  description: string;
  entryCostAED: number;
}

export interface ItineraryStop {
  id: string;
  poiId: string;
  name: string;
  category: POI['category'];
  startTime: string; // "14:30"
  endTime: string; // "16:00"
  durationMinutes: number;
  lat: number;
  lng: number;
  isOutdoor: boolean;
  idealForSunset?: boolean;
  notes?: string;
  travelTimeMinutesToNext?: number;
  transitSpeedKmHToNext?: number;
  distanceKmToNext?: number;
  transitModeToNext?: 'walk' | 'transit' | 'car';
  openTime?: string; // "09:00"
  closeTime?: string; // "18:00"
  closedDays?: number[]; // 0=Sunday..6=Saturday
  entryCost?: number; // Local currency amount (0 = free)
  currency?: string; // e.g. "JPY", "EUR", "AED"
  district?: string;
  dataSource?: 'verified' | 'ai' | 'custom';
}

export interface ItineraryDay {
  dayNumber: number;
  theme: string;
  stops: ItineraryStop[];
  dayOfWeek?: number; // 0=Sunday..6=Saturday
  dateISO?: string; // YYYY-MM-DD
  totalDistanceKm?: number;
  estimatedBudgetLocal?: number;
}

export interface SavedTrip {
  id: string;
  city: string;
  country: string;
  theme: string;
  currency: string;
  startDateISO?: string;
  days: ItineraryDay[];
  score: number;
  dataSource: 'verified' | 'ai' | 'custom';
  updatedAt: number;
}

export type FlagSeverity = 'error' | 'warning' | 'info';

export type FlagType = 
  | 'CLOSED_VENUE' 
  | 'TRANSIT_SPEED' 
  | 'WEATHER_CLASH' 
  | 'GOLDEN_HOUR_MISSED' 
  | 'PASSPORT_EXPIRY' 
  | 'MEAL_SKIPPED'
  | 'ENTRY_VISA_ALERT'
  | 'UNVERIFIED_LOCATION'
  | 'TIME_OVERLAP';

export interface SuggestedFix {
  type: 'shift-time' | 'reorder-day' | 'swap-to-golden-hour' | 'remove-overlap';
  label: string;
  targetStartTime?: string;
  targetEndTime?: string;
}

export interface RealityCheckFlag {
  id: string;
  type: FlagType;
  severity: FlagSeverity;
  stopId?: string;
  stopName?: string;
  title: string;
  message: string;
  roastComment: string;
  fixSuggestion: string;
  suggestedFix?: SuggestedFix;
}

export interface RealityCheckResult {
  score: number; // 0 to 100
  status: 'critical' | 'caution' | 'approved';
  flags: RealityCheckFlag[];
  roastVerdict: string;
  professorVerdict: string;
  goldenHourTime: string; // e.g. "18:15"
  sunsetViewpointId?: string;
  isMurphyActive?: boolean;
  activeDisruption?: string;
  totalDistanceKm?: number;
  totalTransitMinutes?: number;
  estimatedDayCostLocal?: number;
  currency?: string;
}

export interface PassportCheckInput {
  nationality: string;
  passportExpiryDate: string; // YYYY-MM-DD
  tripStartDate: string; // YYYY-MM-DD
  destinationCountry: string; // "United Arab Emirates"
}

export interface PassportCheckResult {
  valid: boolean;
  daysRemaining: number;
  sixMonthsRulePassed: boolean;
  visaStatus: 'Visa-Free' | 'Visa on Arrival (30 Days)' | 'eVisa Required' | 'Pre-Arranged Visa';
  message: string;
  badgeColor: string;
}
