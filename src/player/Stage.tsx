import { AnimatePresence, motion, useMotionValue, useSpring, useTransform, type MotionValue } from 'framer-motion';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Hotspot, Layer, View } from '../types/level.schema';
import { isHotspotActive, resolveLayer, type PlayState } from '../engine/logic';
import type { AssetStore } from '../engine/assets';
import { DoorOpen } from 'lucide-react';
import { audio } from '../audio/AudioManager';
import { isTouch, nearest } from '../ui/phone';
import { Dust } from './Dust';
import { StageCursor } from './StageCursor';

const DEPTH = { background: 0, midground: 1, foreground: 2 } as const;
/** The camera overscans slightly so parallax never exposes an edge. */
const OVERSCAN = 1.045;
/** How many screens wide the scene is on a phone held upright. */
const PAN = 2.3;

export interface StageProps {
  view: View;
  play: PlayState;
  assets: AssetStore;
  zoom?: { x: number; y: number; dir: 'in' | 'out' | 'pan-left' | 'pan-right' | 'turn' };
  onHotspot?: (id: string, origin: { x: number; y: number }) => void;
  /** Editing freezes the camera so coordinates under the pointer are exact. */
  frozen?: boolean;
  /** Fill the container and crop, instead of fitting inside it. For backdrops only. */
  cover?: boolean;
  /** The screen around the scene is drawn by whoever shows it. */
  framed?: boolean;
  /** Let the sides of the scene melt into what is behind it, so a wide window has no black bars. */
  soft?: boolean;
  /** Take the signs away for a moment. */
  hushed?: boolean;
  /** Make the scene wider than the container and swipe to look around. For phones held upright. */
  pan?: boolean;
  lantern?: boolean;
  equippedIcon?: string;
  hiddenLayers?: Set<string>;
  children?: ReactNode;
}

export function useStageBox(cover = false, pan = false) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const { clientWidth: W, clientHeight: H } = el;
      const w = (cover ? Math.max : Math.min)(pan ? W * PAN : W, (H * 16) / 9);
      setBox({ w, h: (w * 9) / 16 });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [cover, pan]);
  return { ref, box };
}

const transition = { duration: 0.75, ease: [0.22, 0.8, 0.26, 1] as const };
type Zoom = NonNullable<StageProps['zoom']>;
const variants = {
  enter: (z: Zoom) => ({ opacity: 0, x: z.dir === 'pan-left' ? '-7%' : z.dir === 'pan-right' ? '7%' : 0, scale: z.dir === 'in' ? 0.9 : z.dir === 'out' ? 1.3 : 1 }),
  show: { opacity: 1, x: 0, scale: 1 },
  exit: (z: Zoom) => ({ opacity: 0, x: z.dir === 'pan-left' ? '7%' : z.dir === 'pan-right' ? '-7%' : 0, scale: z.dir === 'in' ? 1.7 : z.dir === 'out' ? 0.88 : 1 }),
};

