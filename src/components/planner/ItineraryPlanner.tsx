import React, { useState, useMemo, useEffect, useCallback } from 'react';
import confetti from 'canvas-confetti';
import {
  Sparkles,
  ArrowRight,
  RotateCcw,
  Calendar,
  Send,
  HelpCircle,
  Compass,
  Plus,
  ShieldCheck,
  BookOpen,
  Share2,
  Bookmark,
  Trash2,
  Wand2,
  AlertTriangle
} from 'lucide-react';
import { ItineraryStop, ItineraryDay, SavedTrip, SuggestedFix } from '../../types/itinerary';
import { generateAIPlan, generateDeterministicPlan } from '../../services/aiService';
import { findVerifiedCity } from '../../data/verifiedPlaces';
import { auditItinerary } from '../../engines/realityCheckEngine';
import {
  annotateDayTransit,
  calculateTripBudget,
  estimateTransitLeg,
  minutesToTime,
  optimizeDayRoute,
  recalculateScheduleTimes,
  timeToMinutes
} from '../../engines/itineraryOptimizer';
import {
  deleteTrip as removeSavedTrip,
  listSavedTrips,
  loadActiveTrip,
  saveTrip,
  setActiveTripId as persistActiveTripId
} from '../../services/tripStorage';
import { StopCard } from './StopCard';
import { TripBudgetBar } from './TripBudgetBar';
import { ShareTripModal } from './ShareTripModal';

interface ItineraryPlannerProps {
  onOpenMyths?: (city: string) => void;
  onOpenComic?: (city: string) => void;
  onNavigateToPass?: () => void;
  onNavigateToEntry?: () => void;
  onScoreUpdate?: (score: number) => void;
  activeCity?: string;
  sharedTrip?: SavedTrip | null;
  onClearSharedTrip?: () => void;
}

