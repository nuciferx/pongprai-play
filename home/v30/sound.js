// sound.js — เสียงสั้น ๆ สังเคราะห์เอง (ไม่มีไฟล์) : เริ่มได้หลังแตะจอครั้งแรก
const KEY = 'pongprai-home-mute';
/** [ชนิด, ความถี่เริ่ม, ความถี่จบ, วินาที, ความดัง] · noise = ซ่า ความถี่ = ตัวกรอง */
const SOUNDS = Object.freeze({
  cut: [['noise', 3200, 900, 0.16, 0.22]], rock: [['square', 210, 90, 0.09, 0.1], ['noise', 900, 300, 0.12, 0.25]], log: [['square', 150, 70, 0.1, 0.12], ['noise', 1400, 400, 0.08, 0.25]],
  soil: [['noise', 700, 250, 0.16, 0.3]], water: [['noise', 1800, 700, 0.34, 0.14], ['sine', 620, 900, 0.16, 0.05]], gain: [['sine', 660, 880, 0.1, 0.09]], find: [['sine', 523, 523, 0.12, 0.1], ['sine', 784, 784, 0.22, 0.1, 0.12]],
  build: [['sine', 392, 392, 0.16, 0.1], ['sine', 523, 523, 0.16, 0.1, 0.14], ['sine', 784, 784, 0.4, 0.1, 0.28]], crack: [['noise', 2600, 1200, 0.035, 0.2]], pop: [['noise', 1100, 380, 0.07, 0.26], ['square', 190, 90, 0.04, 0.03]], no: [['sine', 240, 190, 0.14, 0.09]],
  clank: [['square', 620, 300, 0.05, 0.07], ['noise', 3400, 1600, 0.12, 0.22]], sputter: [['noise', 260, 110, 0.13, 0.32], ['square', 70, 45, 0.1, 0.05]],
  chug: [['noise', 420, 180, 0.11, 0.16], ['square', 85, 60, 0.07, 0.03]], creak: [['sawtooth', 180, 140, 0.22, 0.025]], splash: [['noise', 2200, 900, 0.18, 0.1]],
  sizzle: [['noise', 5200, 3600, 0.5, 0.2], ['noise', 6800, 4200, 0.35, 0.14, 0.3]], ignite: [['noise', 500, 1500, 0.35, 0.22], ['noise', 2600, 1200, 0.05, 0.2, 0.2]],
  boarGrunt: [['sawtooth', 130, 72, 0.3, 0.1], ['noise', 320, 150, 0.26, 0.2]], boarCharge: [['noise', 500, 1800, 0.36, 0.2], ['sawtooth', 90, 170, 0.32, 0.1]],
  wolfGrowl: [['sawtooth', 98, 66, 0.55, 0.08], ['square', 49, 44, 0.55, 0.04], ['noise', 440, 250, 0.5, 0.15]],
  wolfHowl: [['sine', 330, 540, 0.55, 0.09], ['sine', 540, 500, 0.9, 0.09, 0.5], ['sine', 500, 300, 0.8, 0.07, 1.4], ['sine', 660, 1000, 0.55, 0.025, 0.02]],
  thud: [['sine', 120, 42, 0.2, 0.36], ['noise', 260, 100, 0.12, 0.3]], yelp: [['sine', 900, 1500, 0.09, 0.12], ['sine', 1500, 700, 0.16, 0.1, 0.09]],
  horseNeigh: [['sawtooth', 520, 940, 0.2, 0.07], ['sawtooth', 940, 340, 0.55, 0.07, 0.19], ['noise', 2600, 1300, 0.5, 0.05, 0.1]],
  zap: [['noise', 5200, 2600, 0.05, 0.12], ['square', 1400, 900, 0.04, 0.03]], hum: [['sine', 110, 112, 0.5, 0.04]], craft: [['square', 480, 240, 0.05, 0.06], ['noise', 2600, 1200, 0.09, 0.2, 0.18]],
});
export function createSound() {
  let ctx = null, hiss = null, mute = localStorage.getItem(KEY) === '1';
  const wake = () => {
    if (ctx) return ctx.resume();
    ctx = new AudioContext(); hiss = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
    const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  };
  const tone = ([kind, f0, f1, len, loud, wait = 0]) => {
    const t = ctx.currentTime + wait, g = ctx.createGain(), src = kind === 'noise' ? ctx.createBufferSource() : ctx.createOscillator(), f = kind === 'noise' ? ctx.createBiquadFilter() : null, freq = f ? f.frequency : src.frequency;
    if (f) { src.buffer = hiss; f.type = 'bandpass'; src.connect(f); f.connect(g); } else { src.type = kind; src.connect(g); }
    freq.setValueAtTime(f0, t); freq.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); g.connect(ctx.destination);
    src.start(t); src.stop(t + len);
  };
  return { wake, play(id, loud = 1) { if (ctx && !mute) SOUNDS[id]?.forEach((s) => tone(loud === 1 ? s : s.map((v, i) => (i === 4 ? v * loud : v)))); }, muted: () => mute, toggle() { mute = !mute; localStorage.setItem(KEY, mute ? '1' : '0'); return mute; } };
}
