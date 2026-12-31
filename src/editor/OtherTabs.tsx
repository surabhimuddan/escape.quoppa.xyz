import { useState } from 'react';
import { AudioLines, Combine, Crosshair, KeyRound, LayoutGrid, LockKeyhole, ScanSearch, ScrollText, X, FlipHorizontal2, Waves, Eraser, ListChecks, RotateCw, SlidersHorizontal } from 'lucide-react';
import { mirrorAnswer, sluiceMoves, traceLight } from '../engine/solve';
import type { Chapter, Hint, Item, LevelDefinition, MirrorsPuzzle, PlacePuzzle, Puzzle, SluicePuzzle, Task, TonesPuzzle, View } from '../types/level.schema';
import { allFlags, uniqueId } from '../engine/edit';
import { itemIconSvg } from '../engine/placeholders';
import { Board } from '../player/puzzles/Place';
import { ask, tell } from '../ui/Ask';
import { useEditorStore } from '../store/useEditorStore';
import { useGameStore } from '../store/useGameStore';
import { GLYPH_NAMES } from '../ui/Glyph';
import { AddButton, DeleteButton, Field, FlagInput, ImageField, Num, Section, Select, Slider, Text, UploadButton } from './controls';
import { HandsOnFields } from './HandsOn';
import { ActionList, ConditionList } from './Logic';
import { ListRow } from './SceneTab';

const useLevel = () => useGameStore((s) => s.level)!;

/* Items and recipes */
export function ItemsList() {
  const level = useLevel(), { assets } = useGameStore(), { selection, select, edit } = useEditorStore();
  const add = () => {
    const id = uniqueId('item', level.items.map((i) => i.id)), icon = `assets/images/${id}-icon.svg`;
    assets.add(icon, new Blob([itemIconSvg('Object')], { type: 'image/svg+xml' }));
    edit((l) => { l.items.push({ id, name: 'New item', description: '', lore: '', icon }); });
    select({ kind: 'item', id });
  };
  const addRecipe = () => {
    if (level.items.length < 3) return tell('A recipe needs three items', 'Two to join and one to make. Add more items first.');
    const id = uniqueId('recipe', level.combinations.map((c) => c.id)), [a, b, c] = level.items.map((i) => i.id);
    edit((l) => { l.combinations.push({ id, ingredients: [a, b], result: c, text: '', actions: [] }); });
    select({ kind: 'recipe', id });
  };
  const name = (id: string) => level.items.find((i) => i.id === id)?.name ?? id;
  return (
    <>
      <Section title="Items" action={<AddButton label="Item" onClick={add} />}>
        {level.items.length ? <ul>{level.items.map((i) => <ListRow key={i.id} on={selection?.kind === 'item' && selection.id === i.id} label={i.name} icon={<img src={assets.resolve(i.icon)} alt="" className="size-6 object-contain" />} onClick={() => select({ kind: 'item', id: i.id })} />)}</ul> : <p className="text-[13px] text-mist">Things the player can carry. Add one, then give it from a hotspot.</p>}
      </Section>
      <Section title="Recipes" action={<AddButton label="Recipe" onClick={addRecipe} />}>
        {level.combinations.length ? <ul>{level.combinations.map((c) => <ListRow key={c.id} on={selection?.kind === 'recipe' && selection.id === c.id} label={`${name(c.ingredients[0])} + ${name(c.ingredients[1])}`} icon={<Combine />} onClick={() => select({ kind: 'recipe', id: c.id })} />)}</ul> : <p className="text-[13px] text-mist">Two items that join into a third.</p>}
      </Section>
    </>
  );
}
export function ItemsInspector() {
  const level = useLevel(), { selection, select, edit } = useEditorStore();
  const item = selection?.kind === 'item' && level.items.find((i) => i.id === selection.id), recipe = selection?.kind === 'recipe' && level.combinations.find((c) => c.id === selection.id);
  if (item) {
    const set = (fn: (i: Item) => void, k?: string) => edit((l) => { const i = l.items.find((x) => x.id === item.id); if (i) fn(i); }, k && `${item.id}-${k}`);
    return (
      <>
        <Section title="Item"><div className="space-y-3">
          <Field label="Name"><Text value={item.name} maxLength={60} onChange={(v) => set((i) => { i.name = v; }, 'name')} /></Field>
          <ImageField label="Picture" src={item.icon} onChange={(p) => set((i) => { i.icon = p; delete i.spin; })} />
          {item.spin && <p className="text-xs text-mist">This item has a turntable. Replacing the picture removes it.</p>}
          <Field label="Description"><Text area value={item.description} maxLength={300} onChange={(v) => set((i) => { i.description = v; }, 'desc')} /></Field>
          <Field label="Up close" hint="Extra text for players who inspect it"><Text area rows={5} value={item.lore} maxLength={1500} onChange={(v) => set((i) => { i.lore = v; }, 'lore')} /></Field>
        </div></Section>
        <div className="p-4"><DeleteButton label="Delete item" onClick={async () => { if (!(await ask({ title: `Delete "${item.name}"?`, body: 'Rules and recipes that use it are removed too. You can undo this.', confirm: 'Delete item', danger: true }))) return; edit((l) => { l.items = l.items.filter((i) => i.id !== item.id); }); select(null); }} /></div>
      </>
    );
  }
  if (recipe) {
    const o = level.items.map((i) => [i.id, i.name] as const);
    const set = (fn: (c: LevelDefinition['combinations'][number]) => void, k?: string) => edit((l) => { const c = l.combinations.find((x) => x.id === recipe.id); if (c) fn(c); }, k && `${recipe.id}-${k}`);
    return (
      <>
        <Section title="Recipe"><div className="space-y-3">
          <Field label="Join"><Select value={recipe.ingredients[0]} options={o} onChange={(v) => set((c) => { c.ingredients[0] = v; })} /></Field>
          <Field label="with"><Select value={recipe.ingredients[1]} options={o} onChange={(v) => set((c) => { c.ingredients[1] = v; })} /></Field>
          <Field label="to make"><Select value={recipe.result} options={o} onChange={(v) => set((c) => { c.result = v; })} /></Field>
          <Field label="Dialogue"><Text area value={recipe.text} maxLength={400} onChange={(v) => set((c) => { c.text = v; }, 'text')} /></Field>
        </div></Section>
        <Section title="Also"><ActionList value={recipe.actions} onChange={(a) => set((c) => { c.actions = a; }, 'actions')} /></Section>
        <div className="p-4"><DeleteButton label="Delete recipe" onClick={() => { edit((l) => { l.combinations = l.combinations.filter((c) => c.id !== recipe.id); }); select(null); }} /></div>
      </>
    );
  }
  return <Empty text="Choose an item or recipe to edit it." />;
}

