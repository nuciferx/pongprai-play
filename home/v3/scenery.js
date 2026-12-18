// ฉากรอบบ้าน : ป่ารอบที่ดิน รั้ว หมู่บ้านไกล บ้าน โรงเก็บของ รถเก่า ประตูทางเข้า ลานบ้าน ร่องน้ำ
// สิ่งปลูกสร้างและของตั้งทั้งหมดมาจากชุด art.bl_farm (ปั้นใน Blender : tools/art/blender/farm_*.py) วางด้วย scale 1 · ต้นไม้ หิน หญ้า ร่องน้ำ ยังวาดด้วยโค้ด
import { Bucket, mix, noise, rgb, tint, up } from 'quad/mesh.js';
import { broadleaf, pine } from 'quad/props.js';
import { LAND, PLACE, PATH, DITCH } from './config.js';
import { height } from './plot.js';

const M = 0.46;                                   // หน่วยเกมต่อเมตร (ตรงกับ WORLD ของ gamekit.py)
const cut = rgb('#e2b373'), bark = rgb('#583c30'), leaf = rgb('#799839'), stone = rgb('#91897a'), cream = rgb('#ffe1a4'), gold = rgb('#ffb438'), rust = rgb('#b35635');
const sides = [-1, 1], tau = Math.PI * 2;
const pt = (x, y, z) => ({ x, y, z });
const ground = (x, z, h = 0) => pt(x, height(x, z) + h, z);
const offset = (p, x, y, z) => pt(p.x + x, p.y + y, p.z + z);
const polar = (p, a, r, h = 0) => offset(p, r * Math.cos(a), h, r * Math.sin(a));
const ring = (p, r, n = 10) => Array.from({ length: n }, (_, i) => polar(p, -tau * i / n, r));
/** จุดในพิกัดโมเดล (เมตร) → โลก เมื่อวางโมเดลที่ p หมุน yaw (สูตรเดียวกับ Bucket.model) */
const local = (p, yaw, x, y, z) => offset(p, (x * Math.cos(yaw) + z * Math.sin(yaw)) * M, y * M, (-x * Math.sin(yaw) + z * Math.cos(yaw)) * M);

let A = null;
/** เรียกครั้งเดียวก่อนวาดอะไร : art.bl_farm */
export function useArt(art) { A = art.bl_farm; }
const put = (b, key, p, yaw = 0) => { b.model(A[key], p, 1, yaw); return b; };

/* ---------- ตำแหน่งที่คำนวณจากโมเดล (เมตรในโมเดล → หน่วยเกม) ---------- */
const H = PLACE.house, CAR_YAW = 0.6, CHIMNEY = [0.75, 4.2, -0.3];
const huts = [[5.4, -14.4, 0.32, 'hut_rust'], [7.5, -15.8, -0.1, 'hut_zinc'], [9, -13.9, -0.36, 'hut_rust'], [11.2, -15.7, 0.2, 'hut_zinc'], [13.7, -14.5, -0.48, 'hut_rust']];
/** ยอดปล่องควันหมู่บ้าน (fire.js ปล่อยควัน) */
export const SMOKE = huts.map(([x, z, a]) => local(ground(x, z), a, ...CHIMNEY));
/** เตาก่ออิฐข้างบ้าน (ไฟติดเมื่อซ่อมบ้านแล้ว) · ไฟหน้าประตู */
export const STOVE = local(ground(H.x, H.z), H.yaw, 3.3, 0.46, 1.3);
export const PORCH = local(ground(H.x, H.z), H.yaw, 0.8, 1.84, 3.1);
const { fire, gate: entrance, shed: hut } = PLACE;
const line = [[-7.7, -4.2], [-7.4, -6.3]];
const props = [[-6.43, -4.4, 0.16], [-6.48, -5.1, 0.16], [7.1, -0.65, 0.16], [-5.62, -3.55, 0.1], [-3.57, -3.54, 0.1], [-5.52, -2.27, 0.1]];
const carAxis = (t) => [PLACE.car.x + Math.sin(CAR_YAW) * t, PLACE.car.z + Math.cos(CAR_YAW) * t, 0.4];
/** วงกันชนเพิ่มเติม (hero.js รวมกับเสา ต้นไม้ ปั๊ม กล่องบ้าน กล่องโรงเก็บของ) */
export const YARD_BLOCKS = [[fire.x, fire.z, 0.36], [fire.x + 0.75, fire.z, 0.2],
  ...sides.map((s) => [fire.x + 0.75, fire.z + s * 0.36, 0.15]),
  ...line.map(([x, z]) => [x, z, 0.08]), ...props, carAxis(-0.62), carAxis(0.62),
  [STOVE.x, STOVE.z, 0.2], [hut.x + 0.96, hut.z + 1.11, 0.12], [10.7, 3, 0.08]].map(([x, z, r]) => ({ x, z, r }));

