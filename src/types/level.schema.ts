import { z } from 'zod';
import { mirrorAnswer, sluiceMoves, traceLight } from '../engine/solve';

/** Percentages of the stage. The stage is always 16:9, so rooms scale identically on every display. */
const pct = z.number().min(-20).max(120);
const id = z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/, 'Use letters, numbers, "-" and "_" only');
const asset = z.string().max(20_000_000);

export const pointSchema = z.object({ x: pct, y: pct });
export const flagValueSchema = z.union([z.boolean(), z.number(), z.string()]);

export const conditionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('hasItem'), itemId: id }),
  z.object({ type: z.literal('notHasItem'), itemId: id }),
  z.object({ type: z.literal('itemEquipped'), itemId: id }),
  z.object({ type: z.literal('flagEquals'), flag: id, value: flagValueSchema }),
  z.object({ type: z.literal('puzzleSolved'), puzzleId: id }),
  z.object({ type: z.literal('clueFound'), clueId: id }),
  z.object({ type: z.literal('doorFound'), doorId: id }),
  /** At least this many doors are marked on the map. */
  z.object({ type: z.literal('doorsFound'), count: z.number().int().min(1).max(200) }),
]);

export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('giveItem'), itemId: id }),
  z.object({ type: z.literal('consumeItem'), itemId: id }),
  z.object({ type: z.literal('setFlag'), flag: id, value: flagValueSchema }),
  z.object({ type: z.literal('navigateToView'), viewId: id }),
  z.object({ type: z.literal('openPuzzle'), puzzleId: id }),
  z.object({ type: z.literal('showDialogue'), text: z.string().max(1200), speaker: z.string().max(80).optional() }),
  z.object({ type: z.literal('playSound'), src: asset, volume: z.number().min(0).max(1).optional() }),
  /** Writes a clue in the journal. A quiet one is not announced, only marked as new. */
  z.object({ type: z.literal('addClue'), clueId: id, quiet: z.boolean().optional() }),
  /** Marks a door on the map. */
  z.object({ type: z.literal('markDoor'), doorId: id }),
  /** Shows the card that opens a chapter. */
  z.object({ type: z.literal('startChapter'), chapterId: id }),
  /** A sudden scare: the screen goes black at once, then slowly comes back. Players can turn these off and get a slow fade without the sound. */
  z.object({ type: z.literal('scare'), image: asset.optional(), sound: asset.optional(), seconds: z.number().min(0.5).max(8).default(1.6) }),
  /** Somebody is there who was not there before. The music and the weather fall silent, the edges of the picture close in, and then it passes. Nothing jumps out. */
  z.object({ type: z.literal('dread'), sound: asset.optional(), seconds: z.number().min(1).max(20).default(6) }),
  z.object({ type: z.literal('winGame') }),
]);

export const layerStateSchema = z.object({
  when: z.array(conditionSchema).min(1),
  src: asset.optional(),
  opacity: z.number().min(0).max(1).optional(),
  visible: z.boolean().optional(),
});

export const layerSchema = z.object({
  id,
  name: z.string().max(80),
  depth: z.enum(['background', 'midground', 'foreground']),
  src: asset,
  /** Pixels of travel (at 1920 wide) when the pointer reaches the screen edge. */
  parallax: z.number().min(-80).max(80).default(8),
  opacity: z.number().min(0).max(1).default(1),
  visible: z.boolean().default(true),
  /** Placement in percent of the stage. Defaults to a full-bleed layer. */
  rect: z.object({ x: pct, y: pct, w: z.number().min(0.5).max(200), h: z.number().min(0.5).max(200) }).optional(),
  /** First matching state wins. */
  states: z.array(layerStateSchema).default([]),
});

export const ruleSchema = z.object({
  id,
  when: z.array(conditionSchema).default([]),
  then: z.array(actionSchema).default([]),
});

export const hotspotSchema = z.object({
  id,
  label: z.string().min(1).max(80),
  polygon: z.array(pointSchema).min(3, 'A hotspot needs at least 3 points').max(64),
  cursor: z.enum(['inspect', 'grab', 'gear', 'navigate', 'talk']).default('inspect'),
  /** A sign that is always on show, for a way out that is easy to miss. */
  signpost: z.string().max(40).optional(),
  /** Follow this layer's parallax so the shape stays glued to the artwork. */
  layerId: id.optional(),
  visibleWhen: z.array(conditionSchema).default([]),
  /** Rules are read top to bottom. The first one whose conditions all pass runs. */
  rules: z.array(ruleSchema).default([]),
});

