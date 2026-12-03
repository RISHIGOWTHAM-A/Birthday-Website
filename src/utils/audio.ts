import { birthdayConfig } from "../config/birthdayConfig";

/**
 * Audio: tries the configured music file first; if missing, falls back
 * to a soft generative ambient pad via WebAudio. No autoplay — everything
 * is triggered by the "Enter Her Universe" user gesture.
 */
let ctx: AudioContext | null = null;
let musicEl: HTMLAudioElement | null = null;
let padNodes: { stop: () => void } | null = null;
let playing = false;
let listeners = new Set<(p: boolean) => void>();

const actx = () => (ctx ??= new (window.AudioContext || (window as any).webkitAudioContext)());
const emit = () => listeners.forEach((f) => f(playing));
export const onMusicChange = (f: (p: boolean) => void) => {
  listeners.add(f);
  return () => { listeners.delete(f); };
};
export const isPlaying = () => playing;

/**
 * Gentle music-box lullaby — plucked sine notes with a soft delay
 * shimmer over a very quiet root drone. Loops every ~13s.
 */
function startPad() {
  const ac = actx();
  const master = ac.createGain();
  master.gain.value = 0;
  master.gain.linearRampToValueAtTime(0.15, ac.currentTime + 3);
  const filter = ac.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 3200;
  // echo shimmer — makes it feel like a music box in space
  const delay = ac.createDelay(1);
  delay.delayTime.value = 0.42;
  const fb = ac.createGain();
  fb.gain.value = 0.34;
  delay.connect(fb).connect(delay);
  const wet = ac.createGain();
  wet.gain.value = 0.32;
  delay.connect(wet).connect(master);
  master.connect(filter).connect(ac.destination);

  const BEAT = 60 / 72; // 72 bpm
  const note = (f: number, t: number, len: number, vol = 0.16) => {
    const o = ac.createOscillator();
    o.type = "sine";
    o.frequency.value = f;
    const h = ac.createOscillator();
    h.type = "triangle";
    h.frequency.value = f * 2;
    const hg = ac.createGain();
    hg.gain.value = 0.18;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len * 2.1);
    o.connect(g);
    h.connect(hg).connect(g);
    g.connect(master);
    g.connect(delay);
    o.start(t); h.start(t);
    o.stop(t + len * 2.2); h.stop(t + len * 2.2);
  };

  // sweet descending lullaby — [freq, beats]
  const MELODY: [number, number][] = [
    [659.25, 1], [783.99, 0.5], [1046.5, 1], [987.77, 0.5],
    [880.0, 1], [783.99, 0.5], [659.25, 1], [523.25, 0.5],
    [587.33, 1], [698.46, 0.5], [659.25, 1], [587.33, 0.5],
    [523.25, 2], [392.0, 1.5], [523.25, 0.5],
  ];
  const BASS: [number, number][] = [[130.81, 4], [110.0, 4], [87.31, 4], [98.0, 4]];
  const loopBeats = MELODY.reduce((s, [, b]) => s + b, 0);
  const loopLen = loopBeats * BEAT;

  const schedule = (start: number) => {
    let t = start;
    MELODY.forEach(([f, b]) => { note(f, t, b * BEAT); t += b * BEAT; });
    let bt = start;
    BASS.forEach(([f, b]) => { note(f, bt, b * BEAT, 0.05); bt += b * BEAT; });
  };

  let next = ac.currentTime + 0.15;
  schedule(next);
  const timer = setInterval(() => { next += loopLen; schedule(next); }, loopLen * 1000 - 150);

  padNodes = { stop: () => { clearInterval(timer); master.gain.linearRampToValueAtTime(0, ac.currentTime + 1.2); } };
}

export function startMusic() {
  if (playing) return;
  playing = true;
  actx().resume();
  if (!musicEl) {
    musicEl = new Audio(birthdayConfig.music);
    musicEl.loop = true;
    musicEl.volume = 0.4;
    musicEl.addEventListener("loadedmetadata", () => {
      if (musicEl && isFinite(musicEl.duration) && musicEl.duration > birthdayConfig.musicStartAt + 10) {
        musicEl.currentTime = birthdayConfig.musicStartAt;
      }
    }, { once: true });
    musicEl.addEventListener("error", () => { musicEl = null; startPad(); }, { once: true });
    musicEl.play().catch(() => { musicEl = null; startPad(); });
  } else musicEl.play().catch(() => {});
  emit();
}

export function stopMusic() {
  if (!playing) return;
  playing = false;
  musicEl?.pause();
  padNodes?.stop();
  padNodes = null;
  emit();
}

export function toggleMusic() { playing ? stopMusic() : startMusic(); }

/** Short filtered-noise whoosh (entering the universe). */
export function sfxWhoosh() {
  try {
    const ac = actx();
    const dur = 1.6;
    const buf = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (i / d.length);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const bp = ac.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(220, ac.currentTime);
    bp.frequency.exponentialRampToValueAtTime(2600, ac.currentTime + dur * 0.8);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.16, ac.currentTime + dur * 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    src.connect(bp).connect(g).connect(ac.destination);
    src.start();
  } catch { /* audio unavailable */ }
}

/** Soft two-note chime for the final reveal. */
export function sfxChime() {
  try {
    const ac = actx();
    [523.25, 783.99].forEach((f, i) => {
      const o = ac.createOscillator();
      o.type = "sine";
      o.frequency.value = f;
      const g = ac.createGain();
      const t = ac.currentTime + i * 0.35;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.1, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      o.connect(g).connect(ac.destination);
      o.start(t);
      o.stop(t + 2.5);
    });
  } catch { /* audio unavailable */ }
}
