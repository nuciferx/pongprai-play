// sound.js — เสียงสั้น ๆ สังเคราะห์เอง และเสียงจากไฟล์ถ้าส่งคลังมา (sounds/sampleBank.js) : เริ่มได้หลังแตะจอครั้งแรก
import { HOWL_VIEW as HOWL } from './configHuntView.js';
const KEY = 'pongprai-home-mute', MASTER = 0.9;   // MASTER = ความดังรวมของทั้งเกม
/** เสียงหอนทั้งหมด : ทุกโน้ต × ทุกส่วนประกอบ (พื้น + พื้นเหลื่อมนิด ๆ ให้ฟังอุ่น + ฮาร์โมนิกบาง ๆ) · ตัวที่ 7 = { att, vib } */
const howl = () => HOWL.notes.flatMap((n) => HOWL.parts.map((p) => ['sine', n.f0 * p.mul, n.f1 * p.mul, n.len, p.gain, n.at, { att: n.att, vib: HOWL.vib, cents: p.cents }]));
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
  wolfHowl: howl(),
  dig: [['noise', 520, 210, 0.13, 0.1], ['noise', 900, 320, 0.08, 0.06, 0.11]], wings: [0, 0.075, 0.16, 0.255, 0.37].map((w, i) => ['noise', 1900 - i * 150, 700, 0.07, 0.16 - i * 0.02, w]), wing: [['noise', 1700, 650, 0.07, 0.1], ['noise', 1500, 600, 0.07, 0.07, 0.09]],
  gasp: [['noise', 900, 1700, 0.42, 0.07, 0, { att: 0.25 }], ['noise', 1300, 480, 0.6, 0.1, 0.5, { att: 0.12 }]],
  punch: [['noise', 900, 260, 0.09, 0.4], ['sine', 150, 62, 0.11, 0.3]], whoosh: [['noise', 500, 1700, 0.17, 0.16, 0, { att: 0.06 }]], block: [['square', 230, 120, 0.05, 0.14], ['noise', 1500, 480, 0.1, 0.42]],
  thud: [['sine', 120, 42, 0.2, 0.36], ['noise', 260, 100, 0.12, 0.3]], yelp: [['sine', 900, 1500, 0.09, 0.12], ['sine', 1500, 700, 0.16, 0.1, 0.09]],
  horseNeigh: [['sawtooth', 520, 940, 0.2, 0.07], ['sawtooth', 940, 340, 0.55, 0.07, 0.19], ['noise', 2600, 1300, 0.5, 0.05, 0.1]],
  gunPistol: [['noise', 2600, 300, 0.2, 0.9], ['square', 240, 60, 0.09, 0.3], ['noise', 700, 140, 0.42, 0.35, 0.03]], gunShotgun: [['noise', 1500, 140, 0.34, 1], ['sine', 130, 38, 0.3, 0.7], ['noise', 460, 90, 0.75, 0.45, 0.05]],
  gunPump: [['noise', 1900, 700, 0.09, 0.4, 0.06], ['square', 300, 180, 0.04, 0.07, 0.06], ['noise', 2500, 1000, 0.08, 0.45, 0.3], ['square', 420, 240, 0.04, 0.08, 0.3]], gunShell: [['noise', 2400, 1300, 0.05, 0.28], ['square', 360, 240, 0.03, 0.05, 0.02]],
  gunMagOut: [['noise', 2200, 900, 0.07, 0.26], ['square', 520, 260, 0.03, 0.05]], gunMagIn: [['noise', 1700, 700, 0.06, 0.36], ['square', 280, 160, 0.05, 0.09]], gunSlide: [['noise', 3000, 1300, 0.07, 0.36], ['square', 600, 300, 0.03, 0.06, 0.02]], gunDry: [['square', 900, 500, 0.02, 0.08], ['noise', 3200, 2000, 0.02, 0.16]],
  bowShot: [['sine', 190, 82, 0.24, 0.3], ['noise', 2400, 900, 0.13, 0.22]], bowNock: [['noise', 2100, 1300, 0.03, 0.18], ['square', 420, 300, 0.02, 0.03]], bowCreak: [['sawtooth', 92, 150, 0.5, 0.022], ['sawtooth', 120, 190, 0.45, 0.022, 0.5]],
  xbowShot: [['square', 150, 60, 0.1, 0.2], ['noise', 1500, 400, 0.12, 0.45], ['sine', 260, 120, 0.18, 0.16]], xbowLatch: [['noise', 2600, 1200, 0.05, 0.36], ['square', 460, 240, 0.04, 0.08]],
  zap: [['noise', 5200, 2600, 0.05, 0.12], ['square', 1400, 900, 0.04, 0.03]], hum: [['sine', 110, 112, 0.5, 0.04]], craft: [['square', 480, 240, 0.05, 0.06], ['noise', 2600, 1200, 0.09, 0.2, 0.18]],
});
/** bank = คลังไฟล์เสียง : id ที่มีไฟล์ใช้ไฟล์ก่อน */
export function createSound(bank = null) {
  const beds = [];   // เสียงพื้นหลังที่ดังต่อเนื่อง : { make, loud, node, gain }
  let ctx = null, main = null, hiss = null, mute = localStorage.getItem(KEY) === '1';
  const wake = () => {
    if (ctx) return ctx.resume();
    ctx = new AudioContext(); main = ctx.createGain(); main.gain.value = MASTER; main.connect(ctx.destination); hiss = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
    const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    beds.forEach(lay); bank?.wake(ctx);
  };
  const level = (b) => (mute ? 0 : b.loud);
  const lay = (b) => { b.gain = ctx.createGain(); b.gain.gain.value = level(b); b.gain.connect(main); b.node = b.make(ctx, b.gain); };
  /** เสียงพื้นหลัง : make(ctx, ปลายทาง) → { set(ค่า) } เริ่มเมื่อแตะจอครั้งแรก · ปิดเสียงแล้วเงียบด้วย */
  const bed = (make, loud = 1) => { const b = { make, loud, node: null, gain: null }; beds.push(b); if (ctx) lay(b); return { set: (k) => b.node?.set(k) }; };
  /** ปลายทางเสียง : มีซ้ายขวา (pan −1..1) ถ้าระบบรองรับ ไม่งั้นลงลำโพงตรง ๆ */
  const outlet = (pan) => {
    if (!pan || !ctx.createStereoPanner) return main;
    const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(main);
    return p;
  };
  /** ความดังตามเวลา : ไม่มี att = ดังทันทีแล้วเบาลง · มี att = ค่อย ๆ ดังขึ้นแล้วลากเสียงออกท้าย */
  const envelope = (g, t, len, peak, att) => {
    if (att) { g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(peak, t + att); g.gain.setValueAtTime(peak, t + len * 0.55); }
    else g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
  };
  /** เสียงสั่น (vib [Hz, cents]) : LFO ต่อที่ detune ของออสซิลเลเตอร์ */
  const wobble = (src, vib, t, len) => {
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = vib[0]; depth.gain.value = vib[1]; lfo.connect(depth); depth.connect(src.detune); lfo.start(t); lfo.stop(t + len);
  };
  const tone = ([kind, f0, f1, len, loud, wait = 0, opt = {}], out, o) => {
    const t = ctx.currentTime + wait + (o.delay ?? 0), k = o.pitch ?? 1, g = ctx.createGain(), noise = kind === 'noise', src = noise ? ctx.createBufferSource() : ctx.createOscillator(), f = noise ? ctx.createBiquadFilter() : null, freq = f ? f.frequency : src.frequency;
    if (f) { src.buffer = hiss; f.type = 'bandpass'; src.connect(f); f.connect(g); } else { src.type = kind; src.connect(g); }
    if (!noise && opt.cents) src.detune.value = opt.cents;
    if (!noise && opt.vib) wobble(src, opt.vib, t, len);
    freq.setValueAtTime(f0 * k, t); freq.exponentialRampToValueAtTime(f1 * k, t + len);
    envelope(g, t, len, loud * (o.loud ?? 1), opt.att); g.connect(out);
    src.start(t); src.stop(t + len);
  };
  const sampled = (s, out, { loud, delay = 0, pitch = 1 }) => {
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = s.buffer; src.playbackRate.value = s.rate * pitch; gain.gain.value = s.loud * loud; src.connect(gain); gain.connect(out); src.start(ctx.currentTime + delay);
    return { secs: delay + s.buffer.duration / src.playbackRate.value, stop() { const t = ctx.currentTime; gain.gain.setTargetAtTime(0, t, 0.02); try { src.stop(t + 0.12); } catch { /* จบไปแล้ว */ } } };
  };
  /** play(id, ความดัง 0..1, { pan, delay (วินาที), pitch (คูณความถี่) }) → { secs, stop() } เมื่อเล่นจากไฟล์ | null */
  const play = (id, loud = 1, o = {}) => {
    if (!ctx || mute) return null;
    const file = bank?.pick(id), out = file || SOUNDS[id] ? outlet(o.pan) : null;
    if (file) return sampled(file, out, { ...o, loud });
    SOUNDS[id]?.forEach((s) => tone(s, out, { ...o, loud })); return null;
  };
  return { wake, play, bed, muted: () => mute, toggle() { mute = !mute; beds.forEach((b) => { if (b.gain) b.gain.gain.value = level(b); }); localStorage.setItem(KEY, mute ? '1' : '0'); return mute; } };
}
