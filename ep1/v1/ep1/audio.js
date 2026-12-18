// audio.js — เสียงต่อเนื่องของที่ 1 สังเคราะห์เอง : เสียงห้วย เสียงครืนต้นน้ำ แผ่นดินไหว ไม้ลั่น · อู้อี้เมื่อน้ำถึงเอว
const SMOOTH = 0.25;

/** muted() = ปิดเสียงอยู่ไหม (ใช้ค่าเดียวกับเสียงสั้นของต้นแบบ) */
export function createAudio(muted) {
  let ctx = null, lp = null, hiss = null;
  const ch = {};
  const loop = (type, f, q) => {
    const src = ctx.createBufferSource(), filt = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = hiss; src.loop = true; filt.type = type; filt.frequency.value = f; filt.Q.value = q; g.gain.value = 0;
    src.connect(filt); filt.connect(g); g.connect(lp); src.start();
    return { g, filt };
  };
  const wake = () => {
    if (ctx) return ctx.resume();
    ctx = new AudioContext(); hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = hiss.getChannelData(0); let last = 0;
    for (let i = 0; i < d.length; i++) { last = last * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = last; }
    lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 18000; lp.connect(ctx.destination);
    ch.river = loop('bandpass', 850, 0.6); ch.roar = loop('lowpass', 140, 0.9); ch.quake = loop('lowpass', 70, 1.2);
  };
  const set = (p, v) => p.setTargetAtTime(v, ctx.currentTime, SMOOTH);
  return {
    wake,
    /** lv = { river 0–1, roar 0–1, quake 0–1, muffle 0–1 } */
    update(lv) {
      if (!ctx) return;
      const on = muted() ? 0 : 1;
      set(ch.river.g.gain, on * (0.04 + 0.3 * lv.river)); set(ch.river.filt.frequency, 700 + 900 * lv.river);
      set(ch.roar.g.gain, on * 1.6 * lv.roar); set(ch.quake.g.gain, on * 2.4 * lv.quake);
      set(lp.frequency, 18000 - 17300 * lv.muffle);
    },
    /** ไม้ลั่น : เสียงเอี๊ยดสั้น */
    creak() {
      if (!ctx || muted()) return;
      const t = ctx.currentTime, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(110, t + 0.5);
      f.type = 'bandpass'; f.frequency.value = 600; f.Q.value = 4; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      o.connect(f); f.connect(g); g.connect(lp); o.start(t); o.stop(t + 0.6);
    },
  };
}
