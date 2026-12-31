import { AnimatePresence, motion, useAnimationControls } from 'framer-motion';
import { useState } from 'react';
import { audio } from '../../audio/AudioManager';
import type { AssetStore } from '../../engine/assets';
import type { TellPuzzle } from '../../types/level.schema';
import { SpiralPad, SpiralSheet } from '../../ui/Spiral';

/** One question at a time, with the picture beside it. What is wrong is crossed out, and says why. */
export function Tell({ puzzle: p, assets, found, onFind, onSolve }: { puzzle: TellPuzzle; assets: AssetStore; found: string[]; onFind: (id: string) => void; onSolve: () => void }) {
  const [at, setAt] = useState(() => { const n = p.steps.findIndex((s) => !found.includes(s.id)); return n < 0 ? p.steps.length - 1 : n; });
  const [tried, setTried] = useState<number[]>([]), shake = useAnimationControls();
  const s = p.steps[at], got = tried.find((i) => s.choices[i].right), latest = tried.at(-1), last = at === p.steps.length - 1, image = s.image ?? p.steps.slice(0, at).findLast((x) => x.image)?.image;
  const choose = (i: number) => {
    if (got !== undefined || tried.includes(i)) return;
    setTried([...tried, i]);
    if (s.choices[i].right) { audio.ui('detent', 0.6); onFind(s.id); } else { audio.ui('error', 0.2); void shake.start({ x: [0, 7, -6, 3, 0], transition: { duration: 0.35 } }); }
  };
  const on = () => { if (last) { audio.ui('success'); onSolve(); } else { audio.ui('page', 0.4); setAt(at + 1); setTried([]); } };
  const f = s.focus;
  return (
    <div className="grid w-[min(1240px,calc(100vw-110px))] items-center gap-10 min-[900px]:grid-cols-[minmax(0,1.15fr)_minmax(380px,1fr)] phone:max-h-[calc(100dvh-16px)] phone:w-[calc(100vw-16px)] phone:gap-2 phone:overflow-y-auto wide:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]" data-testid="tell-puzzle">
      <figure className="glass overflow-hidden rounded-lg p-2">
        <div className="relative aspect-video overflow-hidden rounded bg-black phone:aspect-[2/1]">
          <AnimatePresence initial={false}>{image && <motion.img key={image} src={assets.picture(image)} alt="" draggable={false} className="absolute inset-0 size-full object-cover" initial={{ opacity: 0 }} animate={{ opacity: 1, scale: f?.zoom ?? 1, x: f ? `${(50 - f.x) * f.zoom}%` : 0, y: f ? `${(50 - f.y) * f.zoom}%` : 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.8, ease: [0.3, 0, 0.2, 1] }} />}</AnimatePresence>
          <i className="absolute inset-0 shadow-[inset_0_0_70px_#000b]" />
        </div>
        <figcaption className="flex items-baseline justify-between gap-4 px-2 pt-2.5 pb-1"><span className="font-display text-[17px] font-bold text-ivory phone:text-[14px]">{p.title}</span><span className="text-[13px] text-mist tabular-nums">{at + 1} of {p.steps.length}</span></figcaption>
        {p.prompt && <p className="px-2 pb-1 text-[13px] text-mist phone:hidden">{p.prompt}</p>}
      </figure>
      <motion.div animate={shake} className="relative">
        <SpiralPad className="brightness-[.8] phone:hidden" />
        <SpiralSheet small rule={29} className="min-h-[430px] py-[29px] pr-8 pl-14 font-hand text-[20px] text-[#26262c] phone:min-h-0 phone:py-3 phone:pr-4 phone:pl-11 phone:text-[17px]">
          <div aria-live="polite">
            {s.label && <p className="text-[27px] text-[#9c2b26] phone:text-[21px]">{s.label}</p>}
            <h2 className="mb-[var(--rule)] whitespace-pre-wrap">{s.text}</h2>
            <ul>{s.choices.map((c, i) => {
              const used = tried.includes(i), yes = used && c.right;
              return (
                <li key={`${s.id}-${i}`} className="relative pl-7">
                  <svg viewBox="0 0 20 20" aria-hidden className="absolute top-[5px] left-0 size-[19px] overflow-visible" fill="none" strokeLinecap="round"><path d="M3.2 3.6 16.6 2.8 17.2 16.4 2.7 17.1Z" stroke="#4a4a58" strokeWidth="1.3" />
                    {yes && <motion.path d="M4.6 10.4 8.6 15.2 18.6 .8" stroke="#1f5a41" strokeWidth="2.8" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} />}{used && !yes && <motion.path d="M4 4 16.5 16M16 4 4.5 16.5" stroke="#a8322c" strokeWidth="2.2" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} />}</svg>
                  <button data-choice={i} disabled={used || got !== undefined} onClick={() => choose(i)} className={`block min-h-[var(--rule)] w-full text-left !opacity-100 transition-colors ${yes ? 'text-[#1f5a41]' : used ? 'text-[#26262c]/45 line-through decoration-[#a8322c]/60' : got !== undefined ? 'text-[#26262c]/40' : 'hover:text-[#9c2b26] hover:underline hover:decoration-[#9c2b26]/40 hover:underline-offset-4'}`}>{c.text}</button>
                </li>
              );
            })}</ul>
            {latest !== undefined && s.choices[latest].reply && <motion.p key={latest} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={`mt-[var(--rule)] ${got !== undefined ? 'text-[#24407c]' : 'text-[#9c2b26]'}`}>{s.choices[latest].reply}</motion.p>}
            {got !== undefined && <button autoFocus data-testid="tell-next" onClick={on} className="mt-[var(--rule)] block text-[22px] text-[#26262c] underline decoration-[#9c2b26] decoration-2 underline-offset-4 hover:text-[#9c2b26]">{last ? 'That is how it was' : 'And then?'}</button>}
          </div>
        </SpiralSheet>
      </motion.div>
    </div>
  );
}
