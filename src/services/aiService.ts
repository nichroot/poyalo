import { ItineraryStop, ItineraryDay } from '../types/itinerary';
import { ComicStory, ComicTone, EraLayer } from '../types/comic';
import { getComicForCityToneEra } from '../data/mockComics';
import { CURATED_MYTHS } from '../data/mythData';
import {
  findVerifiedCity,
  matchVerifiedLandmark,
  VerifiedCityData
} from '../data/verifiedPlaces';
import {
  annotateDayTransit,
  clusterByProximity,
  hasValidCoords,
  haversineKm,
  optimizeDayRoute
} from '../engines/itineraryOptimizer';

export interface GeneratedPlanResponse {
  city: string;
  cityName?: string;
  country: string;
  theme: string;
  totalDays: number;
  days: ItineraryDay[];
  stops: ItineraryStop[];
  currency?: string;
  currencySymbol?: string;
  usdRate?: number;
  dailyFoodEstimate?: number;
  dataSource?: 'verified' | 'ai' | 'custom';
}

export function getGeminiApiKey(): string {
  try {
    const custom = localStorage.getItem('poyalo_custom_gemini_key');
    if (custom && custom.trim().length > 10) return custom.trim();
  } catch {}
  return '';
}

export function setCustomGeminiApiKey(key: string): void {
  try {
    if (key && key.trim()) {
      localStorage.setItem('poyalo_custom_gemini_key', key.trim());
    } else {
      localStorage.removeItem('poyalo_custom_gemini_key');
    }
  } catch {}
}

function parseRequestedDays(norm: string): number {
  const numMatch = norm.match(/(\d+)\s*day/);
  if (numMatch) {
    const n = Number(numMatch[1]);
    if (n >= 1 && n <= 5) return n;
  }
  if (norm.includes("one day")) return 1;
  if (norm.includes("two day") || norm.includes("weekend")) return 2;
  if (norm.includes("four day")) return 4;
  if (norm.includes("five day")) return 5;
  return 3;
}

function buildCustomFallbackCity(userPrompt: string): { name: string } {
  const words = userPrompt.split(/[\s,]+/);
  const stopWords = [
    "a", "the", "in", "at", "to", "for", "and", "with", "plan", "trip",
    "tour", "visit", "days", "day", "weekend", "explore", "vacation",
    "holiday", "itinerary", "travel"
  ];
  const candidates = words.filter((w) => w.length > 2 && !stopWords.includes(w.toLowerCase()));
  const guessedName = candidates[0]
    ? candidates[0].charAt(0).toUpperCase() + candidates[0].slice(1).toLowerCase()
    : "Custom Destination";
  return { name: guessedName };
}

