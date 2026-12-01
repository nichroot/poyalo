import React, { useEffect, useRef, useState } from 'react';
import { X, Copy, Check, Download, Share2 } from 'lucide-react';
import { SavedTrip } from '../../types/itinerary';
import { buildShareUrl, shareTripNativeOrCopy } from '../../services/tripShareService';

interface ShareTripModalProps {
  trip: SavedTrip;
  isOpen: boolean;
  onClose: () => void;
  totalBudgetLabel: string;
}

export const ShareTripModal: React.FC<ShareTripModalProps> = ({
  trip,
  isOpen,
  onClose,
  totalBudgetLabel
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'shared'>('idle');

  const shareUrl = buildShareUrl(trip);

  useEffect(() => {
    if (!isOpen || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 720;
    const H = 900;
    canvas.width = W;
    canvas.height = H;

    // Cream background
    ctx.fillStyle = '#FDFBF7';
    ctx.fillRect(0, 0, W, H);

    // Outer neo-brutalist card shadow + frame
    ctx.fillStyle = '#111827';
    ctx.fillRect(42, 42, W - 72, H - 72);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(32, 32, W - 72, H - 72);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 6;
    ctx.strokeRect(32, 32, W - 72, H - 72);

    // Header bar
    ctx.fillStyle = '#1B3FFF';
    ctx.fillRect(32, 32, W - 72, 130);
    ctx.strokeRect(32, 32, W - 72, 130);

    ctx.fillStyle = '#FBBF24';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('POYALO • VERIFIED TRAVEL PLAN', 60, 74);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 42px sans-serif';
    ctx.fillText(`${trip.city.toUpperCase()}, ${trip.country.toUpperCase()}`.slice(0, 26), 60, 128);

    // Badges row
    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(60, 185, 250, 48);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3;
    ctx.strokeRect(60, 185, 250, 48);
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(`${trip.days.length} DAYS • ${trip.score}% AUDIT`, 74, 215);

    ctx.fillStyle = '#ECFDF5';
    ctx.fillRect(326, 185, 334, 48);
    ctx.strokeRect(326, 185, 334, 48);
    ctx.fillStyle = '#065F46';
    ctx.fillText(`EST. BUDGET: ${totalBudgetLabel}`.slice(0, 24), 340, 215);

    // Day-by-day highlights
    let y = 275;
    trip.days.slice(0, 4).forEach((day) => {
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 20px monospace';
      ctx.fillText(`DAY 0${day.dayNumber} — ${day.theme.slice(0, 38)}`, 60, y);
      y += 30;

      day.stops.slice(0, 4).forEach((stop) => {
        ctx.fillStyle = '#374151';
        ctx.font = '18px monospace';
        ctx.fillText(`• ${stop.startTime}  ${stop.name.slice(0, 40)}`, 76, y);
        y += 28;
      });
      y += 18;
    });

    // Footer bar
    ctx.fillStyle = '#111827';
    ctx.fillRect(32, H - 110, W - 72, 70);
    ctx.fillStyle = '#FBBF24';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('OPEN & CUSTOMIZE OFFLINE AT POYALOO.VERCEL.APP', 60, H - 68);
  }, [isOpen, trip, totalBudgetLabel]);

  if (!isOpen) return null;

  const handleShareOrCopy = async () => {
    const result = await shareTripNativeOrCopy(trip);
    if (result === 'shared' || result === 'copied') {
      setCopyState(result);
      setTimeout(() => setCopyState('idle'), 2500);
    }
  };

  const handleDownloadPng = () => {
    if (!canvasRef.current) return;
    const dataUrl = canvasRef.current.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `poyalo-${trip.city.toLowerCase().replace(/[^a-z0-9]/g, '-')}-plan.png`;
    a.click();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
      <div className="w-full max-w-md bg-[#FDFBF7] dark:bg-[#162033] border-[2.5px] border-[#111827] dark:border-[#CBD5E1] rounded-2xl shadow-[6px_6px_0px_#111827] dark:shadow-[6px_6px_0px_#334155] p-4 space-y-4 my-auto">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-black text-lg text-[#111827] dark:text-[#F8FAFC]">
            Share {trip.city} Itinerary
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share modal"
            className="p-2 rounded-lg border-2 border-[#111827] dark:border-[#CBD5E1] bg-white dark:bg-[#0F172A] text-[#111827] dark:text-[#F8FAFC] min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Rendered PNG Card Preview */}
        <div className="border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl overflow-hidden bg-white">
          <canvas ref={canvasRef} className="w-full h-auto block" />
        </div>

        {/* URL box */}
        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={shareUrl}
            className="flex-1 px-2.5 py-2 bg-white dark:bg-[#0F172A] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-lg text-[11px] font-mono text-gray-700 dark:text-slate-200 truncate"
          />
          <button
            type="button"
            onClick={handleShareOrCopy}
            className="px-3 py-2 bg-[#1B3FFF] hover:bg-[#1532CC] text-white border-2 border-[#111827] rounded-lg font-mono font-black text-xs flex items-center space-x-1 shadow-[2px_2px_0px_#111827] min-h-[44px]"
          >
            {copyState !== 'idle' ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
            <span>{copyState === 'copied' ? 'COPIED!' : copyState === 'shared' ? 'SHARED!' : 'SHARE LINK'}</span>
          </button>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleDownloadPng}
            className="flex-1 py-2.5 bg-[#FBBF24] hover:bg-amber-300 text-[#111827] border-2 border-[#111827] rounded-xl font-display font-black text-xs uppercase flex items-center justify-center space-x-1.5 shadow-[3px_3px_0px_#111827] min-h-[46px]"
          >
            <Download className="w-4 h-4" />
            <span>DOWNLOAD TRIP CARD PNG</span>
          </button>
        </div>
      </div>
    </div>
  );
};