export const viewSchema = z.object({
  id,
  name: z.string().min(1).max(80),
  kind: z.enum(['room', 'closeup']).default('room'),
  /** Where "Step back" goes from a close-up. */
  parentId: id.optional(),
  nav: z.object({ left: id.optional(), right: id.optional(), back: id.optional() }).default({}),
  layers: z.array(layerSchema).min(1, 'A view needs at least one layer').max(24),
  hotspots: z.array(hotspotSchema).default([]),
  /** Runs each time the player comes in, before they can click anything. The first rule that passes, as with hotspots. Not at the very start of the game. */
  onEnter: z.array(ruleSchema).default([]),
  lighting: z
    .object({
      vignette: z.number().min(0).max(1).default(0.55),
      warmth: z.number().min(0).max(1).default(0.25),
      dust: z.number().min(0).max(1).default(0.5),
    })
    .default({ vignette: 0.55, warmth: 0.25, dust: 0.5 }),
});

const puzzleBase = { id, title: z.string().min(1).max(100), onSolve: z.array(actionSchema).default([]) };

export const keypadSchema = z.object({
  ...puzzleBase,
  type: z.literal('keypad'),
  mode: z.enum(['numeric', 'alphanumeric']).default('numeric'),
  /** What it is made of. "voice" is no lock at all: a word that is said aloud. */
  finish: z.enum(['brass', 'steel', 'voice']).default('brass'),
  solution: z.string().min(1).max(10).regex(/^[A-Za-z0-9]+$/, 'Letters and numbers only'),
  prompt: z.string().max(200).default(''),
});
export const dialSchema = z.object({
  ...puzzleBase,
  type: z.literal('dial'),
  /** Each ring lists its symbols. Built-in glyph names draw an engraving; anything else is shown as text. */
  rings: z.array(z.array(z.string().min(1).max(24)).min(2).max(16)).min(3).max(5),
  solution: z.array(z.string()).min(3).max(5),
  prompt: z.string().max(200).default(''),
});
export const noteSchema = z.object({
  ...puzzleBase,
  type: z.literal('note'),
  style: z.enum(['parchment', 'typewriter']).default('parchment'),
  /** What it is written on: old parchment, or pages torn out of a spiral notebook. */
  paper: z.enum(['aged', 'spiral']).default('aged'),
  ink: z.enum(['brown', 'black', 'blue', 'green', 'red']).default('brown'),
  pages: z
    .array(z.object({ heading: z.string().max(120).default(''), body: z.string().max(3000), image: asset.optional(), glyph: z.string().max(24).optional() }))
    .min(1)
    .max(20),
});
export const clutterSchema = z.object({
  ...puzzleBase,
  type: z.literal('clutter'),
  image: asset,
  prompt: z.string().max(200).default(''),
  targets: z.array(z.object({ id, label: z.string().min(1).max(60), polygon: z.array(pointSchema).min(3) })).min(1).max(20),
});
export const placeSchema = z.object({
  ...puzzleBase,
  type: z.literal('place'),
  prompt: z.string().max(200).default(''),
  /** The table, timeline or shelf. Plain paper without one. */
  image: asset.optional(),
  /** What the notes, and a board without a picture, are written on. */
  paper: z.enum(['aged', 'spiral']).default('aged'),
  /** Things to go on, listed beside the board. */
  notes: z.array(z.string().min(1).max(240)).max(12).default([]),
  /** Tell the player how many are right after a wrong check. */
  showScore: z.boolean().default(true),
  /** What the player is told after a wrong check, and what they hear. */
  wrongText: z.string().max(200).default(''),
  wrongSound: asset.optional(),
  /** Show the pictures on the pieces large, for when the picture is the clue. */
  bigPictures: z.boolean().default(false),
  /** There may be more pieces than places. */
  pieces: z.array(z.object({ id, label: z.string().min(1).max(40), image: asset.optional() })).min(2).max(16),
  places: z.array(z.object({ id, label: z.string().max(40).default(''), x: z.number().min(0).max(100), y: z.number().min(0).max(100), answer: id, /** Other pieces that are just as right here. */ accepts: z.array(id).max(16).default([]) })).min(2).max(16),
});
export const tonesSchema = z.object({
  ...puzzleBase,
  type: z.literal('tones'),
  prompt: z.string().max(200).default(''),
  /** Stones, bells or strings to strike. Each one also shows its pitch as ripples, so it can be played without sound. */
  pillars: z.array(z.object({ id, label: z.string().min(1).max(40), hz: z.number().min(60).max(2000), /** How thick it is drawn, from 0 to 1. */ size: z.number().min(0).max(1).default(0.5) })).min(3).max(8),
  /** Which to strike, in order. */
  solution: z.array(id).min(3).max(12),
});
export const sluiceSchema = z.object({
  ...puzzleBase,
  type: z.literal('sluice'),
  prompt: z.string().max(200).default(''),
  /** How many steps of water there are now, how many the tank holds, and how many it must come to. */
  start: z.number().int().min(0).max(30),
  max: z.number().int().min(2).max(30),
  goal: z.number().int().min(0).max(30),
  /** Each gate adds water, or takes it away when change is below zero. It will not turn if the tank would overflow or run dry. */
  gates: z.array(z.object({ id, label: z.string().min(1).max(40), glyph: z.string().max(24).optional(), change: z.number().int().min(-30).max(30).refine((n) => n !== 0, 'A gate has to change something') })).min(2).max(5),
});
const cell = { col: z.number().int().min(0).max(11), row: z.number().int().min(0).max(7) };
export const mirrorsSchema = z.object({
  ...puzzleBase,
  type: z.literal('mirrors'),
  prompt: z.string().max(200).default(''),
  cols: z.number().int().min(3).max(12),
  rows: z.number().int().min(3).max(8),
  /** Where the light comes in, and which way it is going. */
  source: z.object({ ...cell, dir: z.enum(['up', 'right', 'down', 'left']) }),
  target: z.object({ ...cell, label: z.string().max(40).default('') }),
  /** Each one leans like a slash, or like a backslash once it is turned. */
  mirrors: z.array(z.object({ id, ...cell, turned: z.boolean().default(false) })).min(2).max(10),
  /** Said once the light arrives, for rooms where it does not come from the moon. */
  litText: z.string().max(120).optional(),
  /** What the light comes from: the moon on a far wall, or a lamp that lights a keyhole. */
  light: z.enum(['moon', 'lamp']).default('moon'),
  walls: z.array(z.object(cell)).max(60).default([]),
});
const spot = { x: z.number().min(0).max(100), y: z.number().min(0).max(100) };
/** A picture in pieces that have been turned round. Turn them back until it is whole. */
export const turnSchema = z.object({
  ...puzzleBase,
  type: z.literal('turn'),
  prompt: z.string().max(200).default(''),
  image: asset,
  /** The part of the picture to use: its top left corner and its width, in percent. Its height follows from the pieces, which are square. */
  crop: z.object({ ...spot, w: z.number().min(5).max(100) }).default({ x: 0, y: 0, w: 50 }),
  /** Square tiles, or rings one inside the other. */
  cut: z.enum(['squares', 'rings']).default('squares'),
  cols: z.number().int().min(2).max(6).default(3),
  rows: z.number().int().min(2).max(6).default(3),
  rings: z.number().int().min(2).max(6).default(4),
});
/** Two pictures of the same place. Rub the upper one, and whatever is only in that one comes off. */
export const rubSchema = z.object({
  ...puzzleBase,
  type: z.literal('rub'),
  prompt: z.string().max(200).default(''),
  image: asset,
  under: asset,
  /** What has to be rubbed out. The text is said when it is gone. */
  spots: z.array(z.object({ id, ...spot, /** Half its width and height, in percent. */ rx: z.number().min(1).max(50), ry: z.number().min(1).max(50), text: z.string().max(200).default('') })).min(1).max(10),
  /** How wide the cloth is, in percent of the picture. */
  brush: z.number().min(2).max(20).default(6),
});
/** A recording under a lot of noise. Slide the controls until one wave lies on the other, and the words come clear. */
export const tuneSchema = z.object({
  ...puzzleBase,
  type: z.literal('tune'),
  prompt: z.string().max(200).default(''),
  /** The first one changes how close together the waves are, the second how tall, the third where they begin. */
  knobs: z.array(z.object({ id, label: z.string().min(1).max(40), start: z.number().min(0).max(100), answer: z.number().min(0).max(100) })).min(1).max(3),
  lines: z.array(z.string().min(1).max(160)).min(1).max(8),
  /** Played once it is clear. */
  sound: asset.optional(),
});
/** Tell the story one step at a time. Each wrong answer says why it is wrong, so nobody gets stuck. */
export const tellSchema = z.object({
  ...puzzleBase,
  type: z.literal('tell'),
  prompt: z.string().max(200).default(''),
  steps: z.array(z.object({
    id,
    /** A time or a name, set large above the question. */
    label: z.string().max(30).default(''),
    text: z.string().min(1).max(400),
    image: asset.optional(),
    /** Look closer at one part of the picture. */
    focus: z.object({ ...spot, zoom: z.number().min(1).max(6) }).optional(),
    choices: z.array(z.object({ text: z.string().min(1).max(160), right: z.boolean().default(false), reply: z.string().max(300).default('') })).min(2).max(5).refine((c) => c.some((x) => x.right), 'One of these has to be right'),
  })).min(1).max(12),
});
export const puzzleSchema = z.discriminatedUnion('type', [keypadSchema, dialSchema, noteSchema, clutterSchema, placeSchema, tonesSchema, sluiceSchema, mirrorsSchema, turnSchema, rubSchema, tuneSchema, tellSchema]);