export function validateAndEnrichPlan(
  raw: GeneratedPlanResponse,
  cityMatch?: VerifiedCityData | null
): GeneratedPlanResponse {
  const matchedCity = cityMatch ?? findVerifiedCity(raw.city || raw.cityName || "");
  const currency = raw.currency || matchedCity?.currency || "USD";
  const currencySymbol = raw.currencySymbol || matchedCity?.currencySymbol || "$";

  const enrichedDays: ItineraryDay[] = (raw.days || []).map((day, dIdx) => {
    const mappedStops: ItineraryStop[] = (day.stops || []).map((stop, sIdx) => {
      const lm = matchedCity ? matchVerifiedLandmark(matchedCity, stop.name) : null;
      if (lm) {
        return {
          ...stop,
          category: lm.category,
          lat: lm.lat,
          lng: lm.lng,
          district: lm.district,
          openTime: lm.openTime,
          closeTime: lm.closeTime,
          closedDays: lm.closedDays,
          durationMinutes: stop.durationMinutes || lm.durationMinutes,
          entryCost: typeof stop.entryCost === "number" ? stop.entryCost : lm.entryCost,
          currency: matchedCity!.currency,
          isOutdoor: lm.isOutdoor,
          idealForSunset: Boolean(lm.idealForSunset ?? stop.idealForSunset),
          notes: stop.notes || lm.notes,
          dataSource: "verified"
        };
      }

      const cityLat = matchedCity?.lat;
      const cityLng = matchedCity?.lng;
      const coordsValid =
        hasValidCoords(stop.lat, stop.lng) &&
        (!matchedCity ||
          !hasValidCoords(cityLat, cityLng) ||
          haversineKm(stop.lat, stop.lng, cityLat!, cityLng!) <= 60);

      return {
        ...stop,
        id: stop.id || `stop-${dIdx + 1}-${Date.now()}-${sIdx}`,
        lat: coordsValid ? stop.lat : 0,
        lng: coordsValid ? stop.lng : 0,
        currency,
        dataSource: coordsValid && stop.dataSource !== "custom" ? (raw.dataSource || "ai") : "custom"
      };
    });

    const annotated = annotateDayTransit(mappedStops);
    return {
      ...day,
      stops: annotated.stops,
      totalDistanceKm: annotated.totalDistanceKm
    };
  });

  const hasVerified = enrichedDays.some((d) => d.stops.some((s) => s.dataSource === "verified"));
  const dataSource: GeneratedPlanResponse["dataSource"] =
    raw.dataSource || (hasVerified ? "verified" : "custom");

  return {
    ...raw,
    city: matchedCity?.name || raw.city || "Custom Destination",
    cityName: matchedCity?.name || raw.cityName || raw.city || "Custom Destination",
    country: matchedCity?.country || raw.country || "Worldwide",
    currency,
    currencySymbol,
    usdRate: raw.usdRate ?? matchedCity?.usdRate ?? 1,
    dailyFoodEstimate: raw.dailyFoodEstimate ?? matchedCity?.dailyFoodEstimate ?? 30,
    dataSource,
    days: enrichedDays,
    stops: enrichedDays[0]?.stops || []
  };
}