/* Puzzles */
const KINDS = { keypad: ['Keypad', KeyRound], dial: ['Dial', LockKeyhole], note: ['Note', ScrollText], clutter: ['Hidden objects', ScanSearch], place: ['Placing', LayoutGrid], tones: ['Musical stones', AudioLines], sluice: ['Water gates', Waves], mirrors: ['Mirrors', FlipHorizontal2], turn: ['Turned picture', RotateCw], rub: ['Rubbing out', Eraser], tune: ['Tuning in', SlidersHorizontal], tell: ['Telling the story', ListChecks] } as const;
export function PuzzlesList() {
  const level = useLevel(), { puzzleId, setPuzzle, edit } = useEditorStore();
  const add = (type: Puzzle['type']) => {
    const id = uniqueId(type, level.puzzles.map((p) => p.id)), base = { id, onSolve: [] };
    const view = level.views.find((v) => v.id === useGameStore.getState().play.viewId) ?? level.views[0];
    const p: Puzzle = type === 'keypad' ? { ...base, type, title: 'New keypad', mode: 'numeric', finish: 'brass', solution: '1234', prompt: '' }
      : type === 'dial' ? { ...base, type, title: 'New dial', rings: [0, 1, 2].map(() => ['sun', 'moon', 'star', 'key', 'eye', 'gear']), solution: ['sun', 'moon', 'star'], prompt: '' }
      : type === 'note' ? { ...base, type, title: 'New note', style: 'parchment', paper: 'aged', ink: 'brown', pages: [{ heading: 'A note', body: 'Write something worth finding.' }] }
      : type === 'place' ? { ...base, type, title: 'New placing puzzle', prompt: '', paper: 'aged', notes: ['The first one goes on the left.'], showScore: true, bigPictures: false, wrongText: '', pieces: [1, 2, 3].map((n) => ({ id: `piece-${n}`, label: `Piece ${n}` })), places: [1, 2, 3].map((n) => ({ id: `place-${n}`, label: '', x: n * 25, y: 50, answer: `piece-${n}`, accepts: [] })) }
      : type === 'sluice' ? { ...base, type, title: 'New water gates', prompt: 'Bring the water to the door.', start: 10, max: 10, goal: 4, gates: [{ id: 'gate-1', label: 'Fish', glyph: 'fish', change: -3 }, { id: 'gate-2', label: 'Turtle', glyph: 'turtle', change: -2 }, { id: 'gate-3', label: 'Crocodile', glyph: 'crocodile', change: 2 }] }
      : type === 'mirrors' ? { ...base, type, light: 'moon', title: 'New mirrors', prompt: 'Bring the light to the lamp.', cols: 6, rows: 4, source: { col: 0, row: 3, dir: 'right' }, target: { col: 5, row: 0, label: '' }, mirrors: [{ id: 'mirror-1', col: 3, row: 3, turned: true }, { id: 'mirror-2', col: 3, row: 0, turned: true }], walls: [] }
      : type === 'tones' ? { ...base, type, title: 'New musical stones', prompt: 'Strike them from the lowest to the highest.', pillars: [[1, 392], [2, 196], [3, 294]].map(([n, hz]) => ({ id: `stone-${n}`, label: `Stone ${n}`, hz, size: 1 - (hz - 196) / 220 })), solution: ['stone-2', 'stone-3', 'stone-1'] }
      : type === 'turn' ? { ...base, type, title: 'New turned picture', prompt: '', image: view.layers[0].src, crop: { x: 25, y: 0, w: 50 }, cut: 'squares', cols: 3, rows: 3, rings: 4 }
      : type === 'rub' ? { ...base, type, title: 'New rubbing puzzle', prompt: '', image: view.layers[0].src, under: view.layers[0].src, spots: [{ id: 'spot-1', x: 50, y: 50, rx: 10, ry: 10, text: '' }], brush: 6 }
      : type === 'tune' ? { ...base, type, title: 'New recording', prompt: '', knobs: [{ id: 'knob-1', label: 'Speed', start: 15, answer: 60 }, { id: 'knob-2', label: 'Volume', start: 90, answer: 40 }], lines: ['Write what can be heard.'] }
      : type === 'tell' ? { ...base, type, title: 'What happened', prompt: '', steps: [{ id: 'step-1', label: '', text: 'What happened first?', choices: [{ text: 'This', right: true, reply: '' }, { text: 'That', right: false, reply: 'Say why it cannot be.' }] }] }
      : { ...base, type, title: 'New search', image: view.layers[0].src, prompt: '', targets: [{ id: 'target-1', label: 'First object', polygon: [{ x: 44, y: 42 }, { x: 56, y: 42 }, { x: 56, y: 60 }, { x: 44, y: 60 }] }] };
    edit((l) => { l.puzzles.push(p); });
    setPuzzle(id);
  };
  return (
    <>
      <Section title="Puzzles">
        {level.puzzles.length ? <ul>{level.puzzles.map((p) => { const [k, Icon] = KINDS[p.type]; return <ListRow key={p.id} on={puzzleId === p.id} label={p.title} icon={<Icon />} note={k} onClick={() => setPuzzle(p.id)} />; })}</ul> : <p className="text-[13px] text-mist">Add a puzzle, then open it from a hotspot.</p>}
      </Section>
      <Section title="Add a puzzle"><div className="grid grid-cols-2 gap-2">{(Object.keys(KINDS) as Puzzle['type'][]).map((k) => { const [name, Icon] = KINDS[k]; return <button key={k} className="btn-line !h-16 flex-col !gap-1" onClick={() => add(k)}><Icon size={18} className="text-brass" />{name}</button>; })}</div></Section>
    </>
  );
}
export function PuzzlesInspector() {
  const level = useLevel(), { puzzleId, setPuzzle, edit, selection, select, drawing, setDrawing } = useEditorStore();
  const p = level.puzzles.find((x) => x.id === puzzleId);
  if (!p) return <Empty text="Choose a puzzle to edit it." />;
  const set = (fn: (d: Puzzle) => void, k?: string) => edit((l) => { const d = l.puzzles.find((x) => x.id === p.id); if (d) fn(d); }, k && `${p.id}-${k}`);
  return (
    <>
      <Section title={KINDS[p.type][0]} action={<button className="btn h-7 px-2 text-xs text-brass-lit hover:bg-brass/15" onClick={() => useGameStore.setState({ activePuzzle: p.id })}>Try it</button>}>
        <div className="space-y-3">
          <Field label="Title"><Text value={p.title} maxLength={100} onChange={(v) => set((d) => { d.title = v; }, 'title')} /></Field>
          {p.type !== 'note' && <Field label="Line under the puzzle"><Text value={p.prompt} maxLength={200} onChange={(v) => set((d) => { if (d.type !== 'note') d.prompt = v; }, 'prompt')} /></Field>}
          {p.type === 'keypad' && <>
            <Field label="Keys"><Select value={p.mode} options={[['numeric', 'Numbers'], ['alphanumeric', 'Letters and numbers']]} onChange={(m) => set((d) => { if (d.type === 'keypad') { d.mode = m; if (m === 'numeric') d.solution = d.solution.replace(/\D/g, '') || '1234'; } })} /></Field>
            <Field label="Finish"><Select value={p.finish} options={[['brass', 'Brass'], ['steel', 'Steel'], ['voice', 'None: a word said aloud']]} onChange={(f) => set((d) => { if (d.type === 'keypad') d.finish = f; })} /></Field>
            <Field label="Code"><Text value={p.solution} maxLength={10} onChange={(v) => set((d) => { if (d.type === 'keypad') d.solution = v.replace(d.mode === 'numeric' ? /\D/g : /[^A-Za-z0-9]/g, '').toUpperCase(); }, 'code')} /></Field>
          </>}
          {p.type === 'dial' && <>
            <Num label="Rings" min={3} max={5} value={p.rings.length} onChange={(n) => set((d) => { if (d.type !== 'dial') return; n = Math.round(n); while (d.rings.length < n) { d.rings.push([...d.rings[0]]); d.solution.push(d.rings[0][0]); } d.rings.length = n; d.solution.length = n; })} />
            {p.rings.map((ring, i) => <div key={i} className="space-y-1.5 rounded-lg border border-line bg-raised/60 p-2.5">
              <Field label={`Ring ${i + 1} symbols, separated by commas`}><RingInput key={ring.length} ring={ring} onCommit={(next) => set((d) => { if (d.type === 'dial') { d.rings[i] = next; if (!next.includes(d.solution[i])) d.solution[i] = next[0]; } })} /></Field>
              <Field label="Opens on"><Select value={p.solution[i]} options={[...new Set(ring)].map((s) => [s, s] as const)} onChange={(s) => set((d) => { if (d.type === 'dial') d.solution[i] = s; })} /></Field>
            </div>)}
            <p className="text-xs text-mist">Engraved symbols: {GLYPH_NAMES.join(', ')}. Anything else is shown as text.</p>
          </>}
          {p.type === 'note' && <>
            <Field label="Writing"><Select value={p.style} options={[['parchment', 'By hand'], ['typewriter', 'Typewritten']]} onChange={(s) => set((d) => { if (d.type === 'note') d.style = s; })} /></Field>
            <Field label="Paper"><Select value={p.paper} options={[['aged', 'Old parchment'], ['spiral', 'Torn from a spiral notebook']]} onChange={(s) => set((d) => { if (d.type === 'note') d.paper = s; })} /></Field>
            {p.paper === 'spiral' && <Field label="Ink"><Select value={p.ink} options={[['brown', 'Brown'], ['black', 'Black'], ['blue', 'Blue'], ['green', 'Green'], ['red', 'Red']]} onChange={(s) => set((d) => { if (d.type === 'note') d.ink = s; })} /></Field>}
            {p.pages.map((g, i) => { const page = (fn: (x: typeof g) => void, k?: string) => set((d) => { if (d.type === 'note') fn(d.pages[i]); }, k && `${k}-${i}`); return (
              <div key={i} className="space-y-2 rounded-lg border border-line bg-raised/60 p-2.5">
                <Field label={`Page ${i + 1} heading`}><Text value={g.heading} maxLength={120} onChange={(v) => page((x) => { x.heading = v; }, 'h')} /></Field>
                <Field label="Text"><Text area rows={6} value={g.body} maxLength={3000} onChange={(v) => page((x) => { x.body = v; }, 'b')} /></Field>
                <div className="flex justify-between"><UploadButton compact kind="image" label={g.image ? 'Replace picture' : 'Add picture'} onUploaded={(s) => page((x) => { x.image = s; })} />{p.pages.length > 1 && <button className="text-xs text-mist hover:text-oxblood" onClick={() => set((d) => { if (d.type === 'note') d.pages.splice(i, 1); })}>Remove page</button>}</div>
              </div>); })}
            <button className="btn-line w-full" disabled={p.pages.length >= 20} onClick={() => set((d) => { if (d.type === 'note') d.pages.push({ heading: '', body: '' }); })}>Add page</button>
          </>}
          {p.type === 'place' && <Field label="Paper"><Select value={p.paper} options={[['aged', 'Old parchment'], ['spiral', 'Torn from a spiral notebook']]} onChange={(s) => set((d) => { if (d.type === 'place') d.paper = s; })} /></Field>}
          {p.type === 'place' && <PlaceFields p={p} set={(fn, k) => set((d) => { if (d.type === 'place') fn(d); }, k)} />}
          {p.type === 'sluice' && <SluiceFields p={p} set={(fn, k) => set((d) => { if (d.type === 'sluice') fn(d); }, k)} />}
          {p.type === 'mirrors' && <MirrorsFields p={p} set={(fn, k) => set((d) => { if (d.type === 'mirrors') fn(d); }, k)} />}
          {p.type === 'tones' && <TonesFields p={p} set={(fn, k) => set((d) => { if (d.type === 'tones') fn(d); }, k)} />}
          <HandsOnFields p={p} set={set} />
          {p.type === 'clutter' && <>
            <ImageField label="Scene" src={p.image} onChange={(s) => set((d) => { if (d.type === 'clutter') d.image = s; })} />
            <div><span className="mb-1.5 block text-xs font-medium text-mist">Objects to find</span>
              <ul className="space-y-1.5">{p.targets.map((t, i) => <li key={t.id} className="flex items-center gap-1"><button className={`icon-btn !size-8 ${selection?.kind === 'target' && selection.id === t.id ? '!text-brass-lit' : ''}`} aria-label={`Select ${t.label} on the stage`} onClick={() => select({ kind: 'target', id: t.id })}><Crosshair size={15} /></button><Text aria-label="Object name" value={t.label} maxLength={60} onChange={(v) => set((d) => { if (d.type === 'clutter') d.targets[i].label = v; }, `t-${t.id}`)} /></li>)}</ul>
              <button className="btn-line mt-2 w-full" onClick={() => setDrawing(!drawing)}>{drawing ? 'Stop drawing' : 'Draw another object'}</button></div>
          </>}
        </div>
      </Section>
      <Section title={p.type === 'note' ? 'After reading it' : 'When it is solved'}><ActionList value={p.onSolve} onChange={(a) => set((d) => { d.onSolve = a; }, 'solve')} /></Section>
      <div className="p-4"><DeleteButton label="Delete puzzle" onClick={async () => { if (!(await ask({ title: `Delete "${p.title}"?`, body: 'Actions that open it are removed too. You can undo this.', confirm: 'Delete puzzle', danger: true }))) return; edit((l) => { l.puzzles = l.puzzles.filter((x) => x.id !== p.id); }); setPuzzle(null); }} /></div>
    </>
  );
}
function SluiceFields({ p, set }: { p: SluicePuzzle; set: (fn: (d: SluicePuzzle) => void, k?: string) => void }) {
  const way = sluiceMoves(p);
  return (
    <>
      <Num label="Water at the start" min={0} max={p.max} value={p.start} onChange={(n) => set((d) => { d.start = n; }, 'start')} />
      <Num label="Water it must come to" min={0} max={p.max} value={p.goal} onChange={(n) => set((d) => { d.goal = n; }, 'goal')} />
      <Num label="Steps in the tank" min={2} max={30} value={p.max} onChange={(n) => set((d) => { d.max = n; }, 'max')} />
      <div><span className="mb-1.5 block text-xs font-medium text-mist">Gates</span>
        <ul className="space-y-2">{p.gates.map((g, i) => <li key={g.id} className="space-y-1.5 rounded-lg border border-line bg-raised/60 p-2.5">
          <div className="flex items-center gap-1"><Text aria-label="Gate name" value={g.label} maxLength={40} onChange={(v) => set((d) => { d.gates[i].label = v; }, `gate-${g.id}`)} /><button className="icon-btn !size-8" aria-label={`Remove ${g.label}`} disabled={p.gates.length <= 2} onClick={() => set((d) => { d.gates.splice(i, 1); })}><X size={15} /></button></div>
          <Select aria-label="Engraving" value={g.glyph ?? ''} options={[['', 'First letter'], ...GLYPH_NAMES.map((n) => [n, n[0].toUpperCase() + n.slice(1)] as const)]} onChange={(v) => set((d) => { d.gates[i].glyph = v || undefined; })} />
          <Num label="Steps in, or out if below 0" min={-30} max={30} value={g.change} onChange={(n) => set((d) => { d.gates[i].change = n || 1; }, `change-${g.id}`)} /></li>)}</ul>
        <button className="btn-line mt-2 w-full" disabled={p.gates.length >= 5} onClick={() => set((d) => { d.gates.push({ id: uniqueId('gate', d.gates.map((x) => x.id)), label: `Gate ${d.gates.length + 1}`, change: 1 }); })}>Add gate</button></div>
      <p className="text-[13px] text-mist">{way?.length ? `Shortest way: ${way.map((id) => p.gates.find((g) => g.id === id)!.label).join(', ')}.` : way ? 'The water is already there.' : 'These gates can never bring the water to that step.'}</p>
    </>
  );
}
type Tool = 'mirror' | 'wall' | 'source' | 'target';
function MirrorsFields({ p, set }: { p: MirrorsPuzzle; set: (fn: (d: MirrorsPuzzle) => void, k?: string) => void }) {
  const [tool, setTool] = useState<Tool>('mirror');
  const start = p.mirrors.filter((m) => m.turned).map((m) => m.id), answer = mirrorAnswer(p);
  const at = (c: { col: number; row: number }, col: number, row: number) => c.col === col && c.row === row;
  const click = (col: number, row: number) => set((d) => {
    const mirror = d.mirrors.findIndex((m) => at(m, col, row)), wall = d.walls.findIndex((w) => at(w, col, row)), busy = at(d.source, col, row) || at(d.target, col, row);
    if (tool === 'mirror' && mirror >= 0) { if (!d.mirrors[mirror].turned) d.mirrors[mirror].turned = true; else if (d.mirrors.length > 2) d.mirrors.splice(mirror, 1); else d.mirrors[mirror].turned = false; return; }
    if (tool === 'wall' && wall >= 0) { d.walls.splice(wall, 1); return; }
    if (busy || mirror >= 0 || wall >= 0) return;
    if (tool === 'mirror' && d.mirrors.length < 10) d.mirrors.push({ id: uniqueId('mirror', d.mirrors.map((m) => m.id)), col, row, turned: false });
    if (tool === 'wall') d.walls.push({ col, row });
    if (tool === 'source') Object.assign(d.source, { col, row });
    if (tool === 'target') Object.assign(d.target, { col, row });
  });
  const used = [p.source, p.target, ...p.mirrors, ...p.walls], minCols = Math.max(3, ...used.map((c) => c.col + 1)), minRows = Math.max(3, ...used.map((c) => c.row + 1));
  return (
    <>
      <Num label="Squares across" min={minCols} max={12} value={p.cols} onChange={(n) => set((d) => { d.cols = Math.max(minCols, n); }, 'cols')} />
      <Num label="Squares down" min={minRows} max={8} value={p.rows} onChange={(n) => set((d) => { d.rows = Math.max(minRows, n); }, 'rows')} />
      <Field label="Clicking a square puts down"><Select value={tool} options={[['mirror', 'A mirror. Click again to turn it, then to remove it'], ['wall', 'A wall'], ['source', 'The light'], ['target', 'Where the light should go']]} onChange={(v) => setTool(v as Tool)} /></Field>
      <div className="grid gap-0.5 rounded-lg border border-line bg-obsidian p-1" style={{ gridTemplateColumns: `repeat(${p.cols}, 1fr)` }}>
        {Array.from({ length: p.cols * p.rows }, (_, i) => { const col = i % p.cols, row = Math.floor(i / p.cols), m = p.mirrors.find((x) => at(x, col, row)), what = at(p.source, col, row) ? 'light' : at(p.target, col, row) ? 'goal' : m ? 'mirror' : p.walls.some((w) => at(w, col, row)) ? 'wall' : 'empty'; return (
          <button key={i} aria-label={`Square ${col + 1}, ${row + 1}: ${what}`} onClick={() => click(col, row)} className={`grid aspect-square place-items-center rounded-sm text-sm font-bold ${what === 'light' ? 'bg-[#dfe8f8] text-black' : what === 'goal' ? 'bg-brass text-black' : what === 'wall' ? 'bg-[#756a56]' : 'bg-raised text-brass-lit hover:bg-line'}`}>{what === 'light' ? { up: '↑', right: '→', down: '↓', left: '←' }[p.source.dir] : what === 'goal' ? '★' : m ? (m.turned ? '\\' : '/') : ''}</button>); })}
      </div>
      <Field label="The light is going"><Select value={p.source.dir} options={[['up', 'Up'], ['right', 'Right'], ['down', 'Down'], ['left', 'Left']]} onChange={(v) => set((d) => { d.source.dir = v as MirrorsPuzzle['source']['dir']; })} /></Field>
      <Field label="It comes from"><Select value={p.light} options={[['moon', 'The moon, on to a far wall'], ['lamp', 'A lamp, on to a keyhole']]} onChange={(v) => set((d) => { d.light = v as MirrorsPuzzle['light']; })} /></Field>
      <Field label="Said when the light arrives"><Text value={p.litText ?? ''} maxLength={120} onChange={(v) => set((d) => { if (v) d.litText = v; else delete d.litText; }, 'lit')} /></Field>
      <p className="text-[13px] text-mist">{traceLight(p, start).lit ? 'The light already gets there. Turn a mirror so the player has something to do.' : answer ? `It can be solved. ${p.mirrors.filter((m) => m.turned !== answer.includes(m.id)).length} to turn.` : 'The light can never get there.'}</p>
    </>
  );
}
function TonesFields({ p, set }: { p: TonesPuzzle; set: (fn: (d: TonesPuzzle) => void, k?: string) => void }) {
  const names = p.pillars.map((x) => [x.id, x.label] as const);
  return (
    <>
      <div><span className="mb-1.5 block text-xs font-medium text-mist">Stones, from left to right</span>
        <ul className="space-y-2">{p.pillars.map((x, i) => <li key={x.id} className="space-y-1.5 rounded-lg border border-line bg-raised/60 p-2.5">
          <div className="flex items-center gap-1"><Text aria-label="Stone name" value={x.label} maxLength={40} onChange={(v) => set((d) => { d.pillars[i].label = v; }, `stone-${x.id}`)} /><button className="icon-btn !size-8" aria-label={`Remove ${x.label}`} disabled={p.pillars.length <= 3 || p.solution.includes(x.id)} title={p.solution.includes(x.id) ? 'This stone is part of the tune' : 'Remove'} onClick={() => set((d) => { d.pillars.splice(i, 1); })}><X size={15} /></button></div>
          <Num label="Pitch (Hz)" min={60} max={2000} value={x.hz} onChange={(n) => set((d) => { d.pillars[i].hz = n; }, `hz-${x.id}`)} /><Slider label="Thickness" min={0} max={1} step={0.05} value={x.size} onChange={(n) => set((d) => { d.pillars[i].size = n; }, `size-${x.id}`)} /></li>)}</ul>
        <button className="btn-line mt-2 w-full" disabled={p.pillars.length >= 8} onClick={() => set((d) => { d.pillars.push({ id: uniqueId('stone', d.pillars.map((x) => x.id)), label: `Stone ${d.pillars.length + 1}`, hz: 440, size: 0.3 }); })}>Add stone</button></div>
      <div><span className="mb-1.5 block text-xs font-medium text-mist">Strike them in this order</span>
        <ol className="space-y-1.5">{p.solution.map((s, i) => <li key={i} className="flex items-center gap-1"><Select aria-label={`Strike ${i + 1}`} value={s} options={names} onChange={(v) => set((d) => { d.solution[i] = v; })} /><button className="icon-btn !size-8" aria-label={`Remove strike ${i + 1}`} disabled={p.solution.length <= 3} onClick={() => set((d) => { d.solution.splice(i, 1); })}><X size={15} /></button></li>)}</ol>
        <button className="btn-line mt-2 w-full" disabled={p.solution.length >= 12} onClick={() => set((d) => { d.solution.push(d.pillars[0].id); })}>Add strike</button></div>
    </>
  );
}
function PlaceFields({ p, set }: { p: PlacePuzzle; set: (fn: (d: PlacePuzzle) => void, k?: string) => void }) {
  const { selection, select } = useEditorStore();
  const names = p.pieces.map((x) => [x.id, x.label] as const);
  const free = p.pieces.find((x) => !p.places.some((s) => s.answer === x.id));
  return (
    <>
      <div><span className="mb-1.5 block text-xs font-medium text-mist">Pieces</span>
        <ul className="space-y-1.5">{p.pieces.map((x, i) => { const used = p.places.some((s) => s.answer === x.id || s.accepts.includes(x.id)); return <li key={x.id} className="flex items-center gap-1"><Text aria-label="Piece name" value={x.label} maxLength={40} onChange={(v) => set((d) => { d.pieces[i].label = v; }, `piece-${x.id}`)} /><button className="icon-btn !size-8" aria-label={`Remove ${x.label}`} title={used ? 'This is the answer to a place' : 'Remove'} disabled={used || p.pieces.length <= 2} onClick={() => set((d) => { d.pieces.splice(i, 1); })}><X size={15} /></button></li>; })}</ul>
        <button className="btn-line mt-2 w-full" disabled={p.pieces.length >= 16} onClick={() => set((d) => { d.pieces.push({ id: uniqueId('piece', d.pieces.map((x) => x.id)), label: 'New piece' }); })}>Add piece</button></div>
      <div><span className="mb-1.5 block text-xs font-medium text-mist">Places and what belongs there</span>
        <ul className="space-y-2">{p.places.map((s, i) => <li key={s.id} className="flex items-center gap-1"><button className={`icon-btn !size-8 ${selection?.kind === 'place' && selection.id === s.id ? '!text-brass-lit' : ''}`} aria-label={`Move place ${i + 1}`} onClick={() => select({ kind: 'place', id: s.id })}><Crosshair size={15} /></button><div className="flex-1 space-y-1"><Text aria-label="Place name" placeholder="No name" value={s.label} maxLength={40} onChange={(v) => set((d) => { d.places[i].label = v; }, `place-${s.id}`)} /><Select aria-label="Belongs here" value={s.answer} options={names} onChange={(v) => set((d) => { const other = d.places.find((x) => x.answer === v); if (other) other.answer = d.places[i].answer; d.places[i].answer = v; })} /><details className="text-xs text-mist"><summary className="cursor-pointer">Also right here{s.accepts.length ? ` (${s.accepts.length})` : ''}</summary>{p.pieces.filter((x) => x.id !== s.answer).map((x) => <label key={x.id} className="mt-1 flex items-center gap-2"><input type="checkbox" className="accent-brass" checked={s.accepts.includes(x.id)} onChange={(e) => set((d) => { const a = d.places[i].accepts; if (e.target.checked) a.push(x.id); else a.splice(a.indexOf(x.id), 1); })} />{x.label}</label>)}</details></div><button className="icon-btn !size-8" aria-label={`Remove place ${i + 1}`} disabled={p.places.length <= 2} onClick={() => set((d) => { d.places.splice(i, 1); })}><X size={15} /></button></li>)}</ul>
        <button className="btn-line mt-2 w-full" disabled={!free || p.places.length >= 16} title={free ? '' : 'Add another piece first'} onClick={() => set((d) => { if (free) d.places.push({ id: uniqueId('place', d.places.map((x) => x.id)), label: '', x: 50, y: 80, answer: free.id, accepts: [] }); })}>Add place</button></div>
      <Field label="Things to go on, one per line"><LinesInput key={p.id} lines={p.notes} onCommit={(n) => set((d) => { d.notes = n; })} /></Field>
      <Field label="After a wrong check"><Select value={p.showScore ? 'score' : 'plain'} options={[['score', 'Say how many are right'], ['plain', 'Only say it is wrong']]} onChange={(v) => set((d) => { d.showScore = v === 'score'; })} /></Field>
      <Field label="Pictures on the pieces"><Select value={p.bigPictures ? 'big' : 'small'} options={[['small', 'Small and round'], ['big', 'Large, when the picture is the clue']]} onChange={(v) => set((d) => { d.bigPictures = v === 'big'; })} /></Field>
      <Field label="What to say when it is wrong"><Text value={p.wrongText} maxLength={200} placeholder="Something is not right yet." onChange={(v) => set((d) => { d.wrongText = v; }, 'wrong')} /></Field>
      {p.wrongSound ? <button className="btn-line w-full" onClick={() => set((d) => { delete d.wrongSound; })}>Remove the wrong-answer sound</button> : <UploadButton kind="audio" label="Add a sound for a wrong answer" onUploaded={(s) => set((d) => { d.wrongSound = s; })} />}
      {p.image ? <ImageField label="Board" src={p.image} onChange={(s) => set((d) => { d.image = s; })} /> : <UploadButton kind="image" label="Use a picture as the board" onUploaded={(s) => set((d) => { d.image = s; })} />}
    </>
  );
}
function LinesInput({ lines, onCommit }: { lines: string[]; onCommit: (l: string[]) => void }) {
  return <textarea className="field resize-y" rows={5} defaultValue={lines.join('\n')} onBlur={(e) => { const next = e.target.value.split('\n').map((s) => s.trim().slice(0, 240)).filter(Boolean).slice(0, 12); if (next.join('\n') !== lines.join('\n')) onCommit(next); }} />;
}
/** The board on the stage: choose a place, then click where it goes. */
export function PlaceCanvas({ puzzle }: { puzzle: PlacePuzzle }) {
  const { selection, select, edit } = useEditorStore(), { assets } = useGameStore(), id = selection?.kind === 'place' ? selection.id : null;
  const move = (e: React.MouseEvent) => {
    const r = e.currentTarget.getBoundingClientRect(), x = Math.round(((e.clientX - r.left) / r.width) * 1000) / 10, y = Math.round(((e.clientY - r.top) / r.height) * 1000) / 10;
    if (id) edit((l) => { const p = l.puzzles.find((q) => q.id === puzzle.id), s = p?.type === 'place' && p.places.find((q) => q.id === id); if (s) { s.x = x; s.y = y; } });
  };
  return <div className={`w-full ${id ? 'cursor-crosshair' : ''}`} onClick={move}><Board puzzle={puzzle} assets={assets} render={(s) => <button data-edit-place={s.id} className={`rounded-md border px-2.5 py-1.5 text-xs text-[#fbeccb] ${id === s.id ? 'border-white bg-oxblood' : 'border-[#c79a4b] bg-[#3b2413]'}`} onClick={(e) => { e.stopPropagation(); select({ kind: 'place', id: s.id }); }}>{puzzle.pieces.find((p) => p.id === s.answer)?.label}</button>} /></div>;
}
function RingInput({ ring, onCommit }: { ring: string[]; onCommit: (r: string[]) => void }) {
  return <input className="field" defaultValue={ring.join(', ')} onBlur={(e) => { const next = e.target.value.split(',').map((s) => s.trim().slice(0, 24)).filter(Boolean).slice(0, 16); if (next.length > 1 && next.join() !== ring.join()) onCommit(next); else e.target.value = ring.join(', '); }} />;
}

