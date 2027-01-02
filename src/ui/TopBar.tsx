import { ArrowLeft, Ellipsis, Flashlight, Ghost, Lightbulb, ListChecks, Map as MapIcon, Maximize, NotebookPen, Pencil, Play, RotateCcw, Settings, Timer, Volume2, VolumeX } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { formatTime, hasPlan, scareWord } from '../engine/logic';
import { hasStarted } from '../engine/progress';
import { audio } from '../audio/AudioManager';
import { useGameStore } from '../store/useGameStore';
import { useSettings } from '../store/useSettings';
import { ask } from './Ask';
import { usePhone } from './phone';
import { readyToLeave, useLibrary } from '../store/useLibrary';

const SAVE_TEXT = { idle: 'Your changes will be saved as a new room', saving: 'Saving…', saved: 'Saved in this browser', error: 'Could not save. Export a .zip' };

export function TopBar({ children }: { children?: ReactNode }) {
  const g = useGameStore(), saving = useLibrary((s) => s.saving);
  const [muted, setMuted] = useState(audio.isMuted), [more, setMore] = useState(false), phone = usePhone();
  const editing = g.mode === 'edit', scary = g.level ? scareWord(g.level) : '';
  const view = g.level?.views.find((v) => v.id === g.play.viewId);
  const leave = async () => { if (await readyToLeave()) g.exitToHub(); };
  const restart = async () => {
    const losing = !editing && !g.won && g.level && hasStarted(g.play, g.level);
    if (!losing || await ask({ title: 'Start this room again?', body: 'You will lose your place, your things and your time.', confirm: 'Start again', danger: true })) g.reset();
  };
  const plan = !!g.level && (editing ? !!g.level.map : hasPlan(g.level, g.play));
  const mute = () => { audio.unlock(); audio.setMuted(!muted); setMuted(!muted); };
  const openSettings = () => useSettings.getState().show(true);
  const fullScreen = () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
  if (phone && !editing) {
    const main = 'icon-btn !size-11 text-ivory', newClues = g.unread.length > 0;
    const row = (Icon: typeof Timer, label: string, onClick: () => void) => <button key={label} className="btn-quiet h-11 w-full !justify-start text-[15px]" onClick={() => { setMore(false); onClick(); }}><Icon size={18} className="shrink-0 text-brass" />{label}</button>;
    return (
      <header className="absolute z-40 flex items-center tall:inset-x-0 tall:top-0 tall:h-[60px] tall:px-1 wide:top-0 wide:bottom-[56px] wide:left-0 wide:w-[58px] wide:flex-col wide:py-1">
        <button className={main} onClick={leave} aria-label="Back to all rooms"><ArrowLeft size={20} /></button>
        <div className="min-w-0 flex-1 leading-tight tall:pr-1 wide:flex-none">
          <p className="truncate font-display text-[14px] font-bold text-ivory wide:sr-only">{g.level?.title}</p>
          <p className="flex gap-2 text-xs text-mist"><span className="truncate wide:sr-only">{view?.name}</span>{g.showTimer && <time className="font-mono font-semibold text-ivory tabular-nums wide:text-[11px]" data-testid="timer">{formatTime(g.elapsed)}</time>}</p>
        </div>
        {!!g.level?.tasks.length && <button className={`${main} ${g.tasksOpen ? '!text-brass-lit' : ''}`} aria-expanded={g.tasksOpen} onClick={g.toggleTasks} aria-label="Checklist"><ListChecks size={20} /></button>}
        {g.level && <button className={`${main} relative`} onClick={g.openJournal} aria-label={newClues ? `Journal, ${g.unread.length} new` : 'Journal'}><NotebookPen size={20} />{newClues && <span className="absolute top-1.5 right-1.5 size-3 rounded-full border-2 border-obsidian bg-brass-lit" data-testid="journal-new" />}</button>}
        {plan && <button className={main} onClick={g.openMap} aria-label="Map"><MapIcon size={20} /></button>}
        <button className={`${main} ${g.hintOpen ? '!text-brass-lit' : ''}`} aria-expanded={g.hintOpen} onClick={g.toggleHint} aria-label="Hint"><Lightbulb size={20} /></button>
        <button className={main} aria-expanded={more} onClick={() => setMore(!more)} aria-label="More"><Ellipsis size={20} /></button>
        {more && (
          <>
            <div className="fixed inset-0" onClick={() => setMore(false)} />
            <div className="glass absolute top-[58px] right-2 w-56 rounded-xl p-1.5 wide:top-2 wide:max-h-[calc(100dvh-16px)] wide:overflow-y-auto wide:right-auto wide:left-[62px]">
              {row(Flashlight, g.lantern ? 'Put the torch away' : 'Use the torch', g.toggleLantern)}
              {row(Timer, g.showTimer ? 'Hide timer' : 'Show timer', g.toggleTimer)}
              {row(muted ? VolumeX : Volume2, muted ? 'Turn sound on' : 'Turn sound off', mute)}
              {scary && row(Ghost, g.calm ? `Turn ${scary} on` : `Turn ${scary} off`, g.toggleCalm)}
              {document.fullscreenEnabled && row(Maximize, 'Full screen', fullScreen)}
              {row(Settings, 'Settings', openSettings)}
              {row(RotateCcw, 'Start again', () => void restart())}
            </div>
          </>
        )}
      </header>
    );
  }
  return (
    <header className={`z-40 grid grid-cols-[1fr_auto_1fr] items-center gap-4 ${editing ? 'h-14 border-b border-line bg-panel px-3' : 'pointer-events-none absolute inset-x-0 top-0 p-3 [&>*]:pointer-events-auto'}`}>
      <div className={`flex w-fit min-w-0 items-center gap-1 ${editing ? '' : 'hud rounded-lg py-1 pr-4 pl-1'}`}>
        <button className="icon-btn" onClick={leave} aria-label="Back to all rooms"><ArrowLeft size={18} /></button>
        <div className="min-w-0 leading-tight">
          <p className="truncate font-display text-[15px] font-bold text-ivory">{g.level?.title}</p>
          {editing ? <p className={`truncate text-xs ${saving === 'error' ? 'text-[#e58b84]' : 'text-mist'}`} role="status" data-testid="save-state">{SAVE_TEXT[saving]}</p> : <p className="truncate text-xs text-mist">{view?.name}</p>}
        </div>
      </div>
      <div className="flex justify-center">
        <div className={`flex rounded-lg p-1 ${editing ? 'border border-line bg-obsidian' : 'hud'}`} role="tablist" aria-label="Mode">
          {([['play', 'Play', Play], ['edit', 'Edit', Pencil]] as const).map(([m, label, Icon]) => (
            <button key={m} role="tab" aria-selected={g.mode === m} onClick={() => g.setMode(m)} className={`btn h-8 px-3 ${g.mode === m ? 'bg-brass/20 text-brass-lit' : 'text-mist hover:text-ivory'}`}><Icon size={14} />{label}</button>
          ))}
        </div>
      </div>
      <div className={`ml-auto flex w-fit items-center ${editing ? 'gap-1' : 'hud rounded-lg p-1'}`}>
        {children}
        {!editing && (
          <>
            {g.showTimer && <time className="px-3 font-mono text-[15px] font-semibold text-ivory tabular-nums" data-testid="timer">{formatTime(g.elapsed)}</time>}
            <button className="icon-btn" onClick={g.toggleTimer} aria-label={g.showTimer ? 'Hide timer' : 'Show timer'} title={g.showTimer ? 'Hide timer' : 'Show timer'}><Timer size={18} /></button>
            <button className={`icon-btn ${g.lantern ? '!text-brass-lit' : ''}`} aria-pressed={g.lantern} onClick={g.toggleLantern} aria-label="Torch" title="Explore by torchlight"><Flashlight size={18} /></button>
          </>
        )}
        <button className="icon-btn" onClick={mute} aria-label={muted ? 'Turn sound on' : 'Turn sound off'} title={muted ? 'Turn sound on' : 'Turn sound off'}>{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
        <button className="icon-btn" onClick={restart} aria-label={editing ? 'Reset playtest state' : 'Start again'} title={editing ? 'Reset playtest state' : 'Start again'}><RotateCcw size={17} /></button>
        {!editing && (
          <>
            {scary && <button className={`icon-btn ${g.calm ? 'opacity-45' : ''}`} onClick={g.toggleCalm} aria-pressed={!g.calm} aria-label={`${scary[0].toUpperCase()}${scary.slice(1)}`} title={`${scary[0].toUpperCase()}${scary.slice(1)} are ${g.calm ? 'off' : 'on'}`}><Ghost size={18} /></button>}
            <button className="icon-btn" onClick={fullScreen} aria-label="Full screen" title="Full screen"><Maximize size={17} /></button>
            <button className="icon-btn" onClick={openSettings} aria-label="Settings" title="Settings"><Settings size={17} /></button>
            {g.level && <button className="btn relative ml-1 h-9 bg-white/6 hover:bg-white/12" onClick={g.openJournal} aria-label={g.unread.length ? `Journal, ${g.unread.length} new` : 'Journal'}><NotebookPen size={16} />Journal{g.unread.length > 0 && <span className="absolute -top-1 -right-1 size-3 rounded-full border-2 border-obsidian bg-brass-lit" data-testid="journal-new" />}</button>}
            {plan && <button className="btn ml-1 h-9 bg-white/6 hover:bg-white/12" onClick={g.openMap}><MapIcon size={16} />Map</button>}
            <button className={`btn ml-1 h-9 ${g.hintOpen ? 'bg-brass/25 text-brass-lit' : 'bg-white/6 hover:bg-white/12'}`} aria-expanded={g.hintOpen} onClick={g.toggleHint}><Lightbulb size={16} />Hint</button>
          </>
        )}
      </div>
    </header>
  );
}
