import type { Action, Condition, LevelDefinition, Rule } from '../types/level.schema';

export function uniqueId(base: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const slug = base.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'item';
  if (!used.has(slug)) return slug;
  for (let n = 2; ; n++) if (!used.has(`${slug}-${n}`)) return `${slug}-${n}`;
}

/** After something is deleted, drop whatever still points at it so the room stays valid. */
export function pruneReferences(level: LevelDefinition): LevelDefinition {
  const views = new Set(level.views.map((v) => v.id)), items = new Set(level.items.map((i) => i.id)), puzzles = new Set(level.puzzles.map((p) => p.id));
  const clues = new Set(level.journal.clues.map((c) => c.id)), people = new Set(level.journal.people.map((p) => p.id));
  const doors = new Set(level.map?.doors.map((d) => d.id));
  const chapters = new Set(level.chapters.map((c) => c.id));
  const alive = (x: Condition | Action) =>
    !('itemId' in x && !items.has(x.itemId)) && !('puzzleId' in x && !puzzles.has(x.puzzleId)) && !('viewId' in x && !views.has(x.viewId)) && !('clueId' in x && !clues.has(x.clueId)) && !('doorId' in x && !doors.has(x.doorId)) && !('chapterId' in x && !chapters.has(x.chapterId)) && !(x.type === 'doorsFound' && !doors.size);
  // Removing one condition would make a rule fire more often than intended, so the whole rule goes.
  const rules = (list: Rule[]) => list.filter((r) => r.when.every(alive)).map((r) => ({ ...r, then: r.then.filter(alive) }));
  if (!views.has(level.startView)) level.startView = level.views[0].id;
  level.journal.clues.forEach((c) => { if (c.personId && !people.has(c.personId)) { delete c.personId; c.said = false; } });
  for (const a of [level.audio.music, ...level.audio.ambience]) if (a?.notIn) a.notIn = a.notIn.filter((v) => views.has(v));
  level.map?.rooms.forEach((r) => { r.viewIds = r.viewIds.filter((v) => views.has(v)); r.when = r.when.filter(alive); });
  level.combinations = level.combinations.filter((c) => [...c.ingredients, c.result].every((i) => items.has(i)));
  level.combinations.forEach((c) => (c.actions = c.actions.filter(alive)));
  level.puzzles.forEach((p) => (p.onSolve = p.onSolve.filter(alive)));
  level.hints.forEach((h) => { h.when = h.when.filter(alive); h.viewIds = h.viewIds.filter((v) => views.has(v)); });
  level.tasks.forEach((t) => (t.viewIds = t.viewIds.filter((v) => views.has(v))));
  level.journal.story = level.journal.story.filter((x) => x.when.every(alive));
  level.tasks = level.tasks.filter((t) => t.viewIds.length && [...t.when, ...t.done].every(alive));
  level.showcase = level.showcase.filter((s) => views.has(s.viewId));
  level.journal.people.forEach((p) => (p.later = p.later.filter((x) => x.when.every(alive))));
  level.victory.endings = level.victory.endings.filter((e) => e.when.every(alive));
  level.victory.report?.pages.forEach((p) => (p.when = p.when.filter(alive)));
  level.views.forEach((v) => {
    if (v.parentId && !views.has(v.parentId)) delete v.parentId;
    for (const d of ['left', 'right', 'back'] as const) { const t = v.nav[d]; if (t && !views.has(t)) delete v.nav[d]; }
    v.layers.forEach((l) => (l.states = l.states.filter((s) => s.when.every(alive))));
    v.onEnter = rules(v.onEnter);
    v.hotspots.forEach((h) => {
      if (h.layerId && !v.layers.some((l) => l.id === h.layerId)) delete h.layerId;
      h.visibleWhen = h.visibleWhen.filter(alive);
      h.rules = rules(h.rules);
    });
  });
  return level;
}

/** Every flag a room mentions, declared or not. */
export function allFlags(level: LevelDefinition): string[] {
  const out = new Set(Object.keys(level.flags));
  const c = (l: Condition[]) => l.forEach((x) => x.type === 'flagEquals' && out.add(x.flag));
  const a = (l: Action[]) => l.forEach((x) => x.type === 'setFlag' && out.add(x.flag));
  level.puzzles.forEach((p) => a(p.onSolve));
  level.combinations.forEach((x) => a(x.actions));
  level.hints.forEach((h) => { out.add(h.requiredFlagNotSet); c(h.when); });
  level.tasks.forEach((t) => { c(t.when); c(t.done); });
  level.journal.story.forEach((x) => c(x.when));
  level.map?.rooms.forEach((r) => c(r.when));
  [...level.victory.endings, ...(level.victory.report?.pages ?? [])].forEach((x) => c(x.when));
  level.views.forEach((v) => { v.onEnter.forEach((r) => { c(r.when); a(r.then); }); v.layers.forEach((l) => l.states.forEach((s) => c(s.when))); v.hotspots.forEach((h) => { c(h.visibleWhen); h.rules.forEach((r) => { c(r.when); a(r.then); }); }); });
  return [...out].filter(Boolean).sort();
}
