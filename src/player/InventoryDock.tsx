import { AnimatePresence, motion } from 'framer-motion';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { findCombination } from '../engine/logic';
import { useGameStore } from '../store/useGameStore';
import { usePhone } from '../ui/phone';

export function InventoryDock() {
  const { level, assets, play, equip, inspect, combine, clickHotspot } = useGameStore();
  const [dragging, setDragging] = useState<string | null>(null), phone = usePhone();
  if (!level) return null;
  const items = play.inventory.map((i) => level.items.find((x) => x.id === i)!).filter(Boolean);
  const held = level.items.find((i) => i.id === play.equipped);

  const click = (id: string) => {
    // Holding one half of a recipe and clicking the other half joins them.
    if (play.equipped && play.equipped !== id && findCombination(level, play.equipped, id)) combine(play.equipped, id);
    else equip(id);
  };
  const drop = (id: string, x: number, y: number) => {
    setDragging(null);
    const under = document.elementsFromPoint(x, y);
    const other = under.map((e) => e.closest<HTMLElement>('[data-item]')?.dataset.item).find((o) => o && o !== id);
    if (other) return void combine(id, other);
    const hot = under.find((e) => e.hasAttribute('data-hotspot'));
    if (hot) {
      if (play.equipped !== id) equip(id);
      clickHotspot(hot.getAttribute('data-hotspot')!, { x: 50, y: 50 });
    }
  };
  return (
    <div className={`pointer-events-none absolute z-30 flex flex-col items-center gap-2 tall:inset-x-0 tall:bottom-2 wide:inset-y-2 wide:right-1 wide:left-auto wide:w-[60px] wide:justify-center ${phone ? '' : 'right-2 bottom-3'}`}>
      {/* No hover on a phone, so what you hold is named here, and a tap looks at it closely. */}
      {held && phone && <button onClick={() => inspect(held.id)} aria-label={`Inspect ${held.name}`} className="glass pointer-events-auto fixed top-[66px] right-2 flex h-11 max-w-[60vw] items-center gap-2 rounded-lg px-3 text-[13px] text-ivory wide:top-2 wide:right-[72px]"><Search size={16} className="shrink-0 text-brass" /><span className="truncate">Holding <b className="font-medium text-brass-lit">{held.name}</b></span></button>}
      <div className={`pointer-events-auto flex items-center gap-2 rounded-xl p-2 ${phone ? 'glass' : items.length ? 'hud' : 'sr-only'} ${phone ? '' : 'max-h-[calc(50dvh-70px)] flex-col-reverse flex-wrap-reverse !p-[5px]'} tall:min-h-[66px] tall:max-w-[calc(100vw-16px)] tall:overflow-x-auto wide:max-h-full wide:min-h-0 wide:w-full wide:flex-col wide:overflow-y-auto wide:p-1.5`} data-testid="dock" role="toolbar" aria-label="Inventory">
        <AnimatePresence mode="popLayout" initial={false}>
          {items.map((it) => {
            const on = play.equipped === it.id;
            return (
              <motion.div key={it.id} layout initial={{ scale: 0, y: -40, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }} exit={{ scale: 0, opacity: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 24 }}
                className="group relative shrink-0" data-item={it.id} style={{ zIndex: dragging === it.id ? 20 : 1 }}>
                <div className={`absolute inset-0 rounded-lg border transition-colors ${on ? 'border-brass bg-brass/18 shadow-[0_0_22px_-4px_#d99b26]' : 'border-line bg-raised/70 group-hover:border-brass/50'}`} />
                <motion.button drag={!phone} dragSnapToOrigin dragElastic={1} dragMomentum={false} whileDrag={{ scale: 1.18, pointerEvents: 'none' }} whileHover={{ y: -2 }}
                  onDragStart={() => setDragging(it.id)}
                  onDragEnd={(e) => { const p = e as PointerEvent; drop(it.id, p.clientX, p.clientY); }}
                  onTap={() => dragging === null && click(it.id)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); click(it.id); } }}
                  aria-pressed={on} aria-label={on ? `Put away ${it.name}` : `Hold ${it.name}`} className="relative block size-[58px] cursor-grab touch-none phone:size-[46px] phone:!touch-auto rounded-lg p-1 active:cursor-grabbing">
                  <img src={assets.resolve(it.icon)} alt="" draggable={false} className="size-full object-contain drop-shadow-[0_3px_5px_rgba(0,0,0,.7)]" />
                </motion.button>
                <button onClick={() => inspect(it.id)} aria-label={`Inspect ${it.name}`}
                  className={`absolute -top-1.5 -right-1.5 grid size-6 place-items-center rounded-full border border-line bg-panel text-mist opacity-0 transition-opacity group-hover:opacity-100 hover:text-brass-lit focus-visible:opacity-100 phone:hidden ${on ? 'pointer-coarse:size-8 pointer-coarse:opacity-100' : ''}`}><Search size={12} /></button>
                <span className={`glass pointer-events-none absolute top-1/2 right-full mr-3 -translate-y-1/2 rounded-md px-2.5 py-1 text-[13px] whitespace-nowrap transition-opacity group-hover:opacity-100 phone:hidden ${on ? 'text-brass-lit' : 'opacity-0'}`}>{on ? `Holding ${it.name}` : it.name}</span>
              </motion.div>
            );
          })}
        </AnimatePresence>
        {items.length === 0 && <span className="px-5 text-[13px] text-mist wide:px-0 wide:py-1 wide:text-center wide:text-[11px] wide:leading-tight">Things you pick up are kept here</span>}
      </div>
    </div>
  );
}
