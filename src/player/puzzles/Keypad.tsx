import { motion, useAnimationControls } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import type { KeypadPuzzle } from '../../types/level.schema';
import { audio } from '../../audio/AudioManager';

const NUM = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'enter'];
const ALNUM = [...'1234567890QWERTYUIOPASDFGHJKLZXCVBNM'];

export function Keypad({ puzzle, onSolve }: { puzzle: KeypadPuzzle; onSolve: () => void }) {
  const [code, setCode] = useState('');
  const [status, setStatus] = useState<'idle' | 'bad' | 'good'>('idle');
  const shake = useAnimationControls();
  const len = puzzle.solution.length, alpha = puzzle.mode === 'alphanumeric', voice = puzzle.finish === 'voice';
  const state = useRef({ code, status });
  state.current = { code, status };

  const press = (k: string) => {
    const { code, status } = state.current;
    if (status === 'good') return;
    if (k === 'clear') { audio.ui('click'); setCode(''); return setStatus('idle'); }
    if (k === 'back') { audio.ui('click'); return setCode(code.slice(0, -1)); }
    if (k === 'enter') {
      if (!code) return;
      if (code.toUpperCase() === puzzle.solution.toUpperCase()) { setStatus('good'); audio.ui('success'); window.setTimeout(onSolve, 850); }
      else { setStatus('bad'); audio.ui('error'); void shake.start({ x: [0, -10, 9, -6, 4, 0], transition: { duration: 0.4 } }); window.setTimeout(() => { setCode(''); setStatus('idle'); }, 700); }
      return;
    }
    if (status !== 'idle' || code.length >= len) return;
    audio.ui('key-press'); setCode(code + k);
  };
  const pressRef = useRef(press);
  pressRef.current = press;
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey) return;
      const k = e.key.toUpperCase();
      if (e.key === 'Backspace') pressRef.current('back');
      else if (e.key === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) pressRef.current('enter');
      else if (alpha ? /^[A-Z0-9]$/.test(k) : /^\d$/.test(k)) pressRef.current(k);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [alpha]);

  const color = { idle: '#ffab3d', bad: '#ff5b4a', good: '#7dffa0' }[status];
  return (
    <motion.div animate={shake} className={`plate plate-${puzzle.finish} rounded-2xl p-6 phone:p-4 ${alpha ? 'w-[620px]' : 'w-[340px]'} max-w-full`}>
      {!voice && ['top-2.5 left-2.5', 'top-2.5 right-2.5', 'bottom-2.5 left-2.5', 'bottom-2.5 right-2.5'].map((c) => <i key={c} className={`screw absolute ${c}`} />)}
      <h2 className={`mb-3 text-center font-display text-lg font-bold ${voice ? 'text-[#f3e8d2]' : 'text-[#2a1905]'}`}>{puzzle.title}</h2>
      <div className="flex items-center gap-3 rounded-lg border border-black/60 bg-[#140a03] px-4 py-3 shadow-[inset_0_3px_12px_#000]" aria-live="polite" aria-label={`Code entered: ${code || 'nothing'}`}>
        <i className="size-2.5 rounded-full" style={{ background: color, boxShadow: `0 0 12px 2px ${color}` }} />
        <div className={`flex flex-1 justify-center gap-3 text-3xl font-semibold ${voice ? 'font-display italic' : 'font-mono'}`} style={{ color, textShadow: `0 0 14px ${color}` }}>
          {Array.from({ length: len }, (_, i) => <span key={i}>{code[i] ?? '–'}</span>)}
        </div>
      </div>
      <div className={`mt-5 grid ${alpha ? 'grid-cols-10 gap-2 phone:gap-1' : 'grid-cols-3 gap-3'}`}>
        {(alpha ? ALNUM : NUM).map((k) => <Key key={k} k={k} small={alpha} onPress={press} />)}
        {alpha && <><Key k="clear" small wide onPress={press} /><Key k="enter" small wide onPress={press} /></>}
      </div>
      {puzzle.prompt && <p className={`mt-4 text-center text-[13px] font-medium ${voice ? 'text-[#e9dcc4]/80' : 'text-[#38230a]'}`}>{puzzle.prompt}</p>}
    </motion.div>
  );
}

function Key({ k, small, wide, onPress }: { k: string; small?: boolean; wide?: boolean; onPress: (k: string) => void }) {
  const word = k.length > 1;
  return (
    <motion.button whileTap={{ y: 3, scale: 0.96 }} transition={{ type: 'spring', stiffness: 900, damping: 25 }} onClick={() => onPress(k)} data-key={k}
      className={`keycap ${small ? 'h-11 text-base' : 'h-[62px] text-2xl'} ${wide ? 'col-span-2' : ''} ${word ? 'font-sans !text-sm' : 'font-display'}`}>
      {word ? k[0].toUpperCase() + k.slice(1) : k}
    </motion.button>
  );
}