export function generateDeterministicPlan(userPrompt: string): GeneratedPlanResponse {
  const norm = userPrompt.toLowerCase();
  const daysCount = parseRequestedDays(norm);
  const matchedCity = findVerifiedCity(userPrompt);

  if (matchedCity) {
    const clusters = clusterByProximity(matchedCity.landmarks, daysCount);
    const days: ItineraryDay[] = clusters.map((cluster, dIdx) => {
      const rawStops: ItineraryStop[] = cluster.map((lm, idx) => ({
        id: `stop-${dIdx + 1}-${Date.now()}-${idx}`,
        poiId: `poi-${lm.name.toLowerCase().replace(/[^a-z0-9]/g, "-")}`,
        name: lm.name,
        category: lm.category,
        startTime: "09:30",
        endTime: "11:00",
        durationMinutes: lm.durationMinutes,
        lat: lm.lat,
        lng: lm.lng,
        district: lm.district,
        openTime: lm.openTime,
        closeTime: lm.closeTime,
        closedDays: lm.closedDays,
        entryCost: lm.entryCost,
        currency: matchedCity.currency,
        isOutdoor: lm.isOutdoor,
        idealForSunset: Boolean(lm.idealForSunset),
        notes: lm.notes,
        dataSource: "verified"
      }));

      const optimized = optimizeDayRoute(rawStops, "09:30");
      return {
        dayNumber: dIdx + 1,
        theme: matchedCity.themes[dIdx % matchedCity.themes.length] || `Day ${dIdx + 1} Discovery`,
        stops: optimized.stops,
        totalDistanceKm: optimized.totalDistanceKm
      };
    });

    return {
      city: matchedCity.name,
      cityName: matchedCity.name,
      country: matchedCity.country,
      theme: `${matchedCity.name} Verified Exploration Trail`,
      totalDays: days.length,
      days,
      stops: days[0]?.stops || [],
      currency: matchedCity.currency,
      currencySymbol: matchedCity.currencySymbol,
      usdRate: matchedCity.usdRate,
      dailyFoodEstimate: matchedCity.dailyFoodEstimate,
      dataSource: "verified"
    };
  }

  // Unlisted city while offline: clearly mark as unverified custom template
  const { name: guessedName } = buildCustomFallbackCity(userPrompt);
  const templateSlots: { name: string; category: ItineraryStop["category"]; isOutdoor: boolean; idealForSunset?: boolean; durationMinutes: number; notes: string }[] = [
    { name: `${guessedName} Historic Core (Verify Local Landmark)`, category: "heritage", isOutdoor: true, durationMinutes: 90, notes: "Unverified offline template — replace with a local landmark when online." },
    { name: `${guessedName} Local Market & Street Food`, category: "food", isOutdoor: true, durationMinutes: 75, notes: "Unverified offline template — verify market days & opening hours locally." },
    { name: `${guessedName} City Museum / Cultural Center`, category: "museum", isOutdoor: false, durationMinutes: 90, notes: "Unverified offline template — check local closure days (often Mondays)." },
    { name: `${guessedName} Sunset Overlook`, category: "viewpoint", isOutdoor: true, idealForSunset: true, durationMinutes: 75, notes: "Unverified offline template — verify exact viewpoint pin." }
  ];

  const days: ItineraryDay[] = Array.from({ length: daysCount }, (_, d) => {
    const stops: ItineraryStop[] = templateSlots.map((slot, idx) => ({
      id: `stop-${d + 1}-${Date.now()}-${idx}`,
      poiId: `poi-custom-${d + 1}-${idx}`,
      name: d === 0 ? slot.name : `${slot.name} (Day ${d + 1})`,
      category: slot.category,
      startTime: ["09:30", "11:30", "14:30", "17:15"][idx],
      endTime: ["11:00", "12:45", "16:00", "18:30"][idx],
      durationMinutes: slot.durationMinutes,
      lat: 0,
      lng: 0,
      isOutdoor: slot.isOutdoor,
      idealForSunset: Boolean(slot.idealForSunset),
      notes: slot.notes,
      currency: "USD",
      dataSource: "custom"
    }));
    return {
      dayNumber: d + 1,
      theme: `Day ${d + 1} ${guessedName} Outline (Offline Template)`,
      stops
    };
  });

  return {
    city: guessedName,
    cityName: guessedName,
    country: "Worldwide",
    theme: `${guessedName} Draft Itinerary (Unverified Offline)`,
    totalDays: daysCount,
    days,
    stops: days[0]?.stops || [],
    currency: "USD",
    currencySymbol: "$",
    usdRate: 1,
    dailyFoodEstimate: 30,
    dataSource: "custom"
  };
}

