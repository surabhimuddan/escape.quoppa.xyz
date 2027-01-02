import type { LevelDefinition } from '../types/level.schema';
import { restoreLog, type Seen } from './log';
import { initialPlay, type PlayState } from './logic';

/** Where a player got to in one room. */
export interface Progress {
  play: PlayState;
  elapsed: number;
  hintsUsed: Record<string, 1 | 2>;
  /** Clues written down but not read yet. */
  unread: string[];
  /** Everything the player has been told or shown, oldest first. */
  log: Seen[];
}

const VERSION = 1, name = (key: string) => `quoppa-progress:${key}`;
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

/** Fits saved progress to the room as it is today. Rooms get corrected after people start them, so anything that no longer exists is dropped and the rest is kept. */
export function restore(raw: unknown, level: LevelDefinition): Progress | null {
  const saved = obj(raw), p = obj(saved.play);
  if (saved.v !== VERSION || typeof p.viewId !== 'string') return null;
  const items = new Set(level.items.map((i) => i.id)), puzzles = new Map(level.puzzles.map((x) => [x.id, x]));
  const inventory = list(p.inventory).filter((i) => items.has(i));
  const flags = Object.fromEntries(Object.entries(obj(p.flags)).filter(([, v]) => ['boolean', 'number', 'string'].includes(typeof v))) as PlayState['flags'];
  const found = Object.entries(obj(p.found)).flatMap(([id, ids]) => {
    const z = puzzles.get(id);
    const parts = z?.type === 'clutter' ? z.targets : z?.type === 'rub' ? z.spots : z?.type === 'tell' ? z.steps : null;
    return parts ? [[id, list(ids).filter((t) => parts.some((x) => x.id === t))] as const] : [];
  });
  const placed = Object.entries(obj(p.placed)).flatMap(([id, board]) => {
    const z = puzzles.get(id);
    return z?.type === 'place' ? [[id, Object.fromEntries(Object.entries(obj(board)).filter(([s, x]) => z.places.some((y) => y.id === s) && z.pieces.some((y) => y.id === x)))] as const] : [];
  });
  const viewId = level.views.some((v) => v.id === p.viewId) ? p.viewId : level.startView;
  const journal = list(p.journal).filter((id) => level.journal.clues.some((c) => c.id === id));
  const hintIds = new Set(level.hints.map((hint) => hint.id));
  return {
    play: {
      viewId, visited: [...new Set([level.startView, ...list(p.visited).filter((id) => level.views.some((v) => v.id === id)), viewId])],
      inventory, flags: { ...level.flags, ...flags },
      equipped: typeof p.equipped === 'string' && inventory.includes(p.equipped) ? p.equipped : null,
      solved: list(p.solved).filter((id) => puzzles.has(id)), found: Object.fromEntries(found),
      journal, doors: list(p.doors).filter((id) => level.map?.doors.some((d) => d.id === id)),
      placed: Object.fromEntries(placed) as PlayState['placed'], chapter: level.chapters.some((c) => c.id === p.chapter) ? (p.chapter as string) : null,
    },
    elapsed: typeof saved.elapsed === 'number' && saved.elapsed >= 0 ? saved.elapsed : 0,
    hintsUsed: Object.fromEntries(Object.entries(obj(saved.hintsUsed)).filter(([id, v]) => hintIds.has(id) && (v === 1 || v === 2))) as Progress['hintsUsed'],
    unread: list(saved.unread).filter((id) => journal.includes(id)),
    log: restoreLog(saved.log, level),
  };
}

/** Turning around or picking something up to hold it is not progress worth keeping. */
export function hasStarted(play: PlayState, level: LevelDefinition): boolean {
  const from = initialPlay(level);
  return play.inventory.length > 0 || play.solved.length > 0 || play.journal.length > 0 || play.doors.length > 0 || !!play.chapter || Object.values(play.placed).some((b) => Object.keys(b).length > 0) || Object.values(play.found).some((f) => f.length > 0)
    || Object.entries(play.flags).some(([k, v]) => v !== (from.flags[k] ?? false));
}

// Storage can be blocked or full. The game still works, it just forgets.
export function readProgress(key: string, level: LevelDefinition): Progress | null {
  try { return restore(JSON.parse(localStorage.getItem(name(key)) ?? 'null'), level); } catch { return null; }
}
export function writeProgress(key: string, p: Progress): void {
  try { localStorage.setItem(name(key), JSON.stringify({ v: VERSION, ...p })); } catch { /* see above */ }
}
export function clearProgress(key: string): void {
  try { localStorage.removeItem(name(key)); } catch { /* see above */ }
}
