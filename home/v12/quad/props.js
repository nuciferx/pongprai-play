// props.js — ต้นไม้ หิน แปลงพืช สวนส้ม คน เสาไฟ รถร้าง : รวมเป็นก้อนเดียวต่อกลุ่ม
import { Bucket, inQuad, middle, noise, rgb, tint, up } from './mesh.js';
import { KIND, rowAxes } from './world.js';
import { campfire, fence, house, ruin } from './buildings.js';
import { sides } from './terrain.js';

const LEAF = ['#3F7237', '#4B8040', '#356432', '#5A8C3F'];
export function pine(out, at, s, seed) {
  const c = rgb(LEAF[Math.floor(noise(seed, 1) * 3)]);
  out.box(up(at, -0.03), 0.09 * s, 0.4 * s, 0.09 * s, rgb('#5A3D26'));
  [[0.42, 0.75, 0.25], [0.33, 0.66, 0.66], [0.22, 0.56, 1.03]].forEach(([r, h, y], i) => out.cone(up(at, y * s), r * s, h * s, 7, tint(c, 0.92 + i * 0.1), seed + i));
}
export function broadleaf(out, at, s, seed) {
  const c = rgb(LEAF[Math.floor(noise(seed, 2) * 4)]), t = up(at, 0.62 * s);
  out.beam(up(at, -0.03), t, 0.055 * s, rgb('#6B4A2E'));
  out.lump(up(t, -0.12 * s), 0.46 * s, 0.6 * s, c, seed, 7);
  out.lump({ x: t.x + 0.24 * s, y: t.y - 0.14 * s, z: t.z + 0.12 * s }, 0.28 * s, 0.36 * s, tint(c, 1.15), seed + 3, 6);
}
/** จุดบนผิวดินจริงของช่อง */
const ground = (W, S, c, u, v) => { const p = inQuad(S.quad(c), u, v); return { ...p, y: W.height(p.x, p.z) }; };
function grove(out, W, S, c, n) {
  for (let i = 0; i < n; i++) {
    const p = ground(W, S, c, 0.2 + 0.6 * ((i % 2) * 0.75 + 0.25 * noise(c, i)), 0.2 + 0.6 * ((i >> 1) * 0.75 + 0.25 * noise(c, i + 7))), s = 0.72 + 0.42 * noise(c, i + 20);
    (p.y < 1 && noise(c, i + 40) > 0.62 ? broadleaf : pine)(out, p, s, c * 7 + i);
  }
}

/** ร่องดินและพืชวิ่งตามแถวที่ต่อข้ามช่อง */
function field(out, W, S, f, art) {
  const axis = rowAxes(W.grid, f.cells), rows = 4, stage = { tubers: 4, beans: 4, taro: 4 }[f.crop], plant = art.crops[`crop_${f.crop}_${stage}`];
  for (const c of f.cells) {
    const q = S.quad(c), a = axis.get(c) ?? 0, P = (along, across) => (a === 0 ? inQuad(q, across, along) : inQuad(q, along, across));
    for (let i = 0; i < rows; i++) {
      const t = (i + 0.5) / rows, w = 0.3 / rows, N = 3;
      for (let k = 0; k < N; k++) {
        const s0 = k / N, s1 = (k + 1) / N, l0 = P(s0, t - w), l1 = P(s1, t - w), r0 = P(s0, t + w), r1 = P(s1, t + w), m0 = up(P(s0, t), 0.08), m1 = up(P(s1, t), 0.08), col = tint(rgb('#8F6440'), 0.9 + 0.25 * noise(c + k, i));
        out.quad(l0, l1, m1, m0, col); out.quad(m0, m1, r1, r0, tint(col, 0.85));
        if (plant) out.model(plant, up(P((k + 0.5) / N, t), 0.06), 0.66 + 0.14 * noise(c, i * 3 + k), noise(i, c + k) * 6);
      }
    }
  }
}
function orchard(out, W, S, art) {
  for (const c of W.orchard) for (const [i, [u, v]] of [[0.27, 0.27], [0.73, 0.73]].entries()) out.model(art.crops[noise(c, i) > 0.35 ? 'orange_7' : 'orange_5'], inQuad(S.quad(c), u, v), 0.62, noise(c, i) * 6);
}