export function borderForest(P) {
  const b = new Bucket(), trees = [], edge = LAND.half - 0.4;
  for (let i = 0; i < 6500; i++) {
    const x = (noise(i, 1) * 2 - 1) * edge, z = (noise(i, 2) * 2 - 1) * edge;
    if (Math.max(Math.abs(x), Math.abs(z)) <= LAND.plot + 0.9 || P.pathOf({ x, z }) <= 1.5) continue;
    if (x > 4 && x < 15 && z < -LAND.plot) continue;
    if (trees.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (z > LAND.plot ? 0.32 : 0.52))) continue;
    const p = ground(x, z), seed = i + P.seed, k = noise(seed, 4);
    trees.push(p);
    const low = P.pathOf(p) < 2.22 || z > LAND.plot || k < 0.19, fir = noise(seed, 5) > 0.42;
    const r = low ? 0.49 + k * 0.4 : 0.72;
    const rim = ring(p, r, 7).map((q) => ground(q.x, q.z, 0.018));
    rim.forEach((q, j) => b.tri(up(p, 0.02), q, rim[(j + 1) % 7], rgb('#45582c'), rgb('#657237'), rgb('#657237')));
    if (low) b.lump(up(p, -0.08), r, 0.42 + k * 0.65, mix(leaf, rgb('#346249'), noise(seed, 8)), seed);
    else (fir ? pine : broadleaf)(b, up(p, -0.11), (2 + 1.25 * k) / (fir ? 1.59 : 1.1), seed);
  }
  return b;
}

/** รั้วรอบที่ดิน : ช่วงละ 1 โมเดล (เสาที่ต้นช่วง ราวยาวไปเสาถัดไป) สุ่มแบบปกติ/ราวหัก/เสาเอียง + เสาปิดปลายแถว */
export function fence() {
  const b = new Bucket(), l = LAND.plot, gap = 0.96;
  const kind = (k) => (k < 0.12 ? 'fence_b' : k > 0.86 ? 'fence_c' : 'fence_a');
  function run(from, to, salt) {
    const n = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 1.32));
    const at = (i) => [from[0] + (to[0] - from[0]) * i / n, from[1] + (to[1] - from[1]) * i / n];
    for (let i = 0; i < n; i++) {
      const [x, z] = at(i), [u, v] = at(i + 1);
      put(b, kind(noise(i, salt)), ground(x, z), Math.atan2(-(v - z), u - x));
    }
    put(b, 'fence_post', ground(...to));
  }
  for (const s of sides) run([-l, s * l], [l, s * l], s + 3);
  run([-l, -l], [-l, l], 7); run([l, -l], [l, entrance.z - gap], 8); run([l, entrance.z + gap], [l, l], 9);
  return b;
}

/** หมู่บ้านไกลนอกรั้วด้านเหนือ : บ้านห้าหลัง หอถังน้ำ */
export function villageView() {
  const b = new Bucket();
  for (const [x, z, a, key] of huts) put(b, key, ground(x, z), a);
  return put(b, 'tower', ground(12.65, -16.1));
}

export const house = (fixed) => put(new Bucket(), fixed ? 'house_fixed' : 'house_ruin', ground(H.x, H.z), H.yaw);
export const shed = (open) => put(put(new Bucket(), 'shed', ground(hut.x, hut.z), hut.yaw), open ? 'shed_open' : 'shed_closed', ground(hut.x, hut.z), hut.yaw);
export const car = (stripped) => put(put(new Bucket(), 'car', ground(PLACE.car.x, PLACE.car.z), CAR_YAW), stripped ? 'car_stripped' : 'car_whole', ground(PLACE.car.x, PLACE.car.z), CAR_YAW);
export const sign = () => put(new Bucket(), 'sign', ground(10.7, 3), -0.2);
/** ท่อนซุงล้มกลางที่ดิน (garden.js หมุนและย่อเอง) */
export const log = () => put(new Bucket(), 'log', pt(0, 0, 0));
/** ประตูทางเข้า : เสาคู่กับบานเปิด + ต้นไม้ล้มขวาง (ยังไม่เลื่อย) หรือท่อนซุงกองข้างตอ (เลื่อยแล้ว) */
export function gate(open) {
  const b = new Bucket(), p = ground(entrance.x, entrance.z);
  put(b, 'gate_frame', p, -Math.PI / 2);
  return put(b, open ? 'gate_cut' : 'gate_tree', p, -Math.PI / 2);
}

