import { ArrowDown, ArrowUp, Eye, EyeOff, Flag, Image, PenTool, ZoomIn } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Hotspot, Layer, View } from '../types/level.schema';
import { uniqueId } from '../engine/edit';
import { ask } from '../ui/Ask';
import { useEditorStore } from '../store/useEditorStore';
import { useGameStore } from '../store/useGameStore';
import { AddButton, DeleteButton, Field, ImageField, Num, Section, Select, Slider, Text, UploadButton } from './controls';
import { ConditionList, RuleList } from './Logic';

export function ListRow({ on, onClick, icon, label, note, children }: { on: boolean; onClick: () => void; icon?: ReactNode; label: string; note?: string; children?: ReactNode }) {
  return (
    <li className={`flex items-center rounded-md transition-colors ${on ? 'bg-brass/18 text-brass-lit' : 'text-ivory hover:bg-white/6'}`}>
      <button className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left text-[13px]" aria-current={on} onClick={onClick}>{icon && <span className="shrink-0 text-mist [&>svg]:size-4">{icon}</span>}<span className="truncate">{label}</span>{note && <span className="ml-auto shrink-0 text-xs text-mist">{note}</span>}</button>
      {children}
    </li>
  );
}
const useView = () => useGameStore((s) => s.level!.views.find((v) => v.id === s.play.viewId) ?? s.level!.views[0]);
export const goToView = (id: string) => useGameStore.setState((g) => ({ play: { ...g.play, viewId: id }, zoom: { x: 50, y: 50, dir: 'turn' } }));

