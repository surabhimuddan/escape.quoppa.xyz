import { DoorOpen, Map as MapIcon, Square } from 'lucide-react';
import { uniqueId } from '../engine/edit';
import { useEditorStore } from '../store/useEditorStore';
import { useGameStore } from '../store/useGameStore';
import type { Door, HousePlan, MapRoom, Point } from '../types/level.schema';
import { ask } from '../ui/Ask';
import { Plan } from '../player/HouseMap';
import { AddButton, DeleteButton, Field, ImageField, Num, Section, Select, Text, UploadButton } from './controls';
import { PolygonCanvas } from './PolygonCanvas';
import { ConditionList } from './Logic';
import { ListRow } from './SceneTab';
import { useStageBox } from '../player/Stage';

const useMap = () => useGameStore((s) => s.level!).map;
const editMap = (fn: (m: HousePlan) => void, key?: string) => useEditorStore.getState().edit((l) => { if (l.map) fn(l.map); }, key);

export function MapList() {
  const map = useMap(), { selection, select, edit, drawing, setDrawing } = useEditorStore();
  if (!map) return (
    <Section title="Map">
      <p className="mb-3 text-[13px] text-mist">A plan of the building that players can open. Doors appear on it as they are found.</p>
      <button className="btn-line w-full" onClick={() => edit((l) => { l.map = { title: 'The plan', paper: 'aged', rooms: [], travel: false, doors: [] }; })}>Add a map</button>
    </Section>
  );
  const addDoor = () => { const id = uniqueId('door', map.doors.map((d) => d.id)); editMap((m) => { m.doors.push({ id, name: 'New door', x: 50, y: 50 }); }); select({ kind: 'door', id }); };
  return (
    <>
      <Section title="Map"><ul><ListRow on={!selection} label={map.title} icon={<MapIcon />} onClick={() => select(null)} /></ul></Section>
      <Section title="Rooms on the plan" action={<AddButton label={drawing ? 'Stop drawing' : 'Draw'} onClick={() => setDrawing(!drawing)} />}>
        {map.rooms.length ? <ul>{map.rooms.map((r) => <ListRow key={r.id} on={selection?.kind === 'map-room' && selection.id === r.id} label={r.name} icon={<Square />} onClick={() => select({ kind: 'map-room', id: r.id })} />)}</ul> : <p className="text-[13px] text-mist">Draw the outline of each room.</p>}
      </Section>
      <Section title="Doors" action={<AddButton label="Door" onClick={addDoor} />}>
        {map.doors.length ? <ul>{map.doors.map((d, i) => <ListRow key={d.id} on={selection?.kind === 'door' && selection.id === d.id} label={`${i + 1}. ${d.name}`} icon={<DoorOpen />} onClick={() => select({ kind: 'door', id: d.id })} />)}</ul> : <p className="text-[13px] text-mist">Add doors, then use the action "Mark door on the map" on a hotspot.</p>}
      </Section>
    </>
  );
}

export function MapCanvas() {
  const map = useMap(), { selection, select, drawing, setDrawing } = useEditorStore(), { assets } = useGameStore(), { ref, box } = useStageBox();
  const door = selection?.kind === 'door' ? selection.id : undefined;
  const place = (e: React.MouseEvent) => {
    const r = e.currentTarget.getBoundingClientRect(), at = (v: number, from: number, size: number) => Math.round(Math.min(100, Math.max(0, ((v - from) / size) * 100)) * 10) / 10;
    editMap((m) => { const d = m.doors.find((x) => x.id === door); if (d) { d.x = at(e.clientX, r.left, r.width); d.y = at(e.clientY, r.top, r.height); } });
  };
  const drawn = (polygon: Point[]) => { const id = uniqueId('room', map!.rooms.map((r) => r.id)); editMap((m) => { m.rooms.push({ id, name: 'New room', when: [], polygon, viewIds: [], secret: false }); }); select({ kind: 'map-room', id }); };
  return (
    <div ref={ref} className="absolute inset-0 grid place-items-center">
      {map ? (
        <div style={{ width: box.w }}>
          <Plan map={map} doors={map.doors.map((d) => d.id)} assets={assets} selected={door}>
            {door ? <button className="absolute inset-0 !cursor-crosshair" aria-label="Place the door here" data-testid="place-door" onClick={place} />
              : <PolygonCanvas shapes={map.rooms.map((r) => ({ id: r.id, label: r.name, polygon: r.polygon }))} selected={selection?.kind === 'map-room' ? selection.id : null} drawing={drawing}
                onSelect={(id) => select(id ? { kind: 'map-room', id } : null)} onCancel={() => setDrawing(false)} onDrawn={drawn}
                onChange={(id, polygon) => editMap((m) => { const r = m.rooms.find((x) => x.id === id); if (r) r.polygon = polygon; }, `plan-${id}`)}
                onDelete={(id) => { editMap((m) => { m.rooms = m.rooms.filter((r) => r.id !== id); }); select(null); }} />}
          </Plan>
        </div>
      ) : <p className="text-[13px] text-mist">This room has no map.</p>}
    </div>
  );
}