export const itemSchema = z.object({
  id,
  name: z.string().min(1).max(60),
  description: z.string().max(300).default(''),
  lore: z.string().max(1500).default(''),
  icon: asset,
  /** Optional turntable sprite sheet, dragged to rotate in the inspect window. */
  spin: z.object({ src: asset, frames: z.number().int().min(2).max(120), columns: z.number().int().min(1).max(24) }).optional(),
});

export const combinationSchema = z.object({
  id,
  ingredients: z.tuple([id, id]),
  result: id,
  text: z.string().max(400).default(''),
  actions: z.array(actionSchema).default([]),
});

export const hintSchema = z.object({
  id,
  /** The hint applies until this flag is truthy. */
  requiredFlagNotSet: id,
  /** Extra conditions that must hold before this hint is offered. */
  when: z.array(conditionSchema).default([]),
  /** Where this step is done. A hint for the place the player is standing in comes before the others. */
  viewIds: z.array(id).max(12).default([]),
  nudgeText: z.string().min(1).max(400),
  explicitSolutionText: z.string().min(1).max(600),
});

export const personSchema = z.object({
  id,
  name: z.string().min(1).max(60),
  role: z.string().max(80).default(''),
  about: z.string().max(600).default(''),
  portrait: asset.optional(),
  /** Listed from the start. Otherwise they appear with the first clue about them. */
  known: z.boolean().default(true),
  /** What the page says once the player knows better. The first one whose conditions all pass is used. */
  later: z.array(z.object({ when: z.array(conditionSchema).min(1), name: z.string().min(1).max(60).optional(), role: z.string().max(80).optional(), about: z.string().max(600).optional(), portrait: asset.optional() })).max(6).default([]),
});
export const clueSchema = z.object({
  id,
  title: z.string().min(1).max(80),
  text: z.string().min(1).max(600),
  /** Who said it, or who it is about. */
  personId: id.optional(),
  /** The text is that person's own words. */
  said: z.boolean().default(false),
  image: asset.optional(),
  /** Written by somebody other than the player. */
  hand: z.enum(['child']).optional(),
});

