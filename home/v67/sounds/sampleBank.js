// sampleBank.js — คลังไฟล์เสียง : โหลดหลังแตะจอครั้งแรก สุ่มไฟล์ในชุดไม่ให้ซ้ำติดกัน · โหลดไม่ได้ = null (ผู้เรียกใช้เสียงสังเคราะห์หรือเงียบ)
const fileOf = (name) => new URL(`./${name}.mp3`, import.meta.url);
async function load(ctx, name) {
  const r = await fetch(fileOf(name)); if (!r.ok) throw new Error(`${name} ${r.status}`);
  return ctx.decodeAudioData(await r.arrayBuffer());
}
/** table = { [id]: { file, n, loud, sway } } */
export function createBank(table) {
  const buffers = {}, last = {};
  return {
    wake(ctx) {
      for (const { file, n } of Object.values(table)) {
        buffers[file] = [];
        for (let i = 1; i <= n; i++) load(ctx, `${file}${i}`).then((b) => buffers[file].push(b)).catch((e) => console.warn('เสียง', e.message));
      }
    },
    /** → { buffer, loud, rate } | null */
    pick(id) {
      const s = table[id], all = s && buffers[s.file]; if (!all?.length) return null;
      let i = Math.floor(Math.random() * all.length); if (i === last[id]) i = (i + 1) % all.length;
      last[id] = i;
      return { buffer: all[i], loud: s.loud, rate: 1 + (Math.random() * 2 - 1) * s.sway };
    },
  };
}
/** เสียงวนจากไฟล์ ใช้กับ sound.bed → { set(ความดัง 0–1) } */
export const loopBed = ({ file, from, secs, ease }) => (ctx, out) => {
  const g = ctx.createGain(); g.gain.value = 0; g.connect(out);
  load(ctx, file).then((buffer) => {
    const src = ctx.createBufferSource(); Object.assign(src, { buffer, loop: true, loopStart: from, loopEnd: from + secs });
    src.connect(g); src.start(0, from);
  }).catch((e) => console.warn('เสียง', e.message));
  return { set: (k) => g.gain.setTargetAtTime(k, ctx.currentTime, ease) };
};
