import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { useGameStore } from '../store/useGameStore';

/** A full-screen pause between chapters. Progress is already saved, so it says so. */
export function ChapterCard() {
  const { level, assets, chapterOpen, closeChapter } = useGameStore();
  const n = level?.chapters.findIndex((c) => c.id === chapterOpen) ?? -1, chapter = level?.chapters[n], go = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (chapter) go.current?.focus(); }, [chapter]);
  return (
    <AnimatePresence>
      {chapter && (
        <motion.div key={chapter.id} role="dialog" aria-modal aria-label={chapter.title} data-testid="chapter" className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-[#07080b] text-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.7 }}>
          {chapter.image && <img src={assets.resolve(chapter.image)} alt="" className="fixed inset-0 size-full object-cover opacity-35" />}
          <motion.div className="relative max-w-2xl px-10 phone:px-6 phone:py-6" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6, duration: 0.8 }}>
            <p className="font-display text-lg text-brass-lit">{chapter.above ?? `Chapter ${n + 1}`}</p>
            <h2 className="mt-1 font-display text-5xl font-bold phone:text-3xl text-ivory">{chapter.title}</h2>
            {chapter.text && <p className="mt-6 font-note text-xl leading-relaxed phone:mt-3 phone:text-lg phone:leading-normal whitespace-pre-line text-ivory/85">{chapter.text}</p>}
            <button ref={go} className="btn-brass mt-9 h-11 phone:mt-5 px-7 text-[15px]" onClick={closeChapter}>Go on</button>
            <p className="mt-4 text-[13px] text-mist">Your place is saved. You can stop here and come back.</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
