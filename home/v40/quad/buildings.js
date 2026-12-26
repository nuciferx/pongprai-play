// buildings.js — บ้าน รั้ว ลานกองไฟ และตึกร้าง ที่ปั้นตามรูปช่องจริง
import { inQuad, lerp3, middle, noise, rgb, shrink, tint, up } from './mesh.js';

const WALL = ['#D9C39A', '#C9A46B', '#B98A58', '#D2B48A', '#A9B0A0'], ROOF = ['#B4532F', '#8C4A33', '#5F7F86', '#A86A34', '#7A6A55'], WOOD = '#6A482D';
const sub = (a, b) => ({ x: a.x - b.x, z: a.z - b.z });
const len = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** แผ่นบนผนัง a→b : ช่วง u0–u1 สูง y0–y1 ยื่นออกจากจุดใน (inside) */
function plate(out, a, b, inside, [u0, u1, y0, y1], color, lift = 0.012) {
  const l = len(a, b) || 1, n = { x: -(b.z - a.z) / l, z: (b.x - a.x) / l }, s = (inside.x - a.x) * n.x + (inside.z - a.z) * n.z > 0 ? -lift : lift;
  const p = (u, y) => { const q = lerp3(a, b, u); return { x: q.x + n.x * s, y: q.y + y, z: q.z + n.z * s }; };
  out.quad(p(u0, y0), p(u0, y1), p(u1, y1), p(u1, y0), color);
}

/** ฐานบ้านเป็นแถบ [[ซ้าย, ขวา], ...] : หนึ่งช่อง = 2 หน้าตัด · สองช่องติดกัน = 3 หน้าตัด */
function strip(S, W, house) {
  const door = house.door, q = S.quad(house.cells[0]), front = [q[door], q[(door + 1) % 4]], back = [q[(door + 3) % 4], q[(door + 2) % 4]];
  const rows = [front, back];
  if (house.cells[1] !== undefined) {
    const e = W.grid.near[house.cells[0]][(door + 2) % 4], n = S.quad(e.cell), far = [n[(e.side + 2) % 4], n[(e.side + 3) % 4]];
    rows.push(len(far[0], back[0]) < len(far[1], back[0]) ? far : far.reverse());
  }
  const all = rows.flat(), c = { x: all.reduce((s, p) => s + p.x, 0) / all.length, y: all[0].y, z: all.reduce((s, p) => s + p.z, 0) / all.length };
  return { rows: rows.map((r, i) => { const m = lerp3(r[0], r[1], 0.5), k = i === 0 || i === rows.length - 1 ? 0.15 : 0; return r.map((p) => { const t = lerp3(p, m, 0.2); return { ...lerp3(t, c, k), y: p.y }; }); }), center: c };
}

/** บ้านจั่ว : สันหลังคาวิ่งตามแถบช่อง จึงโค้งตามช่องที่บิด */
export function house(out, W, S, h) {
  const { rows, center } = strip(S, W, h), H = 0.56 + 0.1 * noise(h.look, 2), rise = 0.42, wall = rgb(WALL[h.look % 5]), roof = rgb(ROOF[(h.look * 2 + 1) % 5]), last = rows.length - 1, seed = h.cells[0];
  const ring = [...rows.map((r) => r[0]), ...rows.map((r) => r[1]).reverse()];
  out.prism(ring.map((p) => lerp3(p, center, -0.05)), 0.1, rgb('#8E8A80'));
  out.prism(ring.map((p) => up(p, 0.1)), H, wall, wall);
  const ridge = rows.map((r) => up(lerp3(r[0], r[1], 0.5), 0.1 + H + rise));
  for (const i of [0, last]) out.tri(up(rows[i][0], 0.1 + H), ridge[i], up(rows[i][1], 0.1 + H), tint(wall, 0.94));
  gableRoof(out, rows, ridge, 0.1 + H, roof, seed);
  const base = (p) => up(p, 0.1);
  plate(out, base(rows[0][0]), base(rows[0][1]), center, [0.36, 0.64, 0, 0.42], rgb(WOOD));
  plate(out, base(rows[last][0]), base(rows[last][1]), center, [0.36, 0.64, 0.2, 0.42], rgb('#F4CF7A'));
  for (let i = 0; i < last; i++) for (const k of [0, 1]) {
    plate(out, base(rows[i][k]), base(rows[i + 1][k]), center, [0.33, 0.67, 0.17, 0.43], rgb(WOOD));
    plate(out, base(rows[i][k]), base(rows[i + 1][k]), center, [0.38, 0.62, 0.21, 0.39], rgb('#F4CF7A'), 0.018);
  }
  for (const p of ring) out.box(p, 0.06, 0.1 + H, 0.06, rgb(WOOD));
  const c = lerp3(rows[0][0], rows[1][1], 0.36);
  if (h.look % 2) out.box(up(c, H + 0.12), 0.13, 0.55, 0.13, rgb('#8C8378'));
}

