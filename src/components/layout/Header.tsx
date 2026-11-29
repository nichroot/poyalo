import React from 'react';
import { Wifi, WifiOff, MapPin, Smartphone, Key, Sun, Moon } from 'lucide-react';

interface HeaderProps {
  isOffline: boolean;
  onOpenInstallGuide?: () => void;
  onOpenApiKeyModal?: () => void;
  activeCity?: string;
  isDarkMode?: boolean;
  onToggleDarkMode?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  isOffline = false,
  onOpenInstallGuide,
  onOpenApiKeyModal,
  activeCity = 'Worldwide',
  isDarkMode = false,
  onToggleDarkMode
}) => {
  return (
    <header className="sticky top-0 z-40 bg-[#FDFBF7] dark:bg-[#0F172A] border-b-[2.5px] border-[#111827] dark:border-[#CBD5E1] px-2.5 sm:px-4 py-2 sm:py-2.5 shadow-[0_2.5px_0px_#111827] dark:shadow-[0_2.5px_0px_#334155] transition-colors">
      <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
        
        {/* Brand & City (Clickable to trigger supersonic easter egg) */}
        <button 
          type="button"
          onClick={() => {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('poyalo:airplane-shake'));
            }
          }}
          title="Click here for Supersonic Easter Egg! ✈️"
          className="flex items-center space-x-1.5 sm:space-x-2 text-left group active:translate-x-0.5 active:translate-y-0.5 transition-transform flex-shrink-0 min-w-0"
        >
          <div className="bg-[#1B3FFF] group-hover:bg-[#1532CC] text-white px-2 sm:px-2.5 py-1 rounded-lg border-2 border-[#111827] dark:border-[#CBD5E1] shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#334155] font-display font-black text-sm sm:text-lg tracking-tight flex items-center space-x-1 flex-shrink-0">
            <span>POYALO</span>
            <span className="text-xs sm:text-sm">✈️</span>
          </div>

          <div className="flex items-center space-x-1.5 min-w-0">
            <span className="font-display font-black text-[11px] sm:text-xs text-[#111827] dark:text-[#F8FAFC] tracking-wider uppercase group-hover:text-[#FF5722] transition-colors hidden sm:inline">
              പോയാലോ?
            </span>
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#FBBF24] border border-[#111827] dark:border-[#CBD5E1] text-[#111827] truncate max-w-[78px] sm:max-w-none">
              <MapPin className="w-2.5 h-2.5 mr-0.5 flex-shrink-0" />
              <span className="truncate">{activeCity}</span>
            </span>
          </div>
        </button>

        {/* Right Action Icons: Uncluttered on Mobile (Icons only on phone, expanded pills on tablet/desktop) */}
        <div className="flex items-center space-x-1 sm:space-x-1.5 flex-shrink-0">

          {/* Dark / Light Theme Toggle */}
          {onToggleDarkMode && (
            <button
              type="button"
              onClick={onToggleDarkMode}
              title={isDarkMode ? 'Switch to Light Comic Mode' : 'Switch to Midnight Dark Mode'}
              aria-label={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className={`w-7 h-7 sm:w-auto sm:h-auto sm:px-2.5 sm:py-1 rounded-full border-2 border-[#111827] dark:border-[#CBD5E1] text-[11px] font-mono font-black shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#334155] active:translate-x-0.5 active:translate-y-0.5 flex items-center justify-center sm:space-x-1 transition-all ${
                isDarkMode
                  ? 'bg-[#1E293B] hover:bg-slate-700 text-[#FBBF24]'
                  : 'bg-white hover:bg-slate-100 text-[#111827]'
              }`}
            >
              {isDarkMode ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-[#FBBF24]" />
                  <span className="hidden sm:inline">LIGHT</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#1B3FFF]" />
                  <span className="hidden sm:inline">DARK</span>
                </>
              )}
            </button>
          )}
          
          {/* AI Key Settings */}
          {onOpenApiKeyModal && (
            <button
              onClick={onOpenApiKeyModal}
              title="Configure AI Engine / Gemini API Key"
              className="bg-[#EDE9FE] dark:bg-violet-950/80 hover:bg-[#DDD6FE] dark:hover:bg-violet-900 text-[#111827] dark:text-violet-100 w-7 h-7 sm:w-auto sm:h-auto sm:px-2.5 sm:py-1 rounded-full border-2 border-[#111827] dark:border-[#CBD5E1] text-[11px] font-mono font-bold shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#334155] active:translate-x-0.5 active:translate-y-0.5 flex items-center justify-center sm:space-x-1 transition-transform"
            >
              <Key className="w-3.5 h-3.5 text-[#7C3AED] dark:text-violet-300" />
              <span className="hidden sm:inline">AI KEY</span>
            </button>
          )}

          {/* Install PWA Guide */}
          {onOpenInstallGuide && (
            <button
              onClick={onOpenInstallGuide}
              title="Add POYALO to your home screen"
              className="bg-[#FBBF24] hover:bg-amber-300 text-[#111827] w-7 h-7 sm:w-auto sm:h-auto sm:px-2.5 sm:py-1 rounded-full border-2 border-[#111827] dark:border-[#CBD5E1] text-[11px] font-mono font-black shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#334155] active:translate-x-0.5 active:translate-y-0.5 flex items-center justify-center sm:space-x-1 transition-transform"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#111827]" />
              <span className="hidden sm:inline">INSTALL</span>
            </button>
          )}

          {/* Offline / Online Status */}
          <div 
            title={isOffline ? 'Running 100% Offline (Cached)' : 'Online • Ready for Realtime Sync'}
            className={`w-7 h-7 sm:w-auto sm:h-auto sm:px-2.5 sm:py-1 rounded-full border-2 border-[#111827] dark:border-[#CBD5E1] text-[11px] font-mono font-bold shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#334155] flex items-center justify-center sm:space-x-1 transition-transform ${
              isOffline ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-200' : 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-900 dark:text-emerald-200'
            }`}
          >
            {isOffline ? <WifiOff className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300" /> : <Wifi className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />}
            <span className="hidden sm:inline">{isOffline ? 'OFFLINE' : 'SYNCED'}</span>
          </div>

        </div>

      </div>
    </header>
  );
};
