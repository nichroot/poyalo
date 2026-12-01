import React, { useState, useEffect, useRef } from 'react';
import { Play, RotateCcw, Trophy, Heart } from 'lucide-react';
import confetti from 'canvas-confetti';

interface SoloGameProps {
  gameKind: 'bricks' | 'catch';
  accentColor: string;
  onAwardPoints: (points: number, label: string, emoji: string) => void;
  onPlaySfx: (kind: 'collect' | 'boost' | 'pearl' | 'unlock') => void;
}

export const SoloArcadeGames: React.FC<SoloGameProps> = ({
  gameKind,
  accentColor,
  onAwardPoints,
  onPlaySfx,
}) => {
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('ready');
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [waveOrTime, setWaveOrTime] = useState(gameKind === 'bricks' ? 1 : 35);
  const [waitingLaunch, setWaitingLaunch] = useState(true);
  const [highScore, setHighScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(`poyalo_gv_${gameKind}_high`) || 0);
    } catch {
      return 0;
    }
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerXRef = useRef<number | null>(null);
  const launchTriggerRef = useRef(false);
  const highRef = useRef(highScore);
  highRef.current = highScore;

  // Reset cleanly when switching between the two 1P games
  useEffect(() => {
    setPhase('ready');
    setScore(0);
    setLives(3);
    setWaveOrTime(gameKind === 'bricks' ? 1 : 35);
    setWaitingLaunch(true);
    try {
      setHighScore(Number(localStorage.getItem(`poyalo_gv_${gameKind}_high`) || 0));
    } catch {
      setHighScore(0);
    }
  }, [gameKind]);

  // =========================================================================
  // GAME A: 1P NEON BRICK BLASTER (DX BREAKOUT)
  // =========================================================================
  useEffect(() => {
    if (gameKind !== 'bricks' || phase !== 'playing') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;   // 440
    const H = canvas.height;  // 320
    const ROW_COLORS = ['#EC4899', '#F59E0B', '#10B981', '#06B6D4', '#8B5CF6'];
    const COLS = 8;
    const ROWS = 5;
    const BRICK_W = (W - 36) / COLS;
    const BRICK_H = 17;

    let paddleW = 86;
    let wideUntil = 0;
    let paddleX = W / 2;
    let curLives = 3;
    let curScore = 0;
    let curWave = 1;
    let rafId = 0;
    let ended = false;
    const keys: Record<string, boolean> = {};

    type Ball = { x: number; y: number; vx: number; vy: number; stuck: boolean };
    let balls: Ball[] = [{ x: W / 2, y: H - 30, vx: 3.1, vy: -3.6, stuck: true }];
    setWaitingLaunch(true);

    const makeBricks = () => {
      const list: Array<{ x: number; y: number; color: string; alive: boolean }> = [];
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          list.push({
            x: 18 + c * BRICK_W + 2,
            y: 34 + r * (BRICK_H + 4),
            color: ROW_COLORS[r % ROW_COLORS.length],
            alive: true,
          });
        }
      }
      return list;
    };
    let bricks = makeBricks();
    const powerups: Array<{ x: number; y: number; kind: 'wide' | 'multi' | 'gold' }> = [];
    const particles: Array<{ x: number; y: number; vx: number; vy: number; life: number; color: string }> = [];

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowleft', 'arrowright', 'a', 'd', ' '].includes(k)) {
        e.preventDefault();
        keys[k] = true;
        if (k === ' ') launchTriggerRef.current = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.key.toLowerCase()] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const finishGame = () => {
      if (ended) return;
      ended = true;
      cancelAnimationFrame(rafId);
      setPhase('done');
      const xp = Math.min(250, Math.max(30, Math.round(curScore * 0.45)));
      onAwardPoints(xp, `BRICK BLASTER: +${xp} XP`, '🧱');
      onPlaySfx('pearl');
      if (curScore > highRef.current) {
        setHighScore(curScore);
        try {
          localStorage.setItem('poyalo_gv_bricks_high', String(curScore));
        } catch {}
        confetti({ particleCount: 70, spread: 70, origin: { y: 0.7 } });
      }
    };

    const loop = () => {
      if (ended) return;
      const now = Date.now();
      paddleW = now < wideUntil ? 124 : 86;

      // Smooth paddle control
      if (pointerXRef.current !== null) {
        paddleX += (pointerXRef.current - paddleX) * 0.45;
      } else {
        if (keys['a'] || keys['arrowleft']) paddleX -= 6.5;
        if (keys['d'] || keys['arrowright']) paddleX += 6.5;
      }
      paddleX = Math.max(paddleW / 2 + 4, Math.min(W - paddleW / 2 - 4, paddleX));

      // Handle ball launch
      if (launchTriggerRef.current) {
        launchTriggerRef.current = false;
        let launchedAny = false;
        balls.forEach(b => {
          if (b.stuck) {
            b.stuck = false;
            b.vx = (Math.random() > 0.5 ? 1 : -1) * (2.6 + curWave * 0.35);
            b.vy = -(3.7 + curWave * 0.3);
            launchedAny = true;
          }
        });
        if (launchedAny) {
          setWaitingLaunch(false);
          onPlaySfx('boost');
        }
      }

      // Update balls
      for (let bi = balls.length - 1; bi >= 0; bi--) {
        const b = balls[bi];
        if (b.stuck) {
          b.x = paddleX;
          b.y = H - 30;
          continue;
        }
        b.x += b.vx;
        b.y += b.vy;

        if (b.x < 8) { b.x = 8; b.vx = Math.abs(b.vx); }
        if (b.x > W - 8) { b.x = W - 8; b.vx = -Math.abs(b.vx); }
        if (b.y < 10) { b.y = 10; b.vy = Math.abs(b.vy); }

        // Paddle bounce (curved English angle based on hit offset!)
        if (
          b.vy > 0 &&
          b.y >= H - 28 &&
          b.y <= H - 14 &&
          Math.abs(b.x - paddleX) <= paddleW / 2 + 6
        ) {
          const rel = (b.x - paddleX) / (paddleW / 2);
          const speed = Math.min(7.5, Math.hypot(b.vx, b.vy) * 1.01);
          const angle = rel * 1.05;
          b.vx = Math.sin(angle) * speed;
          b.vy = -Math.abs(Math.cos(angle) * speed);
          b.y = H - 29;
          onPlaySfx('boost');
        }

        // Brick collisions
        for (let k = 0; k < bricks.length; k++) {
          const br = bricks[k];
          if (!br.alive) continue;
          const bw = BRICK_W - 4;
          if (
            b.x + 6 > br.x &&
            b.x - 6 < br.x + bw &&
            b.y + 6 > br.y &&
            b.y - 6 < br.y + BRICK_H
          ) {
            br.alive = false;
            b.vy = -b.vy;
            curScore += 15 * curWave;
            setScore(curScore);
            onPlaySfx('collect');
            for (let p = 0; p < 6; p++) {
              particles.push({
                x: br.x + bw / 2,
                y: br.y + BRICK_H / 2,
                vx: (Math.random() - 0.5) * 4.5,
                vy: (Math.random() - 0.5) * 4.5,
                life: 16,
                color: br.color,
              });
            }
            if (Math.random() < 0.22) {
              const r = Math.random();
              powerups.push({
                x: br.x + bw / 2,
                y: br.y + BRICK_H / 2,
                kind: r < 0.38 ? 'wide' : r < 0.72 ? 'multi' : 'gold',
              });
            }
            break;
          }
        }

        // Bottom miss
        if (b.y > H + 12) {
          balls.splice(bi, 1);
        }
      }

      if (balls.length === 0) {
        curLives -= 1;
        setLives(curLives);
        if (curLives <= 0) {
          finishGame();
          return;
        }
        balls = [{ x: paddleX, y: H - 30, vx: 3.1, vy: -3.6, stuck: true }];
        setWaitingLaunch(true);
      }

      // Check wave clear
      if (bricks.every(b => !b.alive)) {
        curWave += 1;
        curScore += 120;
        setWaveOrTime(curWave);
        setScore(curScore);
        bricks = makeBricks();
        balls = [{ x: paddleX, y: H - 30, vx: 3.2, vy: -3.8, stuck: true }];
        setWaitingLaunch(true);
        onPlaySfx('pearl');
      }

      // Update powerups
      for (let pi = powerups.length - 1; pi >= 0; pi--) {
        const pu = powerups[pi];
        pu.y += 2.3;
        if (Math.abs(pu.y - (H - 20)) < 14 && Math.abs(pu.x - paddleX) < paddleW / 2 + 12) {
          if (pu.kind === 'wide') wideUntil = now + 9000;
          else if (pu.kind === 'gold') { curScore += 60; setScore(curScore); }
          else if (pu.kind === 'multi' && balls.length < 4) {
            const base = balls[0] || { x: paddleX, y: H - 32, vx: 2.5, vy: -3.8, stuck: false };
            balls.push(
              { x: base.x, y: base.y, vx: Math.abs(base.vx) + 1.2, vy: -Math.abs(base.vy), stuck: false },
              { x: base.x, y: base.y, vx: -Math.abs(base.vx) - 1.2, vy: -Math.abs(base.vy), stuck: false }
            );
            setWaitingLaunch(false);
          }
          onPlaySfx('pearl');
          powerups.splice(pi, 1);
          continue;
        }
        if (pu.y > H + 15) powerups.splice(pi, 1);
      }

      // Draw Backdrop
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, W - 4, H - 4);

      // Draw Bricks
      bricks.forEach(br => {
        if (!br.alive) return;
        ctx.fillStyle = br.color;
        ctx.fillRect(br.x, br.y, BRICK_W - 4, BRICK_H);
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 2;
        ctx.strokeRect(br.x, br.y, BRICK_W - 4, BRICK_H);
      });

      // Draw Powerups
      powerups.forEach(pu => {
        ctx.fillStyle = pu.kind === 'wide' ? '#06B6D4' : pu.kind === 'multi' ? '#EC4899' : '#FBBF24';
        ctx.beginPath();
        ctx.arc(pu.x, pu.y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#111827';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pu.kind === 'wide' ? 'W' : pu.kind === 'multi' ? 'x3' : '$', pu.x, pu.y + 1);
      });

      // Draw Particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx; pt.y += pt.vy; pt.life--;
        if (pt.life <= 0) { particles.splice(i, 1); continue; }
        ctx.fillStyle = pt.color;
        ctx.globalAlpha = pt.life / 16;
        ctx.fillRect(pt.x - 2, pt.y - 2, 5, 5);
        ctx.globalAlpha = 1;
      }

      // Draw Paddle
      ctx.fillStyle = now < wideUntil ? '#06B6D4' : '#FBBF24';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.fillRect(paddleX - paddleW / 2, H - 22, paddleW, 11);
      ctx.strokeRect(paddleX - paddleW / 2, H - 22, paddleW, 11);

      // Draw Balls
      balls.forEach(b => {
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#EC4899';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      if (balls.some(b => b.stuck)) {
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('TAP / CLICK / SPACE TO LAUNCH BALL!', W / 2, H - 50);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      ended = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [gameKind, phase, onAwardPoints, onPlaySfx]);

  // =========================================================================
  // GAME B: 1P SHAWARMA & KARAK CATCH RUSH (35s)
  // =========================================================================
  useEffect(() => {
    if (gameKind !== 'catch' || phase !== 'playing') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    let basketX = W / 2;
    const basketW = 74;
    let curScore = 0;
    let curLives = 3;
    let timeLeft = 35;
    let invulnUntil = 0;
    let tick = 0;
    let rafId = 0;
    let ended = false;
    const keys: Record<string, boolean> = {};
    const drops: Array<{ x: number; y: number; vy: number; kind: 'shawarma' | 'karak' | 'pearl' | 'bomb' }> = [];
    const popups: Array<{ x: number; y: number; text: string; color: string; life: number }> = [];

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowleft', 'arrowright', 'a', 'd'].includes(k)) {
        e.preventDefault();
        keys[k] = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.key.toLowerCase()] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const endCatch = () => {
      if (ended) return;
      ended = true;
      clearInterval(secTimer);
      cancelAnimationFrame(rafId);
      setPhase('done');
      const xp = Math.min(240, Math.max(25, Math.round(curScore * 0.5)));
      onAwardPoints(xp, `SHAWARMA RUSH: +${xp} XP`, '🌯');
      onPlaySfx('pearl');
      if (curScore > highRef.current) {
        setHighScore(curScore);
        try {
          localStorage.setItem('poyalo_gv_catch_high', String(curScore));
        } catch {}
        confetti({ particleCount: 65, spread: 65, origin: { y: 0.7 } });
      }
    };

    const secTimer = setInterval(() => {
      timeLeft -= 1;
      setWaveOrTime(Math.max(0, timeLeft));
      if (timeLeft <= 0) endCatch();
    }, 1000);

    const loop = () => {
      if (ended) return;
      tick++;
      const now = Date.now();
      const isFever = timeLeft <= 10;

      if (pointerXRef.current !== null) {
        basketX += (pointerXRef.current - basketX) * 0.45;
      } else {
        if (keys['a'] || keys['arrowleft']) basketX -= 7;
        if (keys['d'] || keys['arrowright']) basketX += 7;
      }
      basketX = Math.max(basketW / 2 + 6, Math.min(W - basketW / 2 - 6, basketX));

      const spawnInterval = isFever ? 19 : 27;
      if (tick % spawnInterval === 0) {
        const r = Math.random();
        const kind = r < 0.22 ? 'bomb' : r < 0.36 ? 'pearl' : r < 0.68 ? 'shawarma' : 'karak';
        drops.push({
          x: 24 + Math.random() * (W - 48),
          y: -18,
          vy: (isFever ? 3.4 : 2.5) + Math.random() * 1.5,
          kind,
        });
      }

      // Draw backdrop
      ctx.fillStyle = isFever ? '#2E1065' : '#0F172A';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, H - 14, W, 14);

      if (isFever) {
        ctx.fillStyle = '#FDE047';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('⚡ FINAL 10s FEVER x2! ⚡', W / 2, 22);
      }

      // Update & draw drops
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.y += d.vy;

        // Catch check
        if (d.y >= H - 44 && d.y <= H - 16 && Math.abs(d.x - basketX) < basketW / 2 + 12) {
          drops.splice(i, 1);
          if (d.kind === 'bomb') {
            if (now >= invulnUntil) {
              curLives -= 1;
              setLives(curLives);
              invulnUntil = now + 850;
              popups.push({ x: d.x, y: H - 54, text: '-1 ❤️', color: '#EF4444', life: 24 });
              if (curLives <= 0) { endCatch(); return; }
            }
          } else {
            const pts = (d.kind === 'pearl' ? 40 : d.kind === 'shawarma' ? 25 : 15) * (isFever ? 2 : 1);
            curScore += pts;
            setScore(curScore);
            onPlaySfx(d.kind === 'pearl' ? 'pearl' : 'collect');
            popups.push({ x: d.x, y: H - 54, text: `+${pts}`, color: '#FDE047', life: 22 });
          }
          continue;
        }
        if (d.y > H + 20) {
          drops.splice(i, 1);
          continue;
        }

        ctx.font = '24px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const emoji = d.kind === 'pearl' ? '🪙' : d.kind === 'shawarma' ? '🌯' : d.kind === 'karak' ? '☕' : '💣';
        ctx.fillText(emoji, d.x, d.y);
      }

      // Popups
      for (let i = popups.length - 1; i >= 0; i--) {
        const p = popups[i];
        p.y -= 1.2; p.life--;
        if (p.life <= 0) { popups.splice(i, 1); continue; }
        ctx.fillStyle = p.color;
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(p.text, p.x, p.y);
      }

      // Draw Tray / Platter
      if (now >= invulnUntil || tick % 6 < 3) {
        ctx.fillStyle = '#F59E0B';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3;
        ctx.fillRect(basketX - basketW / 2, H - 34, basketW, 14);
        ctx.strokeRect(basketX - basketW / 2, H - 34, basketW, 14);
        ctx.fillStyle = '#111827';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('TRAY', basketX, H - 26);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      ended = true;
      clearInterval(secTimer);
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [gameKind, phase, onAwardPoints, onPlaySfx]);

  const handleCanvasPointer = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    pointerXRef.current = ((clientX - rect.left) / rect.width) * canvas.width;
  };

  return (
    <div className="space-y-2.5">
      {/* Compact Stats Bar */}
      <div className="flex items-center justify-between bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#334155] rounded-xl px-3 py-1.5 text-xs font-mono font-black">
        <span className="text-[#111827] dark:text-white">
          SCORE <strong className="text-[#EC4899]">{score}</strong>
        </span>
        <span className="flex items-center gap-0.5 text-[#EF4444]">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Heart key={idx} className={`w-3.5 h-3.5 ${idx < lives ? 'fill-current' : 'opacity-25'}`} />
          ))}
        </span>
        <span className="text-[#0284C7] dark:text-[#38BDF8]">
          {gameKind === 'bricks' ? `WAVE ${waveOrTime}` : `⏱ ${waveOrTime}s`}
        </span>
        <span className="text-[#10B981]">BEST {highScore}</span>
      </div>

      {phase === 'ready' && (
        <div className="text-center py-6 px-4 bg-white dark:bg-[#162033] border-2 border-[#111827] dark:border-[#334155] rounded-xl space-y-3">
          <div className="text-4xl">{gameKind === 'bricks' ? '🧱⚡' : '🌯☕'}</div>
          <h3 className="font-display font-black text-lg text-[#111827] dark:text-white">
            {gameKind === 'bricks' ? 'NEON BRICK BLASTER' : 'SHAWARMA & KARAK RUSH'}
          </h3>
          <p className="text-xs font-mono text-slate-600 dark:text-slate-300">
            {gameKind === 'bricks'
              ? 'Drag your finger/mouse or use A/D / Arrows to bounce the energy ball! Catch Wide (W), Multiball (x3), and Gold ($) drops!'
              : 'Slide the Golden Platter to catch Shawarmas (+25), Karak (+15), and Gold Coins (+40) for 35s! Watch out for Bombs!'}
          </p>
          <button
            type="button"
            onClick={() => {
              setScore(0);
              setLives(3);
              setWaveOrTime(gameKind === 'bricks' ? 1 : 35);
              setPhase('playing');
              onPlaySfx('unlock');
            }}
            style={{ backgroundColor: accentColor }}
            className="px-6 py-3 text-[#111827] border-2 border-[#111827] rounded-xl shadow-[3px_3px_0px_#111827] font-display font-black text-sm uppercase inline-flex items-center gap-2 min-h-[48px]"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{gameKind === 'bricks' ? 'Start Brick Blaster!' : 'Start 35s Food Rush!'}</span>
          </button>
        </div>
      )}

      {phase === 'playing' && (
        <div className="flex flex-col items-center gap-2">
          <canvas
            ref={canvasRef}
            width={440}
            height={gameKind === 'bricks' ? 320 : 300}
            onPointerDown={(e) => {
              handleCanvasPointer(e.clientX);
              if (gameKind === 'bricks') launchTriggerRef.current = true;
            }}
            onPointerMove={(e) => {
              if (e.buttons > 0 || e.pointerType === 'mouse' || e.pointerType === 'touch') {
                handleCanvasPointer(e.clientX);
              }
            }}
            onPointerLeave={() => { pointerXRef.current = null; }}
            onTouchStart={(e) => {
              e.preventDefault();
              if (e.touches[0]) handleCanvasPointer(e.touches[0].clientX);
              if (gameKind === 'bricks') launchTriggerRef.current = true;
            }}
            onTouchMove={(e) => {
              e.preventDefault();
              if (e.touches[0]) handleCanvasPointer(e.touches[0].clientX);
            }}
            onTouchEnd={() => { pointerXRef.current = null; }}
            className="w-full rounded-xl border-[2.5px] border-[#111827] shadow-[3px_3px_0px_#111827] touch-none select-none cursor-ew-resize"
          />
          {gameKind === 'bricks' && waitingLaunch && (
            <button
              type="button"
              onClick={() => { launchTriggerRef.current = true; }}
              className="px-4 py-1.5 bg-[#EC4899] text-white border-2 border-[#111827] rounded-xl font-display font-black text-xs uppercase min-h-[40px]"
            >
              🚀 LAUNCH BALL [SPACE]
            </button>
          )}
        </div>
      )}

      {phase === 'done' && (
        <div className="text-center py-5 bg-[#FEF3C7] dark:bg-[#1E293B] border-2 border-[#111827] dark:border-[#CBD5E1] rounded-xl p-4 space-y-2.5 shadow-[3px_3px_0px_#111827]">
          <Trophy className="w-9 h-9 mx-auto text-[#D97706]" />
          <div className="font-display font-black text-xl text-[#111827] dark:text-white">
            FINAL SCORE: {score} PTS!
          </div>
          <button
            type="button"
            onClick={() => {
              setScore(0);
              setLives(3);
              setWaveOrTime(gameKind === 'bricks' ? 1 : 35);
              setPhase('playing');
              onPlaySfx('unlock');
            }}
            className="px-5 py-2.5 bg-[#10B981] text-white border-2 border-[#111827] rounded-xl shadow-[3px_3px_0px_#111827] font-display font-black text-xs uppercase inline-flex items-center gap-1.5 min-h-[48px]"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Play Again</span>
          </button>
        </div>
      )}
    </div>
  );
};
