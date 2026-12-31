import { describe, expect, it } from 'vitest';
import { parseLevel, type MirrorsPuzzle } from '../types/level.schema';
import { applyActions, endingFor, initialPlay, knownPeople, reportPages, speakerFace } from './logic';
import { mirrorAnswer, sluiceMoves, traceLight, turnGate } from './solve';

const gates = [{ id: 'fish', label: 'Fish', change: -5 }, { id: 'turtle', label: 'Turtle', change: -3 }, { id: 'croc', label: 'Crocodile', change: 4 }];
const tank = (start: number, goal: number) => ({ id: 'tank', type: 'sluice', title: 'Tank', start, goal, max: 12, gates });
const board = { cols: 4, rows: 3, source: { col: 0, row: 2, dir: 'right' as const }, target: { col: 3, row: 0, label: '' }, mirrors: [{ id: 'a', col: 2, row: 2, turned: true }, { id: 'b', col: 2, row: 0, turned: true }], walls: [] as { col: number; row: number }[] };
const mirrors = (extra = {}) => ({ id: 'moon', type: 'mirrors', title: 'Moon', ...board, ...extra });
const room = (puzzle: object, extra = {}) => ({ schemaVersion: 1, id: 'r', title: 'R', startView: 'v', puzzles: [puzzle], views: [{ id: 'v', name: 'V', layers: [{ id: 'bg', name: 'Wall', depth: 'background', src: 'assets/images/a.svg' }] }], ...extra });

describe('water gates', () => {
  it('will not overflow or run dry', () => { expect(turnGate({ max: 12 }, 10, 4)).toBeNull(); expect(turnGate({ max: 12 }, 2, -3)).toBeNull(); expect(turnGate({ max: 12 }, 8, 4)).toBe(12); expect(turnGate({ max: 12 }, 3, -3)).toBe(0); });
  it('knows the shortest way', () => { const p = { start: 7, goal: 8, max: 12, gates }; expect(sluiceMoves(p)).toEqual(['turtle', 'croc']); expect(sluiceMoves({ ...p, start: 12, goal: 5 })).toHaveLength(4); });
  it('refuses a tank nobody can solve', () => {
    expect(parseLevel(room(tank(12, 7))).ok).toBe(true);
    expect(parseLevel(room(tank(7, 7))).ok).toBe(false);
    expect(parseLevel(room({ ...tank(12, 7), gates: [{ id: 'a', label: 'A', change: -2 }, { id: 'b', label: 'B', change: 2 }] })).ok).toBe(false);
  });
});
describe('mirrors', () => {
  it('bends the light and stops it at a wall', () => {
    expect(traceLight(board as MirrorsPuzzle, []).lit).toBe(true);
    expect(traceLight(board as MirrorsPuzzle, ['a']).lit).toBe(false);
    expect(traceLight({ ...board, walls: [{ col: 2, row: 1 }] } as MirrorsPuzzle, []).lit).toBe(false);
  });
  it('comes to an end when the light goes round in a ring', () => {
    const ring = { ...board, cols: 4, rows: 4, source: { col: 1, row: 0, dir: 'right' as const }, target: { col: 0, row: 3, label: '' }, mirrors: [{ id: 'a', col: 2, row: 0, turned: true }, { id: 'b', col: 2, row: 2, turned: false }, { id: 'c', col: 1, row: 2, turned: true }, { id: 'd', col: 1, row: 1, turned: false }] };
    expect(traceLight(ring as MirrorsPuzzle, ['a', 'c']).path.length).toBeLessThan(40);
  });
  it('refuses a board that is solved already, or never can be', () => {
    expect(mirrorAnswer(board)).toEqual([]);
    expect(parseLevel(room(mirrors())).ok).toBe(true);
    expect(parseLevel(room(mirrors({ mirrors: board.mirrors.map((m) => ({ ...m, turned: false })) }))).ok).toBe(false);
    expect(parseLevel(room(mirrors({ walls: [{ col: 2, row: 1 }] }))).ok).toBe(false);
    expect(parseLevel(room(mirrors({ walls: [{ col: 9, row: 1 }] }))).ok).toBe(false);
  });
});
describe('things the player learns', () => {
  const when = [{ type: 'flagEquals', flag: 'known', value: true }];
  const r = parseLevel(room(tank(12, 7), { flags: { known: false }, journal: { people: [{ id: 'p', name: 'A stranger', role: 'Guest', portrait: 'assets/images/a.svg', later: [{ when, name: 'The heir', portrait: 'assets/images/b.svg' }] }, { id: 'q', name: 'The cook', known: false, portrait: 'assets/images/c.svg' }] }, victory: { title: 'Out', text: 'x', endings: [{ id: 'e', when, title: 'Out, and wiser' }], report: { pages: [{ id: 'a', heading: 'How it began', text: 'x' }, { id: 'b', heading: 'What you learnt', when, text: 'y' }] } } }));
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  const before = initialPlay(r.level), after = applyActions([{ type: 'setFlag', flag: 'known', value: true }], before, r.level).state;
  it('changes a page in the journal', () => { expect(knownPeople(r.level, before)[0].name).toBe('A stranger'); expect(knownPeople(r.level, after)[0]).toMatchObject({ name: 'The heir', role: 'Guest' }); });
  it('shows the face that goes with the name by now', () => {
    const face = (s: typeof before, name: string) => speakerFace(r.level, s, name);
    expect([face(before, 'A stranger'), face(before, 'The heir'), face(after, 'The heir')]).toEqual(['assets/images/a.svg', undefined, 'assets/images/b.svg']);
    expect([face(before, 'The cook'), face(before, 'Nobody')]).toEqual(['assets/images/c.svg', undefined]);
  });
  it('changes how it ends', () => { expect(endingFor(r.level, before).title).toBe('Out'); expect(endingFor(r.level, after).title).toBe('Out, and wiser'); });
  it('only tells the parts of the story that happened', () => {
    expect(r.level.victory.report?.title).toBe('What really happened');
    expect(reportPages(r.level, before).map((p) => p.id)).toEqual(['a']); expect(reportPages(r.level, after).map((p) => p.id)).toEqual(['a', 'b']);
  });
  it('refuses a report about things that are not in the room', () => {
    const page = { id: 'a', heading: 'x', text: 'y' }, bad = (pages: object[]) => parseLevel(room(tank(12, 7), { victory: { title: 'Out', report: { pages } } })).ok;
    expect(bad([page])).toBe(true); expect(bad([])).toBe(false); expect(bad([page, page])).toBe(false);
    expect(bad([{ ...page, when: [{ type: 'hasItem', itemId: 'nothing' }] }])).toBe(false);
  });
});
