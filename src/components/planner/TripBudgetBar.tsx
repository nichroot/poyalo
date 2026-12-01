import React, { useState } from 'react';
import { Wallet, Footprints, Clock } from 'lucide-react';
import { TripBudgetBreakdown } from '../../engines/itineraryOptimizer';

interface TripBudgetBarProps {
  budget: TripBudgetBreakdown;
  activeDayNumber: number;
  dayDistanceKm: number;
  dayTransitMinutes: number;
}

function formatMoney(amount: number, symbol: string): string {
  const rounded = amount >= 100 ? Math.round(amount) : Math.round(amount * 10) / 10;
  return `${symbol}${rounded.toLocaleString()}`;
}

export const TripBudgetBar: React.FC<TripBudgetBarProps> = ({
  budget,
  activeDayNumber,
  dayDistanceKm,
  dayTransitMinutes
}) => {
  const [showUsd, setShowUsd] = useState(false);
  const dayBudget = budget.perDay.find((d) => d.dayNumber === activeDayNumber) || budget.perDay[0];

  return (
    <div className="bg-[#FDFBF7] dark:bg-[#0F172A] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl p-3 shadow-[3px_3px_0px_#111827] dark:shadow-[3px_3px_0px_#334155] grid grid-cols-1 sm:grid-cols-3 gap-2.5">
      {/* Active Day Transit & Distance */}
      <div className="flex items-center space-x-2.5 bg-white dark:bg-[#162033] border border-[#111827] dark:border-slate-600 rounded-lg px-3 py-2">
        <Footprints className="w-4 h-4 text-[#1B3FFF] dark:text-[#60A5FA] flex-shrink-0" />
        <div className="min-w-0">
          <span className="text-[10px] font-mono font-black text-gray-500 dark:text-slate-400 uppercase block">
            DAY {activeDayNumber} MOVEMENT
          </span>
          <span className="text-xs font-mono font-black text-[#111827] dark:text-[#F8FAFC] flex items-center gap-1.5">
            <span>{dayDistanceKm} km</span>
            <span className="text-gray-400">•</span>
            <Clock className="w-3 h-3 text-[#FF5722]" />
            <span>{dayTransitMinutes}m transit</span>
          </span>
        </div>
      </div>

      {/* Active Day Est. Cost */}
      <div className="flex items-center space-x-2.5 bg-white dark:bg-[#162033] border border-[#111827] dark:border-slate-600 rounded-lg px-3 py-2">
        <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
        <div className="min-w-0">
          <span className="text-[10px] font-mono font-black text-gray-500 dark:text-slate-400 uppercase block">
            DAY {activeDayNumber} EST. SPEND
          </span>
          <span className="text-xs font-mono font-black text-[#111827] dark:text-[#F8FAFC]">
            {dayBudget ? formatMoney(dayBudget.total, budget.currencySymbol) : formatMoney(0, budget.currencySymbol)}
          </span>
          {dayBudget && (
            <span className="text-[10px] font-mono text-gray-500 dark:text-slate-400 block truncate">
              Tickets {formatMoney(dayBudget.entry, budget.currencySymbol)} · Meals {formatMoney(dayBudget.food, budget.currencySymbol)}
            </span>
          )}
        </div>
      </div>

      {/* Full Trip Budget + USD Toggle */}
      <div className="flex items-center justify-between bg-[#FEF3C7] dark:bg-amber-950/60 border border-[#111827] dark:border-amber-500 rounded-lg px-3 py-2">
        <div className="min-w-0">
          <span className="text-[10px] font-mono font-black text-amber-900 dark:text-amber-200 uppercase block">
            TOTAL TRIP EST.
          </span>
          <span className="text-sm font-display font-black text-[#111827] dark:text-[#F8FAFC]">
            {showUsd
              ? `~$${budget.totalUSD.toLocaleString()} USD`
              : formatMoney(budget.totalLocal, budget.currencySymbol)}
          </span>
        </div>
        {budget.currency !== 'USD' && (
          <button
            type="button"
            onClick={() => setShowUsd((v) => !v)}
            className="px-2 py-1 bg-white dark:bg-[#0F172A] border border-[#111827] dark:border-[#CBD5E1] rounded text-[10px] font-mono font-black text-[#111827] dark:text-[#F8FAFC] shadow-[1px_1px_0px_#111827] min-h-[32px]"
          >
            {showUsd ? budget.currency : '≈ USD'}
          </button>
        )}
      </div>
    </div>
  );
};
