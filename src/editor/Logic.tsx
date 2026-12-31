import { ArrowDown, ArrowUp, X } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Action, Condition, FlagValue, LevelDefinition, Rule } from '../types/level.schema';
import { allFlags, uniqueId } from '../engine/edit';
import { tell } from '../ui/Ask';
import { useGameStore } from '../store/useGameStore';
import { AddButton, FlagInput, Num, Select, Slider, Text, UploadButton } from './controls';

const CONDITIONS = [['hasItem', 'Player has'], ['notHasItem', 'Player does not have'], ['itemEquipped', 'Player is holding'], ['flagEquals', 'Flag is'], ['puzzleSolved', 'Puzzle is solved'], ['clueFound', 'Clue is in the journal'], ['doorFound', 'Door is on the map'], ['doorsFound', 'Number of doors found']] as const;
const ACTIONS = [['showDialogue', 'Show dialogue'], ['giveItem', 'Give item'], ['consumeItem', 'Take item away'], ['setFlag', 'Set flag'], ['navigateToView', 'Go to view'], ['openPuzzle', 'Open puzzle'], ['addClue', 'Add to journal'], ['markDoor', 'Mark door on the map'], ['playSound', 'Play sound'], ['startChapter', 'Start chapter'], ['scare', 'Sudden scare'], ['dread', 'Somebody is there'], ['winGame', 'Win the game']] as const;

const opts = (l: { id: string; name?: string; title?: string }[]) => l.map((x) => [x.id, x.name ?? x.title ?? x.id] as const);
const firstOr = (l: { id: string }[]) => l[0]?.id;

function newCondition(type: Condition['type'], l: LevelDefinition): Condition | null {
  if (type === 'flagEquals') return { type, flag: allFlags(l)[0] ?? 'new_flag', value: true };
  if (type === 'puzzleSolved') { const p = firstOr(l.puzzles); return p ? { type, puzzleId: p } : null; }
  if (type === 'doorsFound') return l.map?.doors.length ? { type, count: 1 } : null;
  if (type === 'doorFound') { const d = firstOr(l.map?.doors ?? []); return d ? { type, doorId: d } : null; }
  if (type === 'clueFound') { const c = firstOr(l.journal.clues); return c ? { type, clueId: c } : null; }
  const i = firstOr(l.items);
  return i ? { type, itemId: i } : null;
}
function newAction(type: Action['type'], l: LevelDefinition): Action | null {
  switch (type) {
    case 'showDialogue': return { type, text: 'Something catches your eye.' };
    case 'giveItem': case 'consumeItem': { const i = firstOr(l.items); return i ? { type, itemId: i } : null; }
    case 'setFlag': return { type, flag: allFlags(l)[0] ?? 'new_flag', value: true };
    case 'navigateToView': return { type, viewId: l.views[0].id };
    case 'openPuzzle': { const p = firstOr(l.puzzles); return p ? { type, puzzleId: p } : null; }
    case 'startChapter': { const c = firstOr(l.chapters); return c ? { type, chapterId: c } : null; }
    case 'markDoor': { const d = firstOr(l.map?.doors ?? []); return d ? { type, doorId: d } : null; }
    case 'addClue': { const c = firstOr(l.journal.clues); return c ? { type, clueId: c } : null; }
    case 'playSound': return { type, src: '/audio/success.mp3', volume: 0.6 };
    case 'scare': return { type, seconds: 1.6 };
    case 'dread': return { type, seconds: 6 };
    case 'winGame': return { type };
  }
}
const needs = (t: string) => { const [what, tab] = /puzzle/i.test(t) ? ['puzzles', 'Puzzles'] : /chapter/i.test(t) ? ['chapters', 'Room'] : /door/i.test(t) ? ['doors', 'Map'] : /clue/i.test(t) ? ['clues', 'Journal'] : ['items', 'Items']; tell(`There are no ${what} yet`, `Add one in the ${tab} tab first.`); };

function FlagValueInput({ value, onChange }: { value: FlagValue; onChange: (v: FlagValue) => void }) {
  const kind = typeof value === 'boolean' ? String(value) : 'other';
  return (
    <div className="flex gap-1.5">
      <Select aria-label="Flag value" value={kind} options={[['true', 'on'], ['false', 'off'], ['other', 'a value']]} onChange={(v) => onChange(v === 'other' ? 1 : v === 'true')} />
      {kind === 'other' && <Text aria-label="Value" value={String(value)} onChange={(v) => onChange(v !== '' && !Number.isNaN(Number(v)) ? Number(v) : v)} />}
    </div>
  );
}
function Row({ children, onRemove }: { children: ReactNode; onRemove: () => void }) {
  return <li className="group/row flex items-start gap-1 rounded-md bg-obsidian/60 p-1.5"><div className="min-w-0 flex-1 space-y-1.5">{children}</div><button className="mt-1.5 shrink-0 text-mist hover:text-oxblood" aria-label="Remove" onClick={onRemove}><X size={15} /></button></li>;
}

