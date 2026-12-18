// sound.js — เสียงสั้น ๆ สังเคราะห์เอง (ไม่มีไฟล์) : เริ่มได้หลังแตะจอครั้งแรก
const KEY = 'pongprai-home-mute';
/** [ชนิด, ความถี่เริ่ม, ความถี่จบ, วินาที, ความดัง] · noise = ซ่า ความถี่ = ตัวกรอง */
const SOUNDS = Object.freeze({
  cut: [['noise', 3200, 900, 0.16, 0.22]], rock: [['square', 210, 90, 0.09, 0.1], ['noise', 900, 300, 0.12, 0.25]], log: [['square', 150, 70, 0.1, 0.12], ['noise', 1400, 400, 0.08, 0.25]],
  soil: [['noise', 700, 250, 0.16, 0.3]], water: [['noise', 1800, 700, 0.34, 0.14], ['sine', 620, 900, 0.16, 0.05]], gain: [['sine', 660, 880, 0.1, 0.09]], find: [['sine', 523, 523, 0.12, 0.1], ['sine', 784, 784, 0.22, 0.1, 0.12]],
  build: [['sine', 392, 392, 0.16, 0.1], ['sine', 523, 523, 0.16, 0.1, 0.14], ['sine', 784, 784, 0.4, 0.1, 0.28]], crack: [['noise', 2600, 1200, 0.035, 0.2]], pop: [['noise', 1100, 380, 0.07, 0.26], ['square', 190, 90, 0.04, 0.03]], no: [['sine', 240, 190, 0.14, 0.09]],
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
