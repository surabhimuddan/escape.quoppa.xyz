import { motion, useReducedMotion } from 'framer-motion';
import { Plus } from 'lucide-react';
import { useEffect, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent as PointerEventOf } from 'react';
import type { Cartridge } from '../store/useLibrary';
import { usePhone } from '../ui/phone';

const SHELLS = ['#5b3a22', '#2f5a50', '#6b2f2c', '#34435e', '#5a5233', '#4a3557'];
const shellOf = (c: Cartridge, i: number) => SHELLS[c.kind === 'built-in' ? i % SHELLS.length : [...c.key].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7) % SHELLS.length];

interface Props { rooms: Cartridge[]; selected: string; inserting: boolean; onSelect: (key: string) => void; onPlay: () => void; onCreate: () => void }

/** Cartridges standing in a console. The chosen one is pulled up; playing it pushes it home. */
export function Shelf({ rooms, selected, inserting, onSelect, onPlay, onCreate }: Props) {
  const still = useReducedMotion(), phone = usePhone(), list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const el = list.current, on = el?.querySelector<HTMLElement>('[aria-pressed="true"]'), behavior = still ? 'auto' : 'smooth';
    if (!el || !on) return;
    // On a phone the shelf can be below the fold, so move only the shelf and not the page.
    if (phone) { const a = el.getBoundingClientRect(), b = on.getBoundingClientRect(); el.scrollBy({ left: b.left + b.width / 2 - a.left - a.width / 2, behavior }); }
    else on.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior });
  }, [selected, rooms.length, still, phone]);
  const arrows = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const all = [...list.current!.querySelectorAll<HTMLButtonElement>('button')], next = all[all.indexOf(document.activeElement as HTMLButtonElement) + step];
    if (!next) return;
    e.preventDefault(); next.focus();
    if (next.dataset.cart) onSelect(next.dataset.cart);
  };
  // With a mouse the shelf can be grabbed and slid along. A drag that ends on a cartridge does not choose it.
  const drag = useRef<{ x: number; from: number; moved: boolean } | null>(null);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = drag.current, el = list.current;
      if (!d || !el) return;
      if (Math.abs(e.clientX - d.x) > 6) { d.moved = true; el.style.cursor = 'grabbing'; }
      if (d.moved) el.scrollLeft = d.from - (e.clientX - d.x);
    };
    const up = () => { if (list.current) list.current.style.cursor = ''; window.setTimeout(() => { drag.current = null; }, 0); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
  }, []);
  // Cartridges lean towards the pointer and catch the light.
  const lean = (e: PointerEventOf<HTMLButtonElement>) => {
    if (still || e.pointerType !== 'mouse') return;
    const el = e.currentTarget, r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    el.style.setProperty('--ry', `${(x - 0.5) * 22}deg`); el.style.setProperty('--rx', `${(0.5 - y) * 16}deg`); el.style.setProperty('--gx', `${x * 100}%`); el.style.setProperty('--gy', `${y * 100}%`);
  };
  const level = (e: PointerEventOf<HTMLButtonElement>) => ['--rx', '--ry'].forEach((p) => e.currentTarget.style.setProperty(p, '0deg'));
  return (
    <div className="deck">
      <ul ref={list} onPointerDown={(e) => { if (e.pointerType === 'mouse' && e.button === 0) drag.current = { x: e.clientX, from: e.currentTarget.scrollLeft, moved: false }; }} onClickCapture={(e) => { if (drag.current?.moved) { e.preventDefault(); e.stopPropagation(); } }} onDragStart={(e) => e.preventDefault()} onKeyDown={arrows} onWheel={(e) => { if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY; }} aria-label="Rooms" className="deck-row">
        {rooms.map((c, i) => {
          const on = c.key === selected;
          return (
            <motion.li key={c.key} className="shrink-0" initial={still ? false : { y: '-40%', opacity: 0 }} animate={{ y: on ? (inserting ? '92%' : '0%') : '13%', opacity: 1 }} whileHover={on || still ? undefined : { y: '7%' }}
              transition={inserting && on ? { duration: 0.42, ease: [0.5, 0, 0.8, 0.4] } : { type: 'spring', stiffness: 340, damping: 26 }}>
              <button data-cart={c.key} aria-pressed={on} aria-label={`${c.title}${c.kind === 'copy' ? ', your copy' : ''}`} className="cart" onPointerMove={lean} onPointerLeave={level} style={{ '--shell': shellOf(c, i) } as CSSProperties} onClick={() => onSelect(c.key)} onDoubleClick={onPlay}>
                <span className="cart-grip" />
                <span className="cart-label">
                  <img src={c.cover} alt="" draggable={false} />
                  <span className="cart-title"><b>{c.title}</b>{c.kind === 'copy' ? <small>Your copy</small> : c.author && <small>{c.author}</small>}</span>
                </span>
              </button>
            </motion.li>
          );
        })}
        <motion.li className="sticky -right-9 z-[1] shrink-0 phone:hidden" initial={false} animate={{ y: '13%' }} whileHover={still ? undefined : { y: '7%' }}>
          <button className="cart cart-blank" onClick={onCreate}><Plus size={26} /><span>Create New Room</span></button>
        </motion.li>
      </ul>
      <div className="deck-front" aria-hidden />
    </div>
  );
}