/* Room settings */
export function RoomList() {
  const level = useLevel(), play = useGameStore((s) => s.play), edit = useEditorStore((s) => s.edit), flags = allFlags(level);
  const toggle = (f: string) => useGameStore.setState((g) => ({ play: { ...g.play, flags: { ...g.play.flags, [f]: !g.play.flags[f] } } }));
  return (
    <>
      <Section title="Preview flags">
        <p className="mb-2 text-[13px] text-mist">Switch a flag to see how the stage reacts. This only changes your playtest.</p>
        <ul className="space-y-0.5">{flags.map((f) => <li key={f}><label className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 font-mono text-xs hover:bg-white/6"><input type="checkbox" className="size-4 accent-brass" checked={!!play.flags[f]} onChange={() => toggle(f)} />{f}</label></li>)}</ul>
        {!flags.length && <p className="text-[13px] text-mist">Flags appear here once a rule sets one.</p>}
      </Section>
      <Section title="Sound">
        <div className="space-y-4">
          <Track label="Music" track={level.audio.music} onChange={(t) => edit((l) => { if (t) l.audio.music = t; else delete l.audio.music; }, 'music')} />
          {level.audio.ambience.map((a, i) => <div key={i}><Track label={`Ambience ${i + 1}`} track={a} onChange={(t) => edit((l) => { if (t) l.audio.ambience[i] = { ...l.audio.ambience[i], ...t }; else l.audio.ambience.splice(i, 1); }, `amb-${i}`)} />
            <details className="mt-1 text-[13px] text-mist"><summary className="cursor-pointer hover:text-ivory">Silent in {a.notIn?.length ? `${a.notIn.length} ${a.notIn.length === 1 ? 'room' : 'rooms'}` : 'no room'}</summary>
              <ul className="mt-1 max-h-48 overflow-y-auto">{level.views.map((v) => <li key={v.id}><label className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 hover:bg-white/6"><input type="checkbox" className="size-4 accent-brass" checked={!!a.notIn?.includes(v.id)} onChange={(e) => edit((l) => { const t = l.audio.ambience[i], left = (t.notIn ?? []).filter((x) => x !== v.id); if (e.target.checked) left.push(v.id); if (left.length) t.notIn = left; else delete t.notIn; })} />{v.name}</label></li>)}</ul></details></div>)}
          {level.audio.ambience.length < 4 && <UploadButton kind="audio" label="Add ambience" onUploaded={(src) => edit((l) => { l.audio.ambience.push({ src, volume: 0.3 }); })} />}
        </div>
      </Section>
    </>
  );
}
function Track({ label, track, onChange }: { label: string; track?: { src: string; volume: number }; onChange: (t: { src: string; volume: number } | null) => void }) {
  if (!track) return <UploadButton kind="audio" label={`Add ${label.toLowerCase()}`} onUploaded={(src) => onChange({ src, volume: 0.4 })} />;
  return <div className="space-y-1.5"><div className="flex items-center justify-between text-[13px]"><span className="truncate" title={track.src}>{track.src.split('/').pop()}</span><button className="shrink-0 pl-2 text-xs text-mist hover:text-oxblood" onClick={() => onChange(null)}>Remove</button></div><Slider label={`${label} volume`} min={0} max={1} step={0.02} value={track.volume} format={(n) => `${Math.round(n * 100)}%`} onChange={(volume) => onChange({ ...track, volume })} /></div>;
}
export function RoomInspector() {
  const level = useLevel(), edit = useEditorStore((s) => s.edit), flags = allFlags(level), report = level.victory.report;
  const hint = (i: number, fn: (h: Hint) => void, k?: string) => edit((l) => fn(l.hints[i]), k && `hint-${i}-${k}`);
  const text = (k: 'title' | 'author' | 'subtitle' | 'description' | 'intro') => (v: string) => edit((l) => { l[k] = v; }, k);
  return (
    <>
      <Section title="Room"><div className="space-y-3">
        <Field label="Title"><Text value={level.title} maxLength={100} onChange={text('title')} /></Field>
        <Field label="Made by"><Text value={level.author} maxLength={80} onChange={text('author')} /></Field>
        <Field label="Description"><Text area value={level.description} maxLength={1200} onChange={text('description')} /></Field>
        <Field label="Opening text" hint="Shown before the timer starts"><Text area rows={4} value={level.intro} maxLength={1200} onChange={text('intro')} /></Field>
        <Field label="Content note" hint="Upsetting subjects, said before the start"><Text area rows={2} value={level.contentNote ?? ''} maxLength={400} onChange={(v) => edit((l) => { if (v) l.contentNote = v; else delete l.contentNote; }, 'content-note')} /></Field>
        <div className="grid grid-cols-2 gap-2"><Field label="Difficulty"><Select value={level.difficulty} options={[['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']]} onChange={(d) => edit((l) => { l.difficulty = d; })} /></Field><Num label="Minutes" min={1} max={240} value={level.estimatedMinutes} onChange={(n) => edit((l) => { l.estimatedMinutes = Math.round(n); }, 'mins')} /></div>
        {level.cover ? <ImageField label="Cover" src={level.cover} onChange={(p) => edit((l) => { l.cover = p; })} /> : <UploadButton kind="image" label="Add a cover" onUploaded={(p) => edit((l) => { l.cover = p; })} />}
      </div></Section>
      <Section title="Hints" action={<AddButton label="Hint" onClick={() => edit((l) => { l.hints.push({ id: uniqueId('hint', l.hints.map((h) => h.id)), requiredFlagNotSet: flags[0] ?? 'new_flag', when: [], viewIds: [], nudgeText: 'Look again.', explicitSolutionText: 'Do this.' }); })} />}>
        <p className="mb-2 text-[13px] text-mist">Players see the first hint whose flag is still off. One for the place they are in comes first.</p>
        <div className="space-y-3">{level.hints.map((h, i) => (
          <div key={h.id} className="space-y-2 rounded-lg border border-line bg-raised/60 p-2.5">
            <Field label="Until this flag is on"><FlagInput flags={flags} value={h.requiredFlagNotSet} onChange={(v) => hint(i, (x) => { x.requiredFlagNotSet = v; }, 'flag')} /></Field>
            <Field label="Nudge"><Text area rows={2} value={h.nudgeText} maxLength={400} onChange={(v) => hint(i, (x) => { x.nudgeText = v; }, 'n')} /></Field>
            <Field label="Answer"><Text area rows={2} value={h.explicitSolutionText} maxLength={600} onChange={(v) => hint(i, (x) => { x.explicitSolutionText = v; }, 'a')} /></Field>
            <Places all={level.views} value={h.viewIds} onChange={(v) => hint(i, (x) => { x.viewIds = v; }, 'v')} />
            <ConditionList empty="No other conditions" value={h.when} onChange={(c) => hint(i, (x) => { x.when = c; }, 'w')} />
            <div className="flex justify-between text-xs text-mist"><button className="hover:text-ivory" disabled={i === 0} onClick={() => edit((l) => { [l.hints[i - 1], l.hints[i]] = [l.hints[i], l.hints[i - 1]]; })}>Move earlier</button><button className="hover:text-oxblood" onClick={() => edit((l) => { l.hints.splice(i, 1); })}>Remove hint</button></div>
          </div>
        ))}</div>
      </Section>
      <Section title="Checklist" action={<AddButton label="Line" onClick={() => edit((l) => { l.tasks.push({ id: uniqueId('task', l.tasks.map((t) => t.id)), text: 'Something to do', viewIds: [l.startView], when: [], done: [{ type: 'flagEquals', flag: flags[0] ?? 'new_flag', value: true }] }); })} />}>
        <p className="mb-2 text-[13px] text-mist">What there is to do in each place. It ticks itself off. Say what to do, not how.</p>
        <div className="space-y-3">{level.tasks.map((t, i) => { const set = (fn: (x: Task) => void, k: string) => edit((l) => fn(l.tasks[i]), `task-${i}-${k}`); return (
          <div key={t.id} className="space-y-2 rounded-lg border border-line bg-raised/60 p-2.5">
            <Field label="Line"><Text value={t.text} maxLength={120} onChange={(v) => set((x) => { x.text = v; }, 't')} /></Field>
            <Places all={level.views} value={t.viewIds} onChange={(v) => { if (v.length) set((x) => { x.viewIds = v; }, 'v'); }} />
            <ConditionList empty="Listed from the start" value={t.when} onChange={(c) => set((x) => { x.when = c; }, 'w')} />
            <p className="text-xs text-mist">Ticked when</p>
            <ConditionList empty="Choose at least one condition" value={t.done} onChange={(c) => { if (c.length) set((x) => { x.done = c; }, 'd'); }} />
            <button className="text-xs text-mist hover:text-oxblood" onClick={() => edit((l) => { l.tasks.splice(i, 1); })}>Remove line</button>
          </div>); })}</div>
      </Section>
      <Section title="Chapters" action={<AddButton label="Chapter" onClick={() => edit((l) => { l.chapters.push({ id: uniqueId('chapter', l.chapters.map((c) => c.id)), title: 'New chapter', text: '' }); })} />}>
        <p className="mb-2 text-[13px] text-mist">For long rooms. The first is where the room begins. Open the others with the action "Start chapter".</p>
        <div className="space-y-3">{level.chapters.map((c, i) => { const set = (fn: (x: Chapter) => void, k: string) => edit((l) => fn(l.chapters[i]), `chapter-${i}-${k}`); return (
          <div key={c.id} className="space-y-2 rounded-lg border border-line bg-raised/60 p-2.5">
            <Field label={`Chapter ${i + 1}`}><Text value={c.title} maxLength={80} onChange={(v) => set((x) => { x.title = v; }, 't')} /></Field>
            <Field label="Above the title"><Text value={c.above ?? ''} placeholder={`Chapter ${i + 1}`} maxLength={40} onChange={(v) => set((x) => { if (v) x.above = v; else delete x.above; }, 'a')} /></Field>
            <Field label="Text on the card"><Text area rows={3} value={c.text} maxLength={1200} onChange={(v) => set((x) => { x.text = v; }, 'x')} /></Field>
            <button className="text-xs text-mist hover:text-oxblood" onClick={() => edit((l) => { l.chapters.splice(i, 1); })}>Remove chapter</button>
          </div>); })}</div>
      </Section>
      <Section title="Ending"><div className="space-y-3"><Field label="Headline"><Text value={level.victory.title} maxLength={100} onChange={(v) => edit((l) => { l.victory.title = v; }, 'vt')} /></Field><Field label="Text"><Text area value={level.victory.text} maxLength={800} onChange={(v) => edit((l) => { l.victory.text = v; }, 'vx')} /></Field><label className="flex items-center gap-2 text-[13px]"><input type="checkbox" className="size-4 accent-brass" checked={level.victory.toBeContinued} onChange={(e) => edit((l) => { l.victory.toBeContinued = e.target.checked; })} />To be continued: keep the player's place for the next chapter</label></div></Section>
      <Section title="What really happened" action={<AddButton label="Page" onClick={() => edit((l) => { const r = (l.victory.report ??= { title: 'What really happened', pages: [] }); r.pages.push({ id: uniqueId('page', r.pages.map((p) => p.id)), heading: 'New page', when: [], text: 'Tell this part of the story.' }); })} />}>
        <p className="mb-2 text-[13px] text-mist">The whole story, for players who want to read it. It is offered on the scorecard once the room is over.</p>
        {report && <div className="space-y-3">
          <Field label="Name of the report"><Text value={report.title} maxLength={60} onChange={(v) => edit((l) => { l.victory.report!.title = v; }, 'rt')} /></Field>
          {report.pages.map((p, i) => { const set = (fn: (x: typeof p) => void, k: string) => edit((l) => fn(l.victory.report!.pages[i]), `report-${i}-${k}`); return (
            <div key={p.id} className="space-y-2 rounded-lg border border-line bg-raised/60 p-2.5">
              <Field label={`Page ${i + 1}`}><Text value={p.heading} maxLength={80} onChange={(v) => set((x) => { x.heading = v; }, 'h')} /></Field>
              <Field label="Text on the page"><Text area rows={4} value={p.text} maxLength={2000} onChange={(v) => set((x) => { x.text = v; }, 'x')} /></Field>
              <button className="text-xs text-mist hover:text-oxblood" onClick={() => edit((l) => { const r = l.victory.report!; r.pages.splice(i, 1); if (!r.pages.length) delete l.victory.report; })}>Remove page</button>
            </div>); })}
        </div>}
      </Section>
    </>
  );
}
/** The places something belongs to. */
const Places = ({ all, value, onChange }: { all: View[]; value: string[]; onChange: (v: string[]) => void }) => (
  <div className="flex flex-wrap gap-1" role="group" aria-label="Places">{all.map((v) => { const on = value.includes(v.id); return (
    <button key={v.id} aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== v.id) : [...value, v.id])} className={`rounded-full border px-2 py-0.5 text-xs ${on ? 'border-brass text-brass-lit' : 'border-line text-mist hover:text-ivory'}`}>{v.name}</button>); })}</div>
);
const Empty = ({ text }: { text: string }) => <p className="p-6 text-center text-[13px] text-mist">{text}</p>;
