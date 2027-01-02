import { create } from 'zustand';
import type { Action, LevelDefinition } from '../types/level.schema';
import { applyActions, currentHint, findCombination, placePiece, initialPlay, matchRule, type Effects, type PlayState } from '../engine/logic';
import { AssetStore } from '../engine/assets';
import { remember, type Seen } from '../engine/log';
import { clearProgress, hasStarted, writeProgress, type Progress } from '../engine/progress';
import { audio } from '../audio/AudioManager';
import { useSettings } from './useSettings';

type Toast = { id: number; kind: 'item' | 'clue' | 'door'; of: string };
interface Dialogue { text: string; speaker?: string }

interface GameStore {
  // Static definition
  level: LevelDefinition | null;
  assets: AssetStore;
  /** Where this room is saved in the browser. Null until a built-in or blank room is first edited. */
  roomId: string | null;
  /** Where the player's place in this room is remembered. Null while trying out a room in the editor. */
  progressKey: string | null;
  // Active session
  play: PlayState;
  mode: 'hub' | 'play' | 'edit';
  elapsed: number;
  showTimer: boolean;
  hintsUsed: Record<string, 1 | 2>;
  hintOpen: boolean;
  /** The checklist is unfolded. */
  tasksOpen: boolean;
  /** Captions go to the top when the player looked at something low down, so they never cover it. */
  captionHigh: boolean;
  won: boolean;
  introOpen: boolean;
  // Transient UI
  activePuzzle: string | null;
  inspecting: string | null;
  dialogue: Dialogue[];
  toasts: Toast[];
  journalOpen: boolean;
  mapOpen: boolean;
  /** The chapter whose opening card is showing. */
  chapterOpen: string | null;
  /** Clues the player has not looked at yet. */
  unread: string[];
  /** Everything the player has been told or shown in this room, oldest first. */
  log: Seen[];
  lantern: boolean;
  /** What a sudden scare is showing. */
  scare: Effects['scare'];
  /** Somebody is there. The edges of the picture close in while this is set. */
  dread: Effects['dread'];
  /** Slow fades in place of sudden scares. */
  calm: boolean;
  zoom: { x: number; y: number; dir: 'in' | 'out' | 'pan-left' | 'pan-right' | 'turn' };

  loadLevel: (level: LevelDefinition, assets: AssetStore, mode?: 'play' | 'edit', roomId?: string | null, resume?: { key: string; from: Progress | null }) => void;
  replaceLevel: (level: LevelDefinition) => void;
  setMode: (m: 'play' | 'edit') => void;
  exitToHub: () => void;
  saveProgress: () => void;
  reset: () => void;
  beginPlay: () => void;
  run: (actions: Action[], origin?: { x: number; y: number }) => void;
  clickHotspot: (hotspotId: string, origin: { x: number; y: number }) => void;
  navigate: (viewId: string, dir: GameStore['zoom']['dir']) => void;
  equip: (itemId: string | null) => void;
  combine: (a: string, b: string) => boolean;
  inspect: (itemId: string | null) => void;
  solvePuzzle: (puzzleId: string) => void;
  closePuzzle: () => void;
  markFound: (puzzleId: string, targetId: string) => void;
  dismissDialogue: () => void;
  dismissToast: (id: number) => void;
  place: (puzzleId: string, pieceId: string, placeId: string | null) => void;
  closeChapter: () => void;
  openMap: () => void;
  closeMap: () => void;
  openJournal: () => void;
  closeJournal: () => void;
  readClue: (clueId: string) => void;
  /** A page of a note is in front of the player. */
  readPage: (puzzleId: string, page: number) => void;
  toggleHint: () => void;
  toggleTasks: () => void;
  revealHint: () => void;
  tick: (ms: number) => void;
  toggleTimer: () => void;
  toggleLantern: () => void;
  toggleCalm: () => void;
  endScare: () => void;
  endDread: () => void;
}

