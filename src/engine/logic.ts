import type { Action, Condition, FlagValue, Hint, Hotspot, HousePlan, Layer, LevelDefinition, Person, PlacePuzzle, Rule, Task } from '../types/level.schema';

/** Everything a playthrough changes. The level definition itself is never mutated. */
export interface PlayState {
  viewId: string;
  inventory: string[];
  equipped: string | null;
  flags: Record<string, FlagValue>;
  solved: string[];
  found: Record<string, string[]>;
  /** Clues in the order they were found. */
  journal: string[];
  /** Doors marked on the map. */
  doors: string[];
  /** Which piece sits in which place, for each placing puzzle. */
  placed: Record<string, Record<string, string>>;
  chapter: string | null;
  /** Views the player has been in, for travelling by map. */
  visited: string[];
}

export interface Effects {
  dialogue: { text: string; speaker?: string }[];
  sounds: { src: string; volume?: number }[];
  gained: string[];
  clues: { id: string; quiet: boolean }[];
  doors: string[];
  chapter: string | null;
  openPuzzle: string | null;
  scare: { image?: string; sound?: string; seconds: number } | null;
  /** Somebody is there who was not there before. */
  dread: { sound?: string; seconds: number } | null;
  won: boolean;
}

export const initialPlay = (level: LevelDefinition): PlayState => ({
  viewId: level.startView, inventory: [], equipped: null, flags: { ...level.flags }, solved: [], found: {}, journal: [], doors: [], placed: {}, chapter: null, visited: [level.startView],
});

export function check(c: Condition, s: PlayState): boolean {
  switch (c.type) {
    case 'hasItem': return s.inventory.includes(c.itemId);
    case 'notHasItem': return !s.inventory.includes(c.itemId);
    case 'itemEquipped': return s.equipped === c.itemId && s.inventory.includes(c.itemId);
    // A flag nobody has set yet counts as false, so "is false" works without declaring it.
    case 'flagEquals': return (s.flags[c.flag] ?? false) === c.value;
    case 'puzzleSolved': return s.solved.includes(c.puzzleId);
    case 'clueFound': return s.journal.includes(c.clueId);
    case 'doorFound': return s.doors.includes(c.doorId);
    case 'doorsFound': return s.doors.length >= c.count;
  }
}
export const checkAll = (list: Condition[], s: PlayState) => list.every((c) => check(c, s));
export const matchRule = (rules: Rule[], s: PlayState) => rules.find((r) => checkAll(r.when, s));
export const isHotspotActive = (h: Hotspot, s: PlayState) => checkAll(h.visibleWhen, s);

export function resolveLayer(layer: Layer, s: PlayState) {
  const st = layer.states.find((x) => checkAll(x.when, s));
  return { src: st?.src ?? layer.src, opacity: st?.opacity ?? layer.opacity, visible: st?.visible ?? layer.visible };
}

export const goTo = (s: PlayState, viewId: string): PlayState => ({ ...s, viewId, visited: s.visited.includes(viewId) ? s.visited : [...s.visited, viewId] });
/** Where clicking this room on the map leads, if anywhere. */
/** The rooms on the plan at this point in the story. */
export const planRooms = (level: LevelDefinition, s: PlayState) => (level.map?.rooms ?? []).filter((r) => checkAll(r.when, s));
/** Whether there is a plan to look at. A plan whose rooms are all gone for now is not offered. */
export const hasPlan = (level: LevelDefinition, s: PlayState) => !!level.map && (!level.map.rooms.length || planRooms(level, s).length > 0);
export const travelTo = (level: LevelDefinition, s: PlayState, viewIds: string[]) => (level.map?.travel && !viewIds.includes(s.viewId) ? viewIds.find((v) => s.visited.includes(v)) : undefined);

/** Give the level too, and walking into another view also runs what that view does when somebody comes in. */
export function applyActions(actions: Action[], state: PlayState, level?: LevelDefinition): { state: PlayState; effects: Effects } {
  const s: PlayState = { ...state, inventory: [...state.inventory], flags: { ...state.flags }, journal: [...state.journal], doors: [...state.doors] };
  const effects: Effects = { dialogue: [], sounds: [], gained: [], clues: [], doors: [], chapter: null, openPuzzle: null, scare: null, dread: null, won: false };
  const apply = (list: Action[]) => { for (const a of list) {
    switch (a.type) {
      case 'giveItem':
        if (!s.inventory.includes(a.itemId)) { s.inventory.push(a.itemId); effects.gained.push(a.itemId); }
        break;
      case 'consumeItem':
        s.inventory = s.inventory.filter((i) => i !== a.itemId);
        if (s.equipped === a.itemId) s.equipped = null;
        break;
      case 'setFlag': s.flags[a.flag] = a.value; break;
      case 'navigateToView': Object.assign(s, goTo(s, a.viewId)); break;
      case 'openPuzzle': effects.openPuzzle = a.puzzleId; break;
      case 'showDialogue': effects.dialogue.push({ text: a.text, speaker: a.speaker }); break;
      case 'playSound': effects.sounds.push({ src: a.src, volume: a.volume }); break;
      case 'addClue':
        if (!s.journal.includes(a.clueId)) { s.journal.push(a.clueId); effects.clues.push({ id: a.clueId, quiet: !!a.quiet }); }
        break;
      case 'markDoor':
        if (!s.doors.includes(a.doorId)) { s.doors.push(a.doorId); effects.doors.push(a.doorId); }
        break;
      case 'startChapter': s.chapter = a.chapterId; effects.chapter = a.chapterId; break;
      case 'scare': effects.scare = { image: a.image, sound: a.sound, seconds: a.seconds }; break;
      case 'dread': effects.dread = { sound: a.sound, seconds: a.seconds }; break;
      case 'winGame': effects.won = true; break;
    }
  } };
  apply(actions);
  const entered = s.viewId !== state.viewId && level?.views.find((v) => v.id === s.viewId), rule = entered && matchRule(entered.onEnter, s);
  if (rule) apply(rule.then);
  return { state: s, effects };
}

