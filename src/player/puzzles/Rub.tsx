import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { audio } from '../../audio/AudioManager';
import type { AssetStore } from '../../engine/assets';
import type { RubPuzzle } from '../../types/level.schema';

const W = 1280, H = 720;
/** Enough of a spot is gone at this point for the rest to follow by itself. */
const ENOUGH = 0.62;
type Spot = RubPuzzle['spots'][number];
/** Points spread evenly over a spot, each of which can be wiped. */
const grain = (s: Spot) => Array.from({ length: 90 }, (_, i) => { const r = Math.sqrt((i + 0.5) / 90), a = i * 2.399963; return { x: ((s.x + s.rx * r * Math.cos(a)) * W) / 100, y: ((s.y + s.ry * r * Math.sin(a)) * H) / 100 }; });

/** Two pictures, one over the other. Rubbing takes the upper one off, so only what was added to it seems to come away. */
export function Rub({ puzzle: p, assets, found, onFind, onSolve }: { puzzle: RubPuzzle; assets: AssetStore; found: string[]; onFind: (id: string) => void; onSolve: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), last = useRef<{ x: number; y: number } | null>(null), left = useRef(new Map<string, { x: number; y: number }[]>());
  const [ready, setReady] = useState(false), cloth = useRef<HTMLElement>(null), [help, setHelp] = useState(false), [said, setSaid] = useState('');
  const gone = useRef(found), solve = useRef(onSolve), done = p.spots.every((s) => found.includes(s.id)), next = p.spots.find((s) => !found.includes(s.id));
  solve.current = onSolve;
  const radius = (p.brush * W) / 100;
  const wipe = useCallback((x: number, y: number, rx: number, ry = rx, strength = 1) => {
    const c = canvas.current?.getContext('2d'); if (!c) return;
    c.save(); c.globalCompositeOperation = 'destination-out'; c.translate(x, y); c.scale(1, ry / rx);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, `rgba(0,0,0,${strength})`); g.addColorStop(0.7, `rgba(0,0,0,${strength * 0.85})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, rx, 0, 7); c.fill(); c.restore();
  }, []);
  const away = useCallback((s: Spot, slowly: boolean) => {
    let n = slowly ? 0 : 7;
    const t = window.setInterval(() => { wipe((s.x * W) / 100, (s.y * H) / 100, (s.rx * W * 1.45) / 100, (s.ry * H * 1.45) / 100, slowly ? 0.3 : 1); if (++n > 7) clearInterval(t); }, 45);
  }, [wipe]);
  useEffect(() => {
    let live = true;
    const top = new Image();
    top.onload = () => { if (!live) return; canvas.current!.getContext('2d')!.drawImage(top, 0, 0, W, H); setReady(true); p.spots.forEach((s) => { if (gone.current.includes(s.id)) away(s, false); }); };
    top.src = assets.picture(p.image);
    return () => { live = false; };
  }, [p, assets, away]);
  useEffect(() => { if (!done) return; audio.ui('success'); const t = window.setTimeout(() => solve.current(), 2600); return () => clearTimeout(t); }, [done]);
  // Anybody who has been rubbing in the wrong place for a while is shown a better one.
  useEffect(() => { setHelp(false); const t = window.setTimeout(() => setHelp(true), 13000); return () => clearTimeout(t); }, [found.length]);

  const clear = (s: Spot) => { if (gone.current.includes(s.id)) return; gone.current = [...gone.current, s.id]; away(s, true); audio.ui('pickup', 0.45); setSaid(s.text); onFind(s.id); };
  const rub = (x: number, y: number) => {
    const from = last.current ?? { x, y }, n = Math.max(1, Math.ceil(Math.hypot(x - from.x, y - from.y) / (radius / 3)));
    for (let i = 1; i <= n; i++) {
      const at = { x: from.x + ((x - from.x) * i) / n, y: from.y + ((y - from.y) * i) / n };
      wipe(at.x, at.y, radius, radius, 0.5);
      for (const s of p.spots) {
        const all = left.current.get(s.id) ?? grain(s), rest = all.filter((q) => Math.hypot(q.x - at.x, q.y - at.y) > radius * 0.8);
        left.current.set(s.id, rest);
        if (rest.length / 90 <= 1 - ENOUGH) clear(s);
      }
    }
    last.current = { x, y };
  };
  // Moved by hand, so that a pointer in motion never draws the whole puzzle again.
  const carry = (at: { x: number; y: number } | null) => { const c = cloth.current!.style; c.opacity = at ? '1' : '0'; if (at) { c.left = `${(at.x / W) * 100}%`; c.top = `${(at.y / H) * 100}%`; } };
  const where = (e: React.PointerEvent) => { const r = canvas.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }; };
  return (
    <div className="glass w-[min(1180px,calc(100vw-48px),calc((100vh-170px)*16/9))] overflow-hidden rounded-xl phone:w-[calc(100vw-16px)] wide:w-[calc((100dvh-90px)*16/9)]" data-testid="rub-puzzle">
      <div className="relative aspect-video cursor-none touch-none overflow-hidden select-none"
        onPointerDown={(e) => { audio.unlock(); e.currentTarget.setPointerCapture(e.pointerId); last.current = null; const q = where(e); carry(q); rub(q.x, q.y); }}
        onPointerMove={(e) => { const q = where(e); carry(q); if (e.buttons || e.pointerType === 'touch') rub(q.x, q.y); else last.current = null; }}
        onPointerLeave={() => carry(null)}>
        <img src={assets.picture(p.under)} alt={p.title} draggable={false} className={`absolute inset-0 size-full ${ready ? '' : 'opacity-0'}`} />
        <canvas ref={canvas} width={W} height={H} className={`absolute inset-0 size-full transition-opacity duration-1000 ${done ? 'opacity-0' : ''}`} />
        {help && next && <i className="signpost pointer-events-none absolute rounded-[50%] border border-brass-lit/60" style={{ left: `${next.x - next.rx}%`, top: `${next.y - next.ry}%`, width: `${next.rx * 2}%`, height: `${next.ry * 2}%` }} />}
        <i ref={cloth} className="pointer-events-none absolute -translate-1/2 rounded-full border-2 border-ivory/70 bg-ivory/10 opacity-0 shadow-[0_0_24px_#0008]" style={{ width: `${p.brush * 2}%`, aspectRatio: 1 }} />
        <AnimatePresence>{said && <motion.p key={said} className="caption pointer-events-none absolute inset-x-8 bottom-4 text-center font-note text-[22px] text-ivory phone:text-[17px]" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{said}</motion.p>}</AnimatePresence>
      </div>
      <div className="flex items-center justify-between gap-6 px-5 py-3">
        <p className="text-[14px] text-ivory/85">{p.prompt || 'Hold the mouse button down and rub the picture. What is real will stay.'}</p>
        <p role="status" className="shrink-0 text-[14px] text-mist tabular-nums">{found.length} of {p.spots.length} gone</p>
        {/* For anybody who cannot drag a pointer. */}
        {next && <button className="btn-quiet sr-only focus:not-sr-only" onClick={() => clear(next)}>Rub the next part away</button>}
      </div>
    </div>
  );
}