/** เสาไฟเอียงกับสายไฟหย่อน และรถร้างริมถนน */
function roadside(out, W, road) {
  const dry = (p) => Math.abs(p.x - W.riverX(p.z)) > 2.2, poles = [];
  for (let i = 10; i < road.length - 4; i += 26) {
    const [p] = sides(road, i, 0.62), at = { x: p.x, y: 0, z: p.z }, lean = (noise(i, 4) - 0.5) * 0.3, tip = { x: at.x + lean, y: 1.75, z: at.z + lean * 0.6 };
    if (!dry(at)) continue;
    out.beam(at, tip, 0.035, rgb('#6E5640'));
    const [a, b] = sides(road, i, 0.2), d = { x: b.x - a.x, z: b.z - a.z };
    out.beam({ x: tip.x - d.x * 0.6, y: 1.6, z: tip.z - d.z * 0.6 }, { x: tip.x + d.x * 0.6, y: 1.6, z: tip.z + d.z * 0.6 }, 0.022, rgb('#6E5640'));
    poles.push(tip);
  }
  for (let i = 1; i < poles.length; i++) {
    const a = poles[i - 1], b = poles[i];
    if (Math.hypot(a.x - b.x, a.z - b.z) > 6) continue;
    const pt = (t) => ({ x: a.x + (b.x - a.x) * t, y: 1.6 - Math.sin(t * Math.PI) * 0.35, z: a.z + (b.z - a.z) * t });
    for (let k = 0; k < 6; k++) out.beam(pt(k / 6), pt((k + 1) / 6), 0.008, rgb('#2E2A28'));
  }
  for (const f of [0.1, 0.7, 0.78, 0.9]) { const i = Math.floor(road.length * f); if (Math.abs(road[i].x - W.riverX(road[i].z)) > 3) car(out, road, i, f); }
}
function car(out, road, i, f) {
  const a = road[i], b = road[i + 1], yaw = Math.atan2(b.x - a.x, b.z - a.z) + 0.35, [p] = sides(road, i, 0.2), c = rgb(['#A5482F', '#4E7480', '#B59A4A', '#8C8A80'][Math.floor(f * 10) % 4]);
  out.box({ x: p.x, y: 0.1, z: p.z }, 0.3, 0.13, 0.66, c, yaw);
  out.box({ x: p.x, y: 0.23, z: p.z }, 0.26, 0.11, 0.34, rgb('#333A3C'), yaw, tint(c, 0.85));
  for (const [x, z] of [[-0.15, -0.2], [0.15, -0.2], [-0.15, 0.2], [0.15, 0.2]]) out.box({ x: p.x + x * Math.cos(yaw) + z * Math.sin(yaw), y: 0.03, z: p.z - x * Math.sin(yaw) + z * Math.cos(yaw) }, 0.06, 0.13, 0.14, rgb('#25211F'), yaw);
}

const FOLK = ['folk_ruin_farmer_m', 'folk_ruin_forager_f', 'folk_ruin_hauler_m', 'folk_ruin_child0_f', 'folk_ruin_elder_em', 'folk_ruin_builder_m', 'folk_ruin_farmer_f'];
function people(out, W, S, art) {
  const v = W.grid.verts[W.plaza], tall = 0.5, put = (key, at, yaw) => { const m = art.folk[key]; if (m) out.model(m, at, tall / m.height * (key.includes('child') ? 0.72 : 1), yaw); };
  FOLK.slice(0, 5).forEach((k, i) => { const a = i * 1.3 + 0.4; put(k, { x: v.x + Math.cos(a) * 0.86, y: 0.01, z: v.z + Math.sin(a) * 0.86 }, Math.atan2(-Math.cos(a), -Math.sin(a))); });
  W.fields.forEach((f, i) => put(FOLK[i % 2 ? 6 : 0], up(middle(S.quad(f.cells[1])), 0.02), i * 2));
  const walk = W.road[Math.floor(W.road.length * 0.3)];
  put(FOLK[2], { ...W.center[walk], y: 0.04 }, 1.5);
}

/** ของที่ผู้ดูแตะวางเอง (ทับของเดิมในช่องนั้น) */
function placed(out, W, S, c, kind, art) {
  const door = Math.max(0, W.grid.near[c].findIndex((e) => e && W.kind[e.cell] === KIND.road));
  if (kind === KIND.house) house(out, W, S, { cells: [c], door, look: c % 5 });
  if (kind === KIND.field) field(out, W, S, { crop: 'tubers', cells: [c] }, art);
  if (kind === KIND.forest) grove(out, W, S, c, 3);
}

/** → { props, nature } : ก้อนเรขาคณิตของทั้งฉาก · edits = Map(ช่อง → ชนิดที่ผู้ดูวาง) */
export function buildProps(W, S, road, art, edits) {
  const props = new Bucket(), nature = new Bucket(), own = (c) => !edits.has(c);
  W.houses.filter((h) => h.cells.every(own)).forEach((h) => house(props, W, S, h));
  W.ruins.filter((r) => own(r.cell)).forEach((r) => ruin(props, S, r));
  W.fields.forEach((f) => field(nature, W, S, { ...f, cells: f.cells }, art));
  orchard(nature, W, S, art);
  W.kind.forEach((k, c) => {
    if (!own(c)) return placed(k === KIND.forest ? nature : props, W, S, c, edits.get(c), art);
    if (k === KIND.yard) { fence(props, W, S, c, (n) => W.kind[n] === KIND.house); if (noise(c) > 0.4) broadleaf(nature, inQuad(S.quad(c), 0.6, 0.6), 0.6, c); }
    if (k === KIND.forest) grove(nature, W, S, c, 2 + Math.floor(noise(c, 3) * 2.6));
    if (k === KIND.rubble) for (let i = 0; i < 7; i++) props.lump(inQuad(S.quad(c), noise(c, i), noise(c, i + 9)), 0.17, 0.2, rgb(i % 3 ? '#9A978C' : '#6E8F45'), c + i, 5);
    if (k === KIND.grass && noise(c, 60) > 0.8) nature.lump(ground(W, S, c, 0.5, 0.4), 0.14 + 0.14 * noise(c, 61), 0.2, rgb(noise(c, 62) > 0.5 || W.height(W.center[c].x, W.center[c].z) > 2 ? '#8E9196' : '#6C9A44'), c);
  });
  campfire(props, W);
  roadside(props, W, road);
  people(props, W, S, art);
  return { props, nature };
}
