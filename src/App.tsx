import React, { useState, useEffect } from 'react';
import { Analytics } from '@vercel/analytics/react';
import { Header } from './components/layout/Header';
import { BottomDock, ActiveTab } from './components/layout/BottomDock';
import { ItineraryPlanner } from './components/planner/ItineraryPlanner';
import { ComicStoryBox } from './components/comic/ComicStoryBox';
import { VGWorldGame } from './components/game/VGWorldGame';
import { EntryCheckView } from './components/planner/EntryCheckView';
import { BoardingPass } from './components/pass/BoardingPass';
import { MythPointerView } from './components/myth/MythPointerView';
import { WelcomeOnboardingModal } from './components/onboarding/WelcomeOnboardingModal';
import { AirplaneEasterEgg } from './components/common/AirplaneEasterEgg';
import { ApiKeyModal } from './components/common/ApiKeyModal';
import { decodeTripFromUrlParam } from './services/tripShareService';
import { SavedTrip } from './types/itinerary';

const tabToHash: Record<ActiveTab, string> = {
  planner: 'planner',
  comic: 'comic',
  myths: 'myths',
  game: 'explore',
  entry: 'entry',
  pass: 'pass'
};

const hashToTab = (hash: string): ActiveTab | null => {
  const clean = hash.replace(/^#/, '').toLowerCase();
  if (clean === 'explore' || clean === 'game') return 'game';
  if (clean === 'comic') return 'comic';
  if (clean === 'myths') return 'myths';
  if (clean === 'entry') return 'entry';
  if (clean === 'pass') return 'pass';
  if (clean === 'planner') return 'planner';
  return null;
};

const tabTitles: Record<ActiveTab, string> = {
  planner: 'POYALO (പോയാലോ?) — AI Travel Itinerary Planner, 3D UAE Exploration & Comic Lore',
  game: 'POYALO (പോയാലോ?) — 3D UAE Heritage Exploration (Al Qasba, Dubai Creek & Museum of the Future)',
  comic: 'POYALO (പോയാലോ?) — AI Comic Story Studio & Travel Lore',
  myths: 'POYALO (പോയാലോ?) — Travel Myth Buster & Etiquette Pointer',
  entry: 'POYALO (പോയാലോ?) — 180-Day Passport Expiry & UAE Visa Rules Checker',
  pass: 'POYALO (പോയാലോ?) — Travel Explorer Achievement Pass & Boarding Stub'
};

export const App: React.FC = () => {
  const [sharedTrip, setSharedTrip] = useState<SavedTrip | null>(() => {
    if (typeof window !== 'undefined') {
      const param = new URLSearchParams(window.location.search).get('trip');
      if (param) return decodeTripFromUrlParam(param);
    }
    return null;
  });
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('trip')) return 'planner';
      const parsed = hashToTab(window.location.hash);
      if (parsed) return parsed;
      if (params.get('room')) return 'game';
    }
    return 'planner';
  });
  const [gameScore, setGameScore] = useState<number>(0);
  const [pearlsCollected, setPearlsCollected] = useState<number>(0);
  const [itineraryScore, setItineraryScore] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('poyalo_itinerary_score');
      return saved ? Number(saved) : 94;
    } catch {
      return 94;
    }
  });
  const [isOffline, setIsOffline] = useState<boolean>(!navigator.onLine);
  const [currentCity, setCurrentCity] = useState<string>('');
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState<boolean>(false);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('poyalo_theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [isGameFullscreen, setIsGameFullscreen] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const hasGameHash = hashToTab(window.location.hash) === 'game';
      const hasRoom = Boolean(new URLSearchParams(window.location.search).get('room'));
      return (hasGameHash || hasRoom) && window.innerWidth < 768;
    }
    return false;
  });

  // PWA install prompt & first-time onboarding modal
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any | null>(null);
  const [showWelcome, setShowWelcome] = useState<boolean>(() => {
    try {
      return localStorage.getItem('poyalo_welcome_dismissed') !== 'true';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    const handleBeforeInstallPrompt = (e: Event) => {
      // Prevent mini-infobar on mobile and stash the event
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleTabChange = React.useCallback((newTab: ActiveTab) => {
    setActiveTab(newTab);
    if (typeof window !== 'undefined') {
      const targetHash = `#${tabToHash[newTab]}`;
      if (window.location.hash !== targetHash) {
        window.history.pushState(null, '', targetHash);
      }
      document.title = tabTitles[newTab];
      if (newTab === 'game') {
        setIsGameFullscreen(window.innerWidth < 768);
      } else {
        setIsGameFullscreen(false);
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
      }
    }
  }, []);

  const handleToggleGameFullscreen = React.useCallback(() => {
    setIsGameFullscreen((prev) => {
      const next = !prev;
      try {
        if (next) {
          document.documentElement.requestFullscreen?.().catch(() => {});
        } else if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
      } catch {
        // Fallback smoothly to CSS edge-to-edge fullscreen on iOS Safari
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsGameFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      const parsed = hashToTab(window.location.hash);
      if (parsed) {
        setActiveTab(parsed);
        document.title = tabTitles[parsed];
        setIsGameFullscreen(parsed === 'game' ? window.innerWidth < 768 : false);
      }
    };
    let prevWidth = window.innerWidth;
    const handleResponsiveGameMode = () => {
      const w = window.innerWidth;
      if (activeTab === 'game' && prevWidth >= 768 && w < 768) {
        setIsGameFullscreen(true);
      }
      prevWidth = w;
    };
    window.addEventListener('hashchange', handleHashChange);
    window.addEventListener('resize', handleResponsiveGameMode);
    return () => {
      window.removeEventListener('hashchange', handleHashChange);
      window.removeEventListener('resize', handleResponsiveGameMode);
    };
  }, [activeTab]);

  const handleScoreUpdate = React.useCallback((score: number, pearls: number) => {
    setGameScore(score);
    setPearlsCollected(pearls);
  }, []);

  const handleOpenMythsForCity = (city: string) => {
    setCurrentCity(city);
    handleTabChange('myths');
  };

  const handleOpenComicForCity = (city: string) => {
    setCurrentCity(city);
    handleTabChange('comic');
  };

  const handleCloseWelcome = () => {
    setShowWelcome(false);
    try {
      localStorage.setItem('poyalo_welcome_dismissed', 'true');
    } catch {}
  };

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkMode);
    try {
      localStorage.setItem('poyalo_theme', isDarkMode ? 'dark' : 'light');
    } catch {}
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDarkMode ? '#0B1120' : '#1B3FFF');
    }
  }, [isDarkMode]);

  const handleToggleDarkMode = React.useCallback(() => {
    setIsDarkMode((prev) => !prev);
  }, []);

  const hideChrome = activeTab === 'game' && isGameFullscreen;

  return (
    <div
      className={`bg-[#FDFBF7] dark:bg-[#0B1120] text-[#111827] dark:text-[#F8FAFC] flex flex-col font-display transition-colors duration-200 ${
        activeTab === 'game' ? 'h-[100dvh] overflow-hidden' : 'min-h-screen'
      }`}
    >
      {/* Neo-Brutalist Top Header (hidden in Game Fullscreen / Mobile Immersive mode) */}
      {!hideChrome && (
        <Header
          isOffline={isOffline}
          onOpenInstallGuide={() => setShowWelcome(true)}
          onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
          activeCity={currentCity}
          isDarkMode={isDarkMode}
          onToggleDarkMode={handleToggleDarkMode}
        />
      )}

      {/* Main Viewport Container */}
      <main
        className={
          activeTab === 'game'
            ? hideChrome
              ? 'flex-1 min-h-0 w-full h-full p-0 flex flex-col'
              : 'flex-1 min-h-0 max-w-[1440px] w-full mx-auto p-1.5 sm:px-5 sm:pt-3 pb-[74px] sm:pb-[84px] flex flex-col'
            : 'flex-1 max-w-5xl w-full mx-auto p-3 sm:p-5'
        }
      >
        {activeTab === 'planner' && (
          <ItineraryPlanner 
            activeCity={currentCity}
            sharedTrip={sharedTrip}
            onClearSharedTrip={() => {
              setSharedTrip(null);
              if (typeof window !== 'undefined' && window.location.search.includes('trip=')) {
                window.history.replaceState({}, '', window.location.pathname + window.location.hash);
              }
            }}
            onOpenMyths={handleOpenMythsForCity} 
            onOpenComic={handleOpenComicForCity}
            onNavigateToPass={() => handleTabChange('pass')}
            onNavigateToEntry={() => handleTabChange('entry')}
            onScoreUpdate={setItineraryScore}
          />
        )}
        {activeTab === 'comic' && (
          <ComicStoryBox 
            key={currentCity}
            initialCity={currentCity}
          />
        )}
        {activeTab === 'myths' && (
          <MythPointerView 
            key={currentCity}
            initialCity={currentCity}
            onSelectCity={setCurrentCity}
          />
        )}
        {activeTab === 'game' && (
          <VGWorldGame
            onScoreUpdate={handleScoreUpdate}
            isFullscreen={isGameFullscreen}
            onToggleFullscreen={handleToggleGameFullscreen}
            onShowNavigationBars={() => setIsGameFullscreen(false)}
            isDarkMode={isDarkMode}
          />
        )}
        {activeTab === 'entry' && (
          <EntryCheckView 
            onNavigateToPass={() => handleTabChange('pass')}
          />
        )}
        {activeTab === 'pass' && (
          <BoardingPass 
            gameScore={gameScore} 
            pearlsCollected={pearlsCollected} 
            itineraryScore={itineraryScore} 
          />
        )}
      </main>

      {/* Creator Attribution Section */}
      {activeTab !== 'game' && (
        <footer className="w-full text-center py-3 pb-24 sm:pb-28 text-xs font-mono text-gray-500 dark:text-slate-400 select-none">
          made with <span className="text-red-500 font-bold">♥</span> by{' '}
          <a
            href="https://www.instagram.com/nichroot/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-black text-[#111827] dark:text-[#F8FAFC] hover:text-[#1B3FFF] dark:hover:text-[#60A5FA] underline decoration-2 decoration-[#1B3FFF] dark:decoration-[#38BDF8] hover:decoration-amber-400 transition-colors"
          >
            nichroot
          </a>{' '}
          and{' '}
          <a
            href="https://www.instagram.com/m_farshi__"
            target="_blank"
            rel="noopener noreferrer"
            className="font-black text-[#111827] dark:text-[#F8FAFC] hover:text-[#1B3FFF] dark:hover:text-[#60A5FA] underline decoration-2 decoration-[#1B3FFF] dark:decoration-[#38BDF8] hover:decoration-amber-400 transition-colors"
          >
            farshi
          </a>
        </footer>
      )}

      {/* Persistent Bottom Mobile Dock */}
      {!hideChrome && (
        <BottomDock
          activeTab={activeTab}
          onTabChange={handleTabChange}
          gameScore={gameScore}
        />
      )}

      {/* Welcome & PWA Install Onboarding Modal */}
      <WelcomeOnboardingModal
        isOpen={showWelcome}
        onClose={handleCloseWelcome}
        deferredPrompt={deferredInstallPrompt}
      />

      {/* Supersonic Comic Airplane Easter Egg (Phone Shake & Header Trigger, disabled during game) */}
      <AirplaneEasterEgg disabled={activeTab === 'game'} />

      {/* AI Key & Deterministic Mode Configuration Modal */}
      <ApiKeyModal
        isOpen={isApiKeyModalOpen}
        onClose={() => setIsApiKeyModalOpen(false)}
      />

      {/* Vercel Web Analytics */}
      <Analytics />

    </div>
  );
};

export default App;
