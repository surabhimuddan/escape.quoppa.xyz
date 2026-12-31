import { AnimatePresence, motion, useMotionValue, useSpring, useTransform, type MotionValue } from 'framer-motion';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Hotspot, Layer, View } from '../types/level.schema';
import { isHotspotActive, resolveLayer, type PlayState } from '../engine/logic';
import type { AssetStore } from '../engine/assets';
import { audio } from '../audio/AudioManager';
import { isTouch, nearest } from '../ui/phone';
import { Dust } from './Dust';
import { StageCursor } from './StageCursor';

const DEPTH = { background: 0, midground: 1, foreground: 2 } as const;
/** The camera overscans slightly so parallax never exposes an edge. */
const OVERSCAN = 1.045;
/** A window of another shape than the scene may cut off this much, and no more. The camera follows the pointer to show the rest. */
const CROP = 1.25;
const clamp = (v: number) => Math.max(-1, Math.min(1, v));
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
  /** Fill the window from edge to edge, and tilt towards the pointer to show what does not fit. */
  fill?: boolean;
  /** Make the scene wider than the container and swipe to look around. For phones held upright. */
  pan?: boolean;
  lantern?: boolean;
  equippedIcon?: string;
  hiddenLayers?: Set<string>;
  children?: ReactNode;
}

export function useStageBox(cover = false, pan = false, fill = false) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0, slackX: 0, slackY: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const { clientWidth: W, clientHeight: H } = el;
      const fits = Math.min(W, (H * 16) / 9), covers = Math.max(W, (H * 16) / 9);
      // Without a pointer there is nothing to tilt towards, so a tablet shows the whole scene.
      const w = pan ? Math.min(W * PAN, (H * 16) / 9) : cover ? covers : fill && !isTouch() ? Math.min(covers, fits * CROP) : fits, h = (w * 9) / 16;
      setBox({ w, h, slackX: Math.max(0, w - W) / 2, slackY: Math.max(0, h - H) / 2 });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [cover, pan, fill]);
  return { ref, box };
}

const transition = { duration: 0.75, ease: [0.22, 0.8, 0.26, 1] as const };
type Zoom = NonNullable<StageProps['zoom']>;
const variants = {
  enter: (z: Zoom) => ({ opacity: 0, x: z.dir === 'pan-left' ? '-7%' : z.dir === 'pan-right' ? '7%' : 0, scale: z.dir === 'in' ? 0.9 : z.dir === 'out' ? 1.3 : 1 }),
  show: { opacity: 1, x: 0, scale: 1 },
  exit: (z: Zoom) => ({ opacity: 0, x: z.dir === 'pan-left' ? '7%' : z.dir === 'pan-right' ? '-7%' : 0, scale: z.dir === 'in' ? 1.7 : z.dir === 'out' ? 0.88 : 1 }),
};