export async function generateAIPlan(userPrompt: string): Promise<GeneratedPlanResponse> {
  // 1. Try Vercel / serverless endpoint first
  try {
    const res = await fetch('/api/generate-plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: userPrompt, apiKey: getGeminiApiKey() })
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.source !== 'fallback' && (data.days?.length > 0 || data.stops?.length > 0)) {
        const totalDays = data.totalDays || data.days?.length || 1;
        const normalizedDays: ItineraryDay[] = (data.days && data.days.length > 0)
          ? data.days.map((d: any, dIdx: number) => ({
              dayNumber: d.dayNumber || dIdx + 1,
              theme: d.theme || `Day ${dIdx + 1} Exploration`,
              stops: (d.stops || []).map((s: any, idx: number) => ({
                id: `ai-stop-${dIdx + 1}-${Date.now()}-${idx}`,
                poiId: `poi-${(s.name || '').toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
                name: s.name,
                category: s.category || 'heritage',
                startTime: s.startTime || '10:00',
                endTime: s.endTime || '11:30',
                durationMinutes: Number(s.durationMinutes) || 75,
                lat: Number(s.lat) || 0,
                lng: Number(s.lng) || 0,
                isOutdoor: Boolean(s.isOutdoor),
                idealForSunset: Boolean(s.idealForSunset),
                notes: s.notes || undefined
              }))
            }))
          : [
              {
                dayNumber: 1,
                theme: data.theme || 'Day 1 Highlights',
                stops: data.stops || []
              }
            ];

        return validateAndEnrichPlan({
          city: data.city || data.cityName || 'Custom Destination',
          cityName: data.city || data.cityName || 'Custom Destination',
          country: data.country || 'Worldwide',
          theme: data.theme || 'Curated Exploration Trail',
          totalDays: totalDays,
          days: normalizedDays,
          stops: normalizedDays[0]?.stops || [],
          dataSource: 'ai'
        });
      }
    }
  } catch {
    // Fall through to client direct engine
  }

  // 2. Direct Gemini Call (if a custom or default key is provided)
  const apiKey = getGeminiApiKey();
  if (apiKey && apiKey.length > 10) {
    try {
      const systemPrompt = `You are an elite travel planner for POYALO.
The traveler requested: "${userPrompt}".
Identify the destination city, country, and duration requested (e.g. "3 days in Tokyo" -> 3 days, "weekend in Amsterdam" -> 2 days, or if unspecified default to 2 to 3 days). Maximum 5 days.
CRITICAL INSTRUCTION: You MUST use REAL, SPECIFIC, FAMOUS, and AUTHENTIC places, landmarks, museums, street markets, viewpoints, and neighborhood food spots for this exact destination (e.g. for Amsterdam: Anne Frank House, Rijksmuseum, Vondelpark, Dam Square, Albert Cuyp Market). NEVER use generic placeholder names like "Old Town Gate" or "Central Market". Every place must be a real verified location with accurate coordinates.

Return ONLY a valid JSON object matching this schema:
{
  "city": "Name of City",
  "country": "Name of Country",
  "theme": "Overall Trip Title",
  "totalDays": 2,
  "days": [
    {
      "dayNumber": 1,
      "theme": "Day 1 Theme",
      "stops": [
        {
          "name": "Specific Real Landmark Name",
          "category": "heritage" | "souk" | "museum" | "food" | "viewpoint",
          "startTime": "09:30",
          "endTime": "11:00",
          "durationMinutes": 90,
          "lat": 52.3600,
          "lng": 4.8852,
          "isOutdoor": true,
          "idealForSunset": false,
          "notes": "Authentic highlight or local tip"
        }
      ]
    }
  ]
}`;

      const modelsToTry = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
      let parsedJson: any = null;

      for (const model of modelsToTry) {
        try {
          const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ parts: [{ text: systemPrompt }] }],
                generationConfig: {
                  responseMimeType: 'application/json',
                  temperature: 0.5
                }
              })
            }
          );

          if (response.ok) {
            const data = await response.json();
            const textContent = data.candidates?.[0]?.content?.parts?.[0]?.text;
            if (textContent) {
              const cleanText = textContent.replace(/```json\s*|```/g, '').trim();
              const rawJson = JSON.parse(cleanText);
              const resJson = Array.isArray(rawJson) ? rawJson[0] : rawJson;
              if (resJson && (resJson.days?.length > 0 || resJson.stops?.length > 0)) {
                parsedJson = resJson;
                break;
              }
            }
          }
        } catch {
          // Try next model
        }
      }

      if (parsedJson) {
        const totalDays = parsedJson.totalDays || parsedJson.days?.length || 1;
        const normalizedDays: ItineraryDay[] = (parsedJson.days && parsedJson.days.length > 0)
          ? parsedJson.days.map((d: any, dIdx: number) => ({
              dayNumber: d.dayNumber || dIdx + 1,
              theme: d.theme || `Day ${dIdx + 1} Trail`,
              stops: (d.stops || []).map((s: any, idx: number) => ({
                id: `ai-stop-${dIdx + 1}-${Date.now()}-${idx}`,
                poiId: `poi-${(s.name || '').toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
                name: s.name,
                category: s.category || 'heritage',
                startTime: s.startTime || '10:00',
                endTime: s.endTime || '11:30',
                durationMinutes: Number(s.durationMinutes) || 75,
                lat: Number(s.lat) || 0,
                lng: Number(s.lng) || 0,
                isOutdoor: Boolean(s.isOutdoor),
                idealForSunset: Boolean(s.idealForSunset),
                notes: s.notes || undefined
              }))
            }))
          : [];

        return validateAndEnrichPlan({
          city: parsedJson.city || parsedJson.cityName || 'Custom Destination',
          cityName: parsedJson.city || parsedJson.cityName || 'Custom Destination',
          country: parsedJson.country || 'Worldwide',
          theme: parsedJson.theme || 'Curated Exploration Trail',
          totalDays: totalDays,
          days: normalizedDays,
          stops: normalizedDays[0]?.stops || [],
          dataSource: 'ai'
        });
      }
    } catch {
      // Gracefully fall through
    }
  }

  // 3. Fallback: Always returns a complete, beautiful plan in <10ms
  return generateDeterministicPlan(userPrompt);
}

