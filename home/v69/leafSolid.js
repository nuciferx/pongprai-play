// leafSolid.js — เปลี่ยนใบ TreeGen จากแผ่นแปะรูป เป็นใบตัดทรงทึบแบบเดียวกับหญ้า (สีไล่โคนเข้มปลายอ่อนในจุดยอด ไม่มีรูปภาพ)
// ลำต้น กิ่ง และตำแหน่งช่อใบเป็นของเดิมทั้งหมด · broad = ใบปลายแหลมกางจากช่อ (ใบละ 2 สามเหลี่ยม) · bough = กิ่งสน แกนเดียวมีหนามข้าง
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, MeshLambertMaterial, Vector3 } from 'three';
import { makeRng } from 'quad/grid.js';
import { LEAVES } from './configLeaf.js';

const CORNERS = 4, UP = new Vector3(0, 1, 0), mid = (a, b) => a.clone().add(b).multiplyScalar(0.5);

/** แผ่นเดิมทุกแผ่น → จุดกลาง แกนสองด้าน ขนาด และหัว-ท้ายกิ่ง */
function cardsOf(geo) {
  const pos = geo.attributes.position, out = [];
  for (let i = 0; i + 3 < pos.count; i += CORNERS) {
    const p = [0, 1, 2, 3].map((k) => new Vector3().fromBufferAttribute(pos, i + k)), u = p[1].clone().sub(p[0]), v = p[2].clone().sub(p[0]);
    out.push({ at: mid(p[0], p[3]), head: mid(p[0], p[1]), tail: mid(p[2], p[3]), wide: u.length(), size: (u.length() + v.length()) / 2, u: u.normalize(), v: v.normalize() });
  }
  return out;
}
/** ทิศออกจากพุ่ม (out) และความใกล้ผิวพุ่ม (rim 0–1) ของทุกช่อ */
function place(cards) {
  const lo = new Vector3(1e9, 1e9, 1e9), hi = lo.clone().negate();
  for (const c of cards) { lo.min(c.at); hi.max(c.at); }
  const half = hi.clone().sub(lo).multiplyScalar(0.5), core = lo.clone().add(half).setY(lo.y + half.y * 0.8);
  for (const c of cards) { c.out = c.at.clone().sub(core); c.rim = Math.min(1, c.out.clone().divide(half).length()); c.out.normalize(); }
}
function push(out, points, inks, normal, faces) {
  const first = out.pos.length / 3;
  points.forEach((q, k) => { out.pos.push(q.x, q.y, q.z); out.col.push(inks[k].r, inks[k].g, inks[k].b); out.nor.push(normal.x, normal.y, normal.z); });
  for (const i of faces) out.idx.push(first + i);
}
/** สีสามช่วงของใบหนึ่ง คูณความสว่าง */
function inksOf(L, rng, shade, rank) { const i = rng() < 0.5 ? 0 : 1, j = rng() < 0.7 ? 0 : 1; if (L.ranked) return [0, 1 + i, 3 + j].map((band) => ({ r: shade, g: band, b: rank })); return [L.base, L.mid[i], L.tip[j]].map((c) => new Color(c).multiplyScalar(shade)); }

