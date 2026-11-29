import React, { useState, useEffect, useMemo } from 'react';
import confetti from 'canvas-confetti';
import { 
  Sparkles, 
  HelpCircle, 
  AlertCircle, 
  CheckCircle2, 
  Lightbulb, 
  Share2, 
  Search, 
  RotateCcw, 
  Flame, 
  MapPin, 
  Compass,
  Check,
  X,
  Send,
  MessageSquarePlus,
  Bookmark
} from 'lucide-react';
import { CURATED_MYTHS, POPULAR_DESTINATIONS, TravelMyth } from '../../data/mythData';
import { generateAIMyths } from '../../services/aiService';

interface MythPointerViewProps {
  initialCity?: string;
  onSelectCity?: (city: string) => void;
}

interface UserSuggestedMyth {
  id: string;
  placeName: string;
  category: string;
  content: string;
  submittedAt: string;
}

export const MythPointerView: React.FC<MythPointerViewProps> = ({
  initialCity = '',
  onSelectCity
}) => {
  const [selectedCity, setSelectedCity] = useState<string>(initialCity);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [customInput, setCustomInput] = useState<string>('');
  const [isGeneratingAI, setIsGeneratingAI] = useState<boolean>(false);
  const [customMyths, setCustomMyths] = useState<Record<string, TravelMyth[]>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Suggest Myth to Admin Modal States
  const [isSuggestModalOpen, setIsSuggestModalOpen] = useState<boolean>(false);
  const [suggestPlace, setSuggestPlace] = useState<string>('');
  const [suggestCategory, setSuggestCategory] = useState<string>('Cultural Etiquette & Society');
  const [suggestContent, setSuggestContent] = useState<string>('');
  const [suggestToast, setSuggestToast] = useState<string | null>(null);
  const [suggestError, setSuggestError] = useState<string | null>(null);
  const [submittedCount, setSubmittedCount] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('poyalo_user_submitted_myths');
      return saved ? JSON.parse(saved).length : 0;
    } catch {
      return 0;
    }
  });

  // Sync state whenever initialCity changes from parent (e.g. planner or route selection)
  useEffect(() => {
    if (initialCity && initialCity.trim()) {
      const trimmed = initialCity.trim();
      setSelectedCity(trimmed);
      setActiveCategory('all');
    }
  }, [initialCity]);

  // Match against curated keys case-insensitively
  const resolvedCuratedKey = useMemo(() => {
    const target = selectedCity.trim().toLowerCase();
    return Object.keys(CURATED_MYTHS).find(k => 
      k.toLowerCase() === target || 
      target.includes(k.toLowerCase()) || 
      k.toLowerCase().includes(target)
    ) || null;
  }, [selectedCity]);

  // Auto-fetch with POYALO AI if a non-curated city is selected and not in custom cache
  useEffect(() => {
    if (!resolvedCuratedKey && !customMyths[selectedCity] && selectedCity && selectedCity !== 'Worldwide') {
      let isMounted = true;
      setIsGeneratingAI(true);
      generateAIMyths(selectedCity)
        .then((generated) => {
          if (isMounted && generated && generated.length > 0) {
            setCustomMyths(prev => ({ ...prev, [selectedCity]: generated }));
          }
        })
        .catch(err => {
          console.warn('Auto AI myth generation error:', err);
        })
        .finally(() => {
          if (isMounted) setIsGeneratingAI(false);
        });

      return () => { isMounted = false; };
    }
  }, [selectedCity, resolvedCuratedKey, customMyths]);

  // Active myths list
  const activeMyths: TravelMyth[] = useMemo(() => {
    if (selectedCity && customMyths[selectedCity]) {
      return customMyths[selectedCity];
    }
    if (resolvedCuratedKey && CURATED_MYTHS[resolvedCuratedKey]) {
      return CURATED_MYTHS[resolvedCuratedKey];
    }
    if (selectedCity && CURATED_MYTHS[selectedCity]) {
      return CURATED_MYTHS[selectedCity];
    }
    // Default when no city is selected: combine all curated worldwide myths
    return Object.values(CURATED_MYTHS).flat();
  }, [selectedCity, resolvedCuratedKey, customMyths]);

  const filteredMyths = useMemo(() => {
    if (activeCategory === 'all') return activeMyths;
    return activeMyths.filter(m => m.category === activeCategory);
  }, [activeMyths, activeCategory]);

  const handleCityChange = (cityName: string) => {
    setSelectedCity(cityName);
    setActiveCategory('all');
    if (onSelectCity) onSelectCity(cityName);
  };

  const handleGenerateCustomCity = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const target = customInput.trim();
    if (!target) return;

    const match = POPULAR_DESTINATIONS.find(d => 
      d.name.toLowerCase() === target.toLowerCase() || target.toLowerCase().includes(d.name.toLowerCase())
    );
    if (match) {
      handleCityChange(match.name);
      setCustomInput('');
      return;
    }

    setIsGeneratingAI(true);
    try {
      const generated = await generateAIMyths(target);
      if (generated && generated.length > 0) {
        setCustomMyths(prev => ({
          ...prev,
          [target]: generated
        }));
        setSelectedCity(target);
        setActiveCategory('all');
        setCustomInput('');
        if (onSelectCity) onSelectCity(target);
      }
    } catch (err) {
      console.warn('Custom myth generation notice:', err);
    } finally {
      setIsGeneratingAI(false);
    }
  };

  const handleShareMyth = (myth: TravelMyth) => {
    const text = `❌ MYTH: ${myth.myth}\n✅ REALITY: ${myth.reality}\n💡 INSIDER TIP: ${myth.insiderTip}\n\nVia POYALO Myth Pointer for ${myth.city}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedId(myth.id);
      setTimeout(() => setCopiedId(null), 2500);
    }
  };

  const handleOpenSuggestModal = () => {
    setSuggestPlace(selectedCity || '');
    setSuggestError(null);
    setIsSuggestModalOpen(true);
  };

  const handleSubmitSuggestedMyth = (e: React.FormEvent) => {
    e.preventDefault();
    if (!suggestPlace.trim() || !suggestCategory.trim() || !suggestContent.trim()) {
      setSuggestError('Please fill out all 3 boxes (Place name, Category, and Myth content) before submitting.');
      return;
    }
    setSuggestError(null);

    const newSuggestion: UserSuggestedMyth = {
      id: `myth-sub-${Date.now()}`,
      placeName: suggestPlace.trim(),
      category: suggestCategory.trim(),
      content: suggestContent.trim(),
      submittedAt: new Date().toISOString()
    };

    try {
      const existing = JSON.parse(localStorage.getItem('poyalo_user_submitted_myths') || '[]');
      existing.unshift(newSuggestion);
      localStorage.setItem('poyalo_user_submitted_myths', JSON.stringify(existing));
      setSubmittedCount(existing.length);
    } catch (err) {
      console.warn('Storage error saving myth:', err);
    }

    try {
      confetti({ particleCount: 40, spread: 60, origin: { y: 0.6 } });
    } catch {}

    setSuggestToast(`✨ Myth for ${newSuggestion.placeName} submitted to POYALO admin review!`);
    setIsSuggestModalOpen(false);
    setSuggestContent('');

    setTimeout(() => {
      setSuggestToast(null);
    }, 4500);
  };

  return (
    <div className="space-y-6 pb-24 max-w-4xl mx-auto">
      
      {/* Header Banner */}
      <div className="bg-[#FFFFFF] dark:bg-[#162033] border-[2.5px] border-[#111827] dark:border-[#CBD5E1] rounded-2xl p-4 sm:p-6 shadow-[4px_4px_0px_#111827] dark:shadow-[4px_4px_0px_#334155] relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-[#FF5722] text-white px-2.5 py-0.5 rounded font-mono font-black text-xs uppercase border border-[#111827] dark:border-[#CBD5E1]">
                POYALO • MYTH POINTER
              </span>
              <span className="bg-[#FBBF24] text-[#111827] px-2 py-0.5 rounded font-mono font-bold text-[11px] border border-[#111827]">
                CULTURE & REALITY AUDIT
              </span>
            </div>
            
            <h1 className="text-2xl sm:text-3xl font-display font-black text-[#111827] dark:text-[#F8FAFC] mt-2 tracking-tight">
              Destination Myth Buster & Local Lore
            </h1>
            <p className="text-xs sm:text-sm font-mono text-gray-700 dark:text-slate-300 mt-1 max-w-2xl">
              Don’t fall for outdated stereotypes or embarrassing tourist traps. Based on your destination, 
              we point out cultural truths, etiquette customs, monument realities, and food etiquette before you land.
            </p>
          </div>

          {/* Suggest a Myth to Admin Button */}
          <button
            type="button"
            onClick={handleOpenSuggestModal}
            className="self-start sm:self-center px-4 py-2.5 bg-[#9333EA] hover:bg-[#7E22CE] text-white border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl font-mono font-black text-xs uppercase shadow-[3px_3px_0px_#111827] dark:shadow-[3px_3px_0px_#334155] flex items-center space-x-2 active:translate-x-0.5 active:translate-y-0.5 transition-all whitespace-nowrap min-h-[44px]"
          >
            <Lightbulb className="w-4 h-4 text-amber-300" />
            <span>SUGGEST MYTH TO ADMIN</span>
            {submittedCount > 0 && (
              <span className="bg-amber-300 text-[#111827] text-[10px] px-1.5 py-0.2 rounded font-black border border-[#111827]">
                {submittedCount}
              </span>
            )}
          </button>
        </div>

        {/* Suggestion Toast notification */}
        {suggestToast && (
          <div className="mt-4 p-3 bg-emerald-100 dark:bg-emerald-950/70 border-2 border-[#111827] dark:border-emerald-400 rounded-xl text-emerald-950 dark:text-emerald-100 text-xs font-mono font-bold flex items-center space-x-2 shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#334155] animate-bounce">
            <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
            <span>{suggestToast}</span>
          </div>
        )}

        {/* Destination Quick Selector Pills */}
        <div className="mt-4 pt-3 border-t border-gray-200 dark:border-slate-700">
          <label className="block text-[11px] font-mono font-black text-gray-500 dark:text-slate-400 uppercase mb-2">
            SELECT OR SWITCH DESTINATION:
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => handleCityChange('')}
              className={`px-3 py-1.5 rounded-xl text-xs font-mono font-black flex items-center space-x-1.5 transition-all border-2 border-[#111827] dark:border-[#CBD5E1] min-h-[38px] ${
                !selectedCity
                  ? 'bg-[#1B3FFF] text-white shadow-[3px_3px_0px_#111827] dark:shadow-[3px_3px_0px_#334155] -translate-y-0.5'
                  : 'bg-[#FDFBF7] dark:bg-[#0F172A] text-[#111827] dark:text-[#F8FAFC] hover:bg-gray-100 dark:hover:bg-slate-800'
              }`}
            >
              <span>🌍</span>
              <span>ALL WORLDWIDE</span>
            </button>
            {POPULAR_DESTINATIONS.map((dest) => {
              const isSelected = selectedCity.toLowerCase() === dest.name.toLowerCase();
              return (
                <button
                  key={dest.name}
                  onClick={() => handleCityChange(dest.name)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-mono font-black flex items-center space-x-1.5 transition-all border-2 border-[#111827] dark:border-[#CBD5E1] min-h-[38px] ${
                    isSelected
                      ? 'bg-[#1B3FFF] text-white shadow-[3px_3px_0px_#111827] dark:shadow-[3px_3px_0px_#334155] -translate-y-0.5'
                      : 'bg-[#FDFBF7] dark:bg-[#0F172A] text-[#111827] dark:text-[#F8FAFC] hover:bg-gray-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{dest.flag}</span>
                  <span>{dest.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Worldwide AI Search Input */}
        <form onSubmit={handleGenerateCustomCity} className="mt-4 flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-slate-400" />
            <input
              type="text"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="Or enter any city in the world (e.g. Kyoto, Reykjavik, Marrakech)..."
              className="w-full pl-9 pr-3 py-2.5 bg-[#FDFBF7] dark:bg-[#0F172A] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl font-mono text-xs font-bold text-[#111827] dark:text-[#F8FAFC] dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#FF5722]"
            />
          </div>
          <button
            type="submit"
            disabled={isGeneratingAI || !customInput.trim()}
            className="px-4 py-2.5 bg-[#111827] dark:bg-[#1B3FFF] text-white border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl font-display font-black text-xs uppercase tracking-wider shadow-[3px_3px_0px_#FF5722] hover:bg-gray-800 dark:hover:bg-[#1532CC] disabled:opacity-65 disabled:cursor-not-allowed flex items-center justify-center space-x-2 min-h-[44px]"
          >
            {isGeneratingAI ? (
              <>
                <Sparkles className="w-4 h-4 animate-spin text-amber-300" />
                <span>AI DEBUNKING...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>DEBUNK WITH POYALO AI</span>
              </>
            )}
          </button>
        </form>
      </div>

      {/* Active City & Category Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl p-3 shadow-[3px_3px_0px_#111827] dark:shadow-[3px_3px_0px_#334155]">
        <div className="flex items-center space-x-2">
          <span className="text-xl">📍</span>
          <div>
            <span className="text-[10px] font-mono font-bold text-gray-500 dark:text-slate-400 uppercase block leading-none">
              CURRENTLY VIEWING MYTHS FOR
            </span>
            <span className="text-lg font-display font-black text-[#111827] dark:text-[#F8FAFC] leading-tight">
              {resolvedCuratedKey || (selectedCity ? selectedCity : 'ALL WORLDWIDE DESTINATIONS')}
            </span>
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all', label: 'ALL MYTHS' },
            { id: 'humans', label: '👥 HUMANS & SOCIETY' },
            { id: 'monuments', label: '🏛️ MONUMENTS' },
            { id: 'food', label: '🍜 FOOD & DRINK' },
            { id: 'traditional', label: '📜 TRADITIONS' },
            { id: 'safety', label: '⚠️ TRAPS & SAFETY' }
          ].map(cat => (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-black border border-[#111827] dark:border-[#CBD5E1] transition-all ${
                activeCategory === cat.id
                  ? 'bg-[#111827] dark:bg-[#FF5722] text-white shadow-[2px_2px_0px_#FBBF24]'
                  : 'bg-[#FDFBF7] dark:bg-[#0F172A] text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Loading AI State */}
      {isGeneratingAI && (
        <div className="bg-[#FEF3C7] dark:bg-amber-950/70 border-[2.5px] border-[#111827] dark:border-amber-400 rounded-2xl p-6 text-center space-y-3 shadow-[4px_4px_0px_#111827] dark:shadow-[4px_4px_0px_#334155] animate-pulse">
          <Sparkles className="w-8 h-8 mx-auto text-[#FF5722] animate-spin" />
          <h3 className="text-lg font-display font-black text-[#111827] dark:text-amber-100">
            Consulting Cultural Historians & POYALO AI...
          </h3>
          <p className="text-xs font-mono text-gray-700 dark:text-amber-200">
            Debunking common tourist myths, dining misconceptions, and local etiquette realities for {customInput || selectedCity}.
          </p>
        </div>
      )}

      {/* Myths Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredMyths.map((myth) => {
          const isCopied = copiedId === myth.id;

          return (
            <div
              key={myth.id}
              className="bg-white dark:bg-[#162033] border-[2.5px] border-[#111827] dark:border-[#CBD5E1] rounded-2xl p-4 sm:p-5 shadow-[4px_4px_0px_#111827] dark:shadow-[4px_4px_0px_#334155] flex flex-col justify-between space-y-4 hover:-translate-y-0.5 transition-transform"
            >
              <div className="space-y-3">
                
                {/* Card Top: Category & Emoji */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <span className="text-2xl p-1 bg-[#FDFBF7] dark:bg-[#0F172A] border border-[#111827] dark:border-[#CBD5E1] rounded-lg">
                      {myth.emoji}
                    </span>
                    <div>
                      <span className="text-[10px] font-mono font-black uppercase text-gray-500 dark:text-slate-400 block leading-none">
                        {myth.categoryLabel}
                      </span>
                      <span className="text-xs font-display font-black text-[#111827] dark:text-[#F8FAFC]">
                        {myth.city}
                      </span>
                    </div>
                  </div>

                  <span className={`text-[10px] font-mono font-black uppercase px-2 py-0.5 rounded border border-[#111827] dark:border-[#CBD5E1] ${
                    myth.severity === 'high' 
                      ? 'bg-red-100 dark:bg-red-950/80 text-red-800 dark:text-red-200' 
                      : myth.severity === 'medium'
                      ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-200'
                      : 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-200'
                  }`}>
                    {myth.severity === 'high' ? '⚠️ CRITICAL ETIQUETTE' : myth.severity === 'medium' ? '⚡ TOURIST TRAP' : '✨ FUN FACT'}
                  </span>
                </div>

                {/* The Myth (Red Box) */}
                <div className="p-3 bg-red-50 dark:bg-red-950/55 border-2 border-red-900/40 dark:border-red-400/60 rounded-xl space-y-1">
                  <div className="flex items-center space-x-1.5">
                    <span className="bg-red-600 text-white font-mono font-black text-[9px] uppercase px-1.5 py-0.2 rounded">
                      ❌ THE BUSTED MYTH
                    </span>
                  </div>
                  <p className="text-xs font-display font-bold text-red-950 dark:text-red-100 italic">
                    "{myth.myth}"
                  </p>
                </div>

                {/* The Reality (Emerald Box) */}
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/55 border-2 border-emerald-900/40 dark:border-emerald-400/60 rounded-xl space-y-1">
                  <div className="flex items-center space-x-1.5">
                    <span className="bg-emerald-600 text-white font-mono font-black text-[9px] uppercase px-1.5 py-0.2 rounded">
                      ✅ THE AUTHENTIC REALITY
                    </span>
                  </div>
                  <p className="text-xs font-mono font-bold text-emerald-950 dark:text-emerald-100">
                    {myth.reality}
                  </p>
                </div>

                {/* Insider Tip (Yellow Box) */}
                <div className="p-3 bg-amber-50 dark:bg-amber-950/55 border-2 border-amber-900/40 dark:border-amber-400/60 rounded-xl space-y-1">
                  <div className="flex items-center space-x-1.5 text-amber-900 dark:text-amber-200 font-mono font-black text-[9px] uppercase">
                    <Lightbulb className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>LOCAL INSIDER ADVICE:</span>
                  </div>
                  <p className="text-[11px] font-mono text-amber-950 dark:text-amber-100">
                    {myth.insiderTip}
                  </p>
                </div>

              </div>

              {/* Share / Copy Action */}
              <div className="pt-2 border-t border-gray-100 dark:border-slate-700 flex items-center justify-between">
                <span className="text-[10px] font-mono text-gray-400 dark:text-slate-400">
                  POYALO Cultural Intelligence
                </span>
                <button
                  onClick={() => handleShareMyth(myth)}
                  className="px-3 py-1.5 bg-[#FDFBF7] dark:bg-[#0F172A] hover:bg-[#111827] dark:hover:bg-[#1B3FFF] hover:text-white text-[#111827] dark:text-[#F8FAFC] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-lg text-[10px] font-mono font-black transition-colors flex items-center space-x-1 active:scale-95"
                >
                  {isCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>COPIED TO CLIPBOARD!</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5" />
                      <span>SHARE THIS MYTH</span>
                    </>
                  )}
                </button>
              </div>

            </div>
          );
        })}
      </div>

      {filteredMyths.length === 0 && !isGeneratingAI && (
        <div className="text-center py-12 bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-2xl shadow-[4px_4px_0px_#111827] dark:shadow-[4px_4px_0px_#334155] p-6">
          <p className="text-sm font-mono font-bold text-gray-500 dark:text-slate-300">
            No myths found for this filter. Try selecting "ALL MYTHS" or enter another city above!
          </p>
        </div>
      )}

      {/* SUGGEST MYTH TO ADMIN MODAL WINDOW (3 BOXES) */}
      {isSuggestModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white dark:bg-[#162033] border-[2.5px] border-[#111827] dark:border-[#CBD5E1] rounded-2xl p-5 sm:p-6 max-w-lg w-full shadow-[6px_6px_0px_#111827] dark:shadow-[6px_6px_0px_#334155] space-y-4 my-8">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b-2 border-[#111827] dark:border-[#CBD5E1]">
              <div>
                <span className="bg-[#9333EA] text-white text-[10px] font-mono font-black px-2 py-0.5 rounded border border-[#111827] dark:border-[#CBD5E1] uppercase">
                  COMMUNITY CONTRIBUTION
                </span>
                <h3 className="font-display font-black text-xl text-[#111827] dark:text-[#F8FAFC] mt-1">
                  Suggest a Travel Myth to Admin
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsSuggestModalOpen(false)}
                className="w-8 h-8 rounded-lg border-2 border-[#111827] dark:border-[#CBD5E1] bg-[#FDFBF7] dark:bg-[#0F172A] hover:bg-gray-100 dark:hover:bg-slate-800 flex items-center justify-center text-gray-700 dark:text-[#F8FAFC] shadow-[1.5px_1.5px_0px_#111827] dark:shadow-[1.5px_1.5px_0px_#334155]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs font-mono text-gray-600 dark:text-slate-300">
              Discovered an outdated travel stereotype, hidden tourist trap, or dining misconception? Fill out the 3 boxes below to submit it directly for curator review.
            </p>

            <form onSubmit={handleSubmitSuggestedMyth} className="space-y-4">
              {suggestError && (
                <div className="p-3 bg-rose-100 dark:bg-rose-950/80 border-2 border-[#111827] dark:border-rose-400 rounded-xl text-rose-950 dark:text-rose-100 text-xs font-mono font-bold shadow-[2px_2px_0px_#111827]">
                  ⚠️ {suggestError}
                </div>
              )}
              
              {/* BOX 1: PLACE NAME */}
              <div>
                <label className="block text-xs font-mono font-black text-[#111827] dark:text-[#F8FAFC] uppercase mb-1">
                  BOX 1 • Destination Place Name:
                </label>
                <input
                  type="text"
                  required
                  value={suggestPlace}
                  onChange={(e) => setSuggestPlace(e.target.value)}
                  placeholder="e.g. Kyoto, Japan or Venice, Italy or Dubai, UAE"
                  className="w-full px-3.5 py-2.5 bg-[#FDFBF7] dark:bg-[#0F172A] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl font-mono text-xs font-bold text-[#111827] dark:text-[#F8FAFC] dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#9333EA] shadow-inner"
                />
              </div>

              {/* BOX 2: CATEGORY OF MYTH */}
              <div>
                <label className="block text-xs font-mono font-black text-[#111827] dark:text-[#F8FAFC] uppercase mb-1">
                  BOX 2 • Category of Myth:
                </label>
                <select
                  value={suggestCategory}
                  onChange={(e) => setSuggestCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#FDFBF7] dark:bg-[#0F172A] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl font-mono text-xs font-bold text-[#111827] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#9333EA]"
                >
                  <option value="Cultural Etiquette & Society">👥 Humans, Society & Local Etiquette</option>
                  <option value="Monuments & Sightseeing Realities">🏛️ Monuments & Sightseeing Realities</option>
                  <option value="Food & Dining Misconceptions">🍜 Food, Tipping & Dining Customs</option>
                  <option value="Ancient Traditions & Folklore">📜 Ancient Traditions, Taboos & Superstitions</option>
                  <option value="Tourist Traps & Safety Scams">⚠️ Tourist Traps, Scams & Street Safety</option>
                  <option value="Pricing, Currency & Haggling">💰 Pricing, Cash vs Card & Haggling</option>
                  <option value="Local Laws & Dress Code">⚖️ Local Laws & Dress Regulations</option>
                </select>
              </div>

              {/* BOX 3: CONTENT OF THE MYTH */}
              <div>
                <label className="block text-xs font-mono font-black text-[#111827] dark:text-[#F8FAFC] uppercase mb-1">
                  BOX 3 • Content of the Myth & Reality:
                </label>
                <textarea
                  required
                  rows={4}
                  value={suggestContent}
                  onChange={(e) => setSuggestContent(e.target.value)}
                  placeholder="What is the myth or stereotype travelers believe? And what is the authentic reality or insider tip they should know instead?"
                  className="w-full px-3.5 py-2.5 bg-[#FDFBF7] dark:bg-[#0F172A] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl font-mono text-xs font-bold text-[#111827] dark:text-[#F8FAFC] dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#9333EA] shadow-inner"
                />
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex items-center justify-end space-x-2 border-t border-gray-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setIsSuggestModalOpen(false)}
                  className="px-4 py-2.5 bg-[#FDFBF7] dark:bg-[#0F172A] hover:bg-gray-100 dark:hover:bg-slate-800 border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl text-xs font-mono font-bold text-gray-700 dark:text-slate-200 shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#334155]"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#9333EA] hover:bg-[#7E22CE] text-white border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl font-display font-black text-xs uppercase tracking-wider shadow-[3px_3px_0px_#111827] dark:shadow-[3px_3px_0px_#334155] active:translate-x-0.5 active:translate-y-0.5 flex items-center space-x-1.5"
                >
                  <Send className="w-4 h-4" />
                  <span>SUBMIT MYTH TO ADMIN</span>
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

    </div>
  );
};
