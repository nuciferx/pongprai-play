// bodyShell.js — ผิวลำตัวที่ใส่เสื้ออยู่ (ตรรกะล้วน ไม่รู้จัก three/DOM) : ยิงรังสีหาจุดบนผิวนอกสุดพร้อมน้ำหนักกระดูกของจุดนั้น
// รับ array ของผิวแบบสามเหลี่ยมแยกจุด (skinGeometry ใน heroSkin.js) ในท่ายืนพัก

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
export const lerp3 = (a, b, k) => add(a, add(b, a, -1), k);

/** { pos, idx, w } + skip(ดัชนีกระดูก) → [สามเหลี่ยม { a, u, v, at }] เฉพาะที่ทุกมุมเป็นลำตัว */
export function shellOf({ pos, idx, w }, skip) {
  const out = [], corner = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  const limb = (i) => { let s = 0; for (let k = 0; k < 4; k++) if (skip(idx[i * 4 + k])) s += w[i * 4 + k]; return s > 0.5; };
  for (let i = 0; i < pos.length / 3; i += 3) {
    if (limb(i) || limb(i + 1) || limb(i + 2)) continue;
    const a = corner(i);
    out.push({ a, u: add(corner(i + 1), a, -1), v: add(corner(i + 2), a, -1), at: i });
  }
  return out;
}

/** ระยะและพิกัดในสามเหลี่ยมที่รังสี o→d ชน (ชนได้สองด้าน) | null */
function strike({ a, u, v }, o, d) {
  const h = cross(d, v), det = dot(u, h);
  if (Math.abs(det) < 1e-12) return null;
  const s = add(o, a, -1), b = dot(s, h) / det;
  if (b < 0 || b > 1) return null;
  const q = cross(s, u), c = dot(d, q) / det, t = dot(v, q) / det;
  return c < 0 || b + c > 1 || t < 0 ? null : { t, b, c };
}

/** จุดแรกที่รังสีชน → { p, w: Map(กระดูก → น้ำหนัก) } | null · far = ไกลสุด */
export function cast(shell, skin, o, d, far = Infinity) {
  let best = null, tri = null;
  for (const t of shell) { const hit = strike(t, o, d); if (hit && hit.t < (best?.t ?? far)) { best = hit; tri = t; } }
  if (!best) return null;
  const w = new Map(), share = [1 - best.b - best.c, best.b, best.c];
  share.forEach((k, j) => { for (let n = 0; n < 4; n++) { const at = (tri.at + j) * 4 + n; mix(w, skin.idx[at], skin.w[at] * k); } });
  return { p: add(o, d, best.t), w };
}
const mix = (w, bone, k) => { if (k > 0) w.set(bone, (w.get(bone) ?? 0) + k); };

/** รวมน้ำหนักหลายชุด : [[Map, สัดส่วน]] → Map */
export function blendWeights(list) {
  const out = new Map();
  for (const [w, k] of list) for (const [bone, v] of w) mix(out, bone, v * k);
  return out;
}

/** สี่กระดูกที่หนักสุด รวมเป็น 1 → { idx: [4], w: [4] } */
export function topFour(weights) {
  const top = [...weights].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, [, v]) => s + v, 0) || 1;
  while (top.length < 4) top.push([0, 0]);
  return { idx: top.map(([b]) => b), w: top.map(([, v]) => v / sum) };
}
