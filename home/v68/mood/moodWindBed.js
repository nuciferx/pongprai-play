// moodWindBed.js — เสียงลมพื้นหลัง : เสียงซ่าวนยาวผ่านตัวกรองสองชั้น (ลมต่ำอื้อ + หวีดบาง ๆ) ดังเบาตามแรงลมเดียวกับหญ้า
/** sound.bed(windBed) → ctx, out = ปลายทางที่ปิดเสียงได้ → { set(แรงลม 0–1) } */
export function windBed(ctx, out) {
  const len = ctx.sampleRate * 6, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0), seam = ctx.sampleRate;
  let brown = 0;
  for (let i = 0; i < len; i++) { brown = brown * 0.985 + (Math.random() * 2 - 1) * 0.12; d[i] = brown + (Math.random() * 2 - 1) * 0.08; }
  for (let i = 0; i < seam; i++) { const k = i / seam; d[len - seam + i] = d[len - seam + i] * (1 - k) + d[i] * k; }   // ปลายไล่เข้าหาต้น รอยต่อจึงไม่ดังกึก
  const layer = (type, hz, q, rate) => {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; src.loop = true; src.loopEnd = (len - seam) / ctx.sampleRate; src.playbackRate.value = rate; f.type = type; f.frequency.value = hz; f.Q.value = q; g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(out); src.start(); return { f, g };
  };
  const low = layer('lowpass', 260, 0.4, 0.8), high = layer('bandpass', 620, 5, 1);
  return {
    set(k) {
      const t = ctx.currentTime, ease = 0.7;
      low.g.gain.setTargetAtTime(0.16 + 0.5 * k, t, ease); low.f.frequency.setTargetAtTime(200 + 420 * k, t, ease);
      high.g.gain.setTargetAtTime(0.02 + 0.3 * k * k, t, ease); high.f.frequency.setTargetAtTime(480 + 420 * k, t, ease);
    },
  };
}
