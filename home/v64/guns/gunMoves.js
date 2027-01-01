// gunMoves.js — ท่าสำเร็จของอาวุธยิง (gunMoves.json) : ทิศกระดูกทุกท่อนเทียบตัว ณ วินาทีใดก็ได้
// แหล่งท่า : Quaternius และ KayKit (CC0) แปลงด้วย tools/art/moves/bakeGunMoves.mjs
import { Quaternion } from 'three';

const _b = new Quaternion();
export function createMoves({ bones, clips }) {
  return {
    bones, len: (name) => clips[name].len,
    /** เขียนทิศกระดูกลง out (Map ชื่อ → Quaternion) */
    sample(name, t, out) {
      const c = clips[name], last = c.q.length - 1, at = c.loop ? (t % c.len) / c.len : Math.min(1, Math.max(0, t / c.len)), f = at * last, i = Math.min(last, Math.floor(f)), a = c.q[i], b = c.q[Math.min(last, i + 1)];
      bones.forEach((n, k) => { const o = k * 4; if (!out.has(n)) out.set(n, new Quaternion()); out.get(n).set(a[o], a[o + 1], a[o + 2], a[o + 3]).normalize().slerp(_b.set(b[o], b[o + 1], b[o + 2], b[o + 3]).normalize(), f - i); });
      return out;
    },
  };
}
let ready = null;
export const loadMoves = () => ready ??= fetch(new URL('./gunMoves.json', import.meta.url)).then((r) => r.json()).then(createMoves);