export function MapInspector() {
  const level = useGameStore((s) => s.level!), map = level.map, { selection, select, edit } = useEditorStore();
  if (!map) return <p className="p-6 text-center text-[13px] text-mist">Add a map to edit it.</p>;
  const door = selection?.kind === 'door' && map.doors.find((d) => d.id === selection.id), room = selection?.kind === 'map-room' && map.rooms.find((r) => r.id === selection.id);
  if (door) {
    const set = (fn: (d: Door) => void, k?: string) => editMap((m) => { const d = m.doors.find((x) => x.id === door.id); if (d) fn(d); }, k && `${door.id}-${k}`);
    return (
      <>
        <Section title={`Door ${map.doors.indexOf(door) + 1}`}><div className="space-y-3">
          <Field label="Name" hint="Click the plan to place it"><Text value={door.name} maxLength={60} onChange={(v) => set((d) => { d.name = v; }, 'name')} /></Field>
          <div className="grid grid-cols-2 gap-2"><Num label="Across" min={0} max={100} value={door.x} onChange={(n) => set((d) => { d.x = n; }, 'x')} /><Num label="Down" min={0} max={100} value={door.y} onChange={(n) => set((d) => { d.y = n; }, 'y')} /></div>
        </div></Section>
        <div className="p-4"><DeleteButton label="Delete door" onClick={async () => { if (!(await ask({ title: `Delete "${door.name}"?`, body: 'Rules that need it are removed too, and later doors move up a number. You can undo this.', confirm: 'Delete door', danger: true }))) return; editMap((m) => { m.doors = m.doors.filter((d) => d.id !== door.id); }); select(null); }} /></div>
      </>
    );
  }
  if (room) {
    const set = (fn: (r: MapRoom) => void, k?: string) => editMap((m) => { const r = m.rooms.find((x) => x.id === room.id); if (r) fn(r); }, k && `${room.id}-${k}`);
    return (
      <>
        <Section title="Room on the plan"><div className="space-y-3">
          <Field label="Name"><Text value={room.name} maxLength={40} onChange={(v) => set((r) => { r.name = v; }, 'name')} /></Field>
          <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" className="size-4 accent-brass" checked={room.secret} onChange={(e) => set((r) => { r.secret = e.target.checked; })} />Show a question mark until the player has been here</label>
          <fieldset><legend className="mb-1.5 text-xs font-medium text-mist">The player is here in</legend>
            {level.views.map((v) => <label key={v.id} className="flex items-center gap-2 py-0.5 text-[13px]"><input type="checkbox" className="size-4 accent-brass" checked={room.viewIds.includes(v.id)} onChange={(e) => set((r) => { r.viewIds = e.target.checked ? [...r.viewIds, v.id] : r.viewIds.filter((x) => x !== v.id); })} />{v.name}</label>)}
          </fieldset>
          <div><p className="mb-1.5 text-xs font-medium text-mist">On the plan while</p><ConditionList value={room.when} onChange={(when) => set((r) => { r.when = when; })} /></div>
        </div></Section>
        <div className="p-4"><DeleteButton label="Delete room from the plan" onClick={() => { editMap((m) => { m.rooms = m.rooms.filter((r) => r.id !== room.id); }); select(null); }} /></div>
      </>
    );
  }
  return (
    <>
      <Section title="Map"><div className="space-y-3">
        <Field label="Title"><Text value={map.title} maxLength={60} onChange={(v) => editMap((m) => { m.title = v; }, 'map-title')} /></Field>
        <Field label="Paper"><Select value={map.paper} options={[['aged', 'Old parchment'], ['spiral', 'Torn from a spiral notebook']]} onChange={(v) => editMap((m) => { m.paper = v; })} /></Field>
        <Field label="Doors people say there are" hint="Leave it empty to use the real number"><input type="number" min={1} max={200} className="field font-mono" value={map.doorTotal ?? ''} onChange={(e) => { const n = Math.round(e.target.valueAsNumber); editMap((m) => { if (n >= 1 && n <= 200) m.doorTotal = n; else delete m.doorTotal; }, 'map-total'); }} /></Field>
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" className="size-4 accent-brass" checked={map.travel} onChange={(e) => editMap((m) => { m.travel = e.target.checked; })} />Players can click a room they have been in to go there</label>
        {map.image ? <ImageField label="Drawing" src={map.image} onChange={(p) => editMap((m) => { m.image = p; })} /> : <UploadButton kind="image" label="Use my own drawing" onUploaded={(p) => editMap((m) => { m.image = p; })} />}
      </div></Section>
      <div className="p-4"><DeleteButton label="Delete map" onClick={async () => { if (!(await ask({ title: 'Delete the map?', body: 'Its doors and the rules that need them are removed too. You can undo this.', confirm: 'Delete map', danger: true }))) return; edit((l) => { delete l.map; }); select(null); }} /></div>
    </>
  );
}
