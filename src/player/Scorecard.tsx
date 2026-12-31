import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, Check, Copy, Download, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { audio } from '../audio/AudioManager';
import { doorTotal, endingFor, formatTime, reportPages } from '../engine/logic';
import { useGameStore } from '../store/useGameStore';
import { readyToLeave } from '../store/useLibrary';
import { Modal } from '../ui/Modal';
import { Report } from './Report';

function load(src: string) {
  return new Promise<HTMLImageElement | null>((r) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
}

export function Scorecard() {
  const { won, level, elapsed, hintsUsed, play, reset, exitToHub, assets } = useGameStore();
  const [copied, setCopied] = useState(false), [reading, setReading] = useState(false);
  if (!level) return null;
  const ending = endingFor(level, play), report = level.victory.report, pages = reportPages(level, play);
  const cover = ending.image ?? level.cover ?? level.views.find((v) => v.id === level.startView)?.layers[0].src;
  const puzzles = level.puzzles.filter((p) => p.type !== 'note');
  const solved = puzzles.filter((p) => play.solved.includes(p.id)).length;
  const hints = Object.keys(hintsUsed).length, answers = Object.values(hintsUsed).filter((v) => v === 2).length;
  const par = level.estimatedMinutes * 60_000;
  const more = level.victory.toBeContinued;
  const rank = more ? (level.chapters.length ? `End of chapter ${Math.max(1, level.chapters.findIndex((c) => c.id === play.chapter) + 1)}` : 'More to come') : hints === 0 && elapsed <= par ? 'Master escapist' : answers === 0 && elapsed <= par * 1.5 ? 'Keen observer' : 'Free at last';
  const stats: [string, string][] = [['Time', formatTime(elapsed)], ['Hints', String(hints)], ['Puzzles', `${solved} of ${puzzles.length}`]];
  if (level.map?.doors.length) stats.push(['Doors', `${play.doors.length} of ${doorTotal(level.map)}`]);

  const copy = async () => {
    await navigator.clipboard.writeText(`I ${more ? 'have played' : 'escaped'} "${level.title}" ${more ? 'for' : 'in'} ${formatTime(elapsed)} with ${hints} ${hints === 1 ? 'hint' : 'hints'}. ${rank}.\nMade with Quoppa Escape Studio`);
    setCopied(true); window.setTimeout(() => setCopied(false), 1800);
  };
  const download = async () => {
    const c = document.createElement('canvas'), g = c.getContext('2d')!;
    c.width = 1200; c.height = 630;
    g.fillStyle = '#0b0d12'; g.fillRect(0, 0, 1200, 630);
    const im = cover ? await load(assets.resolve(cover)) : null;
    if (im) { const s = Math.max(1200 / im.width, 630 / im.height); g.drawImage(im, (1200 - im.width * s) / 2, (630 - im.height * s) / 2, im.width * s, im.height * s); }
    const shade = g.createLinearGradient(0, 0, 0, 630);
    shade.addColorStop(0, 'rgba(8,9,13,.45)'); shade.addColorStop(1, 'rgba(8,9,13,.95)');
    g.fillStyle = shade; g.fillRect(0, 0, 1200, 630);
    g.fillStyle = '#efe6d3'; g.font = '700 62px Cinzel, Georgia, serif'; g.fillText(level.title, 70, 330, 1060);
    g.fillStyle = '#f3c871'; g.font = '500 32px Cinzel, Georgia, serif'; g.fillText(rank, 70, 382);
    stats.forEach(([k, v], i) => {
      g.fillStyle = '#fff'; g.font = '600 46px "JetBrains Mono", monospace'; g.fillText(v, 70 + i * (stats.length > 3 ? 275 : 300), 500);
      g.fillStyle = '#a3a9b6'; g.font = '400 24px "Inter Variable", sans-serif'; g.fillText(k, 70 + i * (stats.length > 3 ? 275 : 300), 538);
    });
    g.textAlign = 'right'; g.fillText('Quoppa Escape Studio', 1130, 590);
    c.toBlob((b) => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${level.id}-scorecard.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); });
  };
  return (
    <AnimatePresence mode="wait">
      {won && reading && report && <Report key="report" title={report.title} pages={pages} onClose={() => setReading(false)} />}
      {won && !reading && (
        <Modal key="card" label="You escaped" closeOnBackdrop={false} className="w-[620px] max-w-full overflow-hidden">
          <div className="relative h-56 overflow-hidden phone:h-36" data-testid="victory">
            {cover && <motion.img src={assets.resolve(cover)} alt="" initial={{ scale: 1.25 }} animate={{ scale: 1.02 }} transition={{ duration: 5, ease: 'easeOut' }} className="size-full object-cover" />}
            <div className="absolute inset-0 bg-linear-to-t from-[#0f1117] to-transparent" />
            <div className="absolute inset-x-8 bottom-4">
              <h2 className="font-display text-4xl font-bold text-ivory phone:text-2xl">{ending.title}</h2>
              <p className="mt-1 font-display text-lg text-brass-lit">{rank}</p>
            </div>
          </div>
          <div className="px-8 pt-4 pb-8 phone:px-4 phone:pb-4">
            {ending.text && <p className="text-[15px] whitespace-pre-line text-ivory/85">{ending.text}</p>}
            {more && <p className="mt-3 text-[13px] text-mist">Your place is saved, so you can go on from here when the next chapter arrives.</p>}
            <dl className="mt-6 grid auto-cols-fr grid-flow-col divide-x divide-line rounded-lg border border-line bg-obsidian/60">
              {stats.map(([k, v], i) => (
                <motion.div key={k} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 + i * 0.2 }} className="flex flex-col-reverse px-4 py-4 phone:px-2 phone:py-3">
                  <dt className="text-[13px] text-mist">{k}</dt><dd className={`font-mono ${stats.length > 3 ? 'text-xl phone:text-[15px]' : 'text-2xl phone:text-lg'} whitespace-nowrap font-semibold text-ivory`}>{v}</dd>
                </motion.div>
              ))}
            </dl>
            {pages.length > 0 && (
              <button className="group mt-6 flex w-full items-center gap-4 rounded-lg border border-line bg-obsidian/60 px-4 py-3 text-left transition-colors hover:border-brass" onClick={() => { audio.ui('page', 0.4); setReading(true); }}>
                <BookOpen size={20} className="shrink-0 text-brass-lit" /><span className="min-w-0"><span className="block font-display text-[17px] text-ivory">{report!.title}</span><span className="block text-[13px] text-mist">Everything that happened, page by page. Only if you want to know.</span></span>
              </button>
            )}
            <div className="mt-6 flex flex-wrap gap-2">
              <button className="btn-brass" onClick={download}><Download size={16} />Save card</button>
              <button className="btn-line" onClick={copy}>{copied ? <Check size={16} /> : <Copy size={16} />}{copied ? 'Copied' : 'Copy result'}</button>
              <button className="btn-quiet ml-auto" onClick={reset}><RotateCcw size={16} />Play again</button>
              <button className="btn-quiet" onClick={async () => { if (await readyToLeave()) exitToHub(); }}>All rooms</button>
            </div>
          </div>
        </Modal>
      )}
    </AnimatePresence>
  );
}
