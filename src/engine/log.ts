import type { LevelDefinition } from '../types/level.schema';

/** One thing the player has been told or shown. Only words that are said are kept as they are; the rest is looked up in the room. */
type What =
  | { kind: 'said'; text: string; speaker?: string }
  /** A page of a note, or a step that the player worked out. */
  | { kind: 'page'; of: string; page: number }
  | { kind: 'tape' | 'item' | 'clue' | 'door' | 'chapter'; of: string };
/** With the place where the player was at the time. */
export type Seen = What & { viewId: string };

const keyOf = (s: What) => (s.kind === 'said' ? `said ${s.speaker ?? ''}: ${s.text}` : s.kind === 'page' ? `page ${s.of} ${s.page}` : `${s.kind} ${s.of}`);

/** Adds what is new, in the order it happened. Anything seen before stays where it was. */
export function remember(log: Seen[], viewId: string, seen: What[]): Seen[] {
  const had = new Set(log.map(keyOf));
  const fresh = seen.filter((s) => { const k = keyOf(s); if (had.has(k)) return false; had.add(k); return true; });
  return fresh.length ? [...log, ...fresh.map((s) => ({ ...s, viewId }))] : log;
}

/** Whether the room still has what this is about. */
const exists = (s: Seen, level: LevelDefinition): boolean => {
  switch (s.kind) {
    case 'said': return true;
    case 'page': return level.puzzles.some((p) => p.id === s.of && !!(p.type === 'note' ? p.pages[s.page] : p.type === 'tell' && p.steps[s.page]));
    case 'tape': return level.puzzles.some((p) => p.id === s.of && p.type === 'tune');
    case 'item': return level.items.some((i) => i.id === s.of);
    case 'clue': return level.journal.clues.some((c) => c.id === s.of);
    case 'door': return !!level.map?.doors.some((d) => d.id === s.of);
    case 'chapter': return level.chapters.some((c) => c.id === s.of);
  }
};

/** Reads a saved log. Rooms get corrected after people start them, so words and things that are gone from the room are dropped. */
export function restoreLog(raw: unknown, level: LevelDefinition): Seen[] {
  if (!Array.isArray(raw)) return [];
  const words = new Set<string>();
  JSON.stringify(level, (_, v) => { if (typeof v === 'string') words.add(v); return v; });
  const log: Seen[] = [], had = new Set<string>();
  for (const x of raw as Record<string, unknown>[]) {
    if (!x || typeof x !== 'object' || typeof x.viewId !== 'string') continue;
    const viewId = x.viewId;
    let s: Seen;
    if (x.kind === 'said') {
      if (typeof x.text !== 'string' || !words.has(x.text)) continue;
      s = { kind: 'said', text: x.text, ...(typeof x.speaker === 'string' && { speaker: x.speaker }), viewId };
    } else if (typeof x.of !== 'string') continue;
    else if (x.kind === 'page') { if (typeof x.page !== 'number') continue; s = { kind: 'page', of: x.of, page: x.page, viewId }; }
    else if (x.kind === 'tape' || x.kind === 'item' || x.kind === 'clue' || x.kind === 'door' || x.kind === 'chapter') s = { kind: x.kind, of: x.of, viewId };
    else continue;
    if (exists(s, level) && !had.has(keyOf(s))) { had.add(keyOf(s)); log.push(s); }
  }
  return log;
}

export interface Stretch { place: string; seen: Seen[] }
/** The log in stretches, one for each time the player went somewhere else. */
export function stretches(log: Seen[], level: LevelDefinition): Stretch[] {
  const out: Stretch[] = [];
  for (const s of log) {
    if (!exists(s, level)) continue;
    const place = level.views.find((v) => v.id === s.viewId)?.name ?? '';
    if (out.at(-1)?.place === place) out.at(-1)!.seen.push(s); else out.push({ place, seen: [s] });
  }
  return out;
}