export function generateDeterministicComicStory(
  placeOrCity: string,
  tone: ComicTone,
  era: EraLayer
): ComicStory {
  // First, check verified repository
  const existing = getComicForCityToneEra(placeOrCity, tone, era);
  if (existing && existing.cityName.toLowerCase() === placeOrCity.toLowerCase()) {
    return existing;
  }

  const cleanName = placeOrCity.charAt(0).toUpperCase() + placeOrCity.slice(1);
  const eraTitle = era === '1800s' ? '19th Century Origins' : era === '1950s' ? 'Mid-Century Rebirth' : 'Modern Metropolis';

  return {
    id: `comic-det-${Date.now()}`,
    placeId: `poi-${placeOrCity.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
    placeName: `${cleanName} Historic Quarter`,
    cityName: cleanName,
    eraLayer: era,
    tone: tone,
    title: `${cleanName}: ${eraTitle}`,
    tagline: `An illustrated adventure through the secret lore and vibrant history of ${cleanName}.`,
    panels: [
      {
        panelNumber: 1,
        narrativeCaption: `ARRIVAL IN ${cleanName.toUpperCase()} • ${era === '1800s' ? '1880' : era === '1950s' ? '1955' : 'PRESENT DAY'}`,
        panelScene: `First glimpse of the bustling historic center of ${cleanName}.`,
        illustrationEmoji: '🏛️',
        illustrationBgColor: '#FEF3C7',
        speechBubbles: [
          {
            speaker: 'Local Guide',
            avatarEmoji: '🧭',
            text: `Welcome to ${cleanName}! Every cobblestone here holds centuries of travelers' secrets!`,
            type: 'speech',
            pointerDirection: 'bottom-left'
          },
          {
            speaker: 'Explorer',
            avatarEmoji: '🎒',
            text: `I've traveled across continents just to see this legendary quarter!`,
            type: 'thought',
            pointerDirection: 'bottom-right'
          }
        ],
        soundEffect: {
          text: 'WELCOME!',
          color: '#1B3FFF',
          rotationDeg: -5
        }
      },
      {
        panelNumber: 2,
        narrativeCaption: `THE CULTURAL DISCOVERY AT THE CENTRAL BAZAAR`,
        panelScene: `Sampling authentic delicacies and meeting local artisans.`,
        illustrationEmoji: '☕',
        illustrationBgColor: '#DBEAFE',
        speechBubbles: [
          {
            speaker: 'Master Artisan',
            avatarEmoji: '👨🏽‍🍳',
            text: `Taste this recipe! Our families have perfected this flavor for generations.`,
            type: 'speech',
            pointerDirection: 'bottom-left'
          },
          {
            speaker: 'Explorer',
            avatarEmoji: '😋',
            text: `Incredible! You can never find this authenticity in tourist guidebooks.`,
            type: 'shout',
            pointerDirection: 'bottom-right'
          }
        ],
        soundEffect: {
          text: 'DELICIOUS!',
          color: '#FF5722',
          rotationDeg: 6
        }
      },
      {
        panelNumber: 3,
        narrativeCaption: `SUNSET VISTA OVER ${cleanName.toUpperCase()}`,
        panelScene: `Golden hour light descending over the magnificent architecture.`,
        illustrationEmoji: '🌅',
        illustrationBgColor: '#DCFCE7',
        speechBubbles: [
          {
            speaker: 'Local Guide',
            avatarEmoji: '🧭',
            text: `As twilight falls, the true magic of ${cleanName} awakens. Shall we go further?`,
            type: 'speech',
            pointerDirection: 'bottom-left'
          },
          {
            speaker: 'Explorer',
            avatarEmoji: '✨',
            text: `POYALO! The journey has only just begun!`,
            type: 'shout',
            pointerDirection: 'bottom-right'
          }
        ],
        soundEffect: {
          text: 'POYALO!',
          color: '#10B981',
          rotationDeg: -4
        }
      }
    ],
    sources: [`${cleanName} Historical Archives`, 'POYALO Global Storytelling Collective']
  };
}

