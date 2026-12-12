// Tiny WebAudio cues: oar splash, lantern chime, breakwater wash. No files.
let ctx = null;
export let soundOn = true;
export function toggleSound() { soundOn = !soundOn; return soundOn; }
function tone(freq, dur, type = 'sine', gain = 0.06, slide = 0) {
  if (!soundOn) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), ctx.currentTime + dur);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur);
  } catch { /* sound is decoration; never break the game for it */ }
}
export const sfx = {
  card: () => tone(520, 0.09, 'triangle', 0.05, 180),
  hit: () => tone(160, 0.14, 'square', 0.045, -70),
  block: () => tone(300, 0.1, 'sine', 0.05, -60),
  breakwater: () => { tone(220, 0.5, 'sine', 0.09, 340); tone(440, 0.4, 'triangle', 0.05, 220); },
  coin: () => tone(980, 0.12, 'sine', 0.05, 420),
  hurt: () => tone(110, 0.2, 'sawtooth', 0.05, -40),
  win: () => [392, 523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.06), i * 110)),
};
