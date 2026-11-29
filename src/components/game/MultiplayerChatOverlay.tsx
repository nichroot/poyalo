import React, { useState, useRef, useEffect } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import { ChatMessage, RoleplayAction } from '../../types/game';

interface MultiplayerChatOverlayProps {
  messages: ChatMessage[];
  currentAction: RoleplayAction;
  onSelectAction: (action: RoleplayAction) => void;
  onSendChat: (text: string) => void;
  openChatSignal?: number;
  onComposerVisibilityChange?: (open: boolean) => void;
}

const RP_PROMPTS = [
  'Meet at Al Qasba! 🌊',
  'Anyone for Karak tea? ☕',
  'Let’s explore the Creek! ⛵',
  'Check out this view! 📸',
];

export const MultiplayerChatOverlay: React.FC<MultiplayerChatOverlayProps> = ({
  messages,
  currentAction,
  onSelectAction,
  onSendChat,
  openChatSignal = 0,
  onComposerVisibilityChange,
}) => {
  const [composerOpen, setComposerOpen] = useState(false);
  const [poseMenuOpen, setPoseMenuOpen] = useState(false);
  const [chatLogOpen, setChatLogOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (openChatSignal > 0) {
      setComposerOpen(true);
      setPoseMenuOpen(false);
    }
  }, [openChatSignal]);

  useEffect(() => {
    onComposerVisibilityChange?.(composerOpen);
  }, [composerOpen, onComposerVisibilityChange]);

  useEffect(() => {
    if (composerOpen) {
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [composerOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onSendChat(text);
    setDraft('');
    setComposerOpen(false);
  };

  const recentMessages = messages.slice(-4);
  const unreadPreview = !chatLogOpen && recentMessages.length > 0 ? recentMessages[recentMessages.length - 1] : null;

  const actionIcon =
    currentAction === 'sit'
      ? '🪑'
      : currentAction === 'wave'
      ? '👋'
      : currentAction === 'dance'
      ? '🕺'
      : '🎭';

  return (
    <>
      {/* Top-Anchored Comic Chat Composer (safe from mobile virtual keyboard cutoff) */}
      {composerOpen && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 w-[92%] max-w-sm z-40 pointer-events-auto">
          <form
            onSubmit={handleSubmit}
            className="bg-[#FDFBF7] dark:bg-[#162033] border-[2.5px] border-[#111827] dark:border-[#CBD5E1] rounded-2xl shadow-[4px_4px_0px_#111827] dark:shadow-[4px_4px_0px_#334155] p-2.5 flex flex-col gap-2"
          >
            <div className="flex items-center gap-1.5">
              <input
                ref={inputRef}
                type="text"
                maxLength={120}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setComposerOpen(false);
                }}
                placeholder="Say something to everyone..."
                className="flex-1 min-w-0 px-3 py-2 bg-white dark:bg-[#0F172A] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl font-mono font-bold text-xs text-[#111827] dark:text-[#F8FAFC] dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#1B3FFF]"
              />
              <button
                type="submit"
                className="w-10 h-10 bg-[#1B3FFF] hover:bg-blue-700 text-white border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#334155] flex items-center justify-center flex-shrink-0"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="w-10 h-10 bg-white dark:bg-[#0F172A] hover:bg-red-50 dark:hover:bg-slate-800 text-[#111827] dark:text-[#F8FAFC] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#334155] flex items-center justify-center flex-shrink-0"
                aria-label="Close chat box"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex gap-1 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setChatLogOpen((v) => !v)}
                className={`px-2 py-1 border border-[#111827] dark:border-[#CBD5E1] rounded-lg font-mono font-black text-[10px] whitespace-nowrap flex-shrink-0 ${
                  chatLogOpen
                    ? 'bg-[#111827] dark:bg-[#1B3FFF] text-white'
                    : 'bg-[#FEF3C7] dark:bg-amber-950/80 text-[#111827] dark:text-amber-100 hover:bg-[#FBBF24] dark:hover:bg-amber-900'
                }`}
              >
                📜 Log ({messages.length})
              </button>
              {RP_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  onClick={() => {
                    onSendChat(qp);
                    setComposerOpen(false);
                  }}
                  className="px-2 py-1 bg-white dark:bg-[#0F172A] hover:bg-[#FBBF24] dark:hover:bg-slate-800 border border-[#111827] dark:border-[#CBD5E1] rounded-lg font-mono font-bold text-[10px] text-[#111827] dark:text-[#F8FAFC] whitespace-nowrap flex-shrink-0"
                >
                  {qp}
                </button>
              ))}
            </div>
          </form>
        </div>
      )}

      {/* Bottom Center Roleplay Controls (Fits cleanly in 375px center gap between Joystick & Jump) */}
      <div className="absolute bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5 pointer-events-auto">
        {chatLogOpen && !poseMenuOpen && (
          <div className="w-[175px] sm:w-64 bg-[#FDFBF7]/95 dark:bg-[#162033]/95 border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl shadow-[3px_3px_0px_#111827] dark:shadow-[3px_3px_0px_#334155] p-2 flex flex-col gap-1">
            <div className="flex items-center justify-between border-b border-[#111827]/20 dark:border-slate-700 pb-0.5">
              <span className="font-display font-black text-[9px] sm:text-[10px] uppercase text-[#111827] dark:text-[#F8FAFC]">
                💬 World Log
              </span>
              <button
                type="button"
                onClick={() => setChatLogOpen(false)}
                className="text-gray-600 dark:text-slate-300 hover:text-black dark:hover:text-white p-0.5"
                aria-label="Close chat log"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <div className="flex flex-col gap-1 max-h-24 overflow-y-auto">
              {messages.length === 0 ? (
                <span className="text-[9px] font-mono text-gray-500 dark:text-slate-400">Say Marhaba! 👋</span>
              ) : (
                messages.slice(-8).map((m) => (
                  <div key={m.id} className="text-[9.5px] font-mono leading-snug break-words">
                    {m.isSystem ? (
                      <span className="text-gray-500 dark:text-slate-400 italic">✦ {m.text}</span>
                    ) : (
                      <>
                        <span className="font-black mr-1" style={{ color: m.avatarColor || '#1B3FFF' }}>
                          {m.senderName}:
                        </span>
                        <span className="text-[#111827] dark:text-[#F8FAFC]">{m.text}</span>
                      </>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {!chatLogOpen && !poseMenuOpen && unreadPreview && (
          <button
            type="button"
            onClick={() => setChatLogOpen(true)}
            className="max-w-[160px] sm:max-w-xs px-2 py-0.5 bg-white/95 dark:bg-[#162033]/95 hover:bg-white dark:hover:bg-slate-800 border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#334155] text-[9.5px] font-mono truncate"
            title="Expand chat history"
          >
            {unreadPreview.isSystem ? (
              <span className="text-gray-600 dark:text-slate-300 italic">✦ {unreadPreview.text}</span>
            ) : (
              <>
                <span className="font-black mr-1" style={{ color: unreadPreview.avatarColor || '#1B3FFF' }}>
                  {unreadPreview.senderName}:
                </span>
                <span className="text-[#111827] dark:text-[#F8FAFC]">{unreadPreview.text}</span>
              </>
            )}
          </button>
        )}

        {poseMenuOpen && (
          <div className="bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#CBD5E1] p-1 rounded-2xl shadow-[3px_3px_0px_#111827] dark:shadow-[3px_3px_0px_#334155] flex items-center gap-1">
            {(
              [
                { id: 'wave', label: '👋 Wave' },
                { id: 'sit', label: '🪑 Sit' },
                { id: 'dance', label: '🕺 Dance' },
              ] as const
            ).map((pose) => {
              const active = currentAction === pose.id;
              return (
                <button
                  key={pose.id}
                  type="button"
                  onClick={() => {
                    onSelectAction(active ? 'idle' : pose.id);
                    setPoseMenuOpen(false);
                  }}
                  className={`px-2 py-1.5 rounded-xl font-mono font-black text-[10px] border border-[#111827] dark:border-[#CBD5E1] whitespace-nowrap ${
                    active ? 'bg-[#FBBF24] text-[#111827]' : 'bg-[#FDFBF7] dark:bg-[#0F172A] text-[#111827] dark:text-[#F8FAFC] hover:bg-amber-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {pose.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={() => {
              setComposerOpen((o) => !o);
              setPoseMenuOpen(false);
            }}
            title="World Roleplay Chat (T or Enter)"
            className={`h-10 sm:h-11 px-2.5 sm:px-3 rounded-full border-[2.5px] border-[#111827] dark:border-[#CBD5E1] shadow-[2.5px_2.5px_0px_#111827] dark:shadow-[2.5px_2.5px_0px_#334155] flex items-center gap-1 font-display font-black text-[10px] sm:text-[11px] uppercase active:scale-95 transition-transform ${
              composerOpen ? 'bg-[#1B3FFF] text-white' : 'bg-white dark:bg-[#162033] hover:bg-blue-50 dark:hover:bg-slate-800 text-[#111827] dark:text-[#F8FAFC]'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>CHAT</span>
            <span className="hidden md:inline text-[9px] font-mono opacity-75">[T]</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPoseMenuOpen((o) => !o);
              setComposerOpen(false);
            }}
            onDoubleClick={() => setChatLogOpen((o) => !o)}
            title="Roleplay Poses (Wave, Sit, Dance)"
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full border-[2.5px] border-[#111827] dark:border-[#CBD5E1] shadow-[2.5px_2.5px_0px_#111827] dark:shadow-[2.5px_2.5px_0px_#334155] flex items-center justify-center text-base active:scale-95 transition-transform ${
              currentAction !== 'idle' || poseMenuOpen
                ? 'bg-[#FF5722] text-white'
                : 'bg-white dark:bg-[#162033] hover:bg-amber-50 dark:hover:bg-slate-800 text-[#111827] dark:text-[#F8FAFC]'
            }`}
          >
            <span>{actionIcon}</span>
          </button>
        </div>
      </div>
    </>
  );
};
