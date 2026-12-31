import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyActions, checkAll, findCombination, goTo, initialPlay, matchRule, planRooms, travelTo, type PlayState } from './logic';
import { extOf, mimeOf } from './assets';
import { mapAssets } from './refs';
import { importZip } from './bundle';
import { parseLevel, type Action } from '../types/level.schema';

/** Every room in public/levels must pass these, so a contributed room is checked just by being there. */
const ROOT = 'public/levels', MAX_STATES = 20_000, GAMES = 300, MIN_GAMES = 25, MAX_LOOKS = 60_000;
const slugs = fs.readdirSync(ROOT).filter((d) => fs.existsSync(`${ROOT}/${d}/level.json`));

describe.each(slugs)('%s', (slug) => {
  const parsed = parseLevel(JSON.parse(fs.readFileSync(`${ROOT}/${slug}/level.json`, 'utf8')));
  const dir = `${ROOT}/${slug}`, files = fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => !f.isDirectory() && f.name !== '.DS_Store').map((f) => `${f.parentPath}/${f.name}`);
  it('has a tidy folder name', () => expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/));
  it('says where its art and sound came from', () => expect(fs.existsSync(`${dir}/CREDITS.txt`) && fs.readFileSync(`${dir}/CREDITS.txt`, 'utf8').trim().length > 0, 'CREDITS.txt').toBe(true));
  it('is under 30 MB', () => expect(files.reduce((n, f) => n + fs.statSync(f).size, 0)).toBeLessThan(30 * 1024 * 1024));
  it('holds only room files', () => expect(files.filter((f) => ![`${dir}/level.json`, `${dir}/CREDITS.txt`].includes(f) && !mimeOf(f))).toEqual([]));
  // Opened directly, an SVG is a page on our own site, so it must not be able to run anything.
  it('has no scripts in its SVG files', () => expect(files.filter((f) => extOf(f) === 'svg' && /<script|<foreignObject|\son\w+\s*=|javascript:|<!ENTITY/i.test(fs.readFileSync(f, 'utf8')))).toEqual([]));
  it('is a valid room', () => expect(parsed.ok ? [] : parsed.errors).toEqual([]));
  if (!parsed.ok) return;
  const level = parsed.level;

  it('has every file it refers to', () => mapAssets(level, (s) => { expect(fs.existsSync(s.startsWith('/') ? `public${s}` : `${ROOT}/${slug}/${s}`), s).toBe(true); return s; }));

  // What no rule reads cannot change what is possible, so it need not multiply the states.
  const rules = JSON.stringify([level.views, level.puzzles.map((p) => p.onSolve), level.combinations]);
  const reads = (type: string, field: string) => new Set([...rules.matchAll(new RegExp(`"type":"${type}","${field}":"([^"]+)"`, 'g'))].map((m) => m[1]));
  const clues = reads('clueFound', 'clueId'), doors = reads('doorFound', 'doorId'), flags = reads('flagEquals', 'flag'), counted = rules.includes('"doorsFound"'), held = reads('itemEquipped', 'itemId');
  /** How far a player has got, wherever they are standing. */
  const readFlags = [...flags], readDoors = [...doors], readClues = [...clues], items = level.items.map((i) => i.id), puzzles = level.puzzles.map((p) => p.id);
  const measure = (s: PlayState) => {
    let now = counted ? `${s.doors.length} ` : '';
    for (const f of readFlags) now += `${s.flags[f] ?? false},`;
    for (const [all, has] of [[readDoors, s.doors], [readClues, s.journal], [items, s.inventory], [puzzles, s.solved]]) { now += ' '; for (const x of all) now += has.includes(x) ? 1 : 0; }
    return now;
  };
  // Turning around keeps the same flags and things, so what was measured for them still holds.
  const known = new WeakMap<object, [PlayState, string]>();
  const progress = (s: PlayState) => {
    const k = known.get(s.flags);
    if (k && k[0].inventory === s.inventory && k[0].solved === s.solved && k[0].journal === s.journal && k[0].doors === s.doors) return k[1];
    const now = measure(s);
    known.set(s.flags, [s, now]);
    return now;
  };
  const key = (s: PlayState) => `${s.viewId} ${s.equipped} ${progress(s)}`;

  /** Everything a player could do next. */
  const next = (s: PlayState) => {
    const states: PlayState[] = [], view = level.views.find((v) => v.id === s.viewId)!;
    let won = false;
    const act = (actions: Action[], base: PlayState) => {
      const { state, effects } = applyActions(actions, base, level);
      if (effects.won) { won = true; return; }
      const p = level.puzzles.find((x) => x.id === effects.openPuzzle);
      if (p && !state.solved.includes(p.id)) act(p.onSolve, { ...state, solved: [...state.solved, p.id] });
      states.push(state);
    };
    const walk = (v: string) => { if (level.views.find((x) => x.id === v)?.onEnter.length) act([{ type: 'navigateToView', viewId: v }], s); else states.push(goTo(s, v)); };
    for (const v of [view.nav.left, view.nav.right, view.nav.back, view.parentId]) if (v) walk(v);
    for (const r of planRooms(level, s)) { const v = travelTo(level, s, r.viewIds); if (v) walk(v); }
    for (const i of s.inventory) {
      if (held.has(i)) states.push({ ...s, equipped: s.equipped === i ? null : i });
      for (const j of s.inventory) { const c = i < j && findCombination(level, i, j); if (c) act([{ type: 'consumeItem', itemId: i }, { type: 'consumeItem', itemId: j }, { type: 'giveItem', itemId: c.result }, ...c.actions], s); }
    }
    for (const h of view.hotspots.filter((x) => checkAll(x.visibleWhen, s))) { const rule = matchRule(h.rules, s); if (rule) act(rule.then, s); }
    return { states, won };
  };

  /** The room must be winnable, and never able to get stuck. Tries everything, or in a long room plays it many times over in random order. */
  it('can be finished from every reachable state', () => {
    const start = initialPlay(level), nodes = new Map([[key(start), start]]), parents = new Map<string, Set<string>>(), wins = new Set<string>();
    const queue = [start];
    while (queue.length) {
      if (nodes.size > MAX_STATES) return playMany();
      const s = queue.pop()!, from = key(s), { states, won } = next(s);
      if (won) wins.add(from);
      for (const n of states) { const k = key(n); if (!nodes.has(k)) { nodes.set(k, n); queue.push(n); } if (!parents.has(k)) parents.set(k, new Set()); parents.get(k)!.add(from); }
    }
    const ok = new Set(wins), walk = [...wins];
    while (walk.length) for (const p of parents.get(walk.pop()!) ?? []) if (!ok.has(p)) { ok.add(p); walk.push(p); }
    expect(wins.size, 'ways to win').toBeGreaterThan(0);
    expect([...nodes.keys()].filter((k) => !ok.has(k)).slice(0, 3), 'states with no way out').toEqual([]);
  }, 60_000);

  /** Each game looks at everything in reach, picks one thing that gets further, and must end in a win. */
  function playMany() {
    let seed = 1, looks = 0;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let game = 0; game < MIN_GAMES || (game < GAMES && looks < MAX_LOOKS); game++) {
      let at = initialPlay(level), done = false;
      const been = new Set([progress(at)]);
      for (let step = 0; !done; step++) {
        const here = progress(at), seen = new Set([key(at)]), look = [at], further: PlayState[] = [];
        while (look.length) {
          looks++;
          const { states, won } = next(look.pop()!);
          done ||= won;
          for (const n of states) { if (seen.has(key(n))) continue; seen.add(key(n)); (progress(n) === here ? look : further).push(n); }
        }
        if (done) break;
        const fresh = further.filter((n) => !been.has(progress(n))), choice = fresh.length ? fresh : further;
        expect(choice.length, `game ${game} is stuck in ${here}`).toBeGreaterThan(0);
        expect(step, `game ${game} never ends, at ${here}`).toBeLessThan(2000);
        at = choice[random(choice.length)];
        been.add(progress(at));
      }
    }
  }
});

/** A packed room next to its folder must open cleanly and hold exactly the same room. */
const zips = fs.readdirSync(ROOT).filter((f) => f.endsWith('.zip'));
describe.each(zips)('%s', (name) => {
  const slug = name.slice(0, -4), dir = `${ROOT}/${slug}`;
  it('imports with nothing missing and matches its folder', async () => {
    const { level, assets, notes } = await importZip(new Blob([fs.readFileSync(`${ROOT}/${name}`)]));
    const source = parseLevel(JSON.parse(fs.readFileSync(`${dir}/level.json`, 'utf8')));
    expect(notes).toEqual([]);
    expect(level).toEqual(source.ok && source.level);
    for (const [path, blob] of assets.files) expect(Buffer.from(await blob.arrayBuffer()).equals(fs.readFileSync(`${dir}/${path}`)), path).toBe(true);
  });
});