export async function generateAIComicStory(
  placeOrCity: string,
  tone: ComicTone,
  era: EraLayer
): Promise<ComicStory> {
  const apiKey = getGeminiApiKey();

  // 1. Try serverless endpoint first (has access to server-side GEMINI_API_KEY)
  try {
    const res = await fetch('/api/generate-comic', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ placeOrCity, tone, era, apiKey })
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.panels && data.panels.length > 0) {
        return {
          id: data.id || `ai-comic-${Date.now()}`,
          placeId: data.placeId || `poi-${placeOrCity.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
          placeName: data.placeName || placeOrCity,
          cityName: data.cityName || placeOrCity,
          eraLayer: data.eraLayer || era,
          tone: data.tone || tone,
          title: data.title || `${placeOrCity} Story`,
          tagline: data.tagline || 'An illustrated journey into local history.',
          panels: data.panels,
          sources: data.sources || ['Local Historical Archives']
        };
      }
    }
  } catch {
    // Continue to direct client engine
  }

  // 2. Direct client call (if user has custom key)
  if (apiKey && apiKey.length > 10) {
    try {
      const prompt = `Create a 3-panel comic story for "${placeOrCity}" in tone "${tone}" and era layer "${era}".
Follow the POYALO comic style with narrative caption, scenes, speech bubbles, sound effects, and sources.

Return a valid JSON object matching this schema:
{
  "title": "Comic Episode Title",
  "tagline": "Witty 1-sentence subtitle",
  "cityName": "${placeOrCity}",
  "panels": [
    {
      "panelNumber": 1,
      "narrativeCaption": "CAPTION IN CAPS",
      "panelScene": "Scene description",
      "illustrationEmoji": "🏛️",
      "illustrationBgColor": "#FEF3C7",
      "speechBubbles": [
        {
          "speaker": "Character Name",
          "avatarEmoji": "🤠",
          "text": "Dialogue line",
          "type": "speech" | "thought" | "shout",
          "pointerDirection": "bottom-left" | "bottom-right"
        }
      ],
      "soundEffect": {
        "text": "BOOM!",
        "color": "#FF5722",
        "rotationDeg": -6
      }
    }
  ],
  "sources": ["Source 1", "Source 2"]
}`;

      const modelsToTry = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
      for (const model of modelsToTry) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
          const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                responseMimeType: 'application/json',
                temperature: 0.8
              }
            })
          });

          if (response.ok) {
            const data = await response.json();
            const textContent = data.candidates?.[0]?.content?.parts?.[0]?.text;
            if (textContent) {
              const cleanText = textContent.replace(/```json\s*|```/g, '').trim();
              const parsed = JSON.parse(cleanText);
              const comic = Array.isArray(parsed) ? parsed[0] : parsed;
              if (comic && comic.panels && comic.panels.length > 0) {
                return {
                  id: `ai-comic-${Date.now()}`,
                  placeId: `poi-${placeOrCity.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
                  placeName: placeOrCity,
                  cityName: comic.cityName || placeOrCity,
                  eraLayer: era,
                  tone: tone,
                  title: comic.title || `${placeOrCity} Story`,
                  tagline: comic.tagline || 'An illustrated journey into local history.',
                  panels: comic.panels,
                  sources: comic.sources || ['Local Historical Archives']
                };
              }
            }
          }
        } catch {
          // Try next model
        }
      }
    } catch {
      // Fall through to deterministic comic engine
    }
  }

  // Guaranteed deterministic comic engine (NEVER fails)
  return generateDeterministicComicStory(placeOrCity, tone, era);
}