/** One line of the checklist. It ticks itself off, so the player always knows what is left to do in this place. */
export const taskSchema = z.object({
  id,
  text: z.string().min(1).max(120),
  /** The places where it is listed. */
  viewIds: z.array(id).min(1).max(12),
  /** Listed once all of these pass. Say what to do without giving the answer away. */
  when: z.array(conditionSchema).default([]),
  /** Ticked once all of these pass. */
  done: z.array(conditionSchema).min(1),
});

export const mapSchema = z.object({
  title: z.string().min(1).max(60).default('The plan'),
  /** Your own drawing. Without one, the rooms are drawn in ink. */
  image: asset.optional(),
  /** What it is drawn on: old parchment, or a page torn out of a spiral notebook. */
  paper: z.enum(['aged', 'spiral']).default('aged'),
  /** How many doors people say there are, which need not be true. */
  doorTotal: z.number().int().min(1).max(200).optional(),
  /** A secret room shows a question mark until the player has been in it. A room is only on the plan while its conditions pass, so the plan can change with the story. */
  rooms: z.array(z.object({ id, name: z.string().min(1).max(40), when: z.array(conditionSchema).default([]), polygon: z.array(pointSchema).min(3, 'A room outline needs at least 3 points').max(64), viewIds: z.array(id).default([]), secret: z.boolean().default(false) })).max(40).default([]),
  /** Lets the player click a room they have been to and go straight there. */
  travel: z.boolean().default(false),
  /** Numbered in this order. Each stays hidden until a rule marks it. */
  doors: z.array(z.object({ id, name: z.string().min(1).max(60), x: z.number().min(0).max(100), y: z.number().min(0).max(100) })).max(200).default([]),
});

