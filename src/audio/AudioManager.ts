type Bus = 'music' | 'sfx';
export type UiSound = 'click' | 'detent' | 'key-press' | 'success' | 'error' | 'pickup' | 'combine' | 'drawer' | 'hover' | 'page';

interface Loop { src: string; stop: () => void; turn: (on: boolean) => void }

/** Web Audio mixer: two buses, cached buffers, and loops that crossfade so encoder padding never clicks. */
class AudioManager {
  private ctx: AudioContext | null = null;
  private bus: Record<Bus, GainNode> | null = null;
  private cache = new Map<string, Promise<AudioBuffer | null>>();
  private loops: Loop[] = [];
  private silent = new Set<string>();
  private generation = 0;
  private muted = localStorage.getItem('ec-muted') === '1';

  /** Browsers only allow sound after a gesture, so call this from a click. */
  unlock() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      const make = (v: number) => { const g = this.ctx!.createGain(); g.gain.value = v; g.connect(this.ctx!.destination); return g; };
      this.bus = { music: make(this.muted ? 0 : 1), sfx: make(this.muted ? 0 : 1) };
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }
  get isMuted() { return this.muted; }
  setMuted(m: boolean) {
    this.muted = m;
    localStorage.setItem('ec-muted', m ? '1' : '0');
    if (this.ctx && this.bus) for (const g of Object.values(this.bus)) { g.gain.cancelScheduledValues(this.ctx.currentTime); g.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.05); }
  }
  private load(url: string) {
    let p = this.cache.get(url);
    if (!p) {
      p = fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => this.ctx!.decodeAudioData(b))
        .catch(() => { this.cache.delete(url); return null; });
      this.cache.set(url, p);
    }
    return p;
  }
  async play(url: string, volume = 0.6) {
    if (!this.ctx || !this.bus || this.muted || !url) return;
    const buf = await this.load(url);
    if (!buf) return;
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = buf; g.gain.value = volume;
    src.connect(g).connect(this.bus.sfx); src.start();
  }
  /** The music and the weather fall silent for a while. What is heard over it is left alone. */
  hush(seconds: number) {
    if (!this.ctx || !this.bus || this.muted) return;
    const g = this.bus.music.gain, at = this.ctx.currentTime;
    g.cancelScheduledValues(at); g.setTargetAtTime(0.03, at, 0.12); g.setTargetAtTime(1, at + seconds, 1.4);
  }
  /** A struck stone or bell: a low hum with the higher rings dying away first. */
  tone(hz: number, volume = 0.5) {
    if (!this.ctx || !this.bus || this.muted) return;
    const at = this.ctx.currentTime;
    for (const [ratio, level, last] of [[1, 1, 2.6], [2.01, 0.35, 1.5], [2.76, 0.28, 0.9], [5.4, 0.12, 0.35]]) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.frequency.value = hz * ratio;
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(volume * level * 0.5, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + last);
      o.connect(g).connect(this.bus.sfx); o.start(at); o.stop(at + last);
    }
  }
  ui(name: UiSound, volume?: number) {
    const v = volume ?? { hover: 0.05, click: 0.22, detent: 0.4, 'key-press': 0.3, success: 0.6, error: 0.3, pickup: 0.6, combine: 0.6, drawer: 0.28, page: 0.6 }[name];
    void this.play(`/audio/${name}.mp3`, v);
  }
  async startLoops(tracks: { src: string; volume: number }[]) {
    this.stopLoops();
    const gen = this.generation;
    for (const t of tracks) {
      if (!this.ctx) return;
      const buf = await this.load(t.src);
      if (!buf || gen !== this.generation) continue;
      this.loops.push(this.loop(buf, t.volume, t.src));
    }
  }
  /** Fades out the loops that do not belong in this room, and brings the others back. */
  silence(srcs: string[]) { this.silent = new Set(srcs); this.loops.forEach((l) => l.turn(!this.silent.has(l.src))); }
  private loop(buf: AudioBuffer, volume: number, src: string): Loop {
    const ctx = this.ctx!, out = ctx.createGain();
    out.gain.setValueAtTime(0, ctx.currentTime);
    out.gain.linearRampToValueAtTime(this.silent.has(src) ? 0 : volume, ctx.currentTime + 2);
    out.connect(this.bus!.music);
    const fade = Math.min(1.5, buf.duration / 6), span = buf.duration - fade;
    let timer = 0, next = ctx.currentTime, live: AudioBufferSourceNode[] = [];
    const schedule = () => {
      const s = ctx.createBufferSource(), g = ctx.createGain(), at = Math.max(next, ctx.currentTime);
      s.buffer = buf;
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(1, at + fade);
      g.gain.setValueAtTime(1, at + span); g.gain.linearRampToValueAtTime(0, at + buf.duration);
      s.connect(g).connect(out); s.start(at);
      live.push(s); s.onended = () => { live = live.filter((x) => x !== s); };
      next = at + span;
      timer = window.setTimeout(schedule, Math.max(100, (next - ctx.currentTime - 1) * 1000));
    };
    schedule();
    return { src, turn: (on) => { out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(on ? volume : 0, ctx.currentTime, 0.6); }, stop: () => {
      clearTimeout(timer);
      out.gain.cancelScheduledValues(ctx.currentTime);
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
      setTimeout(() => { live.forEach((s) => s.stop()); out.disconnect(); }, 1200);
    } };
  }
  stopLoops() { this.generation++; this.loops.forEach((l) => l.stop()); this.loops = []; }
}
export const audio = new AudioManager();
