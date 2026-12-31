import type { LevelDefinition } from '../types/level.schema';

export type AssetKind = 'image' | 'audio';
type Visit = (src: string, kind: AssetKind) => string;

/** Copy a level while visiting every asset reference in it. The visitor returns the replacement path. */
export function mapAssets(level: LevelDefinition, visit: Visit): LevelDefinition {
  const l = structuredClone(level);
  const img = (s: string) => visit(s, 'image'), snd = (s: string) => visit(s, 'audio');
  const acts = (list: LevelDefinition['puzzles'][number]['onSolve']) => list.forEach((a) => {
    if (a.type === 'playSound') a.src = snd(a.src);
    if (a.type === 'scare') { if (a.image) a.image = img(a.image); if (a.sound) a.sound = snd(a.sound); }
    if (a.type === 'dread' && a.sound) a.sound = snd(a.sound);
  });
  if (l.cover) l.cover = img(l.cover);
  if (l.audio.music) l.audio.music.src = snd(l.audio.music.src);
  l.audio.ambience.forEach((a) => (a.src = snd(a.src)));
  l.items.forEach((i) => { i.icon = img(i.icon); if (i.spin) i.spin.src = img(i.spin.src); });
  l.journal.people.forEach((p) => { if (p.portrait) p.portrait = img(p.portrait); p.later.forEach((x) => { if (x.portrait) x.portrait = img(x.portrait); }); });
  l.victory.endings.forEach((e) => { if (e.image) e.image = img(e.image); });
  l.victory.report?.pages.forEach((p) => { if (p.image) p.image = img(p.image); });
  l.journal.clues.forEach((c) => { if (c.image) c.image = img(c.image); });
  l.chapters.forEach((c) => { if (c.image) c.image = img(c.image); });
  if (l.map?.image) l.map.image = img(l.map.image);
  l.combinations.forEach((c) => acts(c.actions));
  l.puzzles.forEach((p) => {
    acts(p.onSolve);
    if (p.type === 'clutter' || p.type === 'turn') p.image = img(p.image);
    if (p.type === 'rub') { p.image = img(p.image); p.under = img(p.under); }
    if (p.type === 'tune' && p.sound) p.sound = snd(p.sound);
    if (p.type === 'tell') p.steps.forEach((x) => { if (x.image) x.image = img(x.image); });
    if (p.type === 'place') { if (p.wrongSound) p.wrongSound = snd(p.wrongSound); if (p.image) p.image = img(p.image); p.pieces.forEach((x) => { if (x.image) x.image = img(x.image); }); }
    if (p.type === 'note') p.pages.forEach((g) => { if (g.image) g.image = img(g.image); });
  });
  l.views.forEach((v) => {
    v.layers.forEach((y) => { y.src = img(y.src); y.states.forEach((s) => { if (s.src) s.src = img(s.src); }); });
    v.onEnter.forEach((r) => acts(r.then));
    v.hotspots.forEach((h) => h.rules.forEach((r) => acts(r.then)));
  });
  return l;
}