const loopSchema = z.object({ src: asset, volume: z.number().min(0).max(1).default(0.4), /** Rooms where it cannot be heard, such as rain on a sunny day. */ notIn: z.array(id).max(60).optional() });

const levelShape = z.object({
  schemaVersion: z.literal(1),
  id,
  title: z.string().min(1).max(100),
  subtitle: z.string().max(200).default(''),
  description: z.string().max(1200).default(''),
  author: z.string().max(80).default(''),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  estimatedMinutes: z.number().int().min(1).max(240).default(10),
  cover: asset.optional(),
  startView: id,
  intro: z.string().max(1200).default(''),
  /** What a player may want to know before starting, such as upsetting subjects. Shown with the introduction. */
  contentNote: z.string().max(400).optional(),
  audio: z.object({ music: loopSchema.optional(), ambience: z.array(loopSchema).max(4).default([]) }).default({ ambience: [] }),
  flags: z.record(z.string(), flagValueSchema).default({}),
  items: z.array(itemSchema).default([]),
  combinations: z.array(combinationSchema).default([]),
  puzzles: z.array(puzzleSchema).default([]),
  views: z.array(viewSchema).min(1, 'A room needs at least one view').max(40),
  hints: z.array(hintSchema).default([]),
  /** What there is to do in each place, in order. Without any, no checklist is shown. */
  tasks: z.array(taskSchema).max(200).default([]),
  /** The player's notebook. It is only shown in rooms that use it. */
  journal: z.object({ /** A notebook, or a case file that also shows how much is still missing. */ look: z.enum(['notebook', 'casefile']).default('notebook'), people: z.array(personSchema).max(30).default([]), /** What the player knows so far, in plain words. Each part is written down once its conditions pass, and the newest is what to go on. */ story: z.array(z.object({ id, when: z.array(conditionSchema).default([]), text: z.string().min(1).max(500) })).max(40).default([]), clues: z.array(clueSchema).max(200).default([]) }).default({ look: 'notebook', people: [], story: [], clues: [] }),
  /** Views the home screen drifts between while the room is on display, with the flags that light them. The start view comes first by itself. */
  showcase: z.array(z.object({ viewId: id, flags: z.record(z.string(), flagValueSchema).default({}) })).max(6).default([]),
  /** Long rooms can be split up. The first one is where the room begins. */
  chapters: z.array(z.object({ id, title: z.string().min(1).max(80), /** Stands above the title in place of "Chapter 2", such as a time or a place. */ above: z.string().max(40).optional(), text: z.string().max(1200).default(''), image: asset.optional() })).max(20).default([]),
  /** A plan the player can open. It is only offered in rooms that have one. */
  map: mapSchema.optional(),
  victory: z.object({ title: z.string().max(100).default('You escaped'), text: z.string().max(800).default(''),
    /** More chapters are coming, so the player's place is kept for them. */
    toBeContinued: z.boolean().default(false),
    /** Other ways it can end. The first one whose conditions all pass is shown in place of the words above. */
    endings: z.array(z.object({ id, when: z.array(conditionSchema).min(1), title: z.string().min(1).max(100), text: z.string().max(1500).default(''), image: asset.optional() })).max(8).default([]),
    /** What really happened, told one part at a time. Offered once the room is over, and only read by players who open it. */
    report: z.object({ title: z.string().min(1).max(60).default('What really happened'), pages: z.array(z.object({ id, heading: z.string().min(1).max(80), /** Leave empty for a page that is always there. */ when: z.array(conditionSchema).default([]), text: z.string().min(1).max(2000), image: asset.optional() })).min(1, 'A report needs at least one page').max(16) }).optional() }).default({ title: 'You escaped', text: '', toBeContinued: false, endings: [] }),
});

