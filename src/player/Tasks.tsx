import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ListChecks, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { taskList, type TaskLine } from '../engine/logic';
import { useGameStore } from '../store/useGameStore';
import { usePhone } from '../ui/phone';
import { SpiralSheet } from '../ui/Spiral';

/** What there is to do here, on a page torn out of a notebook. It ticks itself off. */
export function Tasks() {
  const { level, play, tasksOpen, toggleTasks } = useGameStore();
  const phone = usePhone();
  if (!level?.tasks.length) return null;
  const { here, next } = taskList(level, play), done = here.filter((l) => l.done).length, all = done === here.length;
  const count = here.length ? `${done} of ${here.length}` : '';
  // A place nobody has seen yet keeps its name to itself.
  const elsewhere = next && (play.visited.includes(next) ? level.views.find((v) => v.id === next)?.name : 'somewhere you have not been yet');
  const page = (
    <SpiralSheet small rule={27} className={`overflow-y-auto py-[14px] pr-3 pl-11 font-hand text-[18px] text-[#2b2a33] ${phone ? 'max-h-[calc(100dvh-90px)] wide:max-h-[calc(100dvh-16px)]' : 'max-h-[calc(100dvh-230px)]'}`}>
      <h2 className="text-[21px] text-[#7c2320]">{here.length ? 'To do here' : 'Nothing to do here'}</h2>
      <ul>{here.map((l) => <Line key={l.task.id} line={l} />)}</ul>
      {(all || !here.length) && <p className="mt-[27px] text-[#34507e]" data-testid="tasks-next">{elsewhere ? `Next: ${elsewhere}` : 'That is everything.'}</p>}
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
    <aside className="absolute top-[72px] left-3 z-30" aria-label="Checklist" data-testid="tasks">
      <AnimatePresence mode="wait" initial={false}>
        {tasksOpen ? (
          <motion.div key="page" className="relative w-[258px]" initial={{ opacity: 0, x: -30, rotate: -5 }} animate={{ opacity: 1, x: 0, rotate: -0.7 }} exit={{ opacity: 0, x: -30, rotate: -5 }} transition={{ type: 'spring', stiffness: 260, damping: 26 }}>
            {page}
            <button className="absolute top-2 right-2 grid size-7 place-items-center rounded-full text-[#7c2320]/70 hover:bg-[#7c2320]/10 hover:text-[#7c2320]" onClick={toggleTasks} aria-label="Fold the checklist away" title="Fold away"><ChevronLeft size={17} /></button>
          </motion.div>
        ) : (
          <motion.button key="tab" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={toggleTasks} aria-label={`Checklist, ${count || 'nothing here'}`} title="What is there to do here?"
            className="glass grid w-[62px] justify-items-center gap-1 rounded-lg py-2.5 text-ivory transition-colors hover:text-brass-lit"><ListChecks size={21} className={all ? 'text-verdigris' : 'text-brass'} /><span className="font-mono text-[11px] tabular-nums">{here.length ? `${done}/${here.length}` : '–'}</span></motion.button>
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
      <span className={`transition-colors duration-700 ${done ? 'text-[#2b2a33]/45 line-through decoration-[#a8322c]/60 decoration-[1.5px]' : ''}`}>{task.text}</span>
      <span className="sr-only">{done ? ', done' : ', still to do'}</span>
    </li>
  );
}