export interface GeneratedMythItem {
  id: string;
  city: string;
  country: string;
  category: 'humans' | 'monuments' | 'food' | 'traditional' | 'safety';
  categoryLabel: string;
  emoji: string;
  myth: string;
  reality: string;
  insiderTip: string;
  severity: 'high' | 'medium' | 'fun';
}

export function generateDeterministicMyths(destinationName: string): GeneratedMythItem[] {
  // Check curated myths
  const norm = destinationName.trim().toLowerCase();
  const matchedKey = Object.keys(CURATED_MYTHS).find(k => k.toLowerCase() === norm || norm.includes(k.toLowerCase()));

  if (matchedKey && CURATED_MYTHS[matchedKey]) {
    return CURATED_MYTHS[matchedKey].map(m => ({ ...m }));
  }

  const clean = destinationName.charAt(0).toUpperCase() + destinationName.slice(1);

  return [
    {
      id: `myth-${Date.now()}-1`,
      city: clean,
      country: 'Worldwide',
      category: 'humans',
      categoryLabel: 'People & Hospitality',
      emoji: '🤝',
      myth: `Locals in ${clean} are cold towards foreign visitors who do not speak the local language fluently.`,
      reality: `Residents in ${clean} deeply appreciate visitors who make the effort to learn even basic polite greetings like "Hello" and "Thank you". Modesty and patience open warm doors.`,
      insiderTip: `Learn 3 polite phrases in the local dialect; it immediately transforms transactional interactions into genuine smiles.`,
      severity: 'fun'
    },
    {
      id: `myth-${Date.now()}-2`,
      city: clean,
      country: 'Worldwide',
      category: 'food',
      categoryLabel: 'Dining Traditions',
      emoji: '🍲',
      myth: `Eating well in ${clean} requires booking expensive luxury restaurants weeks in advance.`,
      reality: `The most authentic and unforgettable flavors in ${clean} are found in humble neighborhood family bistros, markets, and street counters where locals eat daily.`,
      insiderTip: `Avoid venues directly facing major monument plazas with multi-language picture menus. Walk two streets back into residential alleys for real home cooking.`,
      severity: 'medium'
    },
    {
      id: `myth-${Date.now()}-3`,
      city: clean,
      country: 'Worldwide',
      category: 'monuments',
      categoryLabel: 'Landmark Realities',
      emoji: '🏛️',
      myth: `You can easily buy tickets at the monument entrance counter without reserving ahead.`,
      reality: `Major attractions in ${clean} enforce strict timed-entry slots to protect historic architecture. Walk-in queues can exceed 2.5 hours or be completely sold out.`,
      insiderTip: `Reserve official entry tickets online 10 to 14 days before your trip. Select the earliest morning slot (09:00) to enjoy the sights before tour bus crowds arrive.`,
      severity: 'high'
    },
    {
      id: `myth-${Date.now()}-4`,
      city: clean,
      country: 'Worldwide',
      category: 'traditional',
      categoryLabel: 'Customs & Etiquette',
      emoji: '💡',
      myth: `Tipping generously with cash at tables is required everywhere in ${clean}.`,
      reality: `Service charges and staff wages in ${clean} are typically integrated directly into menu pricing. Over-tipping can occasionally cause polite confusion.`,
      insiderTip: `Rounding up the bill to the nearest note or leaving small pocket change is standard practice and deeply appreciated.`,
      severity: 'fun'
    }
  ];
}