function broad(out, c, L, rng) {
  const turn = rng() * Math.PI * 2, lit = L.dark + (1 - L.dark) * c.rim * (0.75 + 0.25 * Math.max(0, c.out.y)), normal = c.out.clone().lerp(UP, L.soft).normalize();
  for (let k = 0; k < L.per; k++) {
    const a = turn + (k + (rng() - 0.5) * 0.5) / L.per * Math.PI * 2, dir = c.u.clone().multiplyScalar(Math.cos(a)).addScaledVector(c.v, Math.sin(a)).addScaledVector(c.out, L.lift).normalize();
    const face = c.out.clone().addScaledVector(dir, -c.out.dot(dir)).normalize(), side = new Vector3().crossVectors(dir, face), long = c.size * L.long * (0.8 + rng() * 0.4), [base, body, end] = inksOf(L, rng, lit * (0.9 + rng() * 0.2), c.rank);
    const from = c.at.clone().addScaledVector(dir, -long * 0.08), belly = from.clone().addScaledVector(dir, long * 0.45).addScaledVector(face, -long * L.fold), tip = from.clone().addScaledVector(dir, long), w = long * L.wide / 2;
    tip.y -= long * L.droop;
    push(out, [from, belly.clone().addScaledVector(side, -w), belly.clone().addScaledVector(side, w), tip], [base, body, body, end], normal, [0, 1, 3, 0, 3, 2]);
  }
}
/** กิ่งสน : หนามข้างฐานอยู่บนแกน ปลายกางออกและลู่ไปทางปลายกิ่ง ใกล้โคนกว้าง ปลายแคบ */
function bough(out, c, L, rng) {
  const flat = new Vector3(c.at.x, 0, c.at.z).normalize(), normal = flat.lerp(UP, 0.45).normalize(), [base, body, end] = inksOf(L, rng, (L.dark + (1 - L.dark) * c.rim) * (0.88 + rng() * 0.24), c.rank);
  const on = (t) => c.head.clone().lerp(c.tail, t), long = c.head.distanceTo(c.tail), step = 0.8 / L.pairs;
  for (let k = 0; k < L.pairs; k++) for (const s of [-1, 1]) {
    const t = 0.04 + k * step, w = c.wide * L.spread * 0.5 * (1 - 0.38 * k / L.pairs) * (0.85 + rng() * 0.3), tip = on(t + step * 1.25).addScaledVector(c.u, s * w);
    tip.y -= long * L.sag;
    push(out, [on(t), on(Math.min(1, t + step * 1.3)), tip], [k ? body : base, body, end], normal, [0, 1, 2]);
  }
  const w = c.wide * L.spread * 0.16; push(out, [on(0.72).addScaledVector(c.u, -w), on(0.72).addScaledVector(c.u, w), on(1.04)], [body, body, end], normal, [0, 1, 2]);
}
const FORMS = { broad, bough };
/** หน้าตาใบตามอากาศ : dry = ค่าทับต่อทรง (mood/configDesert.js) keep คูณกับของเดิม */
function lookOf(name, dry) { const L = LEAVES[name]; if (dry?.ranked) return { ...L, keep: dry.ranked, ranked: true }; const D = dry?.[L.form]; return D ? { ...L, ...D, keep: L.keep * D.keep } : L; }
/** ลำดับช่อ 0–1 : เลขน้อยอยู่นานสุด ผิวพุ่มอยู่ก่อนด้านใน → เหลือเฉพาะช่อที่ต่ำกว่า keep */
function ranked(cards, L, rng) {
  for (const c of cards) c.order = c.rim * 0.5 + rng();
  cards.sort((a, b) => b.order - a.order).forEach((c, i) => { c.rank = i / cards.length; });
  return cards.filter((c) => c.rank < L.keep);
}
/** dry = { ranked: keep มากสุด } → ไม่มีสีในตัว ส่ง aLeaf = (ความสว่าง, ช่องสี 0–4, ลำดับช่อ) ให้ valleyTreeInk.js ย้อม
 * geo = เรขาคณิตใบเดิมของ TreeGen · look = ชื่อใน LEAVES */
export function solidLeaves(geo, look, seed = 5, dry = null) {
  const L = lookOf(look, dry), rng = makeRng(seed), cards = cardsOf(geo), out = { pos: [], col: [], nor: [], idx: [] };
  place(cards);
  if (L.form === 'broad') cards.sort((a, b) => b.rim - a.rim);
  const keep = L.ranked ? ranked(cards, L, rng) : L.form === 'broad' ? cards.slice(0, Math.round(cards.length * L.keep)) : cards.filter((c, i) => i % 5 < L.keep * 5);
  for (const c of keep) FORMS[L.form](out, c, L, rng);
  const g = new BufferGeometry();
  for (const [name, list] of [['position', out.pos], ['normal', out.nor], [L.ranked ? 'aLeaf' : 'color', out.col]]) g.setAttribute(name, new Float32BufferAttribute(list, 3));
  g.setIndex(out.idx);
  return g;
}
/** ใบสองหน้ารับแสงเท่ากัน (ไม่กลับทิศแสงเมื่อเห็นด้านหลัง) */
export function evenLight(sh) { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); }
export function leafMaterial() {
  const mat = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }); mat.onBeforeCompile = evenLight; mat.userData.leaf = true;
  return mat;
}