export function ConditionList({ value, onChange, empty = 'Always' }: { value: Condition[]; onChange: (v: Condition[]) => void; empty?: string }) {
  const level = useGameStore((s) => s.level)!;
  const flags = allFlags(level);
  const set = (i: number, c: Condition) => onChange(value.map((x, k) => (k === i ? c : x)));
  return (
    <div>
      <ul className="space-y-1.5">
        {value.map((c, i) => (
          <Row key={i} onRemove={() => onChange(value.filter((_, k) => k !== i))}>
            <Select aria-label="Condition" value={c.type} options={CONDITIONS} onChange={(t) => { const n = newCondition(t, level); if (n) set(i, n); else needs(t); }} />
            {'itemId' in c && <Select aria-label="Item" value={c.itemId} options={opts(level.items)} onChange={(itemId) => set(i, { ...c, itemId })} />}
            {'puzzleId' in c && <Select aria-label="Puzzle" value={c.puzzleId} options={opts(level.puzzles)} onChange={(puzzleId) => set(i, { ...c, puzzleId })} />}
            {c.type === 'doorFound' && <Select aria-label="Door" value={c.doorId} options={opts(level.map?.doors ?? [])} onChange={(doorId) => set(i, { ...c, doorId })} />}
            {c.type === 'doorsFound' && <Num label="At least" min={1} max={200} value={c.count} onChange={(n) => set(i, { ...c, count: Math.round(n) })} />}
            {c.type === 'clueFound' && <Select aria-label="Clue" value={c.clueId} options={opts(level.journal.clues)} onChange={(clueId) => set(i, { ...c, clueId })} />}
            {c.type === 'flagEquals' && <><FlagInput flags={flags} value={c.flag} onChange={(flag) => set(i, { ...c, flag })} /><FlagValueInput value={c.value} onChange={(v) => set(i, { ...c, value: v })} /></>}
          </Row>
        ))}
      </ul>
      <div className="mt-1 flex items-center justify-between">{value.length === 0 ? <span className="text-xs text-mist">{empty}</span> : <span />}<AddButton label="Condition" onClick={() => onChange([...value, newCondition('flagEquals', level)!])} /></div>
    </div>
  );
}

