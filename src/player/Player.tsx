import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, DoorOpen, NotebookPen, Undo2 } from 'lucide-react';
import { forwardRef, useEffect, useRef, type ReactNode } from 'react';
import { audio } from '../audio/AudioManager';
import { doorTotal, hasPlan, resolveLayer, scareWord, speakerFace, taskList, wayTo } from '../engine/logic';
import { useGameStore } from '../store/useGameStore';
import { useSettings } from '../store/useSettings';
import { Modal } from '../ui/Modal';
import { usePhone, useTall } from '../ui/phone';
import { TopBar } from '../ui/TopBar';
import { Caption } from './Caption';
import { ChapterCard } from './ChapterCard';
import { HintPanel } from './HintPanel';
import { HouseMap } from './HouseMap';
import { InspectModal } from './InspectModal';
import { InventoryDock } from './InventoryDock';
import { Journal } from './Journal';
import { PuzzleHost } from './puzzles/PuzzleHost';
import { Dread, Scare } from './Scare';
import { Scorecard } from './Scorecard';
import { Stage } from './Stage';
import { Tasks } from './Tasks';

export function Player() {
  const g = useGameStore();
  const { level, assets, play } = g;
  const phone = usePhone(), tall = useTall();
  const dockHint = g.hintOpen && !phone;
  const view = level?.views.find((v) => v.id === play.viewId) ?? level?.views[0];

  // Decode every room image up front so turning around never flashes black.
  const kept = useRef<HTMLImageElement[]>([]);
  useEffect(() => {
    if (!level) return;
    const layers = level.views.flatMap((v) => v.layers.flatMap((l) => [l.src, ...l.states.map((s) => s.src ?? '')])).filter(Boolean), srcs = new Set<string>();
    level.puzzles.forEach((p) => { if ((p.type === 'clutter' || p.type === 'turn') && p.image) layers.push(p.image); if (p.type === 'rub') layers.push(p.image, p.under); if (p.type === 'tell') p.steps.forEach((s) => s.image && layers.push(s.image)); if (p.type === 'place') srcs.add(p.image ?? ''); });
    for (const [, src] of JSON.stringify(level.views).matchAll(/"type":"scare","image":"([^"]+)"/g)) srcs.add(src);
    level.items.forEach((i) => { srcs.add(i.icon); if (i.spin) srcs.add(i.spin.src); });
    level.journal.people.forEach((p) => srcs.add(p.portrait ?? ''));
    srcs.add(level.map?.image ?? '');
    srcs.delete('');
    kept.current = [...new Set([...layers.map(assets.picture), ...[...srcs].map(assets.resolve)])].map((url) => { const i = new Image(); i.src = url; return i; });
  }, [level, assets]);

  useEffect(() => {
    if (!level) return;
    const tracks = [...(level.audio.music ? [level.audio.music] : []), ...level.audio.ambience];
    void audio.startLoops(tracks.map((t) => ({ src: assets.resolve(t.src), volume: t.volume })));
    return () => audio.stopLoops();
  }, [level, assets]);

  const room = view?.id;
  useEffect(() => {
    if (!level || !room) return;
    audio.silence([level.audio.music, ...level.audio.ambience].flatMap((t) => (t?.notIn?.includes(room) ? [assets.resolve(t.src)] : [])));
  }, [level, assets, room]);

  useEffect(() => {
    let last = performance.now();
    const t = window.setInterval(() => { const now = performance.now(); if (!document.hidden) useGameStore.getState().tick(Math.min(1000, now - last)); last = now; }, 200);
    return () => clearInterval(t);
  }, []);

  const back = view?.nav.back ?? (view?.kind === 'closeup' ? view.parentId : undefined);
  // Nothing left to do here: point out the way to the place that has something.
  const tasks = level && taskList(level, g.play), way = tasks?.next && tasks.here.every((l) => l.done) ? wayTo(level!, g.play, tasks.next)?.arrow : undefined;
  const nameOf = (id?: string) => level?.views.find((v) => v.id === id)?.name;

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const s = useGameStore.getState();
      if (s.activePuzzle || s.inspecting || s.journalOpen || s.mapOpen || s.chapterOpen || s.won || s.introOpen || s.scare || useSettings.getState().open || (e.target as HTMLElement).closest?.('input,textarea,select')) return;
      if (e.key === 'ArrowLeft' && view?.nav.left) s.navigate(view.nav.left, 'pan-left');
      if (e.key === 'ArrowRight' && view?.nav.right) s.navigate(view.nav.right, 'pan-right');
      if (e.key === 'Escape') { if (s.hintOpen) s.toggleHint(); else if (s.dialogue.length) s.dismissDialogue(); else if (back) s.navigate(back, 'out'); }
      if (e.key.toLowerCase() === 'h') s.toggleHint();
      if (e.key.toLowerCase() === 'j') s.openJournal();
      if (e.key.toLowerCase() === 'm' && s.level && hasPlan(s.level, s.play)) s.openMap();
      if (e.key.toLowerCase() === 't' && s.level?.tasks.length) s.toggleTasks();
      const n = Number(e.key);
      if (n >= 1 && s.play.inventory[n - 1]) s.equip(s.play.inventory[n - 1]);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [view, back]);

  if (!level || !view) return null;
  const held = level.items.find((i) => i.id === play.equipped);
  const line = g.dialogue[0];
  const face = line?.speaker && speakerFace(level, play, line.speaker);
  const toasts = g.toasts.map((t) => {
    if (t.kind === 'item') return <ItemToast key={t.id} id={t.id} itemId={t.of} />;
    if (t.kind === 'clue') return <NoteToast key={t.id} id={t.id} icon={<NotebookPen size={22} />} title={level.journal.clues.find((c) => c.id === t.of)?.title ?? ''} text={level.journal.clues.find((c) => c.id === t.of)?.hand ? 'Somebody has written in your journal.' : 'Written in your journal. Open it to read.'} onClick={g.openJournal} />;
    const map = level.map!, n = map.doors.findIndex((d) => d.id === t.of);
    return <NoteToast key={t.id} id={t.id} icon={<DoorOpen size={22} />} title={`Door ${n + 1}: ${map.doors[n]?.name ?? ''}`} text={`Marked on the map, ${play.doors.length} of ${doorTotal(map)} found.`} onClick={g.openMap} />;
  });
  return (
    <div className="relative h-full overflow-hidden">
      <img src={assets.picture(resolveLayer(view.layers.find((l) => l.depth === 'background') ?? view.layers[0], play).src)} alt="" aria-hidden className={`absolute inset-0 size-full object-cover ${phone ? 'scale-110 opacity-30 blur-3xl' : 'scale-105 opacity-75 blur-2xl'}`} />
      {/* On a computer the scene is as large as the window allows and its sides melt into the dark. On a phone it sits between the controls. */}
      <div className={`absolute wide:inset-y-0 wide:right-[66px] wide:left-[58px] tall:inset-x-0 tall:top-[60px] tall:bottom-[82px] ${phone ? '' : 'inset-0'} ${dockHint ? 'right-[min(352px,35vw)]' : ''}`}>
      <Stage framed={phone && !tall} soft={!phone} hushed={!!g.dread} pan={tall} view={view} play={play} assets={assets} zoom={g.zoom} lantern={g.lantern} equippedIcon={held && assets.resolve(held.icon)} onHotspot={g.clickHotspot} />
        <div className={`pointer-events-none absolute inset-x-0 z-20 flex justify-center px-6 phone:px-2 ${g.captionHigh ? `top-[76px] phone:top-2 ${back ? 'tall:top-14' : ''}` : 'bottom-6 phone:bottom-2'}`} aria-live="polite">
          <AnimatePresence mode="popLayout">{line && <Caption key={line.text} text={line.text} speaker={line.speaker} face={face ? assets.resolve(face) : undefined} more={g.dialogue.length > 1} high={g.captionHigh} />}</AnimatePresence>
        </div>
      </div>
      <Dread />
      <Tasks />
      <TopBar />
      {view.nav.left && <Arrow side="left" next={way === 'left'} label={nameOf(view.nav.left)!} onClick={() => g.navigate(view.nav.left!, 'pan-left')} />}
      {view.nav.right && <Arrow side="right" inset={dockHint} next={way === 'right'} label={nameOf(view.nav.right)!} onClick={() => g.navigate(view.nav.right!, 'pan-right')} />}
      <AnimatePresence>
        {back && (
          <motion.button key={back} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} onClick={() => g.navigate(back, 'out')} data-testid="step-back"
            className={`group glass btn absolute bottom-4 left-3 z-30 h-11 hover:text-brass-lit w-11 px-0 phone:w-auto phone:px-4 wide:bottom-2 wide:left-[7px] wide:w-11 wide:px-0 tall:top-[66px] tall:bottom-auto tall:left-2 ${way === 'back' ? 'signpost !text-brass-lit' : ''}`}><Undo2 size={18} className="shrink-0" />{phone ? <><span className="wide:sr-only">Step back</span><span className={`truncate text-mist wide:sr-only ${g.play.equipped ? 'tall:sr-only' : 'tall:max-w-[52vw]'}`}>to {nameOf(back)}</span></>
            : <span className={`glass pointer-events-none absolute left-full ml-2 rounded-md whitespace-nowrap px-2.5 py-1 text-[13px] ${way === 'back' ? '' : 'opacity-0'} transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100`}>Step back to {nameOf(back)}</span>}</motion.button>
        )}
      </AnimatePresence>
      {/* On a phone news arrives at the top, clear of the floor and of what people say. */}
      {phone && <div className="pointer-events-none absolute inset-x-0 z-30 flex flex-col items-center gap-2 px-2 wide:top-2 wide:right-[66px] wide:left-[58px] tall:top-[118px]" aria-live="polite"><AnimatePresence mode="popLayout">{toasts}</AnimatePresence></div>}
      {!phone && <div className={`pointer-events-none absolute top-[72px] z-30 flex flex-col items-end gap-2 ${dockHint ? 'right-[calc(min(352px,35vw)+12px)]' : 'right-3'}`} aria-live="polite"><AnimatePresence mode="popLayout">{toasts}</AnimatePresence></div>}
      <InventoryDock />
      <HintPanel />
      <PuzzleHost />
      <InspectModal />
      <Journal />
      <HouseMap />
      <ChapterCard />
      <Scorecard />
      <Scare />
      <AnimatePresence>
        {g.introOpen && (
          <Modal label={level.title} closeOnBackdrop={false} className="!max-h-[calc(100dvh-3rem)] w-[min(660px,calc(100vw-3rem))] overflow-y-auto px-10 py-7 text-center max-md:px-6">
            <h1 className="font-display text-3xl font-bold text-ivory">{level.title}</h1>
            <div className="mt-4 space-y-3 font-note text-xl leading-snug whitespace-pre-line text-ivory/85">{level.intro.split(/\n\s*\n/).map((t, i) => <p key={i}>{t}</p>)}</div>
            {level.contentNote && <div className="mt-5 rounded-lg border border-line bg-obsidian/60 px-5 py-3 text-left text-[14px] text-ivory/85"><p>{level.contentNote}</p>{scareWord(level) && <label className="mt-1.5 flex min-h-8 cursor-pointer items-center gap-3"><input type="checkbox" className="size-5 accent-brass" checked={g.calm} onChange={g.toggleCalm} />Turn off {scareWord(level)}</label>}</div>}
            {/* Always in sight, however long the story above it is. */}
            <div className="pointer-events-none sticky -bottom-7 -mx-10 -mb-7 bg-gradient-to-t from-obsidian from-65% to-transparent pt-7 pb-5 max-md:-mx-6"><button className="btn-brass pointer-events-auto h-11 px-7 text-[15px]" onClick={() => { audio.unlock(); g.beginPlay(); }}>Look around</button></div>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}

function Arrow({ side, label, next, onClick, inset }: { side: 'left' | 'right'; label: string; next?: boolean; onClick: () => void; inset?: boolean }) {
  const Icon = side === 'left' ? ChevronLeft : ChevronRight;
  const position = side === 'left' ? 'left-3 tall:left-1 wide:left-[62px]' : inset ? 'right-[calc(min(352px,35vw)+12px)]' : 'right-3 tall:right-1 wide:right-[70px]';
  return (
    <button onClick={onClick} aria-label={`Go to ${label}`} data-testid={`nav-${side}`}
      className={`group absolute top-1/2 z-30 -translate-y-1/2 ${position}`}>
      <span className={`glass grid h-16 w-11 place-items-center rounded-lg wide:h-14 wide:w-9 transition-colors group-hover:text-brass-lit ${next ? 'signpost text-brass-lit' : 'text-ivory'}`}><Icon size={24} /></span>
      {/* Out of the layout, so the hidden label never blocks hotspots beside the arrow. */}
      <span className={`glass pointer-events-none absolute top-1/2 -translate-y-1/2 rounded-md px-2.5 py-1 text-[13px] whitespace-nowrap ${next ? '' : 'opacity-0'} transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 ${side === 'left' ? 'left-full ml-2' : 'right-full mr-2'}`}>{label}</span>
    </button>
  );
}

// popLayout measures its children, so the toast has to forward its ref.
const ItemToast = forwardRef<HTMLButtonElement, { id: number; itemId: string }>(function ItemToast({ id, itemId }, ref) {
  const phone = usePhone();
  const { level, assets, dismissToast, inspect } = useGameStore();
  const item = level?.items.find((i) => i.id === itemId);
  useEffect(() => { const t = window.setTimeout(() => dismissToast(id), 3200); return () => clearTimeout(t); }, [id, dismissToast]);
  if (!item) return null;
  return (
    <motion.button ref={ref} layout initial={{ opacity: 0, scale: 0.7, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.5, y: 80 }} transition={{ type: 'spring', stiffness: 300, damping: 24 }}
      onClick={() => { dismissToast(id); inspect(itemId); }} className="glass pointer-events-auto flex items-center gap-3 rounded-xl py-2 pr-5 pl-2 text-left">
      <img src={assets.resolve(item.icon)} alt="" className="size-12" />
      <span><b className="block font-display text-[15px] text-brass-lit">{item.name}</b><span className="text-[13px] text-mist">Added to your things. {phone ? 'Tap' : 'Click'} to inspect.</span></span>
    </motion.button>
  );
});
const NoteToast = forwardRef<HTMLButtonElement, { id: number; icon: ReactNode; title: string; text: string; onClick: () => void }>(function NoteToast({ id, icon, title, text, onClick }, ref) {
  const { dismissToast } = useGameStore();
  useEffect(() => { const t = window.setTimeout(() => dismissToast(id), 3200); return () => clearTimeout(t); }, [id, dismissToast]);
  return (
    <motion.button ref={ref} layout initial={{ opacity: 0, scale: 0.7, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.5, y: -80 }} transition={{ type: 'spring', stiffness: 300, damping: 24 }}
      onClick={onClick} className="glass pointer-events-auto flex items-center gap-3 rounded-xl py-2.5 pr-5 pl-4 text-left">
      <span className="text-brass">{icon}</span>
      <span><b className="block font-display text-[15px] text-brass-lit">{title}</b><span className="text-[13px] text-mist">{text}</span></span>
    </motion.button>
  );
});