export function Stage({ view, play, assets, zoom = { x: 50, y: 50, dir: 'turn' }, onHotspot, frozen, cover, framed, soft, hushed, pan, lantern, equippedIcon, hiddenLayers, children }: StageProps) {
  const { ref, box } = useStageBox(cover, pan);
  const px = useMotionValue(0), py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 60, damping: 18, mass: 0.6 }), sy = useSpring(py, { stiffness: 60, damping: 18, mass: 0.6 });
  const mx = useMotionValue(-999), my = useMotionValue(-999);
  const [hover, setHover] = useState<Hotspot | null>(null);

  useEffect(() => { if (frozen) { px.set(0); py.set(0); } }, [frozen, px, py]);
  useEffect(() => setHover(null), [view.id]);
  // A hotspot can vanish under the pointer (an item gets picked up); drop its cursor too.
  const live = hover && view.hotspots.some((h) => h.id === hover.id && isHotspotActive(h, play)) ? hover : null;

  // Each place opens in the middle, or where you left it.
  const looked = useRef(new Map<string, number>()), [swiped, setSwiped] = useState(false);
  useLayoutEffect(() => { const el = ref.current; if (el && pan) el.scrollLeft = looked.current.get(view.id) ?? (box.w - el.clientWidth) / 2; }, [view.id, pan, box.w, ref]);
  // There is no pointer to follow on a touch screen, so the torch starts in the middle and moves to each tap.
  useEffect(() => { const el = ref.current; if (el && lantern && isTouch()) { mx.set(el.clientWidth / 2); my.set(el.clientHeight / 2); } }, [lantern, view.id, mx, my, ref]);

  const onMove = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    mx.set(e.clientX - r.left); my.set(e.clientY - r.top);
    if (!frozen && e.pointerType === 'mouse') { px.set(((e.clientX - r.left) / r.width) * 2 - 1); py.set(((e.clientY - r.top) / r.height) * 2 - 1); }
  };
  const backdrop = view.layers.find((l) => l.depth === 'background') ?? view.layers[0];

  return (
    <div ref={ref} data-testid="stage" onPointerDown={onMove} onPointerMove={onMove} onPointerLeave={(e) => { if (e.pointerType === 'mouse') mx.set(-999); px.set(0); py.set(0); }}
      onScroll={(e) => { if (!pan) return; const el = e.currentTarget, middle = (el.scrollWidth - el.clientWidth) / 2; looked.current.set(view.id, el.scrollLeft); if (Math.abs(el.scrollLeft - middle) > 24) setSwiped(true); }}
      onClick={(e) => {
        if (frozen || !onHotspot || !isTouch() || (e.target as Element).closest('[data-hotspot]')) return;
        const near = nearest(e.currentTarget.querySelectorAll('[data-hotspot]'), e.clientX, e.clientY, 18);
        if (near) near.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      }}
      className={`absolute inset-0 flex items-center select-none ${framed || soft ? '' : 'bg-black'} ${pan ? 'overflow-x-auto overflow-y-hidden [scrollbar-width:none]' : 'justify-center overflow-hidden'} ${lantern && !pan ? 'touch-none' : ''} ${frozen ? '' : 'stage-cursor'}`}>
      {!pan && !framed && !soft && <img src={assets.picture(resolveLayer(backdrop, play).src)} alt="" aria-hidden className="absolute inset-0 size-full scale-110 object-cover opacity-35 blur-3xl" />}
      <div data-testid="scene" className={`relative shrink-0 overflow-hidden ${framed ? 'rounded-[3px] bg-black shadow-[0_0_0_1px_rgb(255_226_170/.10),0_30px_80px_-20px_#000]' : ''}`} style={{ width: box.w, height: box.h, maskImage: soft && (ref.current?.clientWidth ?? 0) - box.w > 8 ? 'linear-gradient(90deg, transparent, #000 5%, #000 95%, transparent)' : undefined }}>
        <AnimatePresence custom={zoom} initial={false}>
          <motion.div key={view.id} custom={zoom} variants={variants} initial="enter" animate="show" exit="exit" transition={transition}
            className="absolute inset-0" style={{ transformOrigin: `${zoom.x}% ${zoom.y}%` }}>
            <div className="absolute inset-0" style={{ transform: frozen ? undefined : `scale(${OVERSCAN})` }}>
              <ViewContents {...{ view, play, assets, box, sx, sy, frozen, hushed, hiddenLayers, onHotspot }} hoverId={live?.id} onHover={setHover} />
            </div>
          </motion.div>
        </AnimatePresence>
        <Atmosphere view={view} box={box} mx={mx} my={my} lantern={!!lantern} pan={!!pan} offset={ref} />
        {children}
      </div>
      {pan && !swiped && box.w > 0 && <p className="glass pointer-events-none fixed bottom-[104px] left-1/2 z-20 -translate-x-1/2 rounded-full px-4 py-2 text-[13px] whitespace-nowrap text-ivory">Swipe to see more</p>}
      {!frozen && <StageCursor x={mx} y={my} hotspot={live} itemIcon={equippedIcon} />}
    </div>
  );
}

interface ContentsProps {
  view: View; play: PlayState; assets: AssetStore; box: { w: number; h: number };
  sx: MotionValue<number>; sy: MotionValue<number>; frozen?: boolean; hushed?: boolean; hiddenLayers?: Set<string>;
  hoverId?: string; onHover: (h: Hotspot | null) => void; onHotspot?: StageProps['onHotspot'];
}