/** Art that is not 16:9 is centred at its own proportions instead of being stretched. */
async function fitRect(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise<HTMLImageElement>((ok, no) => { const i = new window.Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    const ar = im.naturalWidth / im.naturalHeight / (16 / 9);
    if (!Number.isFinite(ar) || Math.abs(ar - 1) < 0.03) return undefined;
    const h = ar > 1 ? 60 / ar : 60, w = h * ar;
    return { x: (100 - w) / 2, y: (100 - h) / 2, w, h };
  } catch { return undefined; } finally { URL.revokeObjectURL(url); }
}

export function SceneList() {
  const level = useGameStore((s) => s.level)!, view = useView();
  const { selection, select, drawing, setDrawing, edit, editView, hidden, toggleHidden } = useEditorStore();
  const addView = () => {
    const id = uniqueId('view', level.views.map((v) => v.id));
    edit((l) => { const from = l.views.find((v) => v.id === view.id)!; l.views.push({ ...structuredClone(from), id, name: `View ${l.views.length + 1}`, kind: 'room', parentId: undefined, nav: {}, hotspots: [], layers: [{ ...structuredClone(from.layers[0]), states: [] }] }); });
    goToView(id); select({ kind: 'view', id });
  };
  const addLayer = async (src: string, file: File) => {
    const rect = await fitRect(file), id = uniqueId(file.name.replace(/\.[^.]+$/, ''), view.layers.map((l) => l.id));
    editView((v) => { v.layers.push({ id, name: file.name.replace(/\.[^.]+$/, '').slice(0, 60), depth: 'midground', src, parallax: 16, opacity: 1, visible: true, states: [], rect }); });
    select({ kind: 'layer', id });
  };
  const move = (i: number, d: number) => editView((v) => { const [l] = v.layers.splice(i, 1); v.layers.splice(i + d, 0, l); });
  return (
    <>
      <Section title="Views" action={<AddButton label="View" onClick={addView} />}>
        <ul>{level.views.map((v) => <ListRow key={v.id} on={v.id === view.id && (!selection || selection.kind === 'view')} label={v.name} icon={v.id === level.startView ? <Flag className="!text-brass" /> : v.kind === 'closeup' ? <ZoomIn /> : <Image />} note={v.kind === 'closeup' ? 'close-up' : undefined} onClick={() => { goToView(v.id); select({ kind: 'view', id: v.id }); }} />)}</ul>
      </Section>
      <Section title="Layers" action={<UploadButton compact kind="image" label="Add layer" onUploaded={addLayer} />}>
        <ul>{view.layers.map((l, i) => (
          <ListRow key={l.id} on={selection?.kind === 'layer' && selection.id === l.id} label={l.name} note={l.depth.replace('ground', '')} onClick={() => select({ kind: 'layer', id: l.id })}>
            <button className="icon-btn !size-6" aria-label={`Move ${l.name} back`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={12} /></button>
            <button className="icon-btn !size-6" aria-label={`Move ${l.name} forward`} disabled={i === view.layers.length - 1} onClick={() => move(i, 1)}><ArrowDown size={12} /></button>
            <button className="icon-btn !size-7" aria-label={hidden.has(l.id) ? `Show ${l.name}` : `Hide ${l.name} while editing`} onClick={() => toggleHidden(l.id)}>{hidden.has(l.id) ? <EyeOff size={14} /> : <Eye size={14} />}</button>
          </ListRow>
        ))}</ul>
      </Section>
      <Section title="Hotspots" action={<AddButton label="Draw" onClick={() => setDrawing(!drawing)} />}>
        {view.hotspots.length ? <ul>{view.hotspots.map((h) => <ListRow key={h.id} on={selection?.kind === 'hotspot' && selection.id === h.id} label={h.label} icon={<PenTool />} onClick={() => select({ kind: 'hotspot', id: h.id })} />)}</ul>
          : <p className="text-[13px] text-mist">Nothing to click here yet. Choose Draw, then click around an object on the stage.</p>}
      </Section>
    </>
  );
}

export function SceneInspector() {
  const selection = useEditorStore((s) => s.selection), view = useView();
  if (selection?.kind === 'layer') { const l = view.layers.find((x) => x.id === selection.id); if (l) return <LayerInspector key={l.id} layer={l} view={view} />; }
  if (selection?.kind === 'hotspot') { const h = view.hotspots.find((x) => x.id === selection.id); if (h) return <HotspotInspector key={h.id} hotspot={h} view={view} />; }
  return <ViewInspector key={view.id} view={view} />;
}

function ViewInspector({ view }: { view: View }) {
  const level = useGameStore((s) => s.level)!, { edit, editView, select } = useEditorStore();
  const others = [['', 'Nowhere'] as const, ...level.views.filter((v) => v.id !== view.id).map((v) => [v.id, v.name] as const)];
  const nav = (d: 'left' | 'right' | 'back') => (t: string) => editView((v) => { if (t) v.nav[d] = t; else delete v.nav[d]; });
  const light = (k: keyof View['lighting']) => (n: number) => editView((v) => { v.lighting[k] = n; }, `light-${k}`);
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  return (
    <>
      <Section title="View">
        <div className="space-y-3">
          <Field label="Name"><Text value={view.name} maxLength={80} onChange={(n) => editView((v) => { v.name = n; }, 'view-name')} /></Field>
          <Field label="Kind"><Select value={view.kind} options={[['room', 'Room'], ['closeup', 'Close-up']]} onChange={(k) => editView((v) => { v.kind = k; if (k === 'closeup') v.parentId ??= level.views.find((x) => x.id !== v.id)?.id; else delete v.parentId; })} /></Field>
          {level.startView === view.id ? <p className="flex items-center gap-2 text-[13px] text-brass-lit"><Flag size={14} />Players start here</p> : <button className="btn-line w-full" onClick={() => edit((l) => { l.startView = view.id; })}><Flag size={14} />Start the game here</button>}
        </div>
      </Section>
      <Section title="Where the arrows lead">
        <div className="space-y-3">
          {view.kind === 'closeup' ? <Field label="Step back to"><Select value={view.parentId ?? ''} options={others} onChange={(t: string) => editView((v) => { if (t) v.parentId = t; else delete v.parentId; })} /></Field>
            : <><Field label="Left"><Select value={view.nav.left ?? ''} options={others} onChange={nav('left')} /></Field><Field label="Right"><Select value={view.nav.right ?? ''} options={others} onChange={nav('right')} /></Field><Field label="Turn around"><Select value={view.nav.back ?? ''} options={others} onChange={nav('back')} /></Field></>}
        </div>
      </Section>
      <Section title="Atmosphere">
        <div className="space-y-4"><Slider label="Vignette" min={0} max={1} step={0.05} value={view.lighting.vignette} format={pct} onChange={light('vignette')} /><Slider label="Lamplight" min={0} max={1} step={0.05} value={view.lighting.warmth} format={pct} onChange={light('warmth')} /><Slider label="Dust" min={0} max={1} step={0.05} value={view.lighting.dust} format={pct} onChange={light('dust')} /></div>
      </Section>
      <Section title="When the player comes in"><p className="mb-2 text-[13px] text-mist">Change something while they were away. Not used at the very start of the game.</p><RuleList value={view.onEnter} onChange={(r) => editView((v) => { v.onEnter = r; }, 'enter')} /></Section>
      <div className="p-4"><DeleteButton label="Delete view" disabled={level.views.length < 2} onClick={async () => { if (!(await ask({ title: `Delete "${view.name}"?`, body: 'Its layers and hotspots go with it. You can undo this.', confirm: 'Delete view', danger: true }))) return; edit((l) => { l.views = l.views.filter((v) => v.id !== view.id); }); select(null); }} /></div>
    </>
  );
}

function LayerInspector({ layer, view }: { layer: Layer; view: View }) {
  const { editView, select } = useEditorStore();
  const set = (fn: (l: Layer) => void, key?: string) => editView((v) => { const l = v.layers.find((x) => x.id === layer.id); if (l) fn(l); }, key && `${layer.id}-${key}`);
  const r = layer.rect;
  return (
    <>
      <Section title="Layer">
        <div className="space-y-3">
          <Field label="Name"><Text value={layer.name} maxLength={80} onChange={(n) => set((l) => { l.name = n; }, 'name')} /></Field>
          <ImageField label="Image" src={layer.src} onChange={(p) => set((l) => { l.src = p; })} />
          <Field label="Depth"><Select value={layer.depth} options={[['background', 'Background'], ['midground', 'Midground'], ['foreground', 'Foreground']]} onChange={(d) => set((l) => { l.depth = d; })} /></Field>
          <Slider label="Parallax" min={-80} max={80} value={layer.parallax} format={(n) => `${n} px`} onChange={(n) => set((l) => { l.parallax = n; }, 'parallax')} />
          <Slider label="Opacity" min={0} max={1} step={0.05} value={layer.opacity} format={(n) => `${Math.round(n * 100)}%`} onChange={(n) => set((l) => { l.opacity = n; }, 'opacity')} />
          <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" className="size-4 accent-brass" checked={layer.visible} onChange={(e) => set((l) => { l.visible = e.target.checked; })} />Visible at the start</label>
          <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" className="size-4 accent-brass" checked={!r} onChange={(e) => set((l) => { if (e.target.checked) delete l.rect; else l.rect = { x: 25, y: 25, w: 50, h: 50 }; })} />Fill the stage</label>
          {r && <div className="grid grid-cols-2 gap-2">{([['x', 'Left %'], ['y', 'Top %'], ['w', 'Width %'], ['h', 'Height %']] as const).map(([k, t]) => <Num key={k} label={t} value={r[k]} min={k === 'w' || k === 'h' ? 0.5 : -20} max={k === 'w' || k === 'h' ? 200 : 120} onChange={(n) => set((l) => { if (l.rect) l.rect[k] = n; }, `rect-${k}`)} />)}</div>}
        </div>
      </Section>
      <Section title="Changes with the story" action={<AddButton label="State" onClick={() => set((l) => { l.states.push({ when: [{ type: 'flagEquals', flag: 'new_flag', value: true }], src: l.src }); })} />}>
        {layer.states.length === 0 && <p className="text-[13px] text-mist">Swap this image or hide it when something happens, like a door opening once a flag is on.</p>}
        <div className="space-y-3">
          {layer.states.map((s, i) => {
            const st = (fn: (x: Layer['states'][number]) => void) => set((l) => fn(l.states[i]));
            return (
              <div key={i} className="space-y-3 rounded-lg border border-line bg-raised/60 p-2.5">
                <ConditionList value={s.when} onChange={(w) => (w.length ? st((x) => { x.when = w; }) : set((l) => { l.states.splice(i, 1); }))} />
                <ImageField label="Show this image" src={s.src ?? layer.src} onChange={(p) => st((x) => { x.src = p; })} />
                <Field label="Visibility"><Select value={s.visible === undefined ? 'same' : s.visible ? 'show' : 'hide'} options={[['same', 'No change'], ['show', 'Show the layer'], ['hide', 'Hide the layer']]} onChange={(v) => st((x) => { if (v === 'same') delete x.visible; else x.visible = v === 'show'; })} /></Field>
                <button className="text-xs text-mist hover:text-oxblood" onClick={() => set((l) => { l.states.splice(i, 1); })}>Remove state</button>
              </div>
            );
          })}
        </div>
      </Section>
      <div className="p-4"><DeleteButton label="Delete layer" disabled={view.layers.length < 2} onClick={() => { editView((v) => { v.layers = v.layers.filter((l) => l.id !== layer.id); }); select(null); }} /></div>
    </>
  );
}

function HotspotInspector({ hotspot, view }: { hotspot: Hotspot; view: View }) {
  const { editView, select } = useEditorStore();
  const set = (fn: (h: Hotspot) => void, key?: string) => editView((v) => { const h = v.hotspots.find((x) => x.id === hotspot.id); if (h) fn(h); }, key && `${hotspot.id}-${key}`);
  return (
    <>
      <Section title="Hotspot">
        <div className="space-y-3">
          <Field label="Label" hint="Shown when the player points at it"><Text value={hotspot.label} maxLength={80} onChange={(n) => set((h) => { h.label = n; }, 'label')} /></Field>
          <Field label="Cursor"><Select value={hotspot.cursor} options={[['inspect', 'Magnifying glass'], ['grab', 'Hand'], ['gear', 'Gear'], ['navigate', 'Footsteps'], ['talk', 'Speech bubble']]} onChange={(c) => set((h) => { h.cursor = c; })} /></Field>
          <Field label="Sign" hint="Always on show, for a way out that is easy to miss"><Text value={hotspot.signpost ?? ''} maxLength={40} placeholder="None" onChange={(t) => set((h) => { if (t) h.signpost = t; else delete h.signpost; }, 'signpost')} /></Field>
          <Field label="Moves with layer"><Select value={hotspot.layerId ?? ''} options={[['', 'Background'], ...view.layers.map((l) => [l.id, l.name] as const)]} onChange={(l: string) => set((h) => { if (l) h.layerId = l; else delete h.layerId; })} /></Field>
        </div>
      </Section>
      <Section title="When it is clicked"><RuleList value={hotspot.rules} onChange={(r) => set((h) => { h.rules = r; }, 'rules')} /></Section>
      <Section title="Only there if"><ConditionList empty="Always there" value={hotspot.visibleWhen} onChange={(c) => set((h) => { h.visibleWhen = c; }, 'visible')} /></Section>
      <div className="p-4"><DeleteButton label="Delete hotspot" onClick={() => { editView((v) => { v.hotspots = v.hotspots.filter((h) => h.id !== hotspot.id); }); select(null); }} /></div>
    </>
  );
}
