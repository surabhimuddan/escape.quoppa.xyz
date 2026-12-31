import { useEffect, useMemo, useRef, useState } from 'react';
import { audio } from '../../audio/AudioManager';
import type { AssetStore } from '../../engine/assets';
import { clearness } from '../../engine/solve';
import type { TunePuzzle } from '../../types/level.schema';
import { SpiralSheet } from '../../ui/Spiral';

const W = 900, H = 170, NEAR = 4;
/** The same wave for everybody: how many, how tall, and where it begins. */
const wave = (v: number[], rough: number) => {
  const [a = 50, b = 60, c = 0] = v, many = 2.5 + a * 0.085, tall = (0.12 + b * 0.0085) * H * 0.46, from = (c / 100) * Math.PI * 2;
  return Array.from({ length: 226 }, (_, i) => { const x = i / 225, n = Math.sin(i * 12.9898) * 43758.5453; return `${i ? 'L' : 'M'}${(x * W).toFixed(1)} ${(H / 2 - Math.sin(x * many * Math.PI * 2 + from) * tall * (0.75 + 0.25 * Math.sin(x * 9)) + (n - Math.floor(n) - 0.5) * rough * 46).toFixed(1)}`; }).join('');
};
const NOISE = '~-·:/\\=^°';

/** Slide the controls until the bright wave lies on the pale one. The words come clear as it gets closer. */
export function Tune({ puzzle: p, assets, onSolve }: { puzzle: TunePuzzle; assets: AssetStore; onSolve: () => void }) {
  const [v, setV] = useState(() => p.knobs.map((k) => k.start)), [done, setDone] = useState(false), solve = useRef(onSolve), felt = useRef(0);
  solve.current = onSolve;
  const answer = p.knobs.map((k) => k.answer), clear = done ? 1 : clearness(p, v);
  const settle = (now: number[]) => {
    if (done || !now.every((x, i) => Math.abs(x - answer[i]) <= NEAR)) return;
    setV(answer); setDone(true); audio.ui('success'); if (p.sound) void audio.play(assets.resolve(p.sound), 0.9);
  };
  const move = (i: number, x: number) => { const now = v.map((o, k) => (k === i ? x : o)); setV(now); if (performance.now() - felt.current > 70) { felt.current = performance.now(); audio.tone(70 + clearness(p, now) * 150, 0.1); } };
  useEffect(() => { if (!done) return; const t = window.setTimeout(() => solve.current(), 1500 + p.lines.join('').length * 42); return () => clearTimeout(t); }, [done, p.lines]);
  // Letters surface one by one, always in the same order, so it reads as a voice coming through.
  const order = useMemo(() => p.lines.map((l, j) => [...l].map((_, i) => { const n = Math.sin((i + 1) * 78.233 + j * 37.7) * 43758.5453; return n - Math.floor(n); })), [p.lines]);
  const heard = clear < 0.25 ? 0 : (clear - 0.25) / 0.75;
  return (
    <div className="glass w-[min(860px,calc(100vw-60px))] rounded-xl p-6 phone:w-[calc(100vw-16px)] phone:p-3" data-testid="tune-puzzle">
      <h2 className="font-display text-xl font-bold text-ivory phone:pr-12 phone:text-base">{p.title}</h2>
      <p className="mt-1 text-[14px] text-mist">{p.prompt || 'Slide the controls until the bright line lies on the pale one.'}</p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-4 w-full rounded-md bg-[#07090c] shadow-[inset_0_0_30px_#000] phone:mt-2 wide:h-[24dvh]" preserveAspectRatio="none" aria-hidden>
        <path d={wave(answer, 0)} fill="none" stroke="#dfe8f8" strokeOpacity=".34" strokeWidth="7" strokeLinecap="round" />
        <path d={wave(v, 1 - clear)} fill="none" stroke={done ? '#8fe0b4' : '#f3c871'} strokeWidth="2.4" strokeLinejoin="round" />
      </svg>
      <div className="mt-5 grid gap-x-8 gap-y-3 phone:mt-2 phone:gap-y-1" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(170px, 1fr))` }}>
        {p.knobs.map((k, i) => (
          <label key={k.id} className="block text-[14px] text-ivory/90"><span className="mb-1 flex justify-between">{k.label}{Math.abs(v[i] - answer[i]) <= NEAR && <span className="text-verdigris">close</span>}</span>
            <input type="range" min={0} max={100} step={1} value={v[i]} disabled={done} data-knob={k.id} onChange={(e) => move(i, Number(e.target.value))} onPointerUp={() => settle(v)} onKeyUp={() => settle(v)} onBlur={() => settle(v)} className="h-8 w-full cursor-grab accent-brass" /></label>
        ))}
      </div>
      <div className="mt-4 phone:mt-1"><SpiralSheet small rule={29} className="py-[14px] pr-5 pl-14 font-hand text-[20px] text-[#26262c] phone:text-[16px]">
        <div aria-hidden={!done} role="status">{p.lines.map((l, j) => <p key={j} className="min-h-[var(--rule)]">{[...l].map((c, i) => (c === ' ' || order[j][i] < heard ? c : NOISE[Math.floor(order[j][i] * 997) % NOISE.length])).join('')}</p>)}</div>
      </SpiralSheet></div>
    </div>
  );
}
