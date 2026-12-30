import { describe, expect, it } from 'vitest';
import { currentHint, initialPlay, taskList, type PlayState } from './logic';
import { pruneReferences } from './edit';
import { parseLevel, type LevelDefinition } from '../types/level.schema';

const place = (id: string) => ({ id, name: id, layers: [{ id: 'bg', name: 'bg', depth: 'background', src: 'a.svg' }] });
const on = (flag: string, value = true) => ({ type: 'flagEquals', flag, value });
const raw = {
  schemaVersion: 1, id: 'house', title: 'House', startView: 'hall', flags: { lamp: false, key: false, door: false },
  views: [place('hall'), place('cellar')],
  tasks: [
    { id: 'light', text: 'Light the lamp', viewIds: ['hall'], done: [on('lamp')] },
    { id: 'key', text: 'Find the key', viewIds: ['cellar'], when: [on('lamp')], done: [on('key')] },
    { id: 'door', text: 'Open the door', viewIds: ['hall'], when: [on('key')], done: [on('door')] },
  ],
  hints: [
    { id: 'h-lamp', requiredFlagNotSet: 'lamp', viewIds: ['hall'], nudgeText: 'Dark.', explicitSolutionText: 'Light it.' },
    { id: 'h-key', requiredFlagNotSet: 'key', viewIds: ['cellar'], nudgeText: 'Dig.', explicitSolutionText: 'Take it.' },
    { id: 'h-door', requiredFlagNotSet: 'door', when: [on('key')], nudgeText: 'Turn it.', explicitSolutionText: 'Open it.' },
  ],
  showcase: [{ viewId: 'cellar', flags: { lamp: true } }],
};
const ok = (x: unknown): LevelDefinition => { const r = parseLevel(x); if (!r.ok) throw new Error(JSON.stringify(r.errors)); return r.level; };
const level = ok(raw), at = (viewId: string, flags: PlayState['flags'] = {}): PlayState => ({ ...initialPlay(level), viewId, flags: { ...level.flags, ...flags } });

describe('the checklist', () => {
  const lines = (s: PlayState) => taskList(level, s).here.map((l) => `${l.task.id}${l.done ? ' done' : ''}`);
  it('lists what belongs to this place, once it is possible', () => {
    expect(lines(at('hall'))).toEqual(['light']);
    expect(lines(at('cellar'))).toEqual([]);
    expect(lines(at('cellar', { lamp: true }))).toEqual(['key']);
  });
  it('ticks lines off and keeps them', () => expect(lines(at('hall', { lamp: true, key: true }))).toEqual(['light done', 'door']));
  it('says where to go next', () => {
    expect(taskList(level, at('hall', { lamp: true })).next).toBe('cellar');
    expect(taskList(level, at('hall')).next).toBeUndefined();
    expect(taskList(level, at('hall', { lamp: true, key: true, door: true })).next).toBeUndefined();
  });
  it('refuses places that do not exist', () => {
    const r = parseLevel({ ...raw, tasks: [{ ...raw.tasks[0], viewIds: ['attic'] }], showcase: [{ viewId: 'attic' }] });
    expect(!r.ok && JSON.stringify(r.errors)).toContain('attic');
  });
  it('loses its lines with the place they were for', () => {
    const cut = structuredClone(level); cut.views = cut.views.filter((v) => v.id !== 'cellar');
    const left = pruneReferences(cut);
    expect([left.tasks.map((t) => t.id), left.showcase, left.hints.find((h) => h.id === 'h-key')?.viewIds]).toEqual([['light', 'door'], [], []]);
  });
});

describe('hints', () => {
  it('start with a step that can be done right here', () => {
    expect(currentHint(level, at('hall'))?.id).toBe('h-lamp');
    expect(currentHint(level, at('cellar'))?.id).toBe('h-key');
  });
  it('fall back to the first open step', () => expect(currentHint(level, at('cellar', { key: true }))?.id).toBe('h-lamp'));
  it('never show a finished step', () => expect(currentHint(level, at('hall', { lamp: true, key: true, door: true }))).toBeUndefined());
});