/** หลังคาสังกะสีเป็นแถบสลับสี ชายคายื่น */
function gableRoof(out, rows, ridge, y, roof, seed) {
  const last = rows.length - 1, over = (p, q) => lerp3(p, q, -0.16);
  const crest = ridge.map((p, i) => (i === 0 ? over(p, ridge[1]) : i === last ? over(p, ridge[last - 1]) : p));
  for (const k of [0, 1]) {
    const eave = rows.map((r, i) => {
      const mid = lerp3(r[0], r[1], 0.5), p = lerp3(r[k], mid, -0.26), q = i === 0 ? rows[1][k] : i === last ? rows[last - 1][k] : p, along = i === 0 || i === last ? lerp3(p, { ...q, y: p.y }, -0.16) : p;
      return { ...along, y: p.y + y - 0.11 };
    });
    for (let i = 0; i < last; i++) for (let s = 0; s < 5; s++) {
      const a = lerp3(eave[i], eave[i + 1], s / 5), b = lerp3(eave[i], eave[i + 1], (s + 1) / 5), c = lerp3(crest[i], crest[i + 1], (s + 1) / 5), d = lerp3(crest[i], crest[i + 1], s / 5), n = noise(seed + s, k + i * 3);
      const tone = n > 0.88 ? rgb('#9C9A90') : tint(roof, 0.86 + 0.26 * n);
      out.quad(a, b, c, d, tone);
      out.quad(up(a, -0.05), up(b, -0.05), b, a, tint(roof, 0.6));
    }
  }
  for (let i = 0; i < last; i++) out.beam(up(crest[i], 0.01), up(crest[i + 1], 0.01), 0.03, tint(roof, 0.7));
}

/** รั้วไม้ตามขอบช่อง เว้นด้านที่ติดบ้าน */
export function fence(out, W, S, c, open) {
  const q = shrink(S.quad(c), 0.06);
  q.forEach((a, k) => {
    const e = W.grid.near[c][k];
    if (e && open(e.cell)) return;
    const b = q[(k + 1) % 4], n = Math.max(2, Math.round(len(a, b) / 0.28));
    for (let i = 0; i <= n; i++) out.box(lerp3(a, b, i / n), 0.045, 0.27, 0.045, rgb('#7B5636'));
    for (const h of [0.11, 0.21]) out.beam(up(a, h), up(b, h), 0.016, rgb('#8F6842'));
  });
}

/** กองไฟกลางลาน + ขอนนั่ง */
export function campfire(out, W) {
  const v = W.grid.verts[W.plaza], at = { x: v.x, y: 0, z: v.z };
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; out.lump({ x: at.x + Math.cos(a) * 0.27, y: 0.02, z: at.z + Math.sin(a) * 0.27 }, 0.075, 0.09, rgb('#8C8982'), i, 5); }
  for (let i = 0; i < 5; i++) { const a = i * 1.257; out.beam({ x: at.x + Math.cos(a) * 0.2, y: 0.03, z: at.z + Math.sin(a) * 0.2 }, up(at, 0.2), 0.026, rgb('#4A3020')); }
  for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.5, p = (d) => ({ x: at.x + Math.cos(a + d) * 0.68, y: 0.08, z: at.z + Math.sin(a + d) * 0.68 }); out.beam(p(-0.28), p(0.28), 0.06, rgb('#7A5534')); }
}

