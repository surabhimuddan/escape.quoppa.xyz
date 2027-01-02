import { describe, expect, it } from 'vitest';
import { parseLevel, type LevelDefinition } from '../types/level.schema';
import { remember, restoreLog, stretches, type Seen } from './log';

const view = (id: string, name: string, then: unknown[] = []) => ({ id, name, layers: [{ id: 'bg', name: 'bg', depth: 'background', src: 'a.png' }], hotspots: [{ id: 'h', label: 'H', polygon: [{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 9, y: 9 }], rules: [{ id: 'r', then }] }] });
const parsed = parseLevel({
  schemaVersion: 1, id: 't', title: 'T', startView: 'a', views: [view('a', 'Hall', [{ type: 'showDialogue', text: 'It is cold.' }, { type: 'showDialogue', speaker: 'Ada', text: 'It is cold.' }]), view('b', 'Cellar')],
  items: [{ id: 'key', name: 'Key', icon: 'k.png' }], puzzles: [{ id: 'letter', type: 'note', title: 'Letter', pages: [{ body: 'One.' }, { body: 'Two.' }] },
    { id: 'who', type: 'tell', title: 'Who', steps: [{ id: 's', text: 'Who?', choices: [{ text: 'Ada', right: true }, { text: 'Bo' }] }] }],
});
const level = (parsed as { level: LevelDefinition }).level;
const cold = { kind: 'said', text: 'It is cold.' } as const, ada = { ...cold, speaker: 'Ada' }, page = (n: number) => ({ kind: 'page', of: 'letter', page: n }) as const, key = { kind: 'item', of: 'key' } as const;

describe('the log', () => {
  it('knows the steps of a puzzle as it knows the pages of a note', () => expect(restoreLog([0, 1].map((n) => ({ kind: 'page', of: 'who', page: n, viewId: 'a' })), level)).toEqual([{ kind: 'page', of: 'who', page: 0, viewId: 'a' }]));
  it('keeps the order, and lists each thing once, where it was first seen', () => {
    let log = remember([], 'a', [cold, key]);
    log = remember(log, 'b', [cold, page(0), page(0)]);
    expect(log).toEqual([{ ...cold, viewId: 'a' }, { ...key, viewId: 'a' }, { ...page(0), viewId: 'b' }]);
    expect(remember(log, 'b', [cold, key])).toBe(log);
  });
  it('tells apart who said it, and which page it was', () => expect(remember([], 'a', [cold, ada, page(0), page(1)])).toHaveLength(4));
  it('starts a new stretch each time the player is somewhere else', () => {
    const log: Seen[] = [{ ...cold, viewId: 'a' }, { ...ada, viewId: 'a' }, { ...page(0), viewId: 'b' }, { ...key, viewId: 'a' }];
    expect(stretches(log, level).map((s) => [s.place, s.seen.length])).toEqual([['Hall', 2], ['Cellar', 1], ['Hall', 1]]);
  });
  it('comes back from a save as it was', () => { const log = remember([], 'a', [cold, ada, page(1), key]); expect(restoreLog(JSON.parse(JSON.stringify(log)), level)).toEqual(log); });
  it('drops words, pages and things that the room no longer has, and anything damaged', () => {
    const at = { viewId: 'a' };
    expect(restoreLog([{ ...at, kind: 'said', text: 'An old line.' }, { ...at, ...page(7) }, { ...at, kind: 'item', of: 'lamp' }, { ...at, kind: 'clue', of: 'x' }, { ...at, kind: 'ghost', of: 'key' }, { ...at, kind: 'page', of: 'letter', page: '0' }, { ...cold }, null, 3, { ...at, ...key }, { ...at, ...key }], level)).toEqual([{ ...at, ...key }]);
    for (const x of [undefined, null, 'x', {}]) expect(restoreLog(x, level)).toEqual([]);
  });
  it('copes with a place that is gone', () => expect(stretches(restoreLog([{ ...cold, viewId: 'attic' }], level), level)).toEqual([{ place: '', seen: [{ ...cold, viewId: 'attic' }] }]));
});
