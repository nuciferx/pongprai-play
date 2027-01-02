// bushGeo.js — ปั้นกิ่งพุ่มไม้ด้วยโค้ด : กิ่งโคนที่ศูนย์ชี้ขึ้น +y · แบบมีใบ แบบเหลือแต่ท่อน และตอ · สีรายจุด ไม่มีภาพลาย
import { BufferGeometry, Color, Float32BufferAttribute, Quaternion, Vector3 } from 'three';
import { makeRng } from 'quad/grid.js';
import { BUSH_VIEW as V } from './configBush.js';

const UP = new Vector3(0, 1, 0), SIDES = 5;
const tri = (o, a, b, c, col) => { for (const p of [a, b, c]) { o.pos.push(p.x, p.y, p.z); o.col.push(col.r, col.g, col.b); } };
/** ท่อนกลมเรียวจาก a ไป b · cap = สีหน้าตัดที่ปลาย b */
function rod(o, a, b, r0, r1, col, cap) {
  const q = new Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize());
  const ring = (c, r) => Array.from({ length: SIDES }, (_, k) => new Vector3(Math.cos(k * 6.283 / SIDES) * r, 0, Math.sin(k * 6.283 / SIDES) * r).applyQuaternion(q).add(c));
  const A = ring(a, r0), B = ring(b, r1);
  for (let k = 0; k < SIDES; k++) { const n = (k + 1) % SIDES; tri(o, A[k], B[k], B[n], col); tri(o, A[k], B[n], A[n], col); if (cap) tri(o, b, B[n], B[k], cap); }
}
/** ใบพับกลางสองแผ่น จากก้าน at ชี้ทาง dir */
function leaf(o, at, dir, size, col) {
  const side = new Vector3().crossVectors(dir, UP); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize();
  const lift = new Vector3().crossVectors(side, dir).normalize(), mid = at.clone().addScaledVector(dir, size * 0.45).addScaledVector(lift, -size * 0.07), tip = at.clone().addScaledVector(dir, size);
  const l = mid.clone().addScaledVector(side, size * 0.3).addScaledVector(lift, size * 0.12), r = mid.clone().addScaledVector(side, -size * 0.3).addScaledVector(lift, size * 0.12);
  tri(o, at, l, mid, col); tri(o, l, tip, mid, col); tri(o, at, mid, r, col); tri(o, mid, tip, r, col);
}
/** แนวกิ่งโค้งนิด ๆ : t 0–1 → จุด */
const path = (long, bow, turn) => (t) => new Vector3(Math.cos(turn) * bow * t * t, long * t, Math.sin(turn) * bow * t * t);
const leafColor = (rng, t) => { const pal = V.leaves, k = Math.min(pal.length - 1, Math.floor(t * 2.6 + rng() * 1.6)); return new Color(pal[k]).multiplyScalar(0.9 + rng() * 0.2); };

function build(draw) {
  const o = { pos: [], col: [] }; draw(o);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(o.pos, 3)); geo.setAttribute('color', new Float32BufferAttribute(o.col, 3)); geo.computeVertexNormals();
  return geo;
}
/** กิ่งแบบที่ k (leafy = false ที่หนาว ใบร่วงหมด) → { full, bare, long } · bare = ท่อนลอกใบ (ไม้ที่เก็บ) */
export function stemGeo(k, leafy = true) {
  const rng = makeRng(V.seed + k * 97), long = V.tall[0] + (V.tall[1] - V.tall[0]) * ((k * 0.618) % 1), at = path(long, 0.07 + rng() * 0.05, rng() * 6.283), bark = new Color(V.bark), young = new Color(V.young), cut = new Color(V.cut);
  const trunk = (o, end, cap) => { for (let s = 0; s < 3; s++) { const a = end * s / 3, b = end * (s + 1) / 3; rod(o, at(a), at(b), V.r * (1 - a * 0.62), V.r * (1 - b * 0.62), s < 2 ? bark : young, s === 2 ? cap : null); } };
  const twigs = Array.from({ length: V.twigs }, (_, n) => { const t = 0.32 + 0.15 * n, a = n * 2.4 + rng(), dir = new Vector3(Math.cos(a), 1.05, Math.sin(a)).normalize(), from = at(t); return { from, to: from.clone().addScaledVector(dir, long * (0.34 - 0.04 * n)) }; });
  const leaves = (o) => {
    for (let n = 0; n < V.leaf.n; n++) {
      const w = n % (V.twigs + 1), t = V.leaf.from + (1 - V.leaf.from) * (n + rng()) / V.leaf.n, a = n * 2.4 + rng();
      const p = w ? twigs[w - 1].from.clone().lerp(twigs[w - 1].to, 0.25 + 0.75 * t) : at(t);
      leaf(o, p, new Vector3(Math.cos(a), 0.25 + rng() * 0.7, Math.sin(a)).normalize(), V.leaf.size * (0.75 + rng() * 0.5), leafColor(rng, p.y / long));
    }
  };
  const full = build((o) => { trunk(o, 1); for (const w of twigs) rod(o, w.from, w.to, V.r * 0.5, V.r * 0.22, young); if (leafy) leaves(o); });
  return { full, bare: build((o) => { rod(o, at(0.001), at(0), V.r * 0.98, V.r * 0.98, bark, cut); trunk(o, 0.8, cut); }), long };
}
/** ตอที่เหลือหลังตัด หน้าตัดสีเนื้อไม้ */
export const stubGeo = () => build((o) => rod(o, new Vector3(), new Vector3(0, V.stub, 0), V.r * 1.12, V.r, new Color(V.bark), new Color(V.cut)));
/** ใบเดี่ยวที่ร่วง */
export const flakeGeo = () => build((o) => leaf(o, new Vector3(-0.5, 0, 0), new Vector3(1, 0, 0), 1, new Color(1, 1, 1)));