const INSPIRATION_CHIPS = [
  { label: '🗼 3 Days in Tokyo', prompt: '3 days cultural and modern exploration of Tokyo with food markets' },
  { label: '🥐 Weekend in Paris (2 Days)', prompt: '2 days historic walking tour of Paris art, cafes, and Eiffel views' },
  { label: '🏛️ 3 Days in Rome', prompt: '3 days exploring Ancient Rome, Vatican City, and Trastevere food' },
  { label: '🍜 2 Days in Bangkok', prompt: '2 days historic temples, river cruise, and night markets in Bangkok' },
  { label: '🇬🇧 2 Days in London', prompt: '2 days London royal landmarks, museums, and West End' },
  { label: '🌴 3 Days in Dubai', prompt: '3 days Dubai heritage creek, modern downtown spires, and desert sunset' }
];

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const ItineraryPlanner: React.FC<ItineraryPlannerProps> = ({
  onOpenMyths,
  onOpenComic,
  onNavigateToEntry,
  onScoreUpdate,
  activeCity = '',
  sharedTrip = null,
  onClearSharedTrip
}) => {
  const [activeTripId, setActiveTripId] = useState<string>('');
  const [days, setDays] = useState<ItineraryDay[]>([]);
  const [activeDayIndex, setActiveDayIndex] = useState<number>(0);
  const [userPrompt, setUserPrompt] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [planToast, setPlanToast] = useState<string | null>(null);
  const [currentCity, setCurrentCity] = useState<string>(activeCity || '');
  const [tripTheme, setTripTheme] = useState<string>('');
  const [countryName, setCountryName] = useState<string>('Worldwide');
  const [currency, setCurrency] = useState<string>('USD');
  const [startDateISO, setStartDateISO] = useState<string>('');
  const [dataSource, setDataSource] = useState<'verified' | 'ai' | 'custom'>('verified');

  const [savedTrips, setSavedTrips] = useState<SavedTrip[]>([]);
  const [showSavedDrawer, setShowSavedDrawer] = useState<boolean>(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState<boolean>(false);
  const [isSharedPreview, setIsSharedPreview] = useState<boolean>(false);
  const [isHydrated, setIsHydrated] = useState<boolean>(false);

  const cityMeta = useMemo(() => findVerifiedCity(currentCity), [currentCity]);
  const currencySymbol = cityMeta?.currencySymbol || (currency === 'USD' ? '$' : `${currency} `);
  const usdRate = cityMeta?.usdRate ?? 1;
  const dailyFoodEstimate = cityMeta?.dailyFoodEstimate ?? 30;

  const applyTripToState = useCallback((trip: SavedTrip, sharedBanner = false) => {
    setActiveTripId(trip.id);
    setDays(trip.days || []);
    setActiveDayIndex(0);
    setCurrentCity(trip.city || '');
    setCountryName(trip.country || 'Worldwide');
    setTripTheme(trip.theme || `${trip.city} Exploration Trail`);
    setCurrency(trip.currency || 'USD');
    setStartDateISO(trip.startDateISO || '');
    setDataSource(trip.dataSource || 'verified');
    setIsSharedPreview(sharedBanner);
  }, []);

  // Load saved trips / shared trip on mount
  useEffect(() => {
    let cancelled = false;
    async function init() {
      const all = await listSavedTrips();
      if (!cancelled) setSavedTrips(all);

      if (sharedTrip) {
        if (!cancelled) {
          applyTripToState(sharedTrip, true);
          setPlanToast(`🔗 Loaded shared ${sharedTrip.city} itinerary! Tap SAVE to keep offline.`);
          setIsHydrated(true);
        }
        return;
      }

      const active = await loadActiveTrip();
      if (!cancelled && active && active.days?.length > 0) {
        applyTripToState(active, false);
      }
      if (!cancelled) setIsHydrated(true);
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [sharedTrip, applyTripToState]);

  const activeDay = days[activeDayIndex] || days[0] || null;
  const currentStops = activeDay ? activeDay.stops : [];
  const totalStopsCount = days.reduce((acc, d) => acc + (d.stops?.length || 0), 0);

  // Compute dayOfWeek from startDateISO when set
  const activeDayOfWeek = useMemo(() => {
    if (startDateISO) {
      const base = new Date(`${startDateISO}T12:00:00`);
      if (!isNaN(base.getTime())) {
        return (base.getDay() + activeDayIndex) % 7;
      }
    }
    return activeDay?.dayOfWeek;
  }, [startDateISO, activeDayIndex, activeDay?.dayOfWeek]);

  // Deterministic Reality Check Audit Engine (Runs locally in client TypeScript)
  const auditResult = useMemo(() => {
    return auditItinerary(currentStops, false, activeDayOfWeek);
  }, [currentStops, activeDayOfWeek]);

  const budget = useMemo(() => {
    return calculateTripBudget(days, currency, currencySymbol, dailyFoodEstimate, usdRate);
  }, [days, currency, currencySymbol, dailyFoodEstimate, usdRate]);

  useEffect(() => {
    if (auditResult && typeof auditResult.score === 'number') {
      try {
        localStorage.setItem('poyalo_itinerary_score', String(auditResult.score));
      } catch {}
      onScoreUpdate?.(auditResult.score);
    }
  }, [auditResult.score, onScoreUpdate]);

  // Auto-save active trip to Dexie IndexedDB when modified (skip auto-overwriting if just previewing a shared URL)
  useEffect(() => {
    if (!isHydrated || days.length === 0 || !activeTripId || isSharedPreview) return;
    const timer = setTimeout(async () => {
      const payload: SavedTrip = {
        id: activeTripId,
        city: currentCity || 'Destination',
        country: countryName || 'Worldwide',
        theme: tripTheme || `${currentCity} Exploration Trail`,
        currency,
        startDateISO: startDateISO || undefined,
        days,
        score: auditResult.score,
        dataSource,
        updatedAt: Date.now()
      };
      await saveTrip(payload);
      const updatedList = await listSavedTrips();
      setSavedTrips(updatedList);
    }, 350);
    return () => clearTimeout(timer);
  }, [
    isHydrated,
    isSharedPreview,
    activeTripId,
    currentCity,
    countryName,
    tripTheme,
    currency,
    startDateISO,
    days,
    auditResult.score,
    dataSource
  ]);

  const showToast = (msg: string, ms = 3500) => {
    setPlanToast(msg);
    setTimeout(() => setPlanToast(null), ms);
  };

  const handleGenerateFromPrompt = async (e?: React.FormEvent, customPrompt?: string) => {
    if (e && e.preventDefault) e.preventDefault();
    const promptToUse = customPrompt || userPrompt;
    if (!promptToUse.trim()) return;

    setIsGenerating(true);
    setPlanToast('🤖 POYALO analyzing destination & optimizing multi-day route...');

    try {
      const plan = await generateAIPlan(promptToUse);
      if (plan && plan.days && plan.days.length > 0) {
        const newId = `trip-${Date.now()}`;
        const cityClean = plan.city || plan.cityName || 'Custom Destination';
        const trip: SavedTrip = {
          id: newId,
          city: cityClean,
          country: plan.country || 'Worldwide',
          theme: plan.theme || `${cityClean} Exploration Trail`,
          currency: plan.currency || 'USD',
          startDateISO: startDateISO || undefined,
          days: plan.days,
          score: 92,
          dataSource: plan.dataSource || 'verified',
          updatedAt: Date.now()
        };
        applyTripToState(trip, false);
        onClearSharedTrip?.();
        await saveTrip(trip);
        setSavedTrips(await listSavedTrips());

        const stopsLen = plan.days.reduce((a, d) => a + d.stops.length, 0);
        showToast(`✨ Generated ${plan.days.length}-day plan with ${stopsLen} stops for ${cityClean}!`);
        setUserPrompt('');
        try {
          confetti({ particleCount: 45, spread: 55, origin: { y: 0.6 } });
        } catch {}
      } else {
        throw new Error('No days returned');
      }
    } catch (err: any) {
      console.warn('AI generation notice, using deterministic engine:', err);
      const fallbackPlan = generateDeterministicPlan(promptToUse);
      if (fallbackPlan && fallbackPlan.days && fallbackPlan.days.length > 0) {
        const newId = `trip-${Date.now()}`;
        const cityClean = fallbackPlan.city || fallbackPlan.cityName || 'Destination';
        const trip: SavedTrip = {
          id: newId,
          city: cityClean,
          country: fallbackPlan.country || 'Worldwide',
          theme: fallbackPlan.theme || `${cityClean} Exploration Trail`,
          currency: fallbackPlan.currency || 'USD',
          startDateISO: startDateISO || undefined,
          days: fallbackPlan.days,
          score: 90,
          dataSource: fallbackPlan.dataSource || 'verified',
          updatedAt: Date.now()
        };
        applyTripToState(trip, false);
        await saveTrip(trip);
        setSavedTrips(await listSavedTrips());
        showToast(`✨ Created ${fallbackPlan.days.length}-day plan for ${cityClean}!`);
        setUserPrompt('');
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveSharedTrip = async () => {
    if (!activeTripId) return;
    const saved: SavedTrip = {
      id: `trip-${Date.now()}`,
      city: currentCity,
      country: countryName,
      theme: tripTheme,
      currency,
      startDateISO: startDateISO || undefined,
      days,
      score: auditResult.score,
      dataSource,
      updatedAt: Date.now()
    };
    await saveTrip(saved);
    setActiveTripId(saved.id);
    setIsSharedPreview(false);
    onClearSharedTrip?.();
    setSavedTrips(await listSavedTrips());
    showToast(`💾 Saved ${currentCity} trip to your offline library!`);
  };

  const handleResetTrip = async () => {
    setDays([]);
    setActiveDayIndex(0);
    setTripTheme('');
    setActiveTripId('');
    setIsSharedPreview(false);
    onClearSharedTrip?.();
    await persistActiveTripId(null);
  };

  const updateActiveDayStops = (nextStops: ItineraryStop[]) => {
    const annotated = annotateDayTransit(nextStops);
    setDays((prev) =>
      prev.map((d, idx) =>
        idx === activeDayIndex
          ? { ...d, stops: annotated.stops, totalDistanceKm: annotated.totalDistanceKm }
          : d
      )
    );
  };

  const handleMoveStop = (idx: number, direction: -1 | 1) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= currentStops.length) return;
    const reordered = [...currentStops];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);
    const rescheduled = recalculateScheduleTimes(reordered, reordered[0]?.startTime || '09:30');
    updateActiveDayStops(rescheduled);
  };

  const handleRemoveStop = (idx: number) => {
    const filtered = currentStops.filter((_, i) => i !== idx);
    updateActiveDayStops(filtered);
  };

  const handleUpdateStopTiming = (idx: number, startTime: string, durationMinutes: number) => {
    const updated = currentStops.map((s, i) =>
      i === idx
        ? {
            ...s,
            startTime,
            durationMinutes,
            endTime: minutesToTime(timeToMinutes(startTime) + durationMinutes)
          }
        : s
    );
    updateActiveDayStops(updated);
  };

  const handleApplyFix = (stopId: string, fix: SuggestedFix) => {
    if (fix.type === 'reorder-day') {
      handleOptimizeActiveDay();
      return;
    }
    if (fix.type === 'shift-time' && fix.targetStartTime && fix.targetEndTime) {
      const updated = currentStops.map((s) =>
        s.id === stopId
          ? { ...s, startTime: fix.targetStartTime!, endTime: fix.targetEndTime! }
          : s
      );
      updateActiveDayStops(updated);
      showToast(`⚡ Adjusted timing to ${fix.targetStartTime}!`);
    }
  };

  const handleOptimizeActiveDay = () => {
    if (currentStops.length < 2) return;
    const optimized = optimizeDayRoute(currentStops, '09:30');
    updateActiveDayStops(optimized.stops);
    showToast(
      optimized.savedKm > 0
        ? `✨ Optimized route! Saved ~${optimized.savedKm} km of travel.`
        : '✨ Re-sequenced stops with realistic transit buffers!'
    );
  };

  const handleAddDay = () => {
    const newDayNum = days.length + 1;
    const usedNames = new Set(days.flatMap((d) => d.stops.map((s) => s.name)));
    const verifiedCity = findVerifiedCity(currentCity);
    const unusedLandmarks = verifiedCity
      ? verifiedCity.landmarks.filter((lm) => !usedNames.has(lm.name)).slice(0, 3)
      : [];

    let newStops: ItineraryStop[];
    if (unusedLandmarks.length > 0 && verifiedCity) {
      const raw = unusedLandmarks.map((lm, idx) => ({
        id: `stop-${Date.now()}-${idx}`,
        poiId: `poi-${lm.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
        name: lm.name,
        category: lm.category,
        startTime: '09:30',
        endTime: '11:00',
        durationMinutes: lm.durationMinutes,
        lat: lm.lat,
        lng: lm.lng,
        district: lm.district,
        openTime: lm.openTime,
        closeTime: lm.closeTime,
        closedDays: lm.closedDays,
        entryCost: lm.entryCost,
        currency: verifiedCity.currency,
        isOutdoor: lm.isOutdoor,
        idealForSunset: Boolean(lm.idealForSunset),
        notes: lm.notes,
        dataSource: 'verified' as const
      }));
      newStops = optimizeDayRoute(raw, '09:30').stops;
    } else {
      const baseLat = verifiedCity?.lat || currentStops[0]?.lat || 0;
      const baseLng = verifiedCity?.lng || currentStops[0]?.lng || 0;
      newStops = [
        {
          id: `stop-${Date.now()}-new`,
          poiId: `poi-new-${Date.now()}`,
          name: `${currentCity || 'Local'} Neighborhood Walk`,
          category: 'heritage',
          startTime: '10:00',
          endTime: '12:00',
          durationMinutes: 120,
          lat: baseLat,
          lng: baseLng,
          isOutdoor: true,
          currency,
          dataSource: baseLat !== 0 ? 'ai' : 'custom',
          notes: 'Wander local cafes and neighborhood streets'
        }
      ];
    }

    const newDay: ItineraryDay = {
      dayNumber: newDayNum,
      theme: `Day ${newDayNum} ${currentCity} Discovery`,
      stops: newStops
    };
    setDays([...days, newDay]);
    setActiveDayIndex(days.length);
    showToast(`✨ Added Day ${newDayNum} to your itinerary!`);
  };

  const handleSelectSavedTrip = async (trip: SavedTrip) => {
    applyTripToState(trip, false);
    await persistActiveTripId(trip.id);
    setShowSavedDrawer(false);
    showToast(`📂 Loaded saved ${trip.city} trip!`);
  };

  const handleDeleteSavedTrip = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await removeSavedTrip(id);
    const updated = await listSavedTrips();
    setSavedTrips(updated);
    if (id === activeTripId) {
      await handleResetTrip();
    }
  };

  const currentTripObject: SavedTrip = {
    id: activeTripId || `trip-${Date.now()}`,
    city: currentCity || 'Destination',
    country: countryName,
    theme: tripTheme || `${currentCity} Trip`,
    currency,
    startDateISO: startDateISO || undefined,
    days,
    score: auditResult.score,
    dataSource,
    updatedAt: Date.now()
  };

  return (
    <div className="space-y-5 pb-24 max-w-4xl mx-auto">
      {/* Search & AI Generator Hero Card */}
      <div className="bg-[#FFFFFF] dark:bg-[#162033] border-[2.5px] border-[#111827] dark:border-[#CBD5E1] rounded-2xl p-4 sm:p-6 shadow-[4px_4px_0px_#111827] dark:shadow-[4px_4px_0px_#334155] relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-[#1B3FFF] text-white px-2.5 py-0.5 rounded font-mono font-black text-xs uppercase border border-[#111827] dark:border-[#CBD5E1]">
                POYALO • TRIP PLANNER
              </span>
              {savedTrips.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowSavedDrawer((v) => !v)}
                  className="px-2.5 py-1 bg-[#FEF3C7] dark:bg-amber-950/70 border border-[#111827] dark:border-amber-500 rounded-lg text-[11px] font-mono font-black text-[#111827] dark:text-amber-200 flex items-center space-x-1 shadow-[1.5px_1.5px_0px_#111827]"
                >
                  <Bookmark className="w-3 h-3" />
                  <span>SAVED TRIPS ({savedTrips.length})</span>
                </button>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-black text-[#111827] dark:text-[#F8FAFC] mt-1 tracking-tight">
              Where Are You Traveling?
            </h1>
            <p className="text-xs sm:text-sm font-mono text-gray-700 dark:text-slate-300 mt-1 max-w-2xl">
              Generate real-coordinate multi-day itineraries with opening-hours checks, urban transit times, and local budgets.
            </p>
          </div>

          {days.length > 0 && (
            <button
              onClick={handleResetTrip}
              className="self-start sm:self-center px-3 py-2 bg-[#FDFBF7] dark:bg-[#0F172A] hover:bg-gray-100 dark:hover:bg-slate-800 border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl text-xs font-mono font-black text-[#111827] dark:text-[#F8FAFC] shadow-[2px_2px_0px_#111827] flex items-center space-x-1 min-h-[42px]"
            >
              <RotateCcw className="w-3.5 h-3.5 text-gray-600 dark:text-slate-300" />
              <span>NEW TRIP</span>
            </button>
          )}
        </div>

        {/* Saved Trips Drawer */}
        {showSavedDrawer && savedTrips.length > 0 && (
          <div className="mt-3 p-3 bg-[#FDFBF7] dark:bg-[#0F172A] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl space-y-2">
            <span className="text-[10px] font-mono font-black uppercase text-gray-500 dark:text-slate-400 block">
              OFFLINE SAVED TRIPS (DEXIE INDEXEDDB)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {savedTrips.map((t) => (
                <div
                  key={t.id}
                  onClick={() => handleSelectSavedTrip(t)}
                  className={`cursor-pointer p-2.5 rounded-lg border-2 flex items-center justify-between gap-2 ${
                    t.id === activeTripId
                      ? 'bg-blue-50 dark:bg-blue-950/60 border-[#1B3FFF]'
                      : 'bg-white dark:bg-[#162033] border-[#111827] dark:border-slate-600'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-display font-black text-xs text-[#111827] dark:text-[#F8FAFC] truncate">
                      {t.city}, {t.country}
                    </p>
                    <p className="text-[10px] font-mono text-gray-600 dark:text-slate-300">
                      {t.days.length} days • Score {t.score}%
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => handleDeleteSavedTrip(t.id, e)}
                    aria-label={`Delete ${t.city}`}
                    className="p-1.5 text-red-600 hover:bg-red-100 rounded min-h-[36px] min-w-[36px] flex items-center justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Smart Prompt Input Bar */}
        <form onSubmit={handleGenerateFromPrompt} className="mt-4 flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Compass className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-slate-400" />
            <input
              type="text"
              value={userPrompt}
              onChange={(e) => setUserPrompt(e.target.value)}
              placeholder="e.g. '3 days in Tokyo', 'Weekend in Paris', '3 days in Dubai'..."
              className="w-full pl-10 pr-3.5 py-3 bg-[#FDFBF7] dark:bg-[#0F172A] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl font-mono text-xs font-bold text-[#111827] dark:text-[#F8FAFC] dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#1B3FFF] shadow-inner min-h-[46px]"
            />
          </div>
          <button
            type="submit"
            disabled={isGenerating || !userPrompt.trim()}
            className="px-5 py-3 bg-[#1B3FFF] hover:bg-[#1532CC] text-white border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl font-display font-black text-xs uppercase tracking-wider shadow-[3px_3px_0px_#111827] active:translate-x-0.5 active:translate-y-0.5 flex items-center justify-center space-x-2 disabled:opacity-50 min-h-[46px]"
          >
            {isGenerating ? (
              <>
                <Sparkles className="w-4 h-4 animate-spin text-amber-300" />
                <span>PLANNING...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>GENERATE PLAN</span>
              </>
            )}
          </button>
        </form>

        {/* Worldwide Inspiration Chips */}
        <div className="mt-3 flex items-center gap-1.5 flex-wrap">
          <span className="text-[10px] font-mono font-black text-gray-500 dark:text-slate-400 uppercase mr-1">
            VERIFIED CITIES:
          </span>
          {INSPIRATION_CHIPS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => handleGenerateFromPrompt(undefined, chip.prompt)}
              disabled={isGenerating}
              className="px-2.5 py-1.5 bg-[#FDFBF7] dark:bg-[#0F172A] hover:bg-amber-100 dark:hover:bg-slate-800 border border-[#111827] dark:border-[#CBD5E1] rounded-lg text-[10px] font-mono font-bold text-gray-800 dark:text-slate-200 shadow-[1px_1px_0px_#111827] transition-colors disabled:opacity-50 min-h-[34px]"
            >
              {chip.label}
            </button>
          ))}
        </div>

        {planToast && (
          <div className="mt-3 p-2.5 bg-emerald-100 dark:bg-emerald-950/70 border-2 border-[#111827] dark:border-emerald-400 rounded-xl text-emerald-900 dark:text-emerald-100 text-xs font-mono font-bold flex items-center space-x-2 shadow-[2px_2px_0px_#111827]">
            <Sparkles className="w-4 h-4 text-emerald-700 dark:text-emerald-300 flex-shrink-0" />
            <span>{planToast}</span>
          </div>
        )}
      </div>

      {/* STATE A: NO TRIPS YET */}
      {days.length === 0 && !isGenerating && (
        <div className="bg-white dark:bg-[#162033] border-[2.5px] border-[#111827] dark:border-[#CBD5E1] rounded-2xl p-6 sm:p-8 text-center space-y-4 shadow-[4px_4px_0px_#111827] dark:shadow-[4px_4px_0px_#334155]">
          <div className="w-16 h-16 mx-auto bg-[#FEF3C7] border-2 border-[#111827] rounded-2xl flex items-center justify-center text-3xl shadow-[3px_3px_0px_#111827]">
            ✈️
          </div>
          <div className="max-w-md mx-auto space-y-1">
            <h3 className="text-xl font-display font-black text-[#111827] dark:text-[#F8FAFC]">
              Plan Trips That Actually Work
            </h3>
            <p className="text-xs font-mono text-gray-600 dark:text-slate-300 leading-relaxed">
              Every plan clusters nearby sights, checks real opening hours and closed days, estimates realistic urban transit, and saves offline automatically.
            </p>
          </div>
        </div>
      )}

      {/* STATE B: MULTI-DAY ITINERARY GENERATED */}
      {days.length > 0 && (
        <div className="space-y-4">
          {/* Shared Trip Save Banner */}
          {isSharedPreview && (
            <div className="bg-[#FEF3C7] dark:bg-amber-950/80 border-2 border-[#111827] dark:border-amber-400 rounded-xl p-3 shadow-[3px_3px_0px_#111827] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-mono font-black text-[#111827] dark:text-amber-100">
                🔗 Viewing a shared itinerary. Save it to customize and keep offline.
              </span>
              <button
                type="button"
                onClick={handleSaveSharedTrip}
                className="px-3 py-2 bg-[#1B3FFF] text-white border-2 border-[#111827] rounded-lg font-mono font-black text-xs shadow-[2px_2px_0px_#111827] min-h-[40px]"
              >
                SAVE TO MY TRIPS
              </button>
            </div>
          )}

          {/* Unverified Offline Template Warning */}
          {dataSource === 'custom' && (
            <div className="bg-amber-50 dark:bg-amber-950/70 border-2 border-amber-500 rounded-xl p-3 flex items-start space-x-2 text-xs font-mono text-amber-900 dark:text-amber-100">
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <span>
                <strong>Unverified Offline Template:</strong> {currentCity} is outside our 17 verified offline cities. Verify local addresses and opening hours before booking.
              </span>
            </div>
          )}

          {/* Trip Header Banner + Share Button */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
            <div>
              <span className="text-[10px] font-mono font-black text-gray-500 dark:text-slate-400 uppercase tracking-widest block">
                ACTIVE TRIP • {days.length} DAYS • {totalStopsCount} STOPS
              </span>
              <h2 className="font-display font-black text-xl sm:text-2xl text-[#111827] dark:text-[#F8FAFC]">
                🗺️ {tripTheme.toUpperCase()}
              </h2>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-center">
              <button
                type="button"
                onClick={() => setIsShareModalOpen(true)}
                className="px-3.5 py-2 bg-[#FBBF24] hover:bg-amber-300 text-[#111827] border-2 border-[#111827] rounded-xl font-display font-black text-xs uppercase flex items-center space-x-1.5 shadow-[2.5px_2.5px_0px_#111827] min-h-[42px]"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>SHARE TRIP</span>
              </button>
            </div>
          </div>

          {/* Budget & Movement Summary */}
          {activeDay && (
            <TripBudgetBar
              budget={budget}
              activeDayNumber={activeDay.dayNumber}
              dayDistanceKm={auditResult.totalDistanceKm || 0}
              dayTransitMinutes={auditResult.totalTransitMinutes || 0}
            />
          )}

          {/* Neo-Brutalist Multi-Day Tab Switcher + Start Date */}
          <div className="bg-[#FFFFFF] dark:bg-[#162033] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-2xl p-3 shadow-[3px_3px_0px_#111827] dark:shadow-[3px_3px_0px_#334155] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-mono font-black text-[#111827] dark:text-[#F8FAFC] flex items-center space-x-1">
                <Calendar className="w-3.5 h-3.5 text-[#1B3FFF] dark:text-[#60A5FA]" />
                <span>TRIP DAYS:</span>
              </span>

              <label className="flex items-center space-x-1.5 text-[10px] font-mono font-bold text-gray-600 dark:text-slate-300">
                <span>START DATE:</span>
                <input
                  type="date"
                  value={startDateISO}
                  onChange={(e) => setStartDateISO(e.target.value)}
                  className="px-2 py-1 bg-[#FDFBF7] dark:bg-[#0F172A] border border-[#111827] dark:border-[#CBD5E1] rounded text-[11px] font-mono min-h-[34px]"
                />
              </label>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              {days.map((day, idx) => {
                const isSelected = activeDayIndex === idx;
                const dow =
                  startDateISO && !isNaN(new Date(`${startDateISO}T12:00:00`).getTime())
                    ? WEEKDAY_SHORT[(new Date(`${startDateISO}T12:00:00`).getDay() + idx) % 7]
                    : null;
                return (
                  <button
                    key={day.dayNumber || idx}
                    onClick={() => setActiveDayIndex(idx)}
                    className={`px-3.5 py-2 rounded-xl border-2 border-[#111827] dark:border-[#CBD5E1] font-mono font-black text-xs uppercase flex items-center space-x-1.5 transition-all whitespace-nowrap min-h-[44px] ${
                      isSelected
                        ? 'bg-[#1B3FFF] text-white shadow-[3px_3px_0px_#111827]'
                        : 'bg-[#FDFBF7] dark:bg-[#0F172A] text-gray-700 dark:text-slate-200 hover:bg-gray-100'
                    }`}
                  >
                    <span>DAY 0{day.dayNumber || idx + 1}{dow ? ` (${dow})` : ''}</span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 rounded border ${
                        isSelected
                          ? 'bg-white text-[#1B3FFF] border-[#111827]'
                          : 'bg-gray-200 dark:bg-slate-700 text-gray-800 dark:text-slate-200 border-gray-400'
                      }`}
                    >
                      {day.stops?.length || 0}
                    </span>
                  </button>
                );
              })}

              <button
                onClick={handleAddDay}
                className="px-3.5 py-2 rounded-xl border-2 border-dashed border-[#111827] dark:border-[#FBBF24] font-mono font-black text-xs bg-[#FEF3C7] dark:bg-amber-950/70 text-[#111827] dark:text-amber-100 flex items-center space-x-1 whitespace-nowrap min-h-[44px]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>ADD DAY {days.length + 1}</span>
              </button>
            </div>
          </div>

          {/* Active Day Theme Sub-banner with Reality Audit & Optimize Button */}
          {activeDay && (
            <div className="bg-[#EFF6FF] dark:bg-[#172554]/70 border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl p-3 shadow-[2px_2px_0px_#111827] flex items-center justify-between flex-wrap gap-2">
              <div>
                <span className="text-[10px] font-mono font-black text-[#1B3FFF] dark:text-[#93C5FD] uppercase tracking-wider block">
                  DAY {activeDay.dayNumber} TRAIL
                </span>
                <h3 className="font-display font-black text-base text-[#111827] dark:text-[#F8FAFC]">
                  {activeDay.theme}
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`text-[10px] font-mono font-black px-2.5 py-1.5 rounded-lg border border-[#111827] ${
                    auditResult.status === 'approved'
                      ? 'bg-emerald-100 text-emerald-900'
                      : auditResult.status === 'caution'
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-red-100 text-red-900'
                  }`}
                >
                  ⚡ {auditResult.score}% REALITY AUDIT
                </span>
                {currentStops.length >= 2 && (
                  <button
                    type="button"
                    onClick={handleOptimizeActiveDay}
                    className="px-3 py-1.5 bg-white dark:bg-[#0F172A] hover:bg-amber-100 text-[#111827] dark:text-[#F8FAFC] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-lg text-[11px] font-mono font-black shadow-[1.5px_1.5px_0px_#111827] flex items-center space-x-1 min-h-[38px]"
                  >
                    <Wand2 className="w-3.5 h-3.5 text-[#1B3FFF]" />
                    <span>OPTIMIZE ROUTE</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Timeline Stop Cards for Active Day */}
          <div className="space-y-2.5 pt-1">
            {currentStops.map((stop, idx) => {
              const nextStop = currentStops[idx + 1];
              const leg = nextStop ? estimateTransitLeg(stop, nextStop) : null;
              const modeEmoji = leg?.mode === 'walk' ? '🚶' : leg?.mode === 'transit' ? '🚇' : '🚕';
              const modeWord = leg?.mode === 'walk' ? 'WALK' : leg?.mode === 'transit' ? 'TRANSIT' : 'CAR';

              return (
                <React.Fragment key={stop.id || idx}>
                  <StopCard
                    stop={stop}
                    index={idx}
                    flags={auditResult.flags}
                    goldenHourTime={auditResult.goldenHourTime}
                    currencySymbol={currencySymbol}
                    canMoveUp={idx > 0}
                    canMoveDown={idx < currentStops.length - 1}
                    onMoveUp={() => handleMoveStop(idx, -1)}
                    onMoveDown={() => handleMoveStop(idx, 1)}
                    onRemove={() => handleRemoveStop(idx)}
                    onUpdateTiming={(start, dur) => handleUpdateStopTiming(idx, start, dur)}
                    onApplyFix={handleApplyFix}
                  />

                  {leg && (
                    <div className="flex items-center justify-center my-1">
                      <div className="px-3 py-1 bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-full text-[10px] font-mono font-bold text-gray-700 dark:text-slate-200 shadow-[1.5px_1.5px_0px_#111827] flex items-center space-x-1.5">
                        <span>{modeEmoji} {modeWord}</span>
                        <ArrowRight className="w-3 h-3 text-[#FF5722]" />
                        <span>~{leg.minutes} MINS · {leg.distanceKm} KM</span>
                      </div>
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>

          {/* Companion Cross-Links (Comic, Myths, Entry Check) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={() => onOpenComic && onOpenComic(currentCity)}
              className="p-3.5 bg-[#FF5722] text-white border-[2.5px] border-[#111827] rounded-xl shadow-[3px_3px_0px_#111827] flex items-center justify-between text-left min-h-[52px]"
            >
              <div>
                <span className="font-mono font-black text-xs uppercase flex items-center space-x-1">
                  <BookOpen className="w-3.5 h-3.5 text-amber-300" />
                  <span>{currentCity} COMIC LORE</span>
                </span>
                <span className="text-[10px] font-mono text-orange-100 block">Read illustrated city story</span>
              </div>
              <ArrowRight className="w-4 h-4 flex-shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onOpenMyths && onOpenMyths(currentCity)}
              className="p-3.5 bg-[#9333EA] text-white border-[2.5px] border-[#111827] rounded-xl shadow-[3px_3px_0px_#111827] flex items-center justify-between text-left min-h-[52px]"
            >
              <div>
                <span className="font-mono font-black text-xs uppercase flex items-center space-x-1">
                  <HelpCircle className="w-3.5 h-3.5 text-amber-300" />
                  <span>{currentCity} MYTH POINTER</span>
                </span>
                <span className="text-[10px] font-mono text-purple-100 block">Check etiquette & traps</span>
              </div>
              <ArrowRight className="w-4 h-4 flex-shrink-0" />
            </button>
          </div>

          {onNavigateToEntry && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#F0FDF4] dark:bg-emerald-950/60 border-2 border-[#111827] dark:border-emerald-400/70 rounded-xl p-3 shadow-[2.5px_2.5px_0px_#111827]">
              <div className="flex items-center space-x-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                <span className="font-mono font-bold text-xs text-gray-800 dark:text-emerald-100">
                  180-Day Passport Rule & Visa Check for {countryName}
                </span>
              </div>
              <button
                type="button"
                onClick={onNavigateToEntry}
                className="self-start sm:self-center px-3 py-1.5 bg-white dark:bg-[#0F172A] text-[#111827] dark:text-[#F8FAFC] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-lg text-xs font-mono font-black shadow-[1.5px_1.5px_0px_#111827] flex items-center space-x-1 min-h-[38px]"
              >
                <span>VERIFY ENTRY RULES</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {days.length > 0 && (
        <ShareTripModal
          trip={currentTripObject}
          isOpen={isShareModalOpen}
          onClose={() => setIsShareModalOpen(false)}
          totalBudgetLabel={`${currencySymbol}${Math.round(budget.totalLocal).toLocaleString()}`}
        />
      )}
    </div>
  );
};
