import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { audio } from '../audio/AudioManager';
import { useGameStore } from '../store/useGameStore';
import type { LevelDefinition } from '../types/level.schema';
import { Modal } from '../ui/Modal';
import { SpiralPad, SpiralSheet, Taped } from '../ui/Spiral';

type Page = NonNullable<LevelDefinition['victory']['report']>['pages'][number];

/** The whole story once it is over: a list of its parts, and one page at a time. Nobody has to read it. */
export function Report({ title, pages, onClose }: { title: string; pages: Page[]; onClose: () => void }) {
  const { level, assets } = useGameStore();
  const [at, setAt] = useState(0), page = pages[at], list = useRef<HTMLOListElement>(null);
  const turn = (n: number) => { if (n === at || !pages[n]) return; audio.ui('page', 0.3); setAt(n); };
  useEffect(() => { list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' }); }, [at]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.stopPropagation(); setAt((n) => Math.min(pages.length - 1, Math.max(0, n + d))); } };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [pages.length]);
  return (
    <Modal label={title} onClose={onClose} bare>
      <div data-testid="report" className="casefile grid h-[min(720px,calc(100vh-72px))] w-[min(1120px,calc(100vw-130px))] grid-cols-[minmax(0,4fr)_minmax(0,8fr)] rounded-xl wide:h-[calc(100dvh-16px)] wide:w-[calc(100vw-76px)] tall:h-[calc(100dvh-80px)] tall:w-[calc(100vw-16px)] tall:grid-cols-1 tall:grid-rows-[auto_minmax(0,1fr)]">
        <section className="relative z-10 flex min-h-0 flex-col py-8 pr-3 pl-9 phone:py-4 phone:pl-6" aria-label="Parts of the story">
          <p className="font-display text-[11px] tracking-[.42em] text-brass/80 uppercase phone:hidden">{level?.title}</p>
          <h2 className="mt-1 pr-2 font-display text-[26px] leading-tight font-medium text-ivory phone:text-[18px]">{title}</h2>
          <ol ref={list} className="mt-5 min-h-0 flex-1 overflow-y-auto border-t border-ivory/12 pr-3 tall:hidden phone:mt-2">
            {pages.map((p, i) => (
              <li key={p.id}><button aria-current={i === at} onClick={() => turn(i)} className={`flex w-full items-baseline gap-3 border-b border-ivory/7 text-left font-note leading-tight transition-colors phone:py-2 phone:text-[16px] ${pages.length > 9 ? 'py-1.5 text-[17px]' : 'py-2.5 text-[19px]'} ${i === at ? 'text-brass-lit' : 'text-ivory/75 hover:text-ivory'}`}>
                <span className={`font-mono text-[11px] tabular-nums ${i === at ? 'text-brass' : 'text-ivory/35'}`}>{String(i + 1).padStart(2, '0')}</span>{p.heading}</button></li>
            ))}
          </ol>
          <div className="mt-4 flex items-center gap-2 phone:mt-2">
            <button className="btn-line" disabled={at === 0} onClick={() => turn(at - 1)} aria-label="Page before"><ArrowLeft size={16} /></button>
            {at < pages.length - 1 ? <button className="btn-brass" onClick={() => turn(at + 1)}>Next page<ArrowRight size={16} /></button> : <button className="btn-brass" onClick={onClose}>Close the file</button>}
            <span className="ml-auto pr-3 font-mono text-[12px] text-ivory/55 tabular-nums">{at + 1} of {pages.length}</span>
          </div>
        </section>
        <div className="relative m-7 ml-12 min-h-0 min-w-0 phone:m-2 wide:mr-12">
          <SpiralPad className="brightness-[.72] phone:hidden" />
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.article key={page.id} data-testid="report-page" aria-live="polite" className="absolute inset-0" initial={{ opacity: 0, x: 26, rotate: 2.4 }} animate={{ opacity: 1, x: 0, rotate: 0.5 }} exit={{ opacity: 0, x: -18, rotate: -1.5 }} transition={{ duration: 0.3, ease: [0.2, 0.7, 0.2, 1] }}>
              <SpiralSheet className="pt-7 pr-9 pb-8 pl-7 font-hand text-[21px] text-[#2b2a33] phone:pt-4 phone:pr-5 phone:pl-5">
                {page.image && <Taped src={assets.resolve(page.image)} className="float-right mt-1 mb-3 ml-7 h-[calc(var(--rule)*7)] w-[46%] tall:float-none tall:ml-0 tall:h-[calc(var(--rule)*6)] tall:w-[92%] wide:h-[calc(var(--rule)*5)]" tilt={at % 2 ? -1.6 : 1.4} />}
                <h3 className="mb-[var(--rule)] text-[29px] text-[#9c2b26]">{page.heading}</h3>
                <p className="whitespace-pre-line">{page.text}</p>
              </SpiralSheet>
            </motion.article>
          </AnimatePresence>
        </div>
      </div>
    </Modal>
  );
}
