import { AnimatePresence, motion } from 'framer-motion';
import { MapPin } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import type { AssetStore } from '../engine/assets';
import { doorTotal, planRooms, travelTo } from '../engine/logic';
import { useGameStore } from '../store/useGameStore';
import type { HousePlan, Point } from '../types/level.schema';
import { Modal } from '../ui/Modal';
import { SpiralSheet } from '../ui/Spiral';
import { stains } from '../ui/stains';

const W = 1000, H = 562.5;
const px = (p: Point) => ({ x: (p.x * W) / 100, y: (p.y * H) / 100 });
/** Middle of the area, so names sit well in L-shaped rooms too. */
function middle(poly: Point[]): Point {
  let a = 0, x = 0, y = 0;
  poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], c = p.x * q.y - q.x * p.y; a += c; x += (p.x + q.x) * c; y += (p.y + q.y) * c; });
  return Math.abs(a) < 0.01 ? poly[0] : { x: x / (3 * a), y: y / (3 * a) };
}

/** The plan drawn in ink. Shared by the player and the editor, which shows every door. */
export function Plan({ map, doors, viewId, visited, assets, selected, children }: { map: HousePlan; doors: string[]; viewId?: string; visited?: string[]; assets: AssetStore; selected?: string; children?: ReactNode }) {
  return (
    <div style={map.paper === 'spiral' ? undefined : stains('map')} className={`relative aspect-video w-full overflow-hidden ${map.paper === 'spiral' ? '' : 'paper rounded-md'}`} data-testid="plan">
      {map.paper === 'spiral' && <SpiralSheet>{null}</SpiralSheet>}
      {map.image && <img src={assets.resolve(map.image)} alt="" className="absolute inset-0 size-full object-cover" draggable={false} />}
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full font-hand" aria-hidden>
        {map.rooms.map((r) => {
          const here = !!viewId && r.viewIds.includes(viewId), c = px(middle(r.polygon)), name = r.secret && visited && !r.viewIds.some((v) => visited.includes(v)) ? '?' : r.name, words = name.split(' '), half = Math.ceil(words.length / 2);
          const lines = name.length > 12 && words.length > 1 ? [words.slice(0, half).join(' '), words.slice(half).join(' ')] : [name];
          return (
            <g key={r.id} data-room={r.id} data-here={here}>
              <polygon points={r.polygon.map(px).map((p) => `${p.x},${p.y}`).join(' ')} fill={here ? '#c98a2b55' : map.image ? 'none' : '#fff3d322'} stroke={map.image ? 'none' : '#4a2a14'} strokeWidth={5} strokeLinejoin="miter" />
              {lines.map((l, i) => <text key={i} x={c.x} y={c.y + 6 + (i - (lines.length - 1) / 2) * 20} textAnchor="middle" fontSize={20} fill="#40281a">{l}</text>)}
            </g>
          );
        })}
        {map.doors.map((d, i) => {
          if (!doors.includes(d.id)) return null;
          const p = px(d);
          return (
            <g key={d.id} data-door={d.id} transform={`translate(${p.x} ${p.y})`}>
              <circle r={13} fill={selected === d.id ? '#c2504a' : '#5b3216'} stroke="#f3dfae" strokeWidth={2.5} />
              <text y={5} textAnchor="middle" fontSize={14} fontWeight={700} fill="#fbeccb" style={{ fontFamily: 'var(--font-sans)' }}>{i + 1}</text>
            </g>
          );
        })}
      </svg>
      {children}
    </div>
  );
}

export function HouseMap() {
  const { level, play, assets, mapOpen, closeMap, navigate } = useGameStore();
  const plan = level?.map, map = plan && { ...plan, rooms: planRooms(level, play) }, here = map?.rooms.find((r) => r.viewIds.includes(play.viewId));
  const frame = useRef<HTMLDivElement>(null);
  // Upright on a phone the plan is wider than the screen, so start at the room you are in.
  useEffect(() => { const el = frame.current; if (mapOpen && el && here) el.scrollLeft = (middle(here.polygon).x / 100) * el.scrollWidth - el.clientWidth / 2; }, [mapOpen, here?.id]);
  const found = map?.doors.filter((d) => play.doors.includes(d.id)) ?? [];
  return (
    <AnimatePresence>
      {mapOpen && map && (
        <Modal key="map" label={map.title} bare onClose={closeMap}>
          <motion.div className="w-[min(1100px,calc(100vw-130px),calc((100vh-190px)*16/9))] tall:w-[calc(100vw-16px)] wide:w-[min(calc(100vw-130px),calc((100dvh-96px)*16/9))]" data-testid="house-map">
            <header className="mb-3 flex items-end justify-between gap-6 px-1 wide:mb-1.5">
              <div><h2 className="font-display text-2xl font-bold text-ivory phone:text-lg">{map.title}</h2>{here && <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-mist"><MapPin size={14} className="text-brass" />You are in: {here.name}</p>}</div>
              {map.doors.length > 0 && <p className="text-right text-[13px] text-mist" data-testid="door-count"><b className="font-mono text-xl font-semibold text-brass-lit">{found.length} of {doorTotal(map)}</b> doors found</p>}
            </header>
            <div ref={frame} className="tall:overflow-x-auto"><div className="tall:w-[760px]">
            <Plan map={map} doors={play.doors} viewId={play.viewId} visited={play.visited} assets={assets}>
              {map.rooms.map((r) => {
                const to = travelTo(level, play, r.viewIds), xs = r.polygon.map((p) => p.x), ys = r.polygon.map((p) => p.y), x = Math.min(...xs), y = Math.min(...ys);
                return to && <button key={r.id} data-travel={r.id} aria-label={`Go to ${r.name}`} title={`Go to ${r.name}`} onClick={() => navigate(to, 'turn')} className="absolute rounded-sm hover:bg-[#c98a2b33] focus-visible:bg-[#c98a2b33]" style={{ left: `${x}%`, top: `${y}%`, width: `${Math.max(...xs) - x}%`, height: `${Math.max(...ys) - y}%` }} />;
              })}
            </Plan>
            </div></div>
            {map.travel && <p className="mt-3 text-center text-[13px] text-mist wide:mt-1">Choose a room you have been in to go there.</p>}
            <ul className="sr-only">{found.map((d) => <li key={d.id}>Door {map.doors.indexOf(d) + 1}: {d.name}</li>)}</ul>
          </motion.div>
        </Modal>
      )}
    </AnimatePresence>
  );
}
