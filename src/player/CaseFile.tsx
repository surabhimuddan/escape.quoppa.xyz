import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { audio } from '../audio/AudioManager';
import { hasJournal, knownPeople, storySoFar, taskList } from '../engine/logic';
import { useGameStore } from '../store/useGameStore';
import type { Clue, Person } from '../types/level.schema';
import { SpiralPad, SpiralSheet, Taped } from '../ui/Spiral';
import { Scrawl } from './journalParts';
import { LogLink, LogSheet, useLog } from './LogPages';

type Tab = 'story' | 'clues' | 'people' | 'log';
const no = (n: number) => String(n).padStart(2, '0');

/** The journal as a case file under a lamp: an index in the dark, and one torn page in the light. What is still missing is blacked out. */
export function CaseFile() {
  const { level, play, assets, unread, readClue } = useGameStore();
  const every = level!.journal.clues, clues = play.journal.flatMap((id) => every.find((c) => c.id === id) ?? []), people = knownPeople(level!, play);
  const story = storySoFar(level!, play), { here, nextTask } = taskList(level!, play), todo = here.filter((t) => !t.done).map((t) => t.task);
  // Whoever has just found something wants to read it. Anybody else has come to look up where they are.
  const log = useLog(), pages = hasJournal(level!);
  const [tab, setTab] = useState<Tab>(!pages && !level!.journal.story.length ? 'log' : story.length && !unread.length ? 'story' : clues.length || !people.length ? 'clues' : 'people');
  const [clueId, setClue] = useState(clues.at(-1)?.id), [personId, setPerson] = useState(people[0]?.id);
  const clue = clues.find((c) => c.id === clueId), person = people.find((p) => p.id === personId);
  const list = useRef<HTMLUListElement>(null), box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (tab === 'clues' && clueId) readClue(clueId); }, [tab, clueId, readClue]);
  useEffect(() => { list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' }); }, [tab]);
  const turn = (fn: () => void) => { audio.ui('page', 0.3); fn(); };
  const openClue = (id: string) => turn(() => { setClue(id); setTab('clues'); });
  const openPerson = (id: string) => turn(() => { setPerson(id); setTab('people'); });
  // The lamp follows the pointer.
  const lamp = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); box.current!.style.setProperty('--lx', `${e.clientX - r.left}px`); box.current!.style.setProperty('--ly', `${e.clientY - r.top}px`); };

  return (
    <div ref={box} onPointerMove={lamp} data-testid="journal" className="casefile grid h-[min(720px,calc(100vh-72px))] w-[min(1120px,calc(100vw-130px))] grid-cols-[minmax(0,5fr)_minmax(0,7fr)] rounded-xl wide:h-[calc(100dvh-16px)] wide:w-[calc(100vw-76px)] tall:h-[calc(100dvh-80px)] tall:w-[calc(100vw-16px)] tall:grid-cols-1 tall:grid-rows-[minmax(0,5fr)_minmax(0,7fr)]">
      <section className="relative z-10 flex min-h-0 flex-col py-8 pr-3 pl-9 phone:py-5 phone:pl-6" aria-label={tab === 'log' ? 'Where you have been' : tab === 'story' ? 'What to do now' : tab === 'clues' ? 'Clues found' : 'People you know about'}>
        <p className="font-display text-[11px] tracking-[.42em] text-brass/80 uppercase phone:hidden">Case file</p>
        <h2 className="mt-1 font-display text-[26px] leading-tight font-medium text-ivory phone:hidden">{level!.title}</h2>
        <div className="mt-4 mb-3 flex items-end gap-6 border-b border-ivory/12 phone:mt-0 phone:gap-4 phone:pr-10" role="tablist" aria-label="Journal pages">
          {([...(level!.journal.story.length ? [['story', 'So far'] as const] : []), ...(pages ? [['clues', 'Clues'], ['people', 'People']] as const : []), ['log', 'Log']] as const).map(([t, label]) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => tab !== t && turn(() => setTab(t))}
              className={`-mb-px border-b-2 pb-2 font-display text-[13px] tracking-[.18em] uppercase transition-colors phone:min-h-10 ${tab === t ? 'border-brass text-ivory' : 'border-transparent text-ivory/45 hover:text-ivory/80'}`}>{label}</button>
          ))}
          {every.length > 0 && <span className="ml-auto pb-2 font-mono text-[12px] text-ivory/55 tabular-nums">{clues.length} of {every.length}</span>}
        </div>
        <ul ref={list} className={`min-h-0 flex-1 overflow-y-auto pr-3 pb-6 ${tab === 'people' ? '-ml-2 grid grid-cols-2 content-start gap-x-5 gap-y-6 pt-3 pl-2 wide:grid-cols-3' : ''}`}>
          {tab === 'log' ? log.parts.map((_, i) => (
            <li key={i}><LogLink log={log} i={i} className={`block w-full border-b border-ivory/7 py-2 text-left font-note text-[18.5px] leading-tight transition-colors ${i === log.at ? 'text-brass-lit' : 'text-ivory/80 hover:text-ivory'}`} small="text-[15.5px] opacity-60" /></li>
          )) : tab === 'story' ? <>
            <li className="pt-1 pb-2 font-display text-[12px] tracking-[.18em] text-brass uppercase">What to do now</li>
            {[...todo, ...(nextTask ? [nextTask] : [])].map((t, i) => <li key={t.id} className="flex gap-3 border-b border-ivory/7 py-2.5 font-note text-[19px] leading-snug text-ivory/90"><span className="font-mono text-[11px] leading-[26px] text-brass tabular-nums">{no(i + 1)}</span><span>{t.text}{!todo.includes(t) && <span className="block text-[16px] text-ivory/55">{level!.views.find((v) => v.id === t.viewIds[0])?.name}</span>}</span></li>)}
            {!todo.length && !nextTask && <li className="font-note text-[19px] text-ivory/60">Nothing is left to do.</li>}
          </> : tab === 'clues' ? <>
            {clues.map((c, i) => (
              <li key={c.id}><button aria-current={c.id === clueId} data-clue={c.id} onClick={() => openClue(c.id)}
                className={`group flex w-full items-baseline gap-3 border-b border-ivory/7 py-2 text-left font-note text-[18.5px] leading-tight transition-colors ${c.id === clueId ? 'text-brass-lit' : 'text-ivory/80 hover:text-ivory'}`}>
                <span className={`font-mono text-[11px] tabular-nums ${c.id === clueId ? 'text-brass' : 'text-ivory/35'}`}>{no(i + 1)}</span><span className="flex-1">{c.title}</span>{unread.includes(c.id) && <span className="size-2 shrink-0 self-center rounded-full bg-oxblood shadow-[0_0_10px_#c2504a]" role="img" aria-label="New" />}</button></li>
            ))}
            {every.length > clues.length && <li className="pt-1" aria-label={`${every.length - clues.length} more to find`}>{[...Array(Math.min(5, every.length - clues.length))].map((_, i) => (
              <span key={i} aria-hidden className="flex items-center gap-3 py-[9px]" style={{ opacity: 1 - i * 0.18 }}><span className="font-mono text-[11px] text-ivory/20">{no(clues.length + i + 1)}</span><i className="redacted h-[14px]" style={{ width: `${34 + ((clues.length + i) * 37) % 45}%` }} /></span>
            ))}</li>}
          </> : people.map((p, i) => (
            <li key={p.id}><button aria-current={p.id === personId} data-person={p.id} onClick={() => openPerson(p.id)} className={`block w-full transition-[filter,scale] duration-300 ${p.id === personId ? 'scale-[1.03]' : 'brightness-[.62] hover:brightness-90'}`} style={{ rotate: `${[-2.2, 1.6, 1.1, -1.4][i % 4]}deg` }}>
              <Polaroid person={p} src={p.portrait && assets.resolve(p.portrait)} /></button></li>
          ))}
          {tab === 'people' && !people.length && <li className="col-span-2 font-note text-[19px] text-ivory/60">You have not met anyone yet.</li>}
        </ul>
      </section>
      <div className="relative m-7 ml-12 min-h-0 min-w-0 phone:m-2 wide:mr-12">
        <SpiralPad className="brightness-[.72] phone:hidden" />
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.section key={tab === 'log' ? 'log' : tab === 'story' ? 'story' : tab === 'clues' ? clueId ?? 'none' : `p-${personId}`} data-testid="journal-page" aria-live="polite" className="absolute inset-0"
            initial={{ opacity: 0, x: 26, rotate: 2.4 }} animate={{ opacity: 1, x: 0, rotate: 0.7 }} exit={{ opacity: 0, x: -18, rotate: -1.5 }} transition={{ duration: 0.3, ease: [0.2, 0.7, 0.2, 1] }}>
            <SpiralSheet tabIndex={tab === 'log' ? 0 : undefined} className="pt-7 pr-9 pb-8 pl-7 font-hand text-[21px] text-[#2b2a33] phone:pt-4 phone:pr-5 phone:pl-5">
              {tab === 'log' && <LogSheet {...log} accent="text-[#9c2b26]" onClue={openClue} />}
              {tab === 'story' && <><h2 className="mb-[var(--rule)] text-[28px]">What I know so far</h2><ul>{story.map((s, i) => <li key={s.id} data-story={s.id} ref={i === story.length - 1 ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined} className={`relative pl-5 ${i === story.length - 1 ? 'text-[#9c2b26]' : ''}`}><span aria-hidden className="absolute left-0">–</span>{s.text}</li>)}</ul></>}
              {tab === 'clues' && (clue ? <CluePage n={clues.indexOf(clue) + 1} clue={clue} by={people.find((p) => p.id === clue.personId)} image={clue.image && assets.resolve(clue.image)} onPerson={openPerson} /> : <p className="mt-[var(--rule)]">Nothing yet. What you find out will be written here.</p>)}
              {tab === 'people' && person && <PersonPage person={person} src={person.portrait && assets.resolve(person.portrait)} clues={clues.filter((c) => c.personId === person.id)} onClue={openClue} />}
            </SpiralSheet>
          </motion.section>
        </AnimatePresence>
      </div>
      <div aria-hidden className="casefile-lamp" />
    </div>
  );
}

