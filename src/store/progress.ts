import { clearProgress } from '../engine/progress';
import { useGameStore } from './useGameStore';

/* Remembers the place in the room being played. Saved on every step, and the clock when the player leaves. */
const saveNow = () => useGameStore.getState().saveProgress();
useGameStore.subscribe((s, p) => {
  if (s.mode !== 'play' || s.progressKey !== p.progressKey) return;
  if (s.won && !p.won && s.progressKey) { if (!s.level?.victory.toBeContinued) clearProgress(s.progressKey); return; }
  if (s.play !== p.play || s.hintsUsed !== p.hintsUsed || s.unread !== p.unread || s.log !== p.log || Math.floor(s.elapsed / 10_000) !== Math.floor(p.elapsed / 10_000)) saveNow();
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });
window.addEventListener('pagehide', saveNow);