const CONCRETE = ['#A9A79E', '#9BA09F', '#B3A892', '#A39A90'], VINE = ['#5C8A3B', '#6F9C45', '#4B7735'];
/** ตึกร้าง : เสา พื้นชั้น ผนังแหว่ง หน้าต่างดำ เถาวัลย์ · ยอดตึกพังไม่เท่ากัน */
export function ruin(out, S, r, yBase) {
  const q = shrink(S.quad(r.cell), 0.13), F = 0.56, tone = rgb(CONCRETE[r.look]), c = middle(q), seed = r.cell, dark = rgb('#2F3436');
  out.prism(shrink(q, -0.06), 0.07, tint(tone, 0.8));
  for (let f = 0; f < r.floors; f++) {
    const y = 0.07 + f * F, top = f === r.floors - 1, lost = top ? 0.5 : f === r.floors - 2 ? 0.16 : 0.05;
    q.forEach((a, k) => { if (!top || noise(seed + k, 31) > 0.35) out.box(up(a, y), 0.13, F * (top ? 0.45 + 0.55 * noise(seed, k) : 1), 0.13, tint(tone, 0.88)); });
    if (!top) { out.prism(shrink(q, 0.12).map((p) => up(p, y)), F, dark, dark); out.prism(shrink(q, -0.02).map((p) => up(p, y + F - 0.07)), 0.07, tint(tone, 0.95), tint(tone, 1.02)); }
    q.forEach((a, k) => storeyWall(out, up(a, y), up(q[(k + 1) % 4], y), c, F, (i) => noise(seed * 3 + f * 17 + k * 5, i) > lost, tone, seed + f * 4 + k));
  }
  greenery(out, q, c, r.floors, F, seed);
  for (let i = 0; i < 5; i++) { const a = noise(seed, i) * 6.28, d = 0.5 + 0.14 * noise(i, seed); out.lump({ x: c.x + Math.cos(a) * d, y: c.y, z: c.z + Math.sin(a) * d }, 0.09, 0.1, tint(tone, 0.85), seed + i, 5); }
}
function storeyWall(out, a, b, inside, F, keep, tone, seed) {
  const n = Math.max(2, Math.round(len(a, b) / 0.3));
  for (let i = 0; i < n; i++) {
    if (!keep(i)) continue;
    const u0 = i / n, u1 = (i + 1) / n, w = 0.2 / n, t = tint(tone, 0.94 + 0.12 * noise(seed, i));
    plate(out, a, b, inside, [u0, u1, 0, F * 0.34], t, 0.03); plate(out, a, b, inside, [u0, u1, F * 0.8, F], t, 0.03);
    plate(out, a, b, inside, [u0, u0 + w, F * 0.34, F * 0.8], t, 0.03); plate(out, a, b, inside, [u1 - w, u1, F * 0.34, F * 0.8], t, 0.03);
    if (noise(seed + 5, i) > 0.72) plate(out, a, b, inside, [u0 + w, u1 - w, F * 0.34, F * 0.8], rgb('#6F9AA0'), 0.02);
  }
}
function greenery(out, q, c, floors, F, seed) {
  q.forEach((a, k) => {
    const b = q[(k + 1) % 4], H = (floors - 1) * F;
    for (let i = 0; i < 4; i++) {
      const u = noise(seed + i, k + 2), l = (0.35 + 0.6 * noise(seed, i + k * 4)) * Math.min(H, 1.6);
      if (noise(seed + k, i + 50) > 0.55) plate(out, up(a, 0.07), up(b, 0.07), c, [u * 0.82, u * 0.82 + 0.14, H - l, H + 0.02], rgb(VINE[i % 3]), 0.05);
    }
  });
  for (let i = 0; i < 3; i++) out.lump(up(inQuad(q, 0.25 + 0.5 * noise(seed, i + 70), 0.25 + 0.5 * noise(seed, i + 80)), 0.07 + (floors - 1) * F), 0.17, 0.16, rgb(VINE[i]), seed + i);
}
