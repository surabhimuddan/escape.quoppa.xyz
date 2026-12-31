import { motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { audio } from '../../audio/AudioManager';
import type { AssetStore } from '../../engine/assets';
import { startTurns } from '../../engine/solve';
import type { TurnPuzzle } from '../../types/level.schema';

/** A picture cut into squares or rings that have been turned round. A piece that comes right stays put. */
export function Turn({ puzzle: p, assets, onSolve }: { puzzle: TurnPuzzle; assets: AssetStore; onSolve: () => void }) {
  const rings = p.cut === 'rings', full = rings ? 12 : 4, step = 360 / full;
  // Turns keep counting up, so a piece never spins back the long way round.
  const [turns, setTurns] = useState(() => startTurns(p)), [held, setHeld] = useState<{ i: number; by: number } | null>(null);
  const right = turns.map((t) => ((t % full) + full) % full === 0), done = right.every(Boolean);
  const board = useRef<HTMLDivElement>(null), grip = useRef<{ i: number; from: number; last: number; by: number } | null>(null), solve = useRef(onSolve);
  solve.current = onSolve;
  useEffect(() => { if (!done) return; audio.ui('success'); const t = window.setTimeout(() => solve.current(), 2100); return () => clearTimeout(t); }, [done]);
  const turn = (i: number, by: number) => {
    if (right[i] || !by) return;
    const next = turns[i] + by;
    audio.ui('detent', next % full === 0 ? 0.6 : 0.25);
    setTurns(turns.map((t, k) => (k === i ? next : t)));
  };
  const angle = (e: React.PointerEvent) => { const r = board.current!.getBoundingClientRect(); return (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180) / Math.PI; };

  const ratio = rings ? 1 : p.cols / p.rows, wide = 100 / p.crop.w;
  // Every piece is a window on the same picture. Measured in widths of the board.
  const pieces = rings
    ? Array.from({ length: p.rings }, (_, i) => { const d = (p.rings - i) / p.rings; return { x: (1 - d) / 2, y: (1 - d) / 2, w: d, h: d }; })
    : Array.from({ length: p.cols * p.rows }, (_, i) => ({ x: (i % p.cols) / p.cols, y: Math.floor(i / p.cols) / p.cols, w: 1 / p.cols, h: 1 / p.cols }));
  return (
    <div className="glass flex flex-col items-center gap-4 rounded-xl p-5 phone:gap-2 phone:p-3 wide:flex-row" data-testid="turn-puzzle">
      <div ref={board} className={`relative shrink-0 bg-black ${rings ? 'rounded-full' : 'rounded-sm'}`} style={{ aspectRatio: ratio, height: `min(calc(100dvh - 210px), calc((100vw - 60px) / ${ratio}))` }}>
        {pieces.map((q, i) => {
          const extra = held?.i === i ? held.by : 0;
          return (
            <motion.button key={i} aria-label={`${rings ? 'Ring' : 'Piece'} ${i + 1}, ${right[i] ? 'in place' : 'turned'}`} data-piece={i} data-right={right[i]} disabled={right[i]}
              onPointerDown={(e) => { if (!rings || right[i]) return; e.currentTarget.setPointerCapture(e.pointerId); grip.current = { i, from: angle(e), last: angle(e), by: 0 }; }}
              onPointerMove={(e) => { const g = grip.current; if (!g || g.i !== i) return; const a = angle(e); g.by += ((a - g.last + 540) % 360) - 180; g.last = a; setHeld({ i, by: g.by }); }}
              onPointerUp={() => { const g = grip.current; grip.current = null; setHeld(null); if (g) turn(i, Math.abs(g.by) < 6 ? 1 : Math.round(g.by / step)); }}
              onPointerCancel={() => { grip.current = null; setHeld(null); }}
              onContextMenu={(e) => { e.preventDefault(); if (!rings) turn(i, -1); }}
              onClick={(e) => { if (!rings) turn(i, 1); else if (!e.detail) turn(i, 1); }}
              initial={false} animate={{ rotate: turns[i] * step + extra }} transition={extra ? { duration: 0 } : { type: 'spring', stiffness: 260, damping: 26 }}
              className={`absolute touch-none overflow-hidden !opacity-100 ${rings ? 'rounded-full' : ''} ${right[i] ? '!cursor-default' : 'cursor-pointer hover:z-10 hover:brightness-125'}`}
              style={{ left: `${q.x * 100}%`, top: `${q.y * 100 * ratio}%`, width: `${q.w * 100}%`, height: `${q.h * 100 * ratio}%` }}>
              <img src={assets.picture(p.image)} alt="" draggable={false} className="pointer-events-none absolute max-w-none" style={{ width: `${(wide / q.w) * 100}%`, left: `${((-(p.crop.x / 100) * wide - q.x) / q.w) * 100}%`, top: `${((-(p.crop.y / 100) * wide * (9 / 16) - q.y) / q.h) * 100}%` }} />
              <i className={`absolute inset-0 transition-[box-shadow] duration-700 ${rings ? 'rounded-full' : ''} ${right[i] ? '' : 'shadow-[inset_0_0_0_1.5px_rgb(243_200_113/.55),inset_0_0_18px_#000a]'}`} />
            </motion.button>
          );
        })}
      </div>
      <p role="status" className={`max-w-xl text-center text-[15px] wide:max-w-40 wide:text-left wide:text-[13px] ${done ? 'text-brass-lit' : 'text-ivory/85'}`}>{done ? 'There.' : p.prompt || (rings ? 'Turn each ring until the picture is whole.' : 'Click a piece to turn it, until the picture is whole.')} <span className="text-mist tabular-nums">{right.filter(Boolean).length} of {pieces.length}</span></p>
    </div>
  );
}
