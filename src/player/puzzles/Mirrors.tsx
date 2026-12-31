import { useState } from 'react';
import { audio } from '../../audio/AudioManager';
import { traceLight } from '../../engine/solve';
import type { MirrorsPuzzle } from '../../types/level.schema';

const S = 100;

/** A dark passage seen from above. Turning a mirror sends the light another way at once. */
export function Mirrors({ puzzle: p, onSolve }: { puzzle: MirrorsPuzzle; onSolve: () => void }) {
  const [turned, setTurned] = useState(() => p.mirrors.filter((m) => m.turned).map((m) => m.id)), [done, setDone] = useState(false);
  const { path, lit } = traceLight(p, turned), line = path.map(([x, y]) => `${x * S + S / 2},${y * S + S / 2}`).join(' ');
  const turn = (id: string) => {
    if (done) return;
    audio.unlock(); audio.ui('detent');
    const next = turned.includes(id) ? turned.filter((x) => x !== id) : [...turned, id];
    setTurned(next);
    if (traceLight(p, next).lit) { setDone(true); window.setTimeout(() => audio.ui('success'), 500); window.setTimeout(onSolve, 1800); }
  };
  const W = p.cols * S, H = p.rows * S;
  return (
    <div className="glass overflow-hidden rounded-2xl p-6 phone:p-3" style={{ width: `min(960px, calc(100vw - 16px), calc((100dvh - 190px) * ${W / H} + 48px))` }} data-testid="mirrors-puzzle">
      <h2 className="pr-12 font-display text-2xl font-bold text-ivory phone:text-lg">{p.title}</h2>
      {p.prompt && <p className="mt-1 pr-10 text-mist wide:text-[13px]">{p.prompt}</p>}
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-4 w-full rounded-lg bg-[#0a0c0f] phone:mt-2" role="group" aria-label="The passage, from above">
        {Array.from({ length: p.cols * p.rows }, (_, i) => <rect key={i} x={(i % p.cols) * S + 2} y={Math.floor(i / p.cols) * S + 2} width={S - 4} height={S - 4} rx={5} fill={(i % p.cols + Math.floor(i / p.cols)) % 2 ? '#1a1a1a' : '#1f1e1c'} />)}
        {p.walls.map((w) => <g key={`${w.col},${w.row}`}><rect x={w.col * S} y={w.row * S} width={S} height={S} fill="#5a5142" /><rect x={w.col * S + 7} y={w.row * S + 7} width={S - 14} height={S - 14} rx={6} fill="#756a56" /><circle cx={w.col * S + S / 2} cy={w.row * S + S / 2} r={24} fill="none" stroke="#5a5142" strokeWidth={6} /></g>)}
        <polyline points={line} fill="none" stroke="#bcd8ff" strokeOpacity={0.18} strokeWidth={34} strokeLinejoin="round" />
        <polyline points={line} fill="none" stroke="#e6f1ff" strokeWidth={8} strokeLinejoin="round" data-testid="beam" />
        <circle cx={p.source.col * S + S / 2} cy={p.source.row * S + S / 2} r={36} fill="#e9eef8" /><circle cx={p.source.col * S + S / 2 - 9} cy={p.source.row * S + S / 2 - 7} r={7} fill="#c3cbd8" /><circle cx={p.source.col * S + S / 2 + 10} cy={p.source.row * S + S / 2 + 11} r={10} fill="#cfd6e2" />
        <g><rect x={p.target.col * S + 8} y={p.target.row * S + 8} width={S - 16} height={S - 16} rx={8} fill={lit ? '#f3d38c' : '#33291a'} stroke="#c79a4b" strokeWidth={5} /><path d={`M${p.target.col * S + 28} ${p.target.row * S + 62}q22 22 44 0q-6 -4 -44 0zM${p.target.col * S + 50} ${p.target.row * S + 54}q-10 -14 0 -30q10 16 0 30z`} fill={lit ? '#7a3a10' : '#c79a4b'} />{p.target.label && <title>{p.target.label}</title>}</g>
        {p.mirrors.map((m, i) => { const on = turned.includes(m.id), x = m.col * S + S / 2, y = m.row * S + S / 2; return (
          <g key={m.id} role="button" tabIndex={0} data-mirror={m.id} aria-label={`Turn mirror ${i + 1}`} aria-pressed={on} className="cursor-pointer outline-none [&:focus-visible>circle]:stroke-white" onClick={() => turn(m.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); turn(m.id); } }}>
            <circle cx={x} cy={y} r={45} fill="#c79a4b22" stroke="#c79a4b" strokeWidth={4} />
            <g style={{ transform: `rotate(${on ? 45 : -45}deg)`, transformOrigin: `${x}px ${y}px`, transition: 'transform .28s cubic-bezier(.3,1.5,.5,1)' }}><rect x={x - 42} y={y - 8} width={84} height={16} rx={8} fill="#8a5a22" /><rect x={x - 38} y={y - 5} width={76} height={6} rx={3} fill="#ffe3a6" /></g>
          </g>); })}
      </svg>
      <p className="mt-3 text-center text-[14px] text-ivory/85 phone:mt-2 phone:text-[13px]" role="status">{lit ? p.litText ?? 'The moon is on the far wall.' : 'Choose a mirror to turn it.'}</p>
    </div>
  );
}