function CluePage({ n, clue, by, image, onPerson }: { n: number; clue: Clue; by?: Person; image?: string; onPerson: (id: string) => void }) {
  if (clue.hand === 'child') return <Scrawl text={clue.text} />;
  return (
    <>
      <span aria-hidden className="stamp float-right ml-3">No. {no(n)}</span>
      <h2 className="mb-[var(--rule)] text-[28px]">{clue.title}</h2>
      {image && <div className="mb-[var(--rule)] h-[calc(var(--rule)*7)] wide:h-[calc(var(--rule)*5)]"><Taped src={image} className="h-full w-[78%] tall:w-full" tilt={n % 2 ? -1.6 : 1.3} /></div>}
      <p className="whitespace-pre-wrap">{clue.said ? `“${clue.text}”` : clue.text}</p>
      {by && <button className="mt-[var(--rule)] text-[#9c2b26] underline decoration-[#9c2b26]/35 underline-offset-4 hover:decoration-[#9c2b26]" onClick={() => onPerson(by.id)}>{clue.said ? `${by.name} said this` : `About ${by.name}`}</button>}
    </>
  );
}
function PersonPage({ person, src, clues, onClue }: { person: Person; src?: string; clues: Clue[]; onClue: (id: string) => void }) {
  const said = clues.filter((c) => c.said), about = clues.filter((c) => !c.said);
  const link = 'text-left underline decoration-[#24407c]/30 underline-offset-4 hover:decoration-[#24407c]';
  return (
    <>
      {src && <Taped src={src} className="float-right mb-1 ml-5 h-[calc(var(--rule)*6)] w-[calc(var(--rule)*5)]" tilt={2} />}
      <h2 className="text-[30px]">{person.name}</h2>
      {person.role && <p className="text-[#9c2b26]">{person.role}</p>}
      {person.about && <p className="mt-[var(--rule)] whitespace-pre-wrap">{person.about}</p>}
      {said.length > 0 && <><h3 className="mt-[var(--rule)] text-[23px]">What they said</h3><ul className="text-[#24407c]">{said.map((c) => <li key={c.id}><button className={link} onClick={() => onClue(c.id)}>“{c.text}”</button></li>)}</ul></>}
      {about.length > 0 && <><h3 className="mt-[var(--rule)] text-[23px]">What you know</h3><ul className="text-[#24407c]">{about.map((c) => <li key={c.id}><button className={link} onClick={() => onClue(c.id)}>{c.title}</button></li>)}</ul></>}
    </>
  );
}
function Polaroid({ person, src }: { person: Person; src?: string }) {
  return (
    <span className="block bg-[#ece6d8] p-2 pb-1 text-left shadow-[0_12px_24px_-8px_#000]">
      {src ? <img src={src} alt="" className="aspect-[5/6] w-full object-cover sepia-[.2]" /> : <span aria-hidden className="grid aspect-[5/6] w-full place-items-center bg-[#17181d] font-display text-[44px] text-ivory/25">{person.name.trim()[0]?.toUpperCase()}</span>}
      <span className="block truncate pt-1.5 text-center font-hand text-[19px] leading-snug text-[#2b2a33]">{person.name}</span>
    </span>
  );
}