/** Structure plus cross-references: every id a rule mentions has to exist. */
export const levelSchema = levelShape.superRefine((level, ctx) => {
  const views = new Set(level.views.map((v) => v.id));
  const items = new Set(level.items.map((i) => i.id));
  const puzzles = new Set(level.puzzles.map((p) => p.id));
  const clues = new Set(level.journal.clues.map((c) => c.id)), people = new Set(level.journal.people.map((p) => p.id)), doors = new Set(level.map?.doors.map((d) => d.id)), chapters = new Set(level.chapters.map((c) => c.id));
  const bad = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });
  const unique = (list: { id: string }[], path: (string | number)[], what: string) => {
    const seen = new Set<string>();
    list.forEach((e, i) => (seen.has(e.id) ? bad([...path, i, 'id'], `Duplicate ${what} id "${e.id}"`) : seen.add(e.id)));
  };
  const conds = (list: Condition[], path: (string | number)[]) =>
    list.forEach((c, i) => {
      if ('itemId' in c && !items.has(c.itemId)) bad([...path, i, 'itemId'], `No item called "${c.itemId}"`);
      if ('puzzleId' in c && !puzzles.has(c.puzzleId)) bad([...path, i, 'puzzleId'], `No puzzle called "${c.puzzleId}"`);
      if ('doorId' in c && !doors.has(c.doorId)) bad([...path, i, 'doorId'], `No door called "${c.doorId}"`);
      if ('clueId' in c && !clues.has(c.clueId)) bad([...path, i, 'clueId'], `No clue called "${c.clueId}"`);
    });
  const acts = (list: Action[], path: (string | number)[]) =>
    list.forEach((a, i) => {
      if ('itemId' in a && !items.has(a.itemId)) bad([...path, i, 'itemId'], `No item called "${a.itemId}"`);
      if ('puzzleId' in a && !puzzles.has(a.puzzleId)) bad([...path, i, 'puzzleId'], `No puzzle called "${a.puzzleId}"`);
      if ('doorId' in a && !doors.has(a.doorId)) bad([...path, i, 'doorId'], `No door called "${a.doorId}"`);
      if ('clueId' in a && !clues.has(a.clueId)) bad([...path, i, 'clueId'], `No clue called "${a.clueId}"`);
      if ('chapterId' in a && !chapters.has(a.chapterId)) bad([...path, i, 'chapterId'], `No chapter called "${a.chapterId}"`);
      if ('viewId' in a && !views.has(a.viewId)) bad([...path, i, 'viewId'], `No view called "${a.viewId}"`);
    });

  unique(level.journal.clues, ['journal', 'clues'], 'clue');
  unique(level.journal.people, ['journal', 'people'], 'person');
  level.journal.clues.forEach((c, i) => {
    if (c.personId && !people.has(c.personId)) bad(['journal', 'clues', i, 'personId'], `No person called "${c.personId}"`);
    if (c.said && !c.personId) bad(['journal', 'clues', i, 'personId'], 'Choose who said this');
  });
  unique(level.map?.doors ?? [], ['map', 'doors'], 'door');
  unique(level.map?.rooms ?? [], ['map', 'rooms'], 'map room');
  level.map?.rooms.forEach((r, i) => conds(r.when, ['map', 'rooms', i, 'when']));
  level.map?.rooms.forEach((r, i) => r.viewIds.forEach((v, k) => !views.has(v) && bad(['map', 'rooms', i, 'viewIds', k], `No view called "${v}"`)));
  unique(level.chapters, ['chapters'], 'chapter');
  unique(level.views, ['views'], 'view');
  unique(level.items, ['items'], 'item');
  unique(level.puzzles, ['puzzles'], 'puzzle');
  if (!views.has(level.startView)) bad(['startView'], `No view called "${level.startView}"`);
  level.views.forEach((v, vi) => {
    const p = ['views', vi];
    unique(v.layers, [...p, 'layers'], 'layer');
    unique(v.hotspots, [...p, 'hotspots'], 'hotspot');
    if (v.parentId && !views.has(v.parentId)) bad([...p, 'parentId'], `No view called "${v.parentId}"`);
    for (const dir of ['left', 'right', 'back'] as const) {
      const t = v.nav[dir];
      if (t && !views.has(t)) bad([...p, 'nav', dir], `No view called "${t}"`);
    }
    v.onEnter.forEach((r, ri) => { conds(r.when, [...p, 'onEnter', ri, 'when']); acts(r.then, [...p, 'onEnter', ri, 'then']); });
    v.layers.forEach((l, li) => l.states.forEach((s, si) => conds(s.when, [...p, 'layers', li, 'states', si, 'when'])));
    v.hotspots.forEach((h, hi) => {
      const hp = [...p, 'hotspots', hi];
      if (h.layerId && !v.layers.some((l) => l.id === h.layerId)) bad([...hp, 'layerId'], `No layer called "${h.layerId}" in this view`);
      conds(h.visibleWhen, [...hp, 'visibleWhen']);
      h.rules.forEach((r, ri) => {
        conds(r.when, [...hp, 'rules', ri, 'when']);
        acts(r.then, [...hp, 'rules', ri, 'then']);
      });
    });
  });
  level.puzzles.forEach((p, pi) => {
    acts(p.onSolve, ['puzzles', pi, 'onSolve']);
    if (p.type === 'place') {
      unique(p.pieces, ['puzzles', pi, 'pieces'], 'piece');
      unique(p.places, ['puzzles', pi, 'places'], 'place');
      p.places.forEach((s, i) => {
        if (!p.pieces.some((x) => x.id === s.answer)) bad(['puzzles', pi, 'places', i, 'answer'], `No piece called "${s.answer}"`);
        s.accepts.forEach((a) => !p.pieces.some((x) => x.id === a) && bad(['puzzles', pi, 'places', i, 'accepts'], `No piece called "${a}"`));
        if (p.places.findIndex((x) => x.answer === s.answer) !== i && p.pieces.some((x) => x.id === s.answer)) bad(['puzzles', pi, 'places', i, 'answer'], 'Two places need the same piece');
      });
    }
    if (p.type === 'dial') {
      if (p.solution.length !== p.rings.length) bad(['puzzles', pi, 'solution'], 'The solution needs one symbol per ring');
      else p.solution.forEach((s, i) => !p.rings[i].includes(s) && bad(['puzzles', pi, 'solution', i], `Ring ${i + 1} has no symbol "${s}"`));
    }
    if (p.type === 'tones') {
      unique(p.pillars, ['puzzles', pi, 'pillars'], 'pillar');
      p.solution.forEach((s, i) => !p.pillars.some((x) => x.id === s) && bad(['puzzles', pi, 'solution', i], `No pillar called "${s}"`));
    }
    if (p.type === 'sluice') {
      unique(p.gates, ['puzzles', pi, 'gates'], 'gate');
      if (p.start > p.max || p.goal > p.max) bad(['puzzles', pi, 'max'], 'The tank is too small for that much water');
      else if (p.start === p.goal) bad(['puzzles', pi, 'goal'], 'The water is already there');
      else if (!sluiceMoves(p)) bad(['puzzles', pi, 'goal'], 'These gates can never bring the water to that step');
    }
    if (p.type === 'mirrors') {
      unique(p.mirrors, ['puzzles', pi, 'mirrors'], 'mirror');
      const used = new Set<string>();
      [p.source, p.target, ...p.mirrors, ...p.walls].forEach((c) => { const k = `${c.col},${c.row}`; if (c.col >= p.cols || c.row >= p.rows) bad(['puzzles', pi, 'cols'], `Square ${k} is off the board`); if (used.has(k)) bad(['puzzles', pi, 'mirrors'], `Two things are on square ${k}`); used.add(k); });
      if (traceLight(p, p.mirrors.filter((m) => m.turned).map((m) => m.id)).lit) bad(['puzzles', pi, 'mirrors'], 'The light already gets there');
      else if (!mirrorAnswer(p)) bad(['puzzles', pi, 'mirrors'], 'The light can never get there');
    }
    if (p.type === 'rub') unique(p.spots, ['puzzles', pi, 'spots'], 'spot');
    if (p.type === 'tell') unique(p.steps, ['puzzles', pi, 'steps'], 'step');
    if (p.type === 'tune') {
      unique(p.knobs, ['puzzles', pi, 'knobs'], 'control');
      if (p.knobs.every((k) => Math.abs(k.start - k.answer) < 12)) bad(['puzzles', pi, 'knobs'], 'It is already clear at the start');
    }
    if (p.type === 'turn' && p.crop.y + (p.crop.w * 16 / 9) * (p.cut === 'rings' ? 1 : p.rows / p.cols) > 100.5) bad(['puzzles', pi, 'crop'], 'This part goes off the bottom of the picture');
    if (p.type === 'turn' && p.crop.x + p.crop.w > 100.5) bad(['puzzles', pi, 'crop'], 'This part goes off the side of the picture');
    if (p.type === 'keypad' && p.mode === 'numeric' && !/^\d+$/.test(p.solution)) bad(['puzzles', pi, 'solution'], 'A numeric keypad needs a numeric code');
  });
  level.combinations.forEach((c, ci) => {
    [...c.ingredients, c.result].forEach((i) => !items.has(i) && bad(['combinations', ci], `No item called "${i}"`));
    acts(c.actions, ['combinations', ci, 'actions']);
  });
  level.hints.forEach((h, hi) => { conds(h.when, ['hints', hi, 'when']); h.viewIds.forEach((v, k) => !views.has(v) && bad(['hints', hi, 'viewIds', k], `No view called "${v}"`)); });
  unique(level.tasks, ['tasks'], 'task');
  level.audio.ambience.forEach((a, i) => a.notIn?.forEach((v, k) => !views.has(v) && bad(['audio', 'ambience', i, 'notIn', k], `No view called "${v}"`)));
  level.tasks.forEach((t, i) => {
    conds(t.when, ['tasks', i, 'when']); conds(t.done, ['tasks', i, 'done']);
    t.viewIds.forEach((v, k) => !views.has(v) && bad(['tasks', i, 'viewIds', k], `No view called "${v}"`));
  });
  level.showcase.forEach((s, i) => !views.has(s.viewId) && bad(['showcase', i, 'viewId'], `No view called "${s.viewId}"`));
  level.journal.story.forEach((s, i) => conds(s.when, ['journal', 'story', i, 'when']));
  unique(level.journal.story, ['journal', 'story'], 'part of the story');
  level.journal.people.forEach((p, i) => p.later.forEach((x, k) => conds(x.when, ['journal', 'people', i, 'later', k, 'when'])));
  unique(level.victory.endings, ['victory', 'endings'], 'ending');
  level.victory.endings.forEach((e, i) => conds(e.when, ['victory', 'endings', i, 'when']));
  unique(level.victory.report?.pages ?? [], ['victory', 'report', 'pages'], 'report page');
  level.victory.report?.pages.forEach((p, i) => conds(p.when, ['victory', 'report', 'pages', i, 'when']));
});

