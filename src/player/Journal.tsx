import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { audio } from '../audio/AudioManager';
import { hasJournal, knownPeople } from '../engine/logic';
import { useGameStore } from '../store/useGameStore';
import type { Clue, Person } from '../types/level.schema';
import { Modal } from '../ui/Modal';
import { stains } from '../ui/stains';
import { CaseFile } from './CaseFile';
import { Face, Scrawl } from './journalParts';
import { LogLink, LogSheet, useLog } from './LogPages';

type Tab = 'clues' | 'people' | 'log';

export function Journal() {
  const { journalOpen, closeJournal, level } = useGameStore();
  return <AnimatePresence>{journalOpen && <Modal key="journal" label="Journal" bare onClose={closeJournal}>{level?.journal.look === 'casefile' ? <CaseFile /> : <Notebook />}</Modal>}</AnimatePresence>;
}

function Notebook() {
  const { level, play, assets, unread, readClue } = useGameStore();
  const clues = play.journal.flatMap((id) => level!.journal.clues.find((c) => c.id === id) ?? []), people = knownPeople(level!, play);
  // Every room keeps a log. The other pages are only for rooms that have something to put on them.
  const log = useLog(), pages = hasJournal(level!);
  const [tab, setTab] = useState<Tab>(!pages ? 'log' : clues.length || !people.length ? 'clues' : 'people');
  const [clueId, setClue] = useState(clues.at(-1)?.id), [personId, setPerson] = useState(people[0]?.id);
  const clue = clues.find((c) => c.id === clueId), person = people.find((p) => p.id === personId);
  const who = (id?: string) => people.find((p) => p.id === id);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => { if (tab === 'clues' && clueId) readClue(clueId); }, [tab, clueId, readClue]);
  useEffect(() => { list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' }); }, [tab]);
  const turn = (fn: () => void) => { audio.ui('page', 0.3); fn(); };
  const openClue = (id: string) => turn(() => { setClue(id); setTab('clues'); });
  const row = (on: boolean) => `flex w-full items-center gap-3 rounded px-3 py-1.5 text-left text-[20px] leading-tight transition-colors ${on ? 'bg-[#8a4f1c]/20 text-[#2b160a]' : 'text-[#5a3a22] hover:bg-[#8a4f1c]/10'}`;

  return (
    <div className="w-[min(1000px,calc(100vw-130px))] tall:w-[calc(100vw-16px)]" data-testid="journal">
      <div className="flex gap-1 pl-8 phone:pl-3" role="tablist" aria-label="Journal pages">
        {([...(pages ? [['clues', 'Clues'], ['people', 'People']] as const : []), ['log', 'Log']] as const).map(([t, label]) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => tab !== t && turn(() => setTab(t))}
            className={`rounded-t-lg px-6 pt-2 pb-1.5 font-hand text-[20px] text-[#3b2110] ${tab === t ? 'bg-[#ecd9ae]' : 'bg-[#b39461] hover:bg-[#c9ac78]'}`}>{label}</button>
        ))}
      </div>
      <div className="grid h-[min(600px,calc(100vh-170px))] grid-cols-[2fr_3fr] font-hand wide:h-[calc(100dvh-60px)] tall:h-[calc(100dvh-130px)] tall:grid-cols-1 tall:grid-rows-[2fr_3fr] text-[#40281a]">
        <section style={stains(tab, false)} className="paper min-h-0 overflow-y-auto rounded-l-md px-6 py-7 phone:px-3 phone:py-4" aria-label={tab === 'log' ? 'Where you have been' : tab === 'clues' ? 'Clues found' : 'People you know about'}>
          <ul ref={list} className="space-y-0.5">
            {tab === 'log' ? log.parts.map((_, i) => (
              <li key={i}><LogLink log={log} i={i} className={row(i === log.at)} small="text-[17px] opacity-70" /></li>
            )) : tab === 'clues' ? clues.map((c) => (
              <li key={c.id}><button aria-current={c.id === clueId} data-clue={c.id} className={row(c.id === clueId)} onClick={() => openClue(c.id)}>
                <span className="flex-1">{c.title}</span>{unread.includes(c.id) && <span className="size-2.5 shrink-0 rounded-full bg-oxblood" role="img" aria-label="New" />}</button></li>
            )) : people.map((p) => (
              <li key={p.id}><button aria-current={p.id === personId} data-person={p.id} className={row(p.id === personId)} onClick={() => turn(() => setPerson(p.id))}><Face person={p} src={p.portrait && assets.resolve(p.portrait)} size="size-11" /><span className="flex-1">{p.name}</span></button></li>
            ))}
          </ul>
          {tab === 'clues' && !clues.length && <p className="px-3 text-[20px] leading-snug">Nothing yet. What you find out will be written here.</p>}
          {tab === 'people' && !people.length && <p className="px-3 text-[20px] leading-snug">You have not met anyone yet.</p>}
        </section>
        <AnimatePresence mode="wait" initial={false}>
          <motion.section key={tab === 'log' ? 'log' : tab === 'clues' ? clueId : `p-${personId}`} tabIndex={tab === 'log' ? 0 : undefined} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} exit={{ opacity: 0.4 }} transition={{ duration: 0.12 }}
            style={stains(String(tab === 'log' ? 'log' : tab === 'clues' ? clueId : personId), tab !== 'log')} className="paper min-h-0 overflow-y-auto rounded-r-md px-11 py-9 phone:px-6 phone:py-5" aria-live="polite" data-testid="journal-page">
            {tab === 'log' && <div className="text-[21px] leading-[1.35]"><LogSheet {...log} accent="text-[#7a3a1c]" onClue={openClue} /></div>}
            {tab === 'clues' && clue && <CluePage clue={clue} by={who(clue.personId)} image={clue.image && assets.resolve(clue.image)} />}
            {tab === 'people' && person && <PersonPage person={person} src={person.portrait && assets.resolve(person.portrait)} clues={clues.filter((c) => c.personId === person.id)} onClue={openClue} />}
          </motion.section>
        </AnimatePresence>
      </div>
    </div>
  );
}