function ViewContents({ view, play, assets, box, sx, sy, frozen, hushed, hiddenLayers, hoverId, onHover, onHotspot }: ContentsProps) {
  const layers = useMemo(() => [...view.layers].sort((a, b) => DEPTH[a.depth] - DEPTH[b.depth]), [view.layers]);
  const scale = box.w / 1920;
  return (
    <>
      {layers.map((l) => (
        <ParallaxGroup key={l.id} amount={frozen ? 0 : l.parallax * scale} sx={sx} sy={sy}>
          {!hiddenLayers?.has(l.id) && <LayerImage layer={l} play={play} assets={assets} />}
        </ParallaxGroup>
      ))}
      {!frozen && view.hotspots.filter((h) => isHotspotActive(h, play)).map((h) => {
        const layer = view.layers.find((l) => l.id === h.layerId) ?? layers[0];
        const act = (origin: { x: number; y: number }) => { audio.unlock(); onHotspot?.(h.id, origin); };
        const cx = h.polygon.reduce((s, p) => s + p.x, 0) / h.polygon.length, cy = h.polygon.reduce((s, p) => s + p.y, 0) / h.polygon.length;
        // A big shape filled with light turns into a grey ghost, so the bigger it is, the fainter it glows.
        const size = Math.abs(h.polygon.reduce((s, p, i) => { const q = h.polygon[(i + 1) % h.polygon.length]; return s + p.x * q.y - q.x * p.y; }, 0)) / 2;
        const glow = Math.min(0.17, Math.max(0.05, 0.17 * Math.sqrt(120 / size))).toFixed(3);
        return (
          <ParallaxGroup key={h.id} amount={layer.parallax * scale} sx={sx} sy={sy} passThrough>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="hotspot-glow pointer-events-none absolute inset-0 size-full overflow-visible">
              <polygon
                data-hotspot={h.id} role="button" tabIndex={0} aria-label={h.label}
                points={h.polygon.map((p) => `${p.x},${p.y}`).join(' ')} vectorEffect="non-scaling-stroke" style={{ '--glow': glow } as CSSProperties}
                className={`hotspot ${hoverId === h.id ? 'is-hover' : ''}`}
                onPointerEnter={() => { onHover(h); audio.ui('hover'); }} onPointerLeave={() => onHover(null)}
                onClick={() => act({ x: cx, y: cy })}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act({ x: cx, y: cy }); } }}
              />
            </svg>
            {h.signpost && hoverId !== h.id && !hushed && <span aria-hidden data-signpost={h.id} className="pointer-events-none absolute flex -translate-1/2 flex-col items-center gap-1.5" style={{ left: `${Math.min(86, Math.max(14, cx))}%`, top: `${cy}%` }}>
              <i className="signpost grid size-10 place-items-center rounded-full border border-brass-lit/70 bg-[#0b0c10b8] text-brass-lit"><DoorOpen size={19} /></i>
              <span className="caption relative text-[13px] font-medium whitespace-nowrap text-ivory">{h.signpost}</span></span>}
          </ParallaxGroup>
        );
      })}
    </>
  );
}

function ParallaxGroup({ amount, sx, sy, passThrough, children }: { amount: number; sx: MotionValue<number>; sy: MotionValue<number>; passThrough?: boolean; children: ReactNode }) {
  const x = useTransform(sx, (v) => -v * amount), y = useTransform(sy, (v) => -v * amount * 0.45);
  return <motion.div className={`absolute inset-0 ${passThrough ? 'pointer-events-none' : ''}`} style={{ x, y }}>{children}</motion.div>;
}

function LayerImage({ layer, play, assets }: { layer: Layer; play: PlayState; assets: AssetStore }) {
  const { src, opacity, visible } = resolveLayer(layer, play);
  const r = layer.rect;
  const style = r ? { left: `${r.x}%`, top: `${r.y}%`, width: `${r.w}%`, height: `${r.h}%` } : { inset: 0, width: '100%', height: '100%' };
  return (
    <AnimatePresence initial={false}>
      {visible && (
        <motion.img key={src} src={assets.picture(src)} alt="" draggable={false} data-layer={layer.id}
          initial={{ opacity: 0 }} animate={{ opacity }} exit={{ opacity: 0, transition: { duration: 0.9, delay: 0.25 } }} transition={{ duration: 0.7 }}
          className="pointer-events-none absolute object-fill" style={style} />
      )}
    </AnimatePresence>
  );
}

function Atmosphere({ view, box, mx, my, lantern, pan, offset }: { view: View; box: { w: number; h: number }; mx: MotionValue<number>; my: MotionValue<number>; lantern: boolean; pan: boolean; offset: React.RefObject<HTMLDivElement | null> }) {
  const { vignette, warmth, dust } = view.lighting;
  const r = box.w * 0.17;
  const mask = useTransform([mx, my], ([x, y]: number[]) => {
    const el = offset.current;
    const ox = !el ? 0 : pan ? -el.scrollLeft : (el.clientWidth - box.w) / 2, oy = el ? (el.clientHeight - box.h) / 2 : 0;
    return `radial-gradient(circle at ${x - ox}px ${y - oy}px, rgba(255,170,70,.10) 0, rgba(20,10,2,.12) ${r * 0.5}px, rgba(3,4,8,.955) ${r * 1.55}px)`;
  });
  return (
    <div className="pointer-events-none absolute inset-0">
      <div className="flicker absolute inset-0 mix-blend-soft-light" style={{ opacity: warmth, background: 'radial-gradient(90% 80% at 50% 35%, #ffb04d, transparent 75%)' }} />
      {dust > 0 && <Dust density={dust} width={box.w} height={box.h} />}
      <div className="absolute inset-0" style={{ background: `radial-gradient(120% 105% at 50% 45%, transparent 48%, rgba(4,5,8,${vignette}) 100%)` }} />
      <AnimatePresence>{lantern && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0" style={{ background: mask }} />}</AnimatePresence>
    </div>
  );
}