export function ActionList({ value, onChange }: { value: Action[]; onChange: (v: Action[]) => void }) {
  const { level: l, assets } = useGameStore();
  const level = l!, flags = allFlags(level);
  const set = (i: number, a: Action) => onChange(value.map((x, k) => (k === i ? a : x)));
  return (
    <div>
      <ul className="space-y-1.5">
        {value.map((a, i) => (
          <Row key={i} onRemove={() => onChange(value.filter((_, k) => k !== i))}>
            <Select aria-label="Action" value={a.type} options={ACTIONS} onChange={(t) => { const n = newAction(t, level); if (n) set(i, n); else needs(t); }} />
            {a.type === 'showDialogue' && <Text area rows={2} aria-label="Dialogue" value={a.text} maxLength={1200} onChange={(text) => set(i, { ...a, text })} />}
            {'itemId' in a && <Select aria-label="Item" value={a.itemId} options={opts(level.items)} onChange={(itemId) => set(i, { ...a, itemId })} />}
            {a.type === 'navigateToView' && <Select aria-label="View" value={a.viewId} options={opts(level.views)} onChange={(viewId) => set(i, { ...a, viewId })} />}
            {a.type === 'openPuzzle' && <Select aria-label="Puzzle" value={a.puzzleId} options={opts(level.puzzles)} onChange={(puzzleId) => set(i, { ...a, puzzleId })} />}
            {a.type === 'startChapter' && <Select aria-label="Chapter" value={a.chapterId} options={opts(level.chapters)} onChange={(chapterId) => set(i, { ...a, chapterId })} />}
            {a.type === 'markDoor' && <Select aria-label="Door" value={a.doorId} options={opts(level.map?.doors ?? [])} onChange={(doorId) => set(i, { ...a, doorId })} />}
            {a.type === 'addClue' && <><Select aria-label="Clue" value={a.clueId} options={opts(level.journal.clues)} onChange={(clueId) => set(i, { ...a, clueId })} /><label className="flex items-center gap-2 px-1 text-xs text-mist"><input type="checkbox" className="accent-brass" checked={!!a.quiet} onChange={(e) => set(i, { ...a, quiet: e.target.checked })} />Do not announce it</label></>}
            {a.type === 'setFlag' && <><FlagInput flags={flags} value={a.flag} onChange={(flag) => set(i, { ...a, flag })} /><FlagValueInput value={a.value} onChange={(v) => set(i, { ...a, value: v })} /></>}
            {a.type === 'dread' && <><p className="px-1 text-xs text-mist">The music falls silent and the edges of the picture go dark. Use it when somebody is standing there.</p><Slider label="Seconds" min={1} max={20} value={a.seconds} onChange={(seconds) => set(i, { ...a, seconds })} /><UploadButton compact kind="audio" label={a.sound ? 'Replace sound' : 'Add sound'} onUploaded={(sound) => set(i, { ...a, sound })} /></>}
            {a.type === 'scare' && <><p className="px-1 text-xs text-mist">The screen goes black, then comes back. Players can turn these off.</p><Slider label="Seconds" min={0.5} max={8} step={0.1} value={a.seconds} onChange={(seconds) => set(i, { ...a, seconds })} /><div className="flex flex-wrap gap-2"><UploadButton compact kind="image" label={a.image ? 'Replace picture' : 'Add picture'} onUploaded={(image) => set(i, { ...a, image })} /><UploadButton compact kind="audio" label={a.sound ? 'Replace sound' : 'Add sound'} onUploaded={(sound) => set(i, { ...a, sound })} /></div></>}
            {a.type === 'playSound' && <><p className="truncate px-1 font-mono text-xs text-mist" title={a.src}>{a.src.split('/').pop()}</p><div className="flex items-center gap-2"><button className="btn-line h-7 px-2 text-xs" onClick={() => void new Audio(assets.resolve(a.src)).play()}>Listen</button><UploadButton compact kind="audio" label="Replace sound" onUploaded={(src) => set(i, { ...a, src })} /></div><Slider label="Volume" min={0} max={1} step={0.05} value={a.volume ?? 0.6} onChange={(volume) => set(i, { ...a, volume })} /></>}
          </Row>
        ))}
      </ul>
      <div className="mt-1 flex justify-end"><AddButton label="Action" onClick={() => onChange([...value, newAction('showDialogue', level)!])} /></div>
    </div>
  );
}

export function RuleList({ value, onChange }: { value: Rule[]; onChange: (v: Rule[]) => void }) {
  const swap = (i: number, j: number) => { const n = [...value]; [n[i], n[j]] = [n[j], n[i]]; onChange(n); };
  const set = (i: number, r: Rule) => onChange(value.map((x, k) => (k === i ? r : x)));
  const dead = value.findIndex((r) => r.when.length === 0);
  return (
    <div className="space-y-3">
      {value.map((r, i) => (
        <div key={r.id} className="rounded-lg border border-line bg-raised/60 p-2.5" data-rule={r.id}>
          <div className="mb-2 flex items-center gap-0.5 text-mist">
            <span className="flex-1 text-xs font-semibold text-ivory">{i === 0 ? 'First, check' : 'Otherwise, check'}</span>
            <button className="icon-btn !size-6" aria-label="Move rule up" disabled={i === 0} onClick={() => swap(i, i - 1)}><ArrowUp size={13} /></button>
            <button className="icon-btn !size-6" aria-label="Move rule down" disabled={i === value.length - 1} onClick={() => swap(i, i + 1)}><ArrowDown size={13} /></button>
            <button className="icon-btn !size-6" aria-label="Delete rule" onClick={() => onChange(value.filter((_, k) => k !== i))}><X size={14} /></button>
          </div>
          {dead >= 0 && i > dead && <p className="mb-2 text-xs text-[#e58b84]">Never runs, because a rule above it always matches.</p>}
          <p className="mb-1 text-xs text-mist">If</p>
          <ConditionList value={r.when} onChange={(when) => set(i, { ...r, when })} />
          <p className="mt-1 mb-1 text-xs text-mist">Then</p>
          <ActionList value={r.then} onChange={(then) => set(i, { ...r, then })} />
        </div>
      ))}
      <button className="btn-line w-full" onClick={() => onChange([...value, { id: uniqueId('rule', value.map((r) => r.id)), when: [], then: [{ type: 'showDialogue', text: 'Something catches your eye.' }] }])}>Add rule</button>
    </div>
  );
}