function CluePage({ clue, by, image }: { clue: Clue; by?: Person; image?: string }) {
  return (
    <>
      {clue.hand === 'child' ? <Scrawl text={clue.text} /> : <>
      <h2 className="mb-3 text-[27px] leading-tight text-[#3b2110]">{clue.title}</h2>
      {image && <img src={image} alt="" className="mb-4 max-h-52 w-full rounded-sm object-cover sepia-[.4]" />}
      <p className="text-[21px] leading-[1.35] whitespace-pre-wrap">{clue.said ? `“${clue.text}”` : clue.text}</p>
      {by && <p className="mt-4 text-[20px] text-[#7a4a25]">{clue.said ? `${by.name} said this` : `About ${by.name}`}</p>}
      </>}
    </>
  );
}
function PersonPage({ person, src, clues, onClue }: { person: Person; src?: string; clues: Clue[]; onClue: (id: string) => void }) {
  const said = clues.filter((c) => c.said), about = clues.filter((c) => !c.said);
  const link = 'text-left underline decoration-[#8a4f1c]/40 underline-offset-4 hover:decoration-[#8a4f1c]';
  return (
    <>
      <header className="mb-4 flex items-center gap-5"><Face person={person} src={src} size="size-24" /><div><h2 className="text-[29px] leading-tight text-[#3b2110]">{person.name}</h2>{person.role && <p className="text-[20px] leading-tight text-[#7a4a25]">{person.role}</p>}</div></header>
      {person.about && <p className="text-[20px] leading-[1.35] whitespace-pre-wrap">{person.about}</p>}
      {said.length > 0 && <><h3 className="mt-5 mb-1.5 text-[22px] text-[#3b2110]">What they said</h3><ul className="space-y-1.5 text-[20px] leading-[1.3]">{said.map((c) => <li key={c.id}><button className={link} onClick={() => onClue(c.id)}>“{c.text}”</button></li>)}</ul></>}
      {about.length > 0 && <><h3 className="mt-5 mb-1.5 text-[22px] text-[#3b2110]">What you know</h3><ul className="space-y-1.5 text-[20px] leading-[1.3]">{about.map((c) => <li key={c.id}><button className={link} onClick={() => onClue(c.id)}>{c.title}</button></li>)}</ul></>}
    </>
  );
}
