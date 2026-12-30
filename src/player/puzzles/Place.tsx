import { motion, useAnimationControls } from 'framer-motion';
import { useRef, useState } from 'react';
import { audio } from '../../audio/AudioManager';
import type { AssetStore } from '../../engine/assets';
import { rightlyPlaced } from '../../engine/logic';
import type { PlacePuzzle } from '../../types/level.schema';
import { usePhone } from '../../ui/phone';
import { SpiralSheet } from '../../ui/Spiral';
import { stains } from '../../ui/stains';

type Piece = PlacePuzzle['pieces'][number];
interface Props { puzzle: PlacePuzzle; assets: AssetStore; placed: Record<string, string>; onPlace: (pieceId: string, placeId: string | null) => void; onSolve: () => void }

/** Put every piece where it belongs: people in seats, letters in order, names against dates. */
export function Place({ puzzle, assets, placed, onPlace, onSolve }: Props) {
  const [held, setHeld] = useState<string | null>(null), [verdict, setVerdict] = useState(''), [done, setDone] = useState(false);
  const shake = useAnimationControls(), dragged = useRef(false), phone = usePhone();
  const waiting = puzzle.pieces.filter((p) => !Object.values(placed).includes(p.id)), full = puzzle.places.every((s) => placed[s.id]);
  const move = (piece: string, place: string | null) => { audio.ui(place ? 'detent' : 'click'); setVerdict(''); setHeld(null); onPlace(piece, place); };
  const drop = (piece: string, x: number, y: number) => {
    const at = document.elementsFromPoint(x, y), slot = at.find((e) => e instanceof HTMLElement && e.dataset.place) as HTMLElement | undefined;
    if (slot) move(piece, slot.dataset.place!); else if (at.some((e) => e instanceof HTMLElement && e.dataset.tray)) move(piece, null);
  };
  const check = () => {
    const right = rightlyPlaced(puzzle, placed);
    if (right === puzzle.places.length) { setDone(true); setVerdict('Everything fits.'); audio.ui('success'); window.setTimeout(onSolve, 1300); return; }
    if (puzzle.wrongSound) audio.play(assets.resolve(puzzle.wrongSound)); else audio.ui('error');
    void shake.start({ x: [0, 10, -8, 5, 0], transition: { duration: 0.4 } });
    const score = puzzle.showScore ? `${right} of ${puzzle.places.length} ${right === 1 ? 'is' : 'are'} right.` : '';
    setVerdict([puzzle.wrongText, score].filter(Boolean).join(' ') || 'Something is not right yet.');
  };
  const chip = (p: Piece) => (
    <motion.button key={p.id} layout={!done} drag={!done && !phone} dragSnapToOrigin dragMomentum={false} whileDrag={{ scale: 1.08, zIndex: 50, pointerEvents: 'none' }} data-piece={p.id} aria-pressed={held === p.id} disabled={done}
      onDragStart={() => { dragged.current = true; setHeld(null); }}
      onDragEnd={(e) => { const t = e as PointerEvent; drop(p.id, t.clientX, t.clientY); window.setTimeout(() => (dragged.current = false)); }}
      onClick={(e) => { e.stopPropagation(); if (dragged.current) return; const there = Object.keys(placed).find((k) => placed[k] === p.id); if (held && held !== p.id && there) return move(held, there); audio.ui('click'); setHeld(held === p.id ? null : p.id); }}
      className={`relative flex min-h-10 max-w-36 touch-none items-center phone:!touch-manipulation gap-2 rounded-md border px-2.5 py-1 text-left text-[13px] leading-tight font-medium shadow-[0_4px_10px_-4px_#000a] !cursor-grab !opacity-100 ${held === p.id ? 'border-[#fff0c4] bg-brass text-[#1d1204]' : done ? 'border-verdigris bg-[#24463c] text-ivory' : 'border-[#c79a4b] bg-[#3b2413] text-[#fbeccb]'}`}>
      {p.image && <img src={assets.resolve(p.image)} alt="" draggable={false} className={`-ml-1 shrink-0 object-cover ${puzzle.bigPictures ? 'size-14 rounded-md phone:size-10' : 'size-8 rounded-full'}`} />}{p.label}
    </motion.button>
  );
  return (
    <div className="glass w-[min(1180px,calc(100vw-130px))] rounded-xl p-5 phone:max-h-[calc(100dvh-16px)] phone:w-[calc(100vw-16px)] phone:p-3 tall:flex tall:flex-col wide:grid wide:h-[calc(100dvh-16px)] wide:grid-cols-[1fr_200px] wide:grid-rows-[auto_1fr] wide:gap-x-3" data-testid="place-puzzle">
      <header className="mb-3 flex items-baseline justify-between gap-6 wide:mb-2 tall:flex-col tall:gap-1 tall:pr-12"><h2 className="font-display text-xl font-bold whitespace-nowrap text-ivory phone:text-base">{puzzle.title}</h2>{puzzle.prompt && <p className="text-[13px] text-mist">{puzzle.prompt}</p>}</header>
      <div className={`grid gap-4 phone:min-h-0 phone:grid-cols-1 phone:content-start phone:overflow-auto ${puzzle.notes.length ? 'grid-cols-[1fr_270px]' : ''}`}>
        <motion.div animate={shake} className={`mx-auto w-full phone:!max-w-none tall:w-[680px] wide:min-w-[600px] ${puzzle.pieces.length > 10 ? 'max-w-[calc((100vh-400px)*16/9)]' : 'max-w-[calc((100vh-250px)*16/9)]'}`}><Board puzzle={puzzle} assets={assets} render={(s) => {
          const p = puzzle.pieces.find((x) => x.id === placed[s.id]);
          return (
            <div data-place={s.id} data-holds={p?.id} onClick={() => held && move(held, s.id)} className={`grid min-h-11 min-w-28 place-items-center rounded-lg border-2 border-dashed p-0.5 transition-colors ${p ? 'border-transparent' : held ? 'cursor-pointer border-[#8a4f1c] bg-[#fff0c480]' : 'border-[#8a4f1c99] bg-[#fff0c433]'}`}>
              {p ? chip(p) : <button className="h-9 w-full cursor-inherit" aria-label={`Put it at ${s.label || `place ${puzzle.places.indexOf(s) + 1}`}`} tabIndex={held ? 0 : -1} />}
            </div>
          );
        }} /></motion.div>
        {puzzle.notes.length > 0 && (puzzle.paper === 'spiral' ? (
          <aside className={`tall:sticky tall:left-0 tall:w-[calc(100vw-40px)] phone:!max-h-none ${puzzle.pieces.length > 10 ? 'max-h-[calc(100vh-400px)]' : 'max-h-[calc(100vh-250px)]'} overflow-y-auto`}>
            <SpiralSheet small rule={26} className="py-[14px] pr-4 pl-11 font-hand text-[18px] text-[#2b2a33]"><ul className="space-y-[26px] phone:space-y-0">{puzzle.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></SpiralSheet>
          </aside>
        ) : <aside style={stains(`${puzzle.id}-notes`, false)} className={`paper tall:sticky tall:left-0 tall:w-[calc(100vw-40px)] phone:!max-h-none ${puzzle.pieces.length > 10 ? 'max-h-[calc(100vh-400px)]' : 'max-h-[calc(100vh-250px)]'} overflow-y-auto rounded-md px-5 py-4 font-hand text-[18px] leading-[1.25] text-[#40281a]`}><ul className="space-y-2.5">{puzzle.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></aside>)}
      </div>
      <footer className="mt-3 wide:col-start-2 wide:row-span-2 wide:row-start-1 wide:mt-11 wide:flex wide:min-h-0 wide:flex-col">
        <p role="status" className={`min-h-6 text-center text-[15px] ${done ? 'text-verdigris' : 'text-brass-lit'}`} data-testid="verdict">{verdict}</p>
        <div className="mt-1 flex min-h-12 items-center gap-4 wide:min-h-0 wide:flex-1 wide:flex-col wide:items-stretch wide:gap-2">
        <div data-tray="yes" onClick={() => phone && held && move(held, null)} className="flex min-h-12 flex-1 flex-wrap items-center gap-2 wide:content-start wide:overflow-y-auto tall:max-h-36 tall:overflow-y-auto">{waiting.map(chip)}{!waiting.length && !done && <p className="text-[13px] text-mist">{phone ? 'Tap one, then tap where it should go.' : 'Drag a name to move it, or swap two.'}</p>}</div>
        <button className="btn-brass h-11 px-6" disabled={!full || done} onClick={check}>Check</button>
        </div>
      </footer>
    </div>
  );
}

/** The table, timeline or shelf the pieces go on. The editor uses it too. */
export function Board({ puzzle, assets, render }: { puzzle: PlacePuzzle; assets: AssetStore; render: (s: PlacePuzzle['places'][number]) => React.ReactNode }) {
  const spiral = puzzle.paper === 'spiral' && !puzzle.image;
  return (
    <div style={spiral ? undefined : stains(puzzle.id)} className={`relative aspect-video rounded-md ${spiral ? '' : 'paper'}`} data-testid="board">
      {spiral && <SpiralSheet>{null}</SpiralSheet>}
      {puzzle.image && <img src={assets.resolve(puzzle.image)} alt="" draggable={false} className="absolute inset-0 size-full rounded-md object-cover" />}
      {puzzle.places.map((s) => (
        <div key={s.id} className="absolute flex -translate-1/2 flex-col items-center" style={{ left: `${s.x}%`, top: `${s.y}%` }}>
          {s.label && <span className={`mb-0.5 rounded px-1.5 font-hand text-[17px] leading-tight whitespace-nowrap phone:text-[14px] text-[#40281a] ${puzzle.image ? 'bg-[#f0dfb8e6]' : ''}`}>{s.label}</span>}
          {render(s)}
        </div>
      ))}
    </div>
  );
}