/** Moves a piece. If it was already on the board and the new place is taken, the two swap. */
export function placePiece(board: Record<string, string>, piece: string, place: string | null): Record<string, string> {
  const next = { ...board }, from = Object.keys(next).find((k) => next[k] === piece);
  if (from) delete next[from];
  if (place) { const other = board[place]; if (from && from !== place && other) next[from] = other; next[place] = piece; }
  return next;
}

/** How many places hold a piece that is right for them. */
export const rightlyPlaced = (puzzle: PlacePuzzle, board: Record<string, string>) =>
  puzzle.places.filter((s) => board[s.id] === s.answer || s.accepts.includes(board[s.id])).length;

export const findCombination = (level: LevelDefinition, a: string, b: string) =>
  level.combinations.find(({ ingredients: [x, y] }) => (x === a && y === b) || (x === b && y === a));

/** The first step that is still open, and one that can be done right here before any other. */
export function currentHint(level: LevelDefinition, s: PlayState): Hint | undefined {
  const open = level.hints.filter((h) => !s.flags[h.requiredFlagNotSet] && checkAll(h.when, s));
  return open.find((h) => h.viewIds.includes(s.viewId)) ?? open[0];
}

export interface TaskLine { task: Task; done: boolean }
/** What there is to do in this place, and the next place with something left to do. */
export function taskList(level: LevelDefinition, s: PlayState): { here: TaskLine[]; next?: string; nextTask?: Task } {
  const listed = level.tasks.filter((t) => checkAll(t.when, s)).map((task) => ({ task, done: checkAll(task.done, s) }));
  const here = listed.filter((l) => l.task.viewIds.includes(s.viewId));
  const nextTask = listed.find((l) => !l.done && !l.task.viewIds.includes(s.viewId))?.task;
  return { here, next: nextTask?.viewIds[0], nextTask };
}

/** The first turn on the way to another place: an arrow, or the thing to click. Only ways that are open now count. */
export function wayTo(level: LevelDefinition, s: PlayState, target: string): { arrow?: 'left' | 'right' | 'back'; hotspotId?: string } | undefined {
  const seen = new Set([s.viewId]), queue: { at: string; first?: ReturnType<typeof wayTo> }[] = [{ at: s.viewId }];
  while (queue.length) {
    const { at, first } = queue.shift()!, v = level.views.find((x) => x.id === at);
    if (at === target) return first;
    if (!v) continue;
    const step = (to: string | undefined, how: ReturnType<typeof wayTo>) => { if (to && !seen.has(to)) { seen.add(to); queue.push({ at: to, first: first ?? how }); } };
    step(v.nav.left, { arrow: 'left' }); step(v.nav.right, { arrow: 'right' }); step(v.nav.back ?? (v.kind === 'closeup' ? v.parentId : undefined), { arrow: 'back' });
    for (const h of v.hotspots) { if (!checkAll(h.visibleWhen, s)) continue; for (const a of matchRule(h.rules, s)?.then ?? []) if (a.type === 'navigateToView') step(a.viewId, { hotspotId: h.id }); }
  }
}

/** Everyone the journal should list by now. */
export const knownPeople = (level: LevelDefinition, s: PlayState): Person[] =>
  level.journal.people.filter((p) => p.known || level.journal.clues.some((c) => c.personId === p.id && s.journal.includes(c.id))).map((p) => {
    const now = p.later.find((x) => checkAll(x.when, s));
    return now ? { ...p, name: now.name ?? p.name, role: now.role ?? p.role, about: now.about ?? p.about, portrait: now.portrait ?? p.portrait } : p;
  });
/** The picture beside somebody's words: the one that the journal has of them by now. */
export const speakerFace = (level: LevelDefinition, s: PlayState, name: string): string | undefined =>
  (knownPeople(level, s).find((p) => p.name === name) ?? level.journal.people.find((p) => p.name === name))?.portrait;
/** What the player knows so far, oldest first. */
export const storySoFar = (level: LevelDefinition, s: PlayState) => level.journal.story.filter((x) => checkAll(x.when, s));
/** How the story ends for this player. */
/** The pages of the report that fit how the room was played. */
export const reportPages = (level: LevelDefinition, s: PlayState) => (level.victory.report?.pages ?? []).filter((p) => checkAll(p.when, s));
export const endingFor = (level: LevelDefinition, s: PlayState): { title: string; text: string; image?: string } => level.victory.endings.find((e) => checkAll(e.when, s)) ?? level.victory;
export const hasJournal = (level: LevelDefinition) => level.journal.people.length + level.journal.clues.length > 0;

/** The last few strikes, up to where they still fit the start of the tune. */
export function strike(solution: string[], struck: string[], id: string): string[] {
  const next = [...struck, id];
  while (next.length && !next.every((x, i) => x === solution[i])) next.shift();
  return next;
}
export const hasScares = (level: LevelDefinition) => !!scareWord(level);
/** What the switch that softens them is called in this room. */
export const scareWord = (level: LevelDefinition): string => {
  const all = JSON.stringify([level.views, level.puzzles, level.combinations]);
  return all.includes('"type":"scare"') ? 'sudden scares' : all.includes('"type":"dread"') ? 'frightening moments' : '';
};

export const doorTotal = (map: HousePlan) => map.doorTotal ?? map.doors.length;

export const formatTime = (ms: number) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};
