import { X } from 'lucide-react';
import { uniqueId } from '../engine/edit';
import type { Puzzle, RubPuzzle, TellPuzzle, TunePuzzle, TurnPuzzle } from '../types/level.schema';
import { Field, ImageField, Num, Select, Slider, Text, UploadButton } from './controls';

type Set<T> = (fn: (d: T) => void, k?: string) => void;
type Props = { p: Puzzle; set: Set<Puzzle> };
const box = 'space-y-1.5 rounded-lg border border-line bg-raised/60 p-2.5';
const Remove = ({ label, disabled, onClick }: { label: string; disabled: boolean; onClick: () => void }) => <button className="icon-btn !size-8" aria-label={label} disabled={disabled} onClick={onClick}><X size={15} /></button>;

/** Settings for the puzzles that are played with the hands: turning, rubbing, tuning and telling. */
export function HandsOnFields({ p, set }: Props) {
  if (p.type === 'turn') return <TurnFields p={p} set={(fn, k) => set((d) => { if (d.type === 'turn') fn(d); }, k)} />;
  if (p.type === 'rub') return <RubFields p={p} set={(fn, k) => set((d) => { if (d.type === 'rub') fn(d); }, k)} />;
  if (p.type === 'tune') return <TuneFields p={p} set={(fn, k) => set((d) => { if (d.type === 'tune') fn(d); }, k)} />;
  if (p.type === 'tell') return <TellFields p={p} set={(fn, k) => set((d) => { if (d.type === 'tell') fn(d); }, k)} />;
  return null;
}
function TurnFields({ p, set }: { p: TurnPuzzle; set: Set<TurnPuzzle> }) {
  return (
    <>
      <ImageField label="Picture" src={p.image} onChange={(s) => set((d) => { d.image = s; })} />
      <Field label="Cut into"><Select value={p.cut} options={[['squares', 'Squares'], ['rings', 'Rings']]} onChange={(c) => set((d) => { d.cut = c; })} /></Field>
      {p.cut === 'rings' ? <Num label="Rings" min={2} max={6} value={p.rings} onChange={(n) => set((d) => { d.rings = Math.round(n); }, 'rings')} />
        : <><Num label="Squares across" min={2} max={6} value={p.cols} onChange={(n) => set((d) => { d.cols = Math.round(n); }, 'cols')} /><Num label="Squares down" min={2} max={6} value={p.rows} onChange={(n) => set((d) => { d.rows = Math.round(n); }, 'rows')} /></>}
      <p className="text-xs text-mist">Which part of the picture to use, in percent from its top left corner.</p>
      {([['x', 'From the left', 0], ['y', 'From the top', 0], ['w', 'How wide', 5]] as const).map(([k, label, min]) => <Slider key={k} label={label} min={min} max={100} value={p.crop[k]} onChange={(n) => set((d) => { d.crop[k] = n; }, `crop-${k}`)} />)}
    </>
  );
}
function RubFields({ p, set }: { p: RubPuzzle; set: Set<RubPuzzle> }) {
  return (
    <>
      <ImageField label="On top, with something in it that is not real" src={p.image} onChange={(s) => set((d) => { d.image = s; })} />
      <ImageField label="Underneath, the same place without it" src={p.under} onChange={(s) => set((d) => { d.under = s; })} />
      <Slider label="Size of the cloth" min={2} max={20} value={p.brush} onChange={(n) => set((d) => { d.brush = n; }, 'brush')} />
      <div><span className="mb-1.5 block text-xs font-medium text-mist">What has to be rubbed out</span>
        <ul className="space-y-2">{p.spots.map((s, i) => <li key={s.id} className={box}>
          <div className="flex items-center gap-1"><Text aria-label="Said when it is gone" placeholder="Said when it is gone" maxLength={200} value={s.text} onChange={(v) => set((d) => { d.spots[i].text = v; }, `text-${s.id}`)} /><Remove label={`Remove part ${i + 1}`} disabled={p.spots.length < 2} onClick={() => set((d) => { d.spots.splice(i, 1); })} /></div>
          {([['x', 'Across', 0, 100], ['y', 'Down', 0, 100], ['rx', 'Half its width', 1, 50], ['ry', 'Half its height', 1, 50]] as const).map(([k, label, min, max]) => <Slider key={k} label={label} min={min} max={max} value={s[k]} onChange={(n) => set((d) => { d.spots[i][k] = n; }, `${k}-${s.id}`)} />)}</li>)}</ul>
        <button className="btn-line mt-2 w-full" disabled={p.spots.length >= 10} onClick={() => set((d) => { d.spots.push({ id: uniqueId('spot', d.spots.map((x) => x.id)), x: 50, y: 50, rx: 8, ry: 8, text: '' }); })}>Add a part</button></div>
    </>
  );
}
function TuneFields({ p, set }: { p: TunePuzzle; set: Set<TunePuzzle> }) {
  return (
    <>
      <div><span className="mb-1.5 block text-xs font-medium text-mist">Controls</span>
        <ul className="space-y-2">{p.knobs.map((k, i) => <li key={k.id} className={box}>
          <div className="flex items-center gap-1"><Text aria-label="Name of the control" maxLength={40} value={k.label} onChange={(v) => set((d) => { d.knobs[i].label = v; }, `label-${k.id}`)} /><Remove label={`Remove ${k.label}`} disabled={p.knobs.length < 2} onClick={() => set((d) => { d.knobs.splice(i, 1); })} /></div>
          <Slider label="At the start" min={0} max={100} value={k.start} onChange={(n) => set((d) => { d.knobs[i].start = n; }, `start-${k.id}`)} /><Slider label="Clear at" min={0} max={100} value={k.answer} onChange={(n) => set((d) => { d.knobs[i].answer = n; }, `answer-${k.id}`)} /></li>)}</ul>
        <button className="btn-line mt-2 w-full" disabled={p.knobs.length >= 3} onClick={() => set((d) => { d.knobs.push({ id: uniqueId('knob', d.knobs.map((x) => x.id)), label: 'Volume', start: 10, answer: 60 }); })}>Add a control</button></div>
      <Field label="What can be heard, one line each"><Text area rows={6} value={p.lines.join('\n')} onChange={(v) => set((d) => { d.lines = v.split('\n').slice(0, 8).map((l) => l.slice(0, 160) || ' '); }, 'lines')} /></Field>
      <UploadButton kind="audio" label={p.sound ? 'Replace the recording' : 'Add a recording'} onUploaded={(s) => set((d) => { d.sound = s; })} />
    </>
  );
}
function TellFields({ p, set }: { p: TellPuzzle; set: Set<TellPuzzle> }) {
  return (
    <>
      {p.steps.map((s, i) => <div key={s.id} className={box}>
        <div className="flex items-center justify-between text-xs text-mist">Step {i + 1}<Remove label={`Remove step ${i + 1}`} disabled={p.steps.length < 2} onClick={() => set((d) => { d.steps.splice(i, 1); })} /></div>
        <Text aria-label="Time or name" placeholder="A time or a name" maxLength={30} value={s.label} onChange={(v) => set((d) => { d.steps[i].label = v; }, `label-${s.id}`)} />
        <Text area rows={3} aria-label="Question" maxLength={400} value={s.text} onChange={(v) => set((d) => { d.steps[i].text = v || ' '; }, `text-${s.id}`)} />
        {s.choices.map((c, k) => <div key={k} className="space-y-1.5 border-l-2 border-line pl-2">
          <div className="flex items-center gap-1.5"><input type="radio" name={`${p.id}-${s.id}`} aria-label="This one is right" className="accent-brass" checked={c.right} onChange={() => set((d) => { d.steps[i].choices.forEach((x, n) => { x.right = n === k; }); })} /><Text aria-label="Answer" maxLength={160} value={c.text} onChange={(v) => set((d) => { d.steps[i].choices[k].text = v || ' '; }, `c-${s.id}-${k}`)} /><Remove label="Remove this answer" disabled={s.choices.length < 3 || c.right} onClick={() => set((d) => { d.steps[i].choices.splice(k, 1); })} /></div>
          <Text area rows={2} aria-label="What is said to it" placeholder={c.right ? 'Said when it is chosen' : 'Why it is wrong'} maxLength={300} value={c.reply} onChange={(v) => set((d) => { d.steps[i].choices[k].reply = v; }, `r-${s.id}-${k}`)} /></div>)}
        <div className="flex flex-wrap gap-2"><button className="btn-line h-7 px-2 text-xs" disabled={s.choices.length >= 5} onClick={() => set((d) => { d.steps[i].choices.push({ text: 'Another answer', right: false, reply: '' }); })}>Add answer</button><UploadButton compact kind="image" label={s.image ? 'Replace picture' : 'Add picture'} onUploaded={(src) => set((d) => { d.steps[i].image = src; })} /></div>
      </div>)}
      <button className="btn-line w-full" disabled={p.steps.length >= 12} onClick={() => set((d) => { d.steps.push({ id: uniqueId('step', d.steps.map((x) => x.id)), label: '', text: 'And then?', choices: [{ text: 'This', right: true, reply: '' }, { text: 'That', right: false, reply: '' }] }); })}>Add a step</button>
    </>
  );
}
