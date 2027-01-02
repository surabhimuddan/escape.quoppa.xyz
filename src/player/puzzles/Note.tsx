import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { NotePuzzle } from '../../types/level.schema';
import { audio } from '../../audio/AudioManager';
import type { AssetStore } from '../../engine/assets';
import { Glyph } from '../../ui/Glyph';
import { SpiralPad, SpiralSheet, Taped } from '../../ui/Spiral';
import { stains } from '../../ui/stains';

const INKS = { brown: '#40281a', black: '#26262c', blue: '#24407c', green: '#1f5a41', red: '#8c2320' };

export function Note({ puzzle, assets, onPage, onDone }: { puzzle: NotePuzzle; assets: AssetStore; /** Called for each page that comes into view. */ onPage: (page: number) => void; onDone: () => void }) {
  const [[page, dir], setPage] = useState([0, 1]);
  const last = puzzle.pages.length - 1;
  const go = (d: number) => setPage(([p]) => { const n = Math.min(last, Math.max(0, p + d)); if (n !== p) audio.ui('page'); return [n, d]; });
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });
  const seen = useRef(onPage);
  seen.current = onPage;
  useEffect(() => seen.current(page), [page]);
  const p = puzzle.pages[page], typed = puzzle.style === 'typewriter';
  return (
    <div className="flex flex-col items-center gap-4 phone:gap-2">
      {puzzle.paper === 'spiral' ? (
        <div className="relative mb-2 h-[min(660px,calc(100vh-150px))] w-[min(560px,90vw)] wide:mb-0 wide:h-[calc(100dvh-72px)] wide:w-[min(660px,calc(100vw-130px))]">
          <SpiralPad className="brightness-[.8] phone:hidden" />
          <AnimatePresence initial={false} custom={dir}>
            <motion.article key={page} custom={dir} className="absolute inset-0"
              variants={{ enter: (d: number) => (d > 0 ? { x: 6, y: 5, rotate: 1.6, opacity: 1, zIndex: 0 } : { x: '58%', y: -30, rotate: 11, opacity: 0, zIndex: 2 }), show: { x: 0, y: 0, rotate: 0.6, opacity: 1, zIndex: 1 }, exit: (d: number) => (d > 0 ? { x: '58%', y: -30, rotate: 11, opacity: 0, zIndex: 2 } : { x: 6, y: 5, rotate: 1.6, opacity: 0, zIndex: 0 }) }}
              initial="enter" animate="show" exit="exit" transition={{ duration: 0.5, ease: [0.35, 0.05, 0.25, 1] }}>
              <SpiralSheet rule={typed ? 25 : 31} className={`pt-6 pr-9 pb-8 pl-7 phone:pt-4 phone:pr-14 phone:pl-5 ${typed ? 'font-mono text-[13.5px]' : 'font-hand text-[20.5px]'}`}>
                <div style={{ color: INKS[puzzle.ink] }}>
                  {p.heading && <h2 className={`mb-[var(--rule)] ${typed ? 'text-[15px] font-semibold' : 'text-[26px]'}`}>{p.heading}</h2>}
                  {p.image && <div className="mb-[var(--rule)] flex h-[calc(var(--rule)*7)] justify-center"><Taped src={assets.resolve(p.image)} className="h-full max-w-full" /></div>}
                  <div className="whitespace-pre-wrap">{p.body}</div>
                  {p.glyph && <div className="mt-[var(--rule)] flex h-[calc(var(--rule)*2)] items-center justify-center gap-7">{p.glyph.split(',').map((g) => <Glyph key={g} name={g.trim()} size={46} />)}</div>}
                </div>
              </SpiralSheet>
            </motion.article>
          </AnimatePresence>
        </div>
      ) : <div className="relative h-[min(620px,calc(100vh-150px))] w-[min(500px,90vw)] wide:h-[calc(100dvh-72px)] wide:w-[min(640px,calc(100vw-130px))]" style={{ perspective: 1800 }}>
        <div className="paper absolute inset-0 translate-x-2 translate-y-2 rotate-[.8deg] rounded-r-md brightness-75" />
        <div className="paper absolute inset-0 translate-x-1 translate-y-1 rounded-r-md brightness-90" />
        <AnimatePresence initial={false} custom={dir}>
          <motion.article key={page} custom={dir}
            variants={{
              enter: (d: number) => (d > 0 ? { rotateY: 0, zIndex: 0 } : { rotateY: -165, zIndex: 2 }),
              show: { rotateY: 0, zIndex: 1 },
              exit: (d: number) => (d > 0 ? { rotateY: -165, zIndex: 2 } : { rotateY: 0, zIndex: 0 }),
            }}
            initial="enter" animate="show" exit="exit" transition={{ duration: 0.62, ease: [0.45, 0.05, 0.3, 1] }}
            style={stains(`${puzzle.id}-${page}`, p.body.length < 260 && !p.image)} className={`paper absolute inset-0 origin-left overflow-y-auto rounded-r-md px-11 py-9 phone:px-6 phone:py-6 [backface-visibility:hidden] ${typed ? 'font-mono text-sm' : 'font-hand text-[19.5px]'}`}>
            {p.heading && <h2 className={`mb-3 text-[#3b2110] ${typed ? 'text-base font-semibold' : 'text-[27px] leading-tight'}`}>{p.heading}</h2>}
            {p.image && <img src={assets.resolve(p.image)} alt="" className="mb-3 max-h-52 w-full rounded-sm object-cover sepia-[.5]" />}
            <div className={`${typed ? 'leading-[1.62]' : 'leading-[1.3]'} whitespace-pre-wrap text-[#40281a]`}>{p.body}</div>
            {p.glyph && <div className="mt-6 flex justify-center gap-7 text-[#6d3a1c]">{p.glyph.split(',').map((g) => <Glyph key={g} name={g.trim()} size={46} />)}</div>}
          </motion.article>
        </AnimatePresence>
      </div>}
      <div className="glass flex items-center gap-1 rounded-lg p-1">
        <button className="icon-btn" onClick={() => go(-1)} disabled={page === 0} aria-label="Previous page"><ChevronLeft size={18} /></button>
        <span className="min-w-20 text-center text-[13px] text-mist tabular-nums">Page {page + 1} of {last + 1}</span>
        <button className="icon-btn" onClick={() => go(1)} disabled={page === last} aria-label="Next page"><ChevronRight size={18} /></button>
        <button className="btn-quiet" onClick={onDone}>Put it down</button>
      </div>
    </div>
  );
}
