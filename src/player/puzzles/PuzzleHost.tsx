import { AnimatePresence } from 'framer-motion';
import { useGameStore } from '../../store/useGameStore';
import { Modal } from '../../ui/Modal';
import { Clutter } from './Clutter';
import { Dial } from './Dial';
import { Keypad } from './Keypad';
import { Mirrors } from './Mirrors';
import { Note } from './Note';
import { Place } from './Place';
import { Sluice } from './Sluice';
import { Rub } from './Rub';
import { Tell } from './Tell';
import { Tones } from './Tones';
import { Tune } from './Tune';
import { Turn } from './Turn';

export function PuzzleHost() {
  const { level, activePuzzle, assets, play, solvePuzzle, closePuzzle, markFound, readPage, place } = useGameStore();
  const p = level?.puzzles.find((x) => x.id === activePuzzle);
  const solve = () => p && solvePuzzle(p.id);
  return (
    <AnimatePresence>
      {p && (
        // Reading a note to the end is what "solves" it, so closing one counts.
        <Modal key={p.id} label={p.title} bare={p.type !== 'dial'} fit={p.type === 'dial' || p.type === 'keypad'} className={p.type === 'dial' ? 'px-8 py-7 phone:p-0' : ''} onClose={p.type === 'note' ? solve : closePuzzle}>
          {p.type === 'keypad' && <Keypad puzzle={p} onSolve={solve} />}
          {p.type === 'sluice' && <Sluice puzzle={p} onSolve={solve} />}
          {p.type === 'mirrors' && <Mirrors puzzle={p} onSolve={solve} />}
          {p.type === 'tones' && <Tones puzzle={p} onSolve={solve} />}
          {p.type === 'turn' && <Turn puzzle={p} assets={assets} onSolve={solve} />}
          {p.type === 'tune' && <Tune puzzle={p} assets={assets} onSolve={solve} />}
          {p.type === 'rub' && <Rub puzzle={p} assets={assets} found={play.found[p.id] ?? []} onFind={(t) => markFound(p.id, t)} onSolve={solve} />}
          {p.type === 'tell' && <Tell puzzle={p} assets={assets} found={play.found[p.id] ?? []} onFind={(t) => markFound(p.id, t)} onSolve={solve} />}
          {p.type === 'dial' && <Dial puzzle={p} onSolve={solve} />}
          {p.type === 'note' && <Note puzzle={p} assets={assets} onPage={(n) => readPage(p.id, n)} onDone={solve} />}
          {p.type === 'place' && <Place puzzle={p} assets={assets} placed={play.placed[p.id] ?? {}} onPlace={(piece, to) => place(p.id, piece, to)} onSolve={solve} />}
          {p.type === 'clutter' && <Clutter puzzle={p} assets={assets} found={play.found[p.id] ?? []} onFind={(t) => markFound(p.id, t)} onSolve={solve} />}
        </Modal>
      )}
    </AnimatePresence>
  );
}