export function ditch(P, wet) {
  const b = new Bucket(), bed = wet ? rgb('#51bdb7') : rgb('#956642');
  DITCH.slice(1).forEach(([x, z], i) => {
    const [u, v] = DITCH[i], a = Math.atan2(z - v, x - u) + Math.PI / 2;
    const at = (t, r, h) => polar(ground(u + (x - u) * t, v + (z - v) * t), a, r, h);
    for (let j = 0; j < 8; j++) {
      const t = j / 8, e = t + 0.125, y = wet ? 0.068 : 0.033;
      b.quad(at(t, -0.16, y), at(t, 0.16, y), at(e, 0.16, y), at(e, -0.16, y), tint(bed, 0.91 + 0.16 * noise(i, j)));
      for (const s of sides) b.lump(at(t, s * 0.19, 0.02), 0.116, 0.08 + noise(j, s) * 0.067, tint(stone, 0.8 + noise(i, j) * 0.5), j, 5);
      const r = noise(j, i) * 0.16 - 0.08;
      b.tri(at(t, r, y + 0.004), at(e, wet ? r : r + 0.08, y + 0.004), at(e, r - 0.016, y + 0.004), wet ? cream : bark);
    }
  });
  return b;
}

/** ลานบ้าน : กองไฟ ซุงนั่ง ราวตากผ้า ถังไม้ ลัง ยางรถ กระถาง ตู้จดหมาย ทางหินเหยียบ */
export function yard() {
  const b = new Bucket(), p = ground(fire.x, fire.z);
  put(b, 'firepit', p);
  put(b, 'seat_log', offset(p, 0.75, 0, 0), 1.39);
  const [a, c] = line.map(([x, z]) => ground(x, z));
  put(b, 'laundry', a, Math.atan2(-(c.z - a.z), c.x - a.x));
  const [barrel, crate, tire, ...rest] = props.map(([x, z]) => ground(x, z));
  put(b, 'barrel', barrel); put(b, 'crate', crate, 0.27); put(b, 'tire', tire);
  rest.slice(0, 2).forEach((q, i) => put(b, 'pot', q, i * 2.1));
  put(b, 'mailbox', rest[2], 1.2);
  PATH.slice(1).forEach(([x, z], i) => {
    const [u, v] = PATH[i], n = Math.round(Math.hypot(x - u, z - v) / 0.57);
    for (let j = 0; j < n; j++) {
      const t = (j + 0.36) / n, q = ground(u + (x - u) * t, v + (z - v) * t + 0.18 * (noise(i, j) - 0.5), -0.018);
      if (q.x > LAND.plot || Math.hypot(q.x - fire.x, q.z - fire.z) < 0.62 || noise(j, i) < 0.15) continue;
      b.prism(ring(q, 0.17 + noise(j, 5) * 0.09, 5 + i % 3), 0.056, stone, mix(stone, cream, noise(j, i) * 0.45));
    }
  });
  return b;
}

export function rock(seed) {
  const b = new Bucket(), c = tint(stone, 0.84 + noise(seed) * 0.31);
  b.lump(pt(-0.06, 0, 0), 0.36, 0.43 + noise(seed, 1) * 0.18, c, seed, 7);
  b.lump(pt(0.24, 0, 0.11), 0.19, 0.26, tint(c, 0.83), seed + 1);
  return b;
}
export function tuft(seed) {
  const b = new Bucket(), base = rgb('#536527'), tip = mix(rgb('#c9cd50'), cut, noise(seed) * 0.63);
  for (let i = 0; i < 14; i++) {
    const a = seed + i * 2.4, k = noise(seed, i), p = polar(pt(0, -0.018, 0), a, 0.1 * k);
    b.tri(polar(p, a + 1.57, 0.036), polar(p, a - 1.57, 0.036), polar(p, a, 0.055 + k * 0.088, 0.48 - 0.23 * k), base, base, tip);
  }
  return b;
}
export function flower(seed) {
  const b = new Bucket(), color = noise(seed) > 0.5 ? cream : gold;
  for (let i = 0; i < 3; i++) {
    const a = seed + i * 2.094, p = polar(pt(0, 0, 0), a, 0.045), q = polar(p, a, 0.052, 0.15 + noise(seed, i) * 0.075);
    b.tri(p, polar(p, a + 1.57, 0.019), q, leaf);
    for (let j = 0; j < 5; j++) b.tri(q, polar(q, j * tau / 5, 0.053, 0.024), polar(q, (j + 1) * tau / 5, 0.053, 0.024), rust, color, color);
  }
  return b;
}