export async function generateAIMyths(destinationName: string): Promise<GeneratedMythItem[]> {
  const apiKey = getGeminiApiKey();

  // 1. Try serverless endpoint first (has access to server-side GEMINI_API_KEY)
  try {
    const res = await fetch('/api/generate-myths', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ destinationName, apiKey })
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        return data.map((m: any, idx: number) => ({
          id: m.id || `ai-myth-${Date.now()}-${idx}`,
          city: destinationName,
          country: m.country || 'Destination',
          category: m.category || 'traditional',
          categoryLabel: m.categoryLabel || 'Local Lore',
          emoji: m.emoji || '💡',
          myth: m.myth || 'Common tourist misconception.',
          reality: m.reality || 'The local authentic reality.',
          insiderTip: m.insiderTip || 'Be respectful and ask locals politely.',
          severity: m.severity || 'fun'
        }));
      }
    }
  } catch {
    // Continue to direct client engine
  }

  // 2. Direct client call (if user has custom key)
  if (apiKey && apiKey.length > 10) {
    try {
      const prompt = `You are a cultural myth-buster and local etiquette expert for POYALO travel app.
The traveler has booked or is planning a trip to: "${destinationName}".
Identify the most prevalent myths, misconceptions, tourist stereotypes, and cultural traps related to:
1. The local humans / people & their social etiquette
2. Famous monuments & attractions
3. Food, dining, and drinking traditions
4. Real tourist traps or safety realities

Return ONLY a valid JSON array of 4 distinct myth objects matching this schema:
[
  {
    "category": "humans" | "monuments" | "food" | "traditional" | "safety",
    "categoryLabel": "Short category title",
    "emoji": "Single emoji",
    "myth": "The common false belief (1-2 sentences)",
    "reality": "The authentic local reality (2 sentences)",
    "insiderTip": "Actionable advice (1-2 sentences)",
    "severity": "high" | "medium" | "fun"
  }
]`;

      const modelsToTry = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
      for (const model of modelsToTry) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
          const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                responseMimeType: 'application/json',
                temperature: 0.7
              }
            })
          });

          if (response.ok) {
            const data = await response.json();
            const textContent = data.candidates?.[0]?.content?.parts?.[0]?.text;
            if (textContent) {
              const cleanText = textContent.replace(/```json\s*|```/g, '').trim();
              const parsed = JSON.parse(cleanText);
              const items = Array.isArray(parsed) ? parsed : parsed.myths || [];
              if (items.length > 0) {
                return items.map((m: any, idx: number) => ({
                  id: `ai-myth-${Date.now()}-${idx}`,
                  city: destinationName,
                  country: m.country || 'Destination',
                  category: m.category || 'traditional',
                  categoryLabel: m.categoryLabel || 'Local Lore',
                  emoji: m.emoji || '💡',
                  myth: m.myth || 'Common tourist misconception.',
                  reality: m.reality || 'The local authentic reality.',
                  insiderTip: m.insiderTip || 'Be respectful and ask locals politely.',
                  severity: m.severity || 'fun'
                }));
              }
            }
          }
        } catch {
          // Try next model
        }
      }
    } catch {
      // Fall through to deterministic myth engine
    }
  }

  // Guaranteed deterministic myths engine (NEVER fails)
  return generateDeterministicMyths(destinationName);
}