export function Stage({ view, play, assets, zoom = { x: 50, y: 50, dir: 'turn' }, onHotspot, frozen, cover, framed, fill, pan, lantern, equippedIcon, hiddenLayers, children }: StageProps) {
  const { ref, box } = useStageBox(cover, pan, fill);
  const px = useMotionValue(0), py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 60, damping: 18, mass: 0.6 }), sy = useSpring(py, { stiffness: 60, damping: 18, mass: 0.6 });
  // Reaches the edge a little before the pointer does, so things there are easy to click.
  const tilt = fill && !frozen ? 1.3 : 0, camX = useTransform(sx, (v) => -clamp(v * tilt) * box.slackX), camY = useTransform(sy, (v) => -clamp(v * tilt) * box.slackY);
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
    <div ref={ref} data-testid="stage" onPointerDown={onMove} onPointerMove={onMove} onPointerLeave={(e) => { if (e.pointerType === 'mouse') mx.set(-999); if (!fill) { px.set(0); py.set(0); } }}
      onFocus={(e) => {
        // Moving through the scene by keyboard brings what is chosen into sight.
        const scene = e.currentTarget.querySelector('[data-testid=scene]')?.getBoundingClientRect();
        if (!fill || !scene || !e.target.matches('[data-hotspot]:focus-visible')) return;
        const r = e.target.getBoundingClientRect();
        px.set(clamp(((r.left + r.width / 2 - scene.left) / scene.width) * 2 - 1)); py.set(clamp(((r.top + r.height / 2 - scene.top) / scene.height) * 2 - 1));
      }}
      onScroll={(e) => { if (!pan) return; const el = e.currentTarget, middle = (el.scrollWidth - el.clientWidth) / 2; looked.current.set(view.id, el.scrollLeft); if (Math.abs(el.scrollLeft - middle) > 24) setSwiped(true); }}
      onClick={(e) => {
        if (frozen || !onHotspot || !isTouch() || (e.target as Element).closest('[data-hotspot]')) return;
        const near = nearest(e.currentTarget.querySelectorAll('[data-hotspot]'), e.clientX, e.clientY, 18);
        if (near) near.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      }}
      className={`absolute inset-0 flex items-center select-none ${framed || fill ? '' : 'bg-black'} ${pan ? 'overflow-x-auto overflow-y-hidden [scrollbar-width:none]' : `justify-center ${fill ? 'overflow-clip' : 'overflow-hidden'}`} ${lantern && !pan ? 'touch-none' : ''} ${frozen ? '' : 'stage-cursor'}`}>
      {!pan && !framed && !fill && <img src={assets.picture(resolveLayer(backdrop, play).src)} alt="" aria-hidden className="absolute inset-0 size-full scale-110 object-cover opacity-35 blur-3xl" />}
      <motion.div data-testid="scene" className={`relative shrink-0 overflow-hidden ${framed ? 'rounded-[3px] bg-black shadow-[0_0_0_1px_rgb(255_226_170/.10),0_30px_80px_-20px_#000]' : ''}`} style={{ width: box.w, height: box.h, ...(fill && { x: camX, y: camY }) }}>
        <AnimatePresence custom={zoom} initial={false}>
          <motion.div key={view.id} custom={zoom} variants={variants} initial="enter" animate="show" exit="exit" transition={transition}
            className="absolute inset-0" style={{ transformOrigin: `${zoom.x}% ${zoom.y}%` }}>
            <div className="absolute inset-0" style={{ transform: frozen ? undefined : `scale(${OVERSCAN})` }}>
              <ViewContents {...{ view, play, assets, box, sx, sy, frozen, hiddenLayers, onHotspot }} hoverId={live?.id} onHover={setHover} />
            </div>
          </motion.div>
        </AnimatePresence>
        <Atmosphere view={view} box={box} mx={mx} my={my} lantern={!!lantern} pan={!!pan} offset={ref} camX={camX} camY={camY} />
        {children}
      </motion.div>
      {pan && !swiped && box.w > 0 && <p className="glass pointer-events-none fixed bottom-[104px] left-1/2 z-20 -translate-x-1/2 rounded-full px-4 py-2 text-[13px] whitespace-nowrap text-ivory">Swipe to see more</p>}
      {!frozen && <StageCursor x={mx} y={my} hotspot={live} itemIcon={equippedIcon} />}
    </div>
  );
}

interface ContentsProps {
  view: View; play: PlayState; assets: AssetStore; box: { w: number; h: number };
  sx: MotionValue<number>; sy: MotionValue<number>; frozen?: boolean; hiddenLayers?: Set<string>;
  hoverId?: string; onHover: (h: Hotspot | null) => void; onHotspot?: StageProps['onHotspot'];
}

function ViewContents({ view, play, assets, box, sx, sy, frozen, hiddenLayers, hoverId, onHover, onHotspot }: ContentsProps) {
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

function Atmosphere({ view, box, mx, my, lantern, pan, offset, camX, camY }: { camX: MotionValue<number>; camY: MotionValue<number>; view: View; box: { w: number; h: number }; mx: MotionValue<number>; my: MotionValue<number>; lantern: boolean; pan: boolean; offset: React.RefObject<HTMLDivElement | null> }) {
  const { vignette, warmth, dust } = view.lighting;
  const r = box.w * 0.17;
  const mask = useTransform([mx, my, camX, camY], ([x, y, cx, cy]: number[]) => {
    const el = offset.current;
    const ox = !el ? 0 : pan ? -el.scrollLeft : (el.clientWidth - box.w) / 2, oy = el ? (el.clientHeight - box.h) / 2 : 0;
    return `radial-gradient(circle at ${x - ox - cx}px ${y - oy - cy}px, rgba(255,170,70,.10) 0, rgba(20,10,2,.12) ${r * 0.5}px, rgba(3,4,8,.955) ${r * 1.55}px)`;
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
