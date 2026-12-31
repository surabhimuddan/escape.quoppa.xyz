import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronUp, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { taskList, type TaskLine } from '../engine/logic';
import { useGameStore } from '../store/useGameStore';
import { usePhone } from '../ui/phone';
import { SpiralSheet } from '../ui/Spiral';

/** What there is to do here, on a page torn out of a notebook. It ticks itself off. */
export function Tasks() {
  const { level, play, tasksOpen, toggleTasks, dread } = useGameStore();
  const phone = usePhone(), hold = useRef(false), seen = useRef(new Set<string>()), [peek, setPeek] = useState(false);
  const { here, next, nextTask } = level ? taskList(level, play) : { here: [], next: undefined, nextTask: undefined };
  // It unfolds by itself when there is something new on it or something gets ticked, and then folds up again.
  const news = here.map((l) => l.task.id + (l.done ? '+' : '')).join();
  useEffect(() => {
    if (!news || seen.current.has(news)) return;
    setPeek(true);
    let left = 6500, last = performance.now();
    const t = window.setInterval(() => {
      seen.current.add(news);
      const now = performance.now(), s = useGameStore.getState();
      if (!hold.current && !document.hidden && !s.activePuzzle && !s.inspecting && !s.journalOpen && !s.mapOpen && !s.chapterOpen && !s.introOpen && !s.hintOpen) left -= now - last;
      last = now;
      if (left <= 0) { setPeek(false); clearInterval(t); }
    }, 200);
    return () => { clearInterval(t); setPeek(false); };
  }, [news]);
  const pinned = useRef(false);
  useEffect(() => { if (pinned.current && !tasksOpen) setPeek(false); pinned.current = tasksOpen; }, [tasksOpen]);
  const fold = () => { hold.current = false; setPeek(false); if (tasksOpen) toggleTasks(); };
  if (!level?.tasks.length) return null;
  const now = here.find((l) => !l.done), done = here.filter((l) => l.done).length, all = done === here.length;
  const count = here.length ? `${done} of ${here.length}` : '';
  // A place nobody has seen yet keeps its name to itself.
  const elsewhere = next && (play.visited.includes(next) ? level.views.find((v) => v.id === next)?.name : 'somewhere you have not been yet');
  const page = (
    <SpiralSheet small rule={27} className={`overflow-y-auto py-[14px] pr-3 pl-11 font-hand text-[18px] text-[#2b2a33] ${phone ? 'max-h-[calc(100dvh-90px)] wide:max-h-[calc(100dvh-16px)]' : 'max-h-[calc(100dvh-230px)]'}`}>
      <h2 className="text-[21px] text-[#7c2320]">{here.length ? 'To do here' : 'Nothing to do here'}</h2>
      <ul>{here.map((l) => <Line key={l.task.id} line={l} />)}</ul>
      {(all || !here.length) && <p className="mt-[27px] text-[#34507e]" data-testid="tasks-next">{elsewhere ? `Next: ${elsewhere}` : 'That is everything.'}{elsewhere && nextTask && <span className="block text-[#2b2a33]">{nextTask.text}</span>}</p>}
    </SpiralSheet>
  );
  if (phone) return (
    <AnimatePresence>
      {tasksOpen && <>
        <div key="away" className="fixed inset-0 z-40" onClick={toggleTasks} />
        <motion.aside key="tasks" aria-label="Checklist" data-testid="tasks" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="absolute z-40 w-[min(330px,calc(100vw-70px))] tall:top-[66px] tall:left-2 wide:top-2 wide:left-[64px]">{page}
          <button className="absolute top-1 right-1 grid size-11 place-items-center text-[#7c2320]" onClick={toggleTasks} aria-label="Fold the checklist away"><X size={18} /></button></motion.aside>
      </>}
    </AnimatePresence>
  );
  return (
    <aside className={`absolute top-[70px] left-3 z-30 transition-opacity duration-500 ${dread ? 'pointer-events-none opacity-0' : ''}`} aria-label="Checklist" data-testid="tasks" onPointerEnter={() => { hold.current = true; }} onPointerLeave={() => { hold.current = false; }}>
      <AnimatePresence mode="wait" initial={false}>
        {tasksOpen || peek ? (
          <motion.div key="page" className="relative w-[258px]" style={{ transformOrigin: '0 0' }} initial={{ opacity: 0, rotateX: -70, rotate: -2 }} animate={{ opacity: 1, rotateX: 0, rotate: -0.7 }} exit={{ opacity: 0, rotateX: -70, transition: { duration: 0.18 } }} transition={{ type: 'spring', stiffness: 240, damping: 25 }}>
            {page}
            <button className="absolute top-2 right-2 grid size-7 place-items-center rounded-full text-[#7c2320]/70 hover:bg-[#7c2320]/10 hover:text-[#7c2320]" onClick={fold} aria-label="Fold the checklist away" title="Fold away"><ChevronUp size={17} /></button>
          </motion.div>
        ) : (
          <motion.button key="strip" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0, rotate: -0.7 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} onClick={toggleTasks} aria-label={`Checklist, ${count || 'nothing here'}`} title="Unfold the checklist (T)"
            className="block w-[292px] text-left opacity-90 transition-[filter] hover:brightness-110">
            <SpiralSheet small lines={false} className="flex items-start gap-2 py-2 pr-3 pl-9 font-hand text-[16px] leading-[1.15] text-[#2b2a33]">
              <span className="min-w-0 flex-1">{now ? now.task.text : elsewhere ? <><span className="text-[#34507e]">Next: {elsewhere}</span>{nextTask && <span className="block">{nextTask.text}</span>}</> : 'That is everything.'}</span>
              {here.length > 0 && <span className="shrink-0 text-[#7c2320]">{done}/{here.length}</span>}
            </SpiralSheet>
          </motion.button>
        )}
      </AnimatePresence>
    </aside>
  );
}

function Line({ line: { task, done } }: { line: TaskLine }) {
  const still = useReducedMotion(), first = useRef(done), [fresh, setFresh] = useState(false);
  // Only a line that was ticked while you watched is drawn by hand.
  useEffect(() => { if (done && !first.current) setFresh(true); }, [done]);
  const draw = { initial: fresh && !still ? { pathLength: 0 } : false, animate: { pathLength: 1 }, transition: { duration: 0.45, delay: 0.1 } } as const;
  return (
    <li className="relative" data-task={task.id} data-done={done}>
      <svg viewBox="0 0 20 20" aria-hidden className="absolute top-[4px] -left-[25px] size-[19px] overflow-visible" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3.2 3.6 16.6 2.8 17.2 16.4 2.7 17.1Z" stroke="#4a4a58" strokeWidth="1.3" />
        {done && <motion.path {...draw} d="M4.6 10.4 8.6 15.2 18.6 .8" stroke="#a8322c" strokeWidth="2.6" />}
      </svg>
      <span className={`block transition-colors duration-700 ${done ? 'truncate text-[#2b2a33]/45 line-through decoration-[#a8322c]/60 decoration-[1.5px]' : ''}`}>{task.text}</span>
      <span className="sr-only">{done ? ', done' : ', still to do'}</span>
    </li>
  );
}