export type Point = z.infer<typeof pointSchema>;
export type FlagValue = z.infer<typeof flagValueSchema>;
export type Condition = z.infer<typeof conditionSchema>;
export type Action = z.infer<typeof actionSchema>;
export type Layer = z.infer<typeof layerSchema>;
export type Rule = z.infer<typeof ruleSchema>;
export type Hotspot = z.infer<typeof hotspotSchema>;
export type View = z.infer<typeof viewSchema>;
export type Puzzle = z.infer<typeof puzzleSchema>;
export type KeypadPuzzle = z.infer<typeof keypadSchema>;
export type DialPuzzle = z.infer<typeof dialSchema>;
export type NotePuzzle = z.infer<typeof noteSchema>;
export type ClutterPuzzle = z.infer<typeof clutterSchema>;
export type Item = z.infer<typeof itemSchema>;
export type Combination = z.infer<typeof combinationSchema>;
export type Person = z.infer<typeof personSchema>;
export type Clue = z.infer<typeof clueSchema>;
export type Task = z.infer<typeof taskSchema>;
export type HousePlan = z.infer<typeof mapSchema>;
export type MapRoom = HousePlan['rooms'][number];
export type Door = HousePlan['doors'][number];
export type PlacePuzzle = z.infer<typeof placeSchema>;
export type TonesPuzzle = z.infer<typeof tonesSchema>;
export type SluicePuzzle = z.infer<typeof sluiceSchema>;
export type MirrorsPuzzle = z.infer<typeof mirrorsSchema>;
export type TurnPuzzle = z.infer<typeof turnSchema>;
export type RubPuzzle = z.infer<typeof rubSchema>;
export type TunePuzzle = z.infer<typeof tuneSchema>;
export type TellPuzzle = z.infer<typeof tellSchema>;
export type Chapter = LevelDefinition['chapters'][number];
export type Hint = z.infer<typeof hintSchema>;
export type LevelDefinition = z.infer<typeof levelSchema>;

export interface Diagnostic { path: string; message: string }

export type ParseResult = { ok: true; level: LevelDefinition } | { ok: false; errors: Diagnostic[] };

/** Turn a raw path into something a level author can find: views › study › hotspots › door. */
function readablePath(raw: unknown, path: PropertyKey[]): string {
  let node: unknown = raw;
  const out: string[] = [];
  for (const key of path) {
    node = node && typeof node === 'object' ? (node as Record<PropertyKey, unknown>)[key] : undefined;
    const named = typeof key === 'number' && node && typeof node === 'object' ? (node as { id?: unknown }).id : undefined;
    out.push(typeof key === 'number' ? (typeof named === 'string' ? named : `#${key + 1}`) : String(key));
  }
  return out.join(' › ') || 'level';
}

export function parseLevel(raw: unknown): ParseResult {
  const r = levelSchema.safeParse(raw);
  if (r.success) return { ok: true, level: r.data };
  return { ok: false, errors: r.error.issues.map((i) => ({ path: readablePath(raw, i.path), message: i.message })) };
}
