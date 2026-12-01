import React, { useState } from 'react';
import {
  Clock,
  AlertTriangle,
  AlertCircle,
  Sun,
  ArrowUp,
  ArrowDown,
  Trash2,
  Pencil,
  Check,
  Zap,
  ShieldCheck
} from 'lucide-react';
import { ItineraryStop, RealityCheckFlag, SuggestedFix } from '../../types/itinerary';
import { minutesToTime, timeToMinutes } from '../../engines/itineraryOptimizer';

interface StopCardProps {
  stop: ItineraryStop;
  index: number;
  flags: RealityCheckFlag[];
  goldenHourTime?: string;
  currencySymbol?: string;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onRemove?: () => void;
  onUpdateTiming?: (startTime: string, durationMinutes: number) => void;
  onApplyFix?: (stopId: string, fix: SuggestedFix) => void;
}

export const StopCard: React.FC<StopCardProps> = ({
  stop,
  index,
  flags,
  goldenHourTime,
  currencySymbol = '$',
  canMoveUp = false,
  canMoveDown = false,
  onMoveUp,
  onMoveDown,
  onRemove,
  onUpdateTiming,
  onApplyFix
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [draftStart, setDraftStart] = useState(stop.startTime);
  const [draftDur, setDraftDur] = useState(stop.durationMinutes || 75);

  const stopFlags = flags.filter((f) => f.stopId === stop.id);
  const hasErrors = stopFlags.some((f) => f.severity === 'error');
  const hasWarnings = stopFlags.some((f) => f.severity === 'warning');

  const handleSaveEdit = () => {
    if (onUpdateTiming && /^\d{2}:\d{2}$/.test(draftStart)) {
      onUpdateTiming(draftStart, Math.max(30, Math.min(360, draftDur)));
    }
    setIsEditing(false);
  };

  const costLabel =
    typeof stop.entryCost === 'number'
      ? stop.entryCost === 0
        ? 'FREE'
        : `${currencySymbol}${stop.entryCost.toLocaleString()}`
      : null;

  return (
    <div
      className={`relative bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl p-3.5 shadow-[3px_3px_0px_#111827] dark:shadow-[3px_3px_0px_#334155] transition-all ${
        hasErrors
          ? 'border-red-600 dark:border-red-400 bg-red-50/40 dark:bg-red-950/50 shadow-[3px_3px_0px_#DC2626]'
          : hasWarnings
          ? 'border-amber-500 dark:border-amber-400 bg-amber-50/30 dark:bg-amber-950/40'
          : ''
      }`}
    >
      {/* Top Meta: Index, Category, Timing */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="bg-[#111827] dark:bg-[#1B3FFF] text-white font-mono font-black text-[10px] px-2 py-0.5 rounded border border-transparent dark:border-[#CBD5E1]">
            STOP 0{index + 1}
          </span>
          <span className="text-[11px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-gray-100 dark:bg-[#0F172A] dark:text-slate-200 border border-gray-300 dark:border-slate-600">
            {stop.category}
          </span>
          {stop.isOutdoor ? (
            <span className="text-[10px] font-mono text-amber-700 dark:text-amber-200 bg-amber-100 dark:bg-amber-950/80 px-1.5 py-0.5 rounded border border-amber-300 dark:border-amber-500">
              Outdoor
            </span>
          ) : (
            <span className="text-[10px] font-mono text-blue-700 dark:text-blue-200 bg-blue-100 dark:bg-blue-950/80 px-1.5 py-0.5 rounded border border-blue-300 dark:border-blue-500">
              Indoor
            </span>
          )}
          {stop.dataSource === 'verified' && (
            <span className="inline-flex items-center space-x-0.5 text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/70 px-1.5 py-0.5 rounded border border-emerald-300 dark:border-emerald-600">
              <ShieldCheck className="w-3 h-3" />
              <span>Verified</span>
            </span>
          )}
        </div>

        <div className="flex items-center space-x-1 font-mono font-black text-xs text-[#111827] dark:text-[#F8FAFC] bg-[#FDFBF7] dark:bg-[#0F172A] px-2.5 py-1 rounded-md border border-[#111827] dark:border-[#CBD5E1]">
          <Clock className="w-3.5 h-3.5 text-[#FF5722]" />
          <span>
            {stop.startTime} – {stop.endTime}
          </span>
        </div>
      </div>

      {/* Stop Title & Metadata Pills */}
      <div className="space-y-1.5">
        <h3 className="font-display font-black text-base text-[#111827] dark:text-[#F8FAFC] leading-snug">
          {stop.name}
        </h3>

        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
          {stop.district && (
            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-600 font-bold">
              📍 {stop.district}
            </span>
          )}
          {stop.openTime && stop.closeTime && (
            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-600 font-bold">
              🕒 Hours: {stop.openTime}–{stop.closeTime}
            </span>
          )}
          {costLabel && (
            <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200 border border-emerald-400 dark:border-emerald-600 font-black">
              🎟️ {costLabel}
            </span>
          )}
        </div>
      </div>

      {/* Sunset Golden Hour Badge */}
      {stop.idealForSunset && (
        <div className="mt-2 inline-flex items-center space-x-1 px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/80 border border-amber-400 dark:border-amber-500 text-[11px] font-mono font-bold text-amber-900 dark:text-amber-200">
          <Sun className="w-3 h-3 text-amber-600 dark:text-amber-400" />
          <span>Scenic Sunset Point (Golden Hour: {goldenHourTime || '18:15'})</span>
        </div>
      )}

      {/* Notes */}
      {stop.notes && (
        <p className="mt-2 text-xs font-mono text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1.5 rounded border border-emerald-300 dark:border-emerald-600">
          {stop.notes}
        </p>
      )}

      {/* Inline Mobile Time/Duration Editor */}
      {isEditing && (
        <div className="mt-2.5 p-2.5 bg-[#FDFBF7] dark:bg-[#0F172A] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-[11px] font-mono font-black text-[#111827] dark:text-[#F8FAFC]">
              START:
              <input
                type="time"
                value={draftStart}
                onChange={(e) => setDraftStart(e.target.value)}
                className="ml-1.5 px-2 py-1 bg-white dark:bg-[#162033] border border-[#111827] dark:border-[#CBD5E1] rounded font-mono text-xs min-h-[38px]"
              />
            </label>
            <div className="flex items-center gap-1">
              {[60, 90, 120].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setDraftDur(mins)}
                  className={`px-2 py-1 rounded border text-[11px] font-mono font-black min-h-[38px] ${
                    draftDur === mins
                      ? 'bg-[#1B3FFF] text-white border-[#111827]'
                      : 'bg-white dark:bg-[#162033] text-gray-700 dark:text-slate-200 border-gray-400'
                  }`}
                >
                  {mins}m
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleSaveEdit}
              className="ml-auto px-3 py-1 bg-emerald-500 text-white border-2 border-[#111827] rounded-lg font-mono font-black text-xs flex items-center space-x-1 min-h-[40px]"
            >
              <Check className="w-3.5 h-3.5" />
              <span>APPLY ({minutesToTime(timeToMinutes(draftStart) + draftDur)})</span>
            </button>
          </div>
        </div>
      )}

      {/* Mobile-First Reorder & Edit Actions */}
      {(onMoveUp || onMoveDown || onUpdateTiming || onRemove) && (
        <div className="mt-2.5 pt-2 border-t border-gray-200 dark:border-slate-700 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5">
            {onMoveUp && (
              <button
                type="button"
                onClick={onMoveUp}
                disabled={!canMoveUp}
                aria-label="Move stop up"
                className="px-2.5 py-1.5 bg-[#FDFBF7] dark:bg-[#0F172A] border border-[#111827] dark:border-[#CBD5E1] rounded-lg text-[11px] font-mono font-bold text-[#111827] dark:text-[#F8FAFC] disabled:opacity-35 min-h-[40px] min-w-[40px] flex items-center justify-center"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
            )}
            {onMoveDown && (
              <button
                type="button"
                onClick={onMoveDown}
                disabled={!canMoveDown}
                aria-label="Move stop down"
                className="px-2.5 py-1.5 bg-[#FDFBF7] dark:bg-[#0F172A] border border-[#111827] dark:border-[#CBD5E1] rounded-lg text-[11px] font-mono font-bold text-[#111827] dark:text-[#F8FAFC] disabled:opacity-35 min-h-[40px] min-w-[40px] flex items-center justify-center"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
            )}
            {onUpdateTiming && (
              <button
                type="button"
                onClick={() => {
                  setDraftStart(stop.startTime);
                  setDraftDur(stop.durationMinutes || 75);
                  setIsEditing((v) => !v);
                }}
                className="px-2.5 py-1.5 bg-[#FDFBF7] dark:bg-[#0F172A] border border-[#111827] dark:border-[#CBD5E1] rounded-lg text-[11px] font-mono font-bold text-[#111827] dark:text-[#F8FAFC] min-h-[40px] flex items-center space-x-1"
              >
                <Pencil className="w-3 h-3" />
                <span>TIME</span>
              </button>
            )}
          </div>

          {onRemove && (
            <button
              type="button"
              onClick={onRemove}
              aria-label="Remove stop"
              className="px-2.5 py-1.5 bg-red-50 dark:bg-red-950/60 hover:bg-red-100 border border-red-400 rounded-lg text-[11px] font-mono font-bold text-red-700 dark:text-red-300 min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Audit Flags for this Stop */}
      {stopFlags.length > 0 && (
        <div className="mt-2.5 space-y-1.5 border-t border-gray-200 dark:border-slate-700 pt-2">
          {stopFlags.map((flag) => (
            <div
              key={flag.id}
              className={`p-2 rounded-lg border text-xs font-mono ${
                flag.severity === 'error'
                  ? 'bg-red-100 dark:bg-red-950/80 border-red-400 dark:border-red-500 text-red-900 dark:text-red-100'
                  : 'bg-amber-100 dark:bg-amber-950/80 border-amber-400 dark:border-amber-500 text-amber-900 dark:text-amber-100'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center space-x-1 font-black">
                  {flag.severity === 'error' ? (
                    <AlertCircle className="w-3.5 h-3.5 text-red-700 dark:text-red-300 flex-shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300 flex-shrink-0" />
                  )}
                  <span>{flag.title}</span>
                </div>
                {flag.suggestedFix && onApplyFix && (
                  <button
                    type="button"
                    onClick={() => onApplyFix(stop.id, flag.suggestedFix!)}
                    className="px-2 py-1 bg-white dark:bg-[#0F172A] text-[#111827] dark:text-[#F8FAFC] border border-[#111827] dark:border-[#CBD5E1] rounded font-mono font-black text-[10px] shadow-[1.5px_1.5px_0px_#111827] flex items-center space-x-1 whitespace-nowrap min-h-[32px]"
                  >
                    <Zap className="w-3 h-3 text-[#FF5722]" />
                    <span>{flag.suggestedFix.label}</span>
                  </button>
                )}
              </div>
              <p className="text-[11px] mt-0.5">{flag.message}</p>
              <p className="text-[10px] font-bold mt-1 text-[#FF5722] dark:text-[#FF7A50] italic">
                🔥 Roast: "{flag.roastComment}"
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
