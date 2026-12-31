import { describe, expect, it } from 'vitest';
import { levelSchema, parseLevel } from '../types/level.schema';
import { pruneReferences } from './edit';
import { applyActions, check, doorTotal, goTo, hasPlan, initialPlay, planRooms, travelTo } from './logic';
import { hasStarted, restore } from './progress';
import { mapAssets } from './refs';

const box = [{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 9, y: 9 }];
const raw = {
  schemaVersion: 1, id: 'm', title: 'M', startView: 'a',
  views: [{ id: 'a', name: 'A', layers: [{ id: 'bg', name: 'bg', depth: 'background', src: 'a.png' }], hotspots: [{ id: 'h', label: 'H', polygon: box, rules: [
    { id: '1', when: [{ type: 'doorsFound', count: 2 }], then: [{ type: 'winGame' }] }, { id: '2', when: [{ type: 'doorFound', doorId: 'side' }], then: [{ type: 'markDoor', doorId: 'front' }] }, { id: '3', when: [], then: [{ type: 'markDoor', doorId: 'side' }] }] }] }],
  map: { image: 'plan.png', doorTotal: 3, rooms: [{ id: 'hall', name: 'Hall', polygon: box, viewIds: ['a'] }], doors: [{ id: 'front', name: 'Front', x: 5, y: 5 }, { id: 'side', name: 'Side', x: 9, y: 5 }] },
};
const level = levelSchema.parse(raw), start = initialPlay(level);

describe('house map', () => {
  it('marks each door once and counts them', () => {
    const one = applyActions([{ type: 'markDoor', doorId: 'side' }], start), two = applyActions([{ type: 'markDoor', doorId: 'side' }, { type: 'markDoor', doorId: 'front' }], one.state);
    expect([start.doors, one.state.doors, two.effects.doors, two.state.doors]).toEqual([[], ['side'], ['front'], ['side', 'front']]);
    expect([start, one.state, two.state].map((s) => check({ type: 'doorsFound', count: 2 }, s))).toEqual([false, false, true]);
    expect([start, one.state].map((s) => check({ type: 'doorFound', doorId: 'side' }, s))).toEqual([false, true]);
  });
  it('can claim more doors than there are', () => { expect(doorTotal(level.map!)).toBe(3); expect(doorTotal({ ...level.map!, doorTotal: undefined })).toBe(2); });
  it('only travels to rooms the player has been in, and only if the room allows it', () => {
    const two = levelSchema.parse({ ...raw, views: [raw.views[0], { ...raw.views[0], id: 'b' }], map: { ...raw.map, travel: true } }), at = initialPlay(two), away = goTo(at, 'b');
    expect([travelTo(two, at, ['b']), travelTo(two, at, ['a']), travelTo(two, away, ['a']), travelTo(level, away, ['a'])]).toEqual([undefined, undefined, 'a', undefined]);
    expect(restore({ v: 1, play: { ...away, visited: ['b', 'gone'] }, elapsed: 0, hintsUsed: {} }, two)?.play.visited).toEqual(['a', 'b']);
  });
  it('changes the plan with the story', () => {
    const l = levelSchema.parse({ ...raw, map: { ...raw.map, rooms: [{ ...raw.map.rooms[0], when: [{ type: 'doorFound', doorId: 'side' }] }] } }), later = applyActions([{ type: 'markDoor', doorId: 'side' }], initialPlay(l)).state;
    expect([planRooms(l, initialPlay(l)).length, hasPlan(l, initialPlay(l)), planRooms(l, later).length, hasPlan(l, later), hasPlan(level, start)]).toEqual([0, false, 1, true, true]);
    expect(pruneReferences({ ...structuredClone(l), map: { ...structuredClone(l.map!), doors: [] } }).map!.rooms[0].when).toEqual([]);
    expect(parseLevel({ ...raw, map: { ...raw.map, rooms: [{ ...raw.map.rooms[0], when: [{ type: 'doorFound', doorId: 'gone' }] }] } }).ok).toBe(false);
  });
  it('explains broken references', () => {
    const r = parseLevel({ ...raw, map: { ...raw.map, doors: [raw.map.doors[0]], rooms: [{ ...raw.map.rooms[0], viewIds: ['attic'] }] } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.map((e) => e.message)).toEqual(expect.arrayContaining(['No door called "side"', 'No view called "attic"']));
  });
  it('stays valid when a door or the whole map is deleted', () => {
    const l = structuredClone(level); l.map!.doors = l.map!.doors.filter((d) => d.id !== 'side');
    expect(pruneReferences(l).views[0].hotspots[0].rules.map((r) => r.id)).toEqual(['1', '3']); expect(parseLevel(l).ok).toBe(true);
    delete l.map; expect(pruneReferences(l).views[0].hotspots[0].rules).toEqual([{ id: '3', when: [], then: [] }]); expect(parseLevel(l).ok).toBe(true);
  });
  it('is saved with the player, and exported with the room', () => {
    const play = { ...start, doors: ['side', 'gone'] };
    expect(hasStarted(play, level)).toBe(true);
    expect(restore({ v: 1, play, elapsed: 0, hintsUsed: {} }, level)?.play.doors).toEqual(['side']);
    const seen: string[] = []; mapAssets(level, (s) => { seen.push(s); return s; }); expect(seen).toContain('plan.png');
  });
  it('knows where the weather cannot be heard', () => {
    const wet = (notIn: string[]) => ({ ...raw, audio: { ambience: [{ src: 'rain.mp3', notIn }] } }), here = raw.views[0].id;
    expect(parseLevel(wet([here])).ok).toBe(true);
    expect(parseLevel(wet(['attic'])).ok).toBe(false);
    const l = levelSchema.parse(wet([here])); l.audio.ambience[0].notIn!.push('attic');
    expect(pruneReferences(l).audio.ambience[0].notIn).toEqual([here]);
  });
});
