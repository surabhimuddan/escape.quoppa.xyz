import type { MirrorsPuzzle, SluicePuzzle, TunePuzzle, TurnPuzzle } from '../types/level.schema';

/** The water after turning one gate, or null if it will not turn. */
export function turnGate(p: Pick<SluicePuzzle, 'max'>, level: number, change: number): number | null {
  const next = level + change;
  return next < 0 || next > p.max ? null : next;
}
/** The fewest gates that bring the water to its goal, or null if nothing does. */
export function sluiceMoves(p: Pick<SluicePuzzle, 'start' | 'max' | 'goal' | 'gates'>): string[] | null {
  const seen = new Set([p.start]), queue: { level: number; moves: string[] }[] = [{ level: p.start, moves: [] }];
  for (let at = queue.shift(); at; at = queue.shift()) {
    if (at.level === p.goal) return at.moves;
    for (const g of p.gates) { const n = turnGate(p, at.level, g.change); if (n !== null && !seen.has(n)) { seen.add(n); queue.push({ level: n, moves: [...at.moves, g.id] }); } }
  }
  return null;
}

const STEP = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] } as const;
type Dir = keyof typeof STEP;
const SLASH: Record<Dir, Dir> = { right: 'up', up: 'right', left: 'down', down: 'left' };
const BACKSLASH: Record<Dir, Dir> = { right: 'down', down: 'right', left: 'up', up: 'left' };

/** Follows the light from square to square until it reaches the target, a wall or the edge. */
export function traceLight(p: Pick<MirrorsPuzzle, 'cols' | 'rows' | 'source' | 'target' | 'mirrors' | 'walls'>, turned: string[]): { path: [number, number][]; lit: boolean } {
  let { col, row } = p.source, dir: Dir = p.source.dir;
  const path: [number, number][] = [[col, row]], seen = new Set<string>();
  for (;;) {
    const [x, y] = STEP[dir];
    col += x; row += y;
    if (col < 0 || row < 0 || col >= p.cols || row >= p.rows) return { path: [...path, [col - x / 2, row - y / 2]], lit: false };
    if (p.walls.some((w) => w.col === col && w.row === row)) return { path: [...path, [col - x / 2, row - y / 2]], lit: false };
    path.push([col, row]);
    if (col === p.target.col && row === p.target.row) return { path, lit: true };
    const m = p.mirrors.find((q) => q.col === col && q.row === row);
    if (m) dir = (turned.includes(m.id) ? BACKSLASH : SLASH)[dir];
    const k = `${col},${row},${dir}`;
    if (seen.has(k)) return { path, lit: false };
    seen.add(k);
  }
}
/** Which mirrors have to be turned, or null if no way of turning them works. */
export function mirrorAnswer(p: Parameters<typeof traceLight>[0]): string[] | null {
  for (let n = 0; n < 2 ** p.mirrors.length; n++) { const on = p.mirrors.filter((_, i) => n & (1 << i)).map((m) => m.id); if (traceLight(p, on).lit) return on; }
  return null;
}

/** How each piece of a turned picture lies at the start. Most of them are wrong, and never all in the same way. */
export function startTurns(p: Pick<TurnPuzzle, 'cut' | 'cols' | 'rows' | 'rings'>): number[] {
  if (p.cut === 'rings') return Array.from({ length: p.rings }, (_, i) => [3, 8, 5, 10, 4, 7][i]);
  return Array.from({ length: p.cols * p.rows }, (_, i) => (i % 5 === 3 ? 0 : 1 + ((i * 7 + 2) % 3)));
}
/** How much of a recording can be made out, from 0 to 1. */
export const clearness = (p: Pick<TunePuzzle, 'knobs'>, at: number[]) =>
  p.knobs.reduce((n, k, i) => n * Math.max(0, 1 - Math.abs(at[i] - k.answer) / 60), 1) ** (1.6 / p.knobs.length);
