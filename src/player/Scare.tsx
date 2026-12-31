import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useGameStore } from '../store/useGameStore';

/** Somebody is there. The dark closes in from the edges, in time with a heart, and lets go again. */
export function Dread() {
  const { dread, endDread, calm } = useGameStore(), still = useReducedMotion() || calm;
  useEffect(() => { if (!dread) return; const t = window.setTimeout(endDread, dread.seconds * 1000); return () => clearTimeout(t); }, [dread, endDread]);
  return (
    <AnimatePresence>
      {dread && (
        <motion.div key="dread" data-testid="dread" aria-hidden className="pointer-events-none absolute inset-0 z-10" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: still ? 1.5 : 0.35 } }} exit={{ opacity: 0, transition: { duration: 2.2 } }}>
          <div className={`dread absolute inset-0 ${still ? '' : 'dread-beat'}`} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
/** Black at once, then slowly back. With sudden scares turned off it darkens gently instead. */
export function Scare() {
  const { scare, calm, assets, endScare } = useGameStore();
  const [picture, setPicture] = useState(false);
  useEffect(() => {
    if (!scare) return;
    const hold = scare.seconds * 1000 + (calm ? 900 : 0), timers = [window.setTimeout(() => setPicture(true), hold * 0.45), window.setTimeout(endScare, hold)];
    return () => { timers.forEach(clearTimeout); setPicture(false); };
  }, [scare, calm, endScare]);
  return (
    <AnimatePresence>
      {scare && (
        <motion.div key="scare" data-testid="scare" className="absolute inset-0 z-[70] bg-black" initial={{ opacity: calm ? 0 : 1 }} animate={{ opacity: 1, transition: { duration: 0.9 } }} exit={{ opacity: 0, transition: { duration: calm ? 1.6 : 0.9 } }}>
          {scare.image && picture && <motion.img src={assets.resolve(scare.image)} alt="" className="size-full object-cover" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: calm ? 1.4 : 0.05 }} />}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
