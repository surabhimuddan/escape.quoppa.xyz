import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { AssetStore } from '../engine/assets';
import { stretches, type Seen, type Stretch } from '../engine/log';
import { useGameStore } from '../store/useGameStore';
import type { LevelDefinition } from '../types/level.schema';
import { Glyph } from '../ui/Glyph';

/** Everything the player has been told or shown, by place, and which of those is being read. */
export function useLog() {
  const log = useGameStore((s) => s.log), level = useGameStore((s) => s.level)!;
  const parts = stretches(log, level), [picked, setAt] = useState<number | null>(null);
  return { parts, at: picked ?? parts.length - 1, picked: picked !== null, setAt };
}
type Log = ReturnType<typeof useLog>;

/** What the list of places shows under each name, so that two visits to one place can be told apart. */
function firstWords(part: Stretch, level: LevelDefinition): string {
  const s = part.seen[0];
  if (s.kind === 'said') return s.text;
  return s.kind === 'item' ? level.items.find((i) => i.id === s.of)?.name ?? '' : s.kind === 'clue' ? level.journal.clues.find((c) => c.id === s.of)?.title ?? '' : s.kind === 'door' ? level.map?.doors.find((d) => d.id === s.of)?.name ?? ''
    : s.kind === 'chapter' ? level.chapters.find((c) => c.id === s.of)?.title ?? '' : level.puzzles.find((p) => p.id === s.of)?.title ?? '';
}

/** Scrolls only the page that holds this. The browser's own way would also move the window around it. */
function scrollTo(el: HTMLElement | null, edge: 'start' | 'end') {
  let box = el?.parentElement;
  while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
  if (el && box) box.scrollTop = edge === 'end' ? box.scrollHeight : box.scrollTop + el.getBoundingClientRect().top - box.getBoundingClientRect().top - 16;
}

/** A place in the list. The one where the player is now comes into view when the log opens. */
export function LogLink({ log: { at, setAt, parts }, i, className, small }: { log: Log; i: number; className: string; /** How the first words look. */ small: string }) {
  const level = useGameStore((s) => s.level)!, me = useRef<HTMLButtonElement>(null), now = i === at;
  useEffect(() => { if (now) scrollTo(me.current, 'end'); /* Only on opening: after that the player picks from what is in view. */ }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <button ref={me} aria-current={now} data-stretch-link={i} className={className} onClick={() => setAt(i)}><span className="min-w-0 flex-1"><span className="block">{parts[i].place}</span><span className={`block truncate ${small}`}>{firstWords(parts[i], level)}</span></span></button>;
}

/** One long page, oldest first. It opens at the end, and goes to whichever place is picked from the list. */
export function LogSheet({ parts, at, picked, accent, onClue }: Log & { /** Colours for headings and names. */ accent: string; onClue: (id: string) => void }) {
  const level = useGameStore((s) => s.level)!, assets = useGameStore((s) => s.assets), here = useRef<HTMLElement>(null);
  useEffect(() => { scrollTo(here.current, picked ? 'start' : 'end'); }, [at, picked]);
  if (!parts.length) return <p>Nothing yet. What you hear, read and find will be kept here.</p>;
  return (
    <div data-testid="log">
      {parts.map((part, i) => (
        <section key={i} ref={i === at ? here : undefined} data-stretch={i} className="mb-[1.5em] last:mb-0">
          {part.place && <h3 className={`mb-[.3em] border-b border-current/25 text-[1.2em] ${accent}`}>{part.place}</h3>}
          <ul className="space-y-[.45em]">{part.seen.map((s, k) => <li key={k} data-seen={s.kind}><Entry s={s} before={part.seen[k - 1]} level={level} assets={assets} accent={accent} onClue={onClue} /></li>)}</ul>
        </section>
      ))}
    </div>
  );
}

function Entry({ s, before, level, assets, accent, onClue }: { s: Seen; before?: Seen; level: LevelDefinition; assets: AssetStore; accent: string; onClue: (id: string) => void }) {
  const aside = (children: ReactNode) => <p className="text-[.9em] opacity-80">{children}</p>;
  if (s.kind === 'said') return <p className="whitespace-pre-wrap">{s.speaker && <b className={`font-normal ${accent}`}>{s.speaker}: </b>}{s.text}</p>;
  if (s.kind === 'item') { const item = level.items.find((i) => i.id === s.of)!; return <p className="flex items-center gap-2 text-[.9em] opacity-80"><img src={assets.resolve(item.icon)} alt="" className="size-8 object-contain" />Picked up: {item.name}</p>; }
  if (s.kind === 'clue') return aside(<>Written in your journal: <button className="text-left underline decoration-current/40 underline-offset-4 hover:decoration-current" onClick={() => onClue(s.of)}>{level.journal.clues.find((c) => c.id === s.of)!.title}</button></>);
  if (s.kind === 'door') { const n = level.map!.doors.findIndex((d) => d.id === s.of); return aside(`Marked on the map: door ${n + 1}, ${level.map!.doors[n].name}`); }
  if (s.kind === 'chapter') { const c = level.chapters.find((x) => x.id === s.of)!; return <div><p className={`text-[1.1em] ${accent}`}>{c.above ? `${c.above}: ` : ''}{c.title}</p>{c.text && <p className="whitespace-pre-wrap">{c.text}</p>}</div>; }
  const p = level.puzzles.find((x) => x.id === s.of)!;
  if (p.type === 'tune') return <div className="border-l-2 border-current/30 pl-4"><p className={accent}>{p.title}</p>{p.lines.map((l, i) => <p key={i}>{l}</p>)}</div>;
  if (s.kind !== 'page') return null;
  if (p.type === 'tell') { const step = p.steps[s.page], rights = step.choices.filter((c) => c.right), right = rights.length === 1 ? rights[0] : undefined; return <div className="border-l-2 border-current/30 pl-4"><p className="whitespace-pre-wrap opacity-80">{step.text}</p><p>{right?.text}</p>{right?.reply && <p className={accent}>{right.reply}</p>}</div>; }
  if (p.type !== 'note') return null;
  const page = p.pages[s.page], more = before?.kind === 'page' && before.of === s.of;
  return (
    <div className="border-l-2 border-current/30 pl-4">
      {!more && <p className={accent}>{p.title}</p>}
      {page.heading && page.heading !== p.title && <p className="text-[1.1em]">{page.heading}</p>}
      {page.image && <img src={assets.resolve(page.image)} alt="" loading="lazy" className="my-2 max-h-44 rounded-sm sepia-[.3]" />}
      <p className="whitespace-pre-wrap">{page.body}</p>
      {page.glyph && <p className="mt-2 flex gap-5">{page.glyph.split(',').map((g) => <Glyph key={g} name={g.trim()} size={36} />)}</p>}
    </div>
  );
}