const readCalm = () => { try { const v = localStorage.getItem('quoppa-calm'); return v ? v === '1' : matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const session = {
  captionHigh: false,
  elapsed: 0, scare: null, dread: null, hintsUsed: {}, hintOpen: false, won: false, activePuzzle: null, inspecting: null,
  dialogue: [], toasts: [], journalOpen: false, mapOpen: false, chapterOpen: null, unread: [], log: [], zoom: { x: 50, y: 50, dir: 'turn' as const },
};
const emptyPlay: PlayState = { viewId: '', inventory: [], equipped: null, flags: {}, solved: [], found: {}, journal: [], doors: [], placed: {}, chapter: null, visited: [] };
const said = (d: Dialogue) => ({ kind: 'said' as const, ...d });
let toastId = 0;
let winTimer = 0;

export const useGameStore = create<GameStore>((set, get) => ({
  level: null, assets: new AssetStore(), roomId: null, progressKey: null, play: emptyPlay, mode: 'hub', showTimer: true, tasksOpen: false, lantern: false, calm: readCalm(), introOpen: false, ...session,

  loadLevel: (level, assets, mode = 'play', roomId = null, resume) => {
    clearTimeout(winTimer);
    if (get().assets !== assets) get().assets.dispose();
    const from = resume?.from;
    set({ level, assets, roomId, progressKey: resume?.key ?? null, play: initialPlay(level), mode, ...session, ...from, introOpen: mode === 'play' && !from && !!level.intro });
  },
  replaceLevel: (level) => {
    const { play } = get();
    const viewId = level.views.some((v) => v.id === play.viewId) ? play.viewId : level.startView;
    const known = new Set(level.items.map((i) => i.id));
    set({ level, play: { ...play, viewId, flags: { ...level.flags, ...play.flags }, inventory: play.inventory.filter((i) => known.has(i)), journal: play.journal.filter((id) => level.journal.clues.some((c) => c.id === id)), doors: play.doors.filter((id) => level.map?.doors.some((d) => d.id === id)) } });
  },
  setMode: (mode) => set({ mode, activePuzzle: null, journalOpen: false, mapOpen: false, chapterOpen: null, inspecting: null, hintOpen: false, dialogue: [], introOpen: false }),
  exitToHub: () => {
    get().saveProgress();
    clearTimeout(winTimer); audio.stopLoops(); set({ mode: 'hub', ...session });
  },
  saveProgress: () => {
    const { mode, level, progressKey, play, elapsed, hintsUsed, unread, log, won } = get();
    if (mode === 'play' && level && progressKey && !won && hasStarted(play, level)) writeProgress(progressKey, { play, elapsed, hintsUsed, unread, log });
  },
  reset: () => {
    const { level, progressKey } = get();
    clearTimeout(winTimer);
    if (progressKey) clearProgress(progressKey);
    if (level) set({ play: initialPlay(level), ...session });
  },
  beginPlay: () => set((g) => ({ introOpen: false, log: g.level?.intro ? remember(g.log, g.play.viewId, [said({ text: g.level.intro })]) : g.log })),

  run: (actions, origin) => {
    const { play, level, assets } = get();
    if (!level) return;
    const { state, effects } = applyActions(actions, play, level);
    effects.sounds.forEach((s) => void audio.play(assets.resolve(s.src), s.volume));
    if (effects.scare?.sound && !get().calm) void audio.play(assets.resolve(effects.scare.sound), 0.9);
    if (effects.dread) { audio.hush(effects.dread.seconds); if (effects.dread.sound) void audio.play(assets.resolve(effects.dread.sound), get().calm ? 0.3 : 0.9); }
    if (effects.gained.length) audio.ui('pickup');
    const told = effects.clues.filter((c) => !c.quiet);
    if (told.length || effects.doors.length) audio.ui('page', 0.35);
    const moved = state.viewId !== play.viewId;
    const target = level.views.find((v) => v.id === state.viewId);
    set((g) => ({
      play: state,
      dialogue: effects.dialogue.length ? effects.dialogue : moved ? [] : g.dialogue,
      toasts: [...g.toasts, ...effects.gained.map((of) => ({ id: ++toastId, kind: 'item' as const, of })), ...told.map((c) => ({ id: ++toastId, kind: 'clue' as const, of: c.id })), ...effects.doors.map((of) => ({ id: ++toastId, kind: 'door' as const, of }))],
      unread: [...g.unread, ...effects.clues.map((c) => c.id)],
      // Only the first line is on show yet. The others are written down once the player gets to them.
      log: remember(g.log, state.viewId, [
        ...(effects.chapter ? [{ kind: 'chapter' as const, of: effects.chapter }] : []), ...effects.dialogue.slice(0, 1).map(said),
        ...effects.gained.map((of) => ({ kind: 'item' as const, of })), ...told.map((c) => ({ kind: 'clue' as const, of: c.id })), ...effects.doors.map((of) => ({ kind: 'door' as const, of })),
      ]),
      scare: effects.scare ?? g.scare,
      dread: effects.dread ?? g.dread,
      chapterOpen: effects.chapter ?? g.chapterOpen,
      activePuzzle: effects.openPuzzle ?? g.activePuzzle,
      hintOpen: !effects.openPuzzle && g.hintOpen,
      zoom: moved ? { ...(origin ?? { x: 50, y: 50 }), dir: target?.kind === 'closeup' ? 'in' : 'turn' } : g.zoom,
    }));
    if (effects.won) {
      // Let the final state change (an opening door, say) land before the scorecard covers it.
      winTimer = window.setTimeout(() => set({ won: true, activePuzzle: null, journalOpen: false, mapOpen: false, dialogue: [], hintOpen: false }), 1900);
    }
  },
  clickHotspot: (hotspotId, origin) => {
    const { level, play, run } = get();
    const h = level?.views.find((v) => v.id === play.viewId)?.hotspots.find((x) => x.id === hotspotId);
    if (!h) return;
    const rule = matchRule(h.rules, play);
    if (!rule) return set({ dialogue: [{ text: 'Nothing happens.' }] });
    set({ dialogue: [], captionHigh: origin.y > 52 });
    run(rule.then, origin);
  },
  navigate: (viewId, dir) => {
    audio.ui('drawer');
    set({ dialogue: [], mapOpen: false, captionHigh: false });
    get().run([{ type: 'navigateToView', viewId }]);
    set({ zoom: { x: 50, y: 50, dir } });
  },
  equip: (itemId) => { audio.ui('click'); set((g) => ({ play: { ...g.play, equipped: g.play.equipped === itemId ? null : itemId } })); },
  combine: (a, b) => {
    const { level, play, run } = get();
    const recipe = level && a !== b ? findCombination(level, a, b) : undefined;
    if (!recipe) { audio.ui('error'); set({ dialogue: [{ text: "Those two don't fit together." }] }); return false; }
    if (!play.inventory.includes(a) || !play.inventory.includes(b)) return false;
    audio.ui('combine');
    run([
      { type: 'consumeItem', itemId: a }, { type: 'consumeItem', itemId: b }, { type: 'giveItem', itemId: recipe.result },
      ...recipe.actions, ...(recipe.text ? [{ type: 'showDialogue' as const, text: recipe.text }] : []),
    ]);
    set((g) => ({ play: { ...g.play, equipped: null } }));
    return true;
  },
  inspect: (inspecting) => { if (inspecting) audio.ui('drawer'); set({ inspecting }); },
  solvePuzzle: (puzzleId) => {
    const { level, play, run } = get();
    const p = level?.puzzles.find((x) => x.id === puzzleId);
    if (!p) return;
    const first = !play.solved.includes(puzzleId);
    if (first) set({ play: { ...play, solved: [...play.solved, puzzleId] } });
    set((g) => ({ activePuzzle: null, log: p.type === 'tune' ? remember(g.log, play.viewId, [{ kind: 'tape', of: p.id }]) : g.log }));
    if (first) run(p.onSolve);
  },
  closePuzzle: () => set({ activePuzzle: null }),
  markFound: (puzzleId, targetId) => set((g) => {
    const p = g.level?.puzzles.find((x) => x.id === puzzleId), text = p?.type === 'rub' && p.spots.find((s) => s.id === targetId)?.text, step = p?.type === 'tell' ? p.steps.findIndex((s) => s.id === targetId) : -1;
    return { play: { ...g.play, found: { ...g.play.found, [puzzleId]: [...new Set([...(g.play.found[puzzleId] ?? []), targetId])] } }, log: text ? remember(g.log, g.play.viewId, [said({ text })]) : step >= 0 ? remember(g.log, g.play.viewId, [{ kind: 'page', of: puzzleId, page: step }]) : g.log };
  }),
  place: (puzzleId, piece, to) => set((g) => ({ play: { ...g.play, placed: { ...g.play.placed, [puzzleId]: placePiece(g.play.placed[puzzleId] ?? {}, piece, to) } } })),
  closeChapter: () => set({ chapterOpen: null }),
  dismissDialogue: () => set((g) => { const dialogue = g.dialogue.slice(1); return { dialogue, log: remember(g.log, g.play.viewId, dialogue.slice(0, 1).map(said)) }; }),
  dismissToast: (id) => set((g) => ({ toasts: g.toasts.filter((t) => t.id !== id) })),
  openMap: () => { audio.ui('page', 0.4); set({ mapOpen: true, hintOpen: false, toasts: [] }); },
  closeMap: () => set({ mapOpen: false }),
  openJournal: () => { audio.ui('page', 0.4); set({ journalOpen: true, hintOpen: false, toasts: [] }); },
  closeJournal: () => set({ journalOpen: false }),
  readClue: (id) => { if (get().unread.includes(id)) set((g) => ({ unread: g.unread.filter((x) => x !== id) })); },
  readPage: (of, page) => set((g) => ({ log: remember(g.log, g.play.viewId, [{ kind: 'page', of, page }]) })),
  toggleHint: () => {
    const { level, play, hintOpen, hintsUsed } = get();
    if (!level) return;
    const h = currentHint(level, play);
    set({ hintOpen: !hintOpen, hintsUsed: !hintOpen && h && !hintsUsed[h.id] ? { ...hintsUsed, [h.id]: 1 } : hintsUsed });
  },
  toggleTasks: () => { audio.ui('page', 0.3); set((g) => ({ tasksOpen: !g.tasksOpen })); },
  revealHint: () => {
    const { level, play, hintsUsed } = get();
    const h = level && currentHint(level, play);
    if (h) set({ hintsUsed: { ...hintsUsed, [h.id]: 2 } });
  },
  // Solving a puzzle is play, so it counts. Reading the journal, the map or a hint, or changing a setting, does not.
  tick: (ms) => {
    const g = get();
    if (g.mode === 'play' && !g.won && !g.introOpen && !g.inspecting && !g.hintOpen && !g.journalOpen && !g.mapOpen && !g.chapterOpen && !useSettings.getState().open) set({ elapsed: g.elapsed + ms });
  },
  toggleTimer: () => set((g) => ({ showTimer: !g.showTimer })),
  toggleCalm: () => set((g) => { try { localStorage.setItem('quoppa-calm', g.calm ? '0' : '1'); } catch { /* only forgets */ } return { calm: !g.calm }; }),
  endScare: () => set({ scare: null }),
  endDread: () => set({ dread: null }),
  toggleLantern: () => { audio.ui('click'); set((g) => ({ lantern: !g.lantern })); },
}));
