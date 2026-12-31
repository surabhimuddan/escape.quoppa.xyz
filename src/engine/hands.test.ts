import { describe, expect, it } from 'vitest';
import { parseLevel, type LevelDefinition } from '../types/level.schema';
import { applyActions, initialPlay, scareWord, storySoFar, taskList, wayTo } from './logic';
import { allFlags } from './edit';
import { mapAssets } from './refs';
import { clearness, startTurns } from './solve';

const on = (flag: string) => ({ type: 'flagEquals', flag, value: true });
const view = (id: string, extra = {}) => ({ id, name: id, layers: [{ id: 'bg', name: 'bg', depth: 'background', src: 'a.svg' }], ...extra });
const spot = { id: 'a', x: 20, y: 20, rx: 5, ry: 5 }, step = { id: 's', text: 'Who?', image: 't.webp', choices: [{ text: 'A', right: true }, { text: 'B', reply: 'No.' }] }, knob = { id: 'k', label: 'Speed', start: 10, answer: 60 };
const puzzles = {
  turn: { id: 'turn', type: 'turn', title: 'Turn', image: 'u.webp', crop: { x: 0, y: 8, w: 33 }, cols: 3, rows: 4 },
  rub: { id: 'rub', type: 'rub', title: 'Rub', image: 'r.webp', under: 'v.webp', spots: [spot] },
  tune: { id: 'tune', type: 'tune', title: 'Tune', knobs: [knob], lines: ['Hello'], sound: 'w.mp3' },
  tell: { id: 'tell', type: 'tell', title: 'Tell', steps: [step] },
};
const room = (p: unknown[], extra = {}) => ({ schemaVersion: 1, id: 'house', title: 'House', startView: 'hall', views: [view('hall')], puzzles: p, ...extra });
const ok = (x: unknown): LevelDefinition => { const r = parseLevel(x); if (!r.ok) throw new Error(JSON.stringify(r.errors)); return r.level; };

describe('puzzles played with the hands', () => {
  it('carry their pictures and sounds with them', () => {
    const seen: string[] = []; mapAssets(ok(room(Object.values(puzzles))), (s) => { seen.push(s); return s; });
    expect(seen).toEqual(expect.arrayContaining(['u.webp', 'r.webp', 'v.webp', 'w.mp3', 't.webp']));
  });
  it('refuse what cannot be played', () => {
    const bad = [{ ...puzzles.turn, crop: { x: 0, y: 40, w: 33 } }, { ...puzzles.turn, crop: { x: 80, y: 0, w: 33 } }, { ...puzzles.rub, spots: [spot, spot] }, { ...puzzles.tune, knobs: [{ ...knob, start: 55 }] }, { ...puzzles.tell, steps: [{ ...step, choices: [{ text: 'A' }, { text: 'B' }] }] }];
    expect(bad.map((p) => parseLevel(room([p])).ok)).toEqual(bad.map(() => false));
  });
  it('always start with something to do', () => {
    for (let rows = 2; rows <= 6; rows++) for (let cols = 2; cols <= 6; cols++) expect(startTurns({ cut: 'squares', cols, rows, rings: 4 }).filter((t) => t % 4 === 0).length).toBeLessThan((rows * cols) / 2);
    expect(startTurns({ cut: 'rings', cols: 3, rows: 3, rings: 6 }).every((t) => t % 12 !== 0)).toBe(true);
  });
  it('get clearer the closer the controls are', () => {
    const p = { knobs: [knob, { ...knob, id: 'l' }] };
    expect(clearness(p, [60, 60])).toBe(1); expect(clearness(p, [50, 60])).toBeGreaterThan(clearness(p, [30, 60])); expect(clearness(p, [0, 60])).toBe(0);
  });
});
describe('knowing where you are', () => {
  const go = (viewId: string) => [{ id: 'r', then: [{ type: 'navigateToView', viewId }] }], box = [{ x: 1, y: 1 }, { x: 9, y: 1 }, { x: 9, y: 9 }];
  const level = ok(room([], {
    flags: { open: false },
    views: [view('hall', { nav: { right: 'stairs' } }), view('stairs', { nav: { back: 'hall' }, hotspots: [{ id: 'door', label: 'Door', signpost: 'Attic', polygon: box, visibleWhen: [on('open')], rules: go('attic') }] }), view('attic', { nav: { back: 'stairs' }, onEnter: [{ id: 'm', then: [{ type: 'dread', sound: 'd.mp3' }] }] })],
    tasks: [{ id: 't', text: 'Look up', viewIds: ['attic'], done: [on('seen')] }],
    journal: { clues: [], story: [{ id: 'one', text: 'She left.' }, { id: 'two', when: [on('open')], text: 'She came back.' }] },
  }));
  const p = initialPlay(level), open = { ...p, flags: { ...p.flags, open: true } };
  it('finds the first turn, through ways that are open', () => {
    expect(wayTo(level, p, 'attic')).toBeUndefined(); expect(wayTo(level, open, 'attic')).toEqual({ arrow: 'right' });
    expect(wayTo(level, { ...open, viewId: 'stairs' }, 'attic')).toEqual({ hotspotId: 'door' }); expect(wayTo(level, { ...open, viewId: 'attic' }, 'hall')).toEqual({ arrow: 'back' });
    expect(taskList(level, open).nextTask?.text).toBe('Look up');
  });
  it('writes the story down as it is found out', () => { expect([p, open].map((s) => storySoFar(level, s).length)).toEqual([1, 2]); expect(allFlags(level)).toContain('open'); });
  it('lets somebody be there', () => {
    expect(applyActions([{ type: 'navigateToView', viewId: 'attic' }], open, level).effects.dread).toEqual({ sound: 'd.mp3', seconds: 6 });
    expect(scareWord(level)).toBe('frightening moments'); expect(parseLevel(room([], { journal: { story: [{ id: 'x', when: [{ type: 'hasItem', itemId: 'gone' }], text: 'x' }] } })).ok).toBe(false);
  });
});
