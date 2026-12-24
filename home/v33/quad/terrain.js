// terrain.js — พื้น หน้าผา ตลิ่ง ผิวน้ำ ถนนโค้ง และเส้นตาราง จากผังโลก
import { Bucket, inQuad, lerp3, mix, noise, rgb, tint, up } from './mesh.js';
import { KIND } from './world.js';
import { ramp, soft } from './relief.js';

/** ความสูงผิวของแต่ละระดับ (0 = ท้องน้ำ) */
export const LEVEL_Y = Object.freeze([-0.62, 0]);
/** 0 = น้ำ 1 = บก (ความสูงเขามาจาก W.height) */
const wetDry = (W, c) => Math.min(1, W.level[c]);
export const WATER_Y = -0.24;
const INSET = 0.17, SKIRT = -2.5;
const TOP = { grass: '#7FA650', forest: '#5E8A41', field: '#80583A', orchard: '#8BA94F', yard: '#A48A5C', house: '#A48A5C', plaza: '#B39868', trail: '#B0935F', road: '#93A05B', ruin: '#8F9070', rubble: '#8E8C73', water: '#A58F63' };
const ROCKS = ['#8C857A', '#A59A88'], SNOW = '#F3F6F7', MEADOW = '#9DB85A', SAND = '#CDB27C', DIRT = ['#8A6240', '#74502F', '#5F4128'], LIP = '#6E9444';

/** จุดมุมของช่องต่อระดับ : ขอบบนของผาถอยเข้าใน ผาจึงเอียงและต่อกันสนิททุกช่อง */
export function makeSurface(W) {
  const memo = new Map(), { grid } = W, level = W.level.map((_, c) => wetDry(W, c));
  const corner = (v, l) => {
    const key = v * 8 + l;
    if (memo.has(key)) return memo.get(key);
    const p = grid.verts[v], cells = grid.around[v], same = cells.filter((c) => level[c] >= l), cut = cells.some((c) => level[c] < l) && same.length;
    let x = p.x, z = p.z;
    if (cut) {
      const dx = same.reduce((s, c) => s + W.center[c].x, 0) / same.length - x, dz = same.reduce((s, c) => s + W.center[c].z, 0) / same.length - z, d = Math.hypot(dx, dz) || 1;
      x += dx / d * INSET; z += dz / d * INSET;
    }
    memo.set(key, { x, y: LEVEL_Y[l] + (l ? W.height(x, z) : 0), z });
    return memo.get(key);
  };
  const quad = (c) => grid.cells[c].map((v) => corner(v, level[c]));
  return { corner, quad };
}

function topColors(W) {
  const base = W.kind.map((k, c) => {
    const wet = W.level[c] === 1 && W.grid.cells[c].some((v) => W.grid.around[v].some((n) => W.level[n] === 0));
    if (wet && (k === KIND.grass || k === KIND.road)) return rgb(SAND);
    return rgb(TOP[k]);
  });
  // สีที่มุม = เฉลี่ยช่องระดับเดียวกันรอบมุม → พื้นไล่สีไม่เห็นลายตาราง
  const at = (v, l) => { const cs = W.grid.around[v].filter((c) => wetDry(W, c) === l); return cs.reduce((s, c) => mix(s, base[c], 1 / (cs.indexOf(c) + 1)), base[cs[0]]); };
  return { base, at };
}

/** สีลาดเขา : หญ้า → หินตรงที่ชัน → หิมะบนยอด */
function slopeColor(base, a, b, c) {
  const x = (a.x + b.x + c.x) / 3, y = (a.y + b.y + c.y) / 3, z = (a.z + b.z + c.z) / 3;
  if (y < 0.05) return base;
  const u = [b.x - a.x, b.y - a.y, b.z - a.z], v = [c.x - a.x, c.y - a.y, c.z - a.z], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], flat = Math.abs(n[1]) / (Math.hypot(...n) || 1), high = y + (soft(x * 0.9, z * 0.9, 7) - 0.5) * 1.3;
  if (high > 4.3 && flat > 0.42) return rgb(SNOW);
  const rock = mix(rgb(ROCKS[0]), rgb(ROCKS[1]), soft(x * 1.5, z * 1.5, 6)), grass = mix(base, rgb(MEADOW), ramp(0, 1, y) * 0.6);
  return mix(grass, rock, Math.max(ramp(0.86, 0.66, flat), ramp(2.5, 3.5, high)));
}
function cellTops(W, S, out) {
  const N = 3, colors = topColors(W), hard = new Set([KIND.field]);
  W.grid.cells.forEach((q, c) => {
    const p = S.quad(c), l = wetDry(W, c), lift = (g) => (l ? { ...g, y: W.height(g.x, g.z) } : g), k = q.map((v) => (hard.has(W.kind[c]) ? colors.base[c] : mix(colors.at(v, l), colors.base[c], 0.25)));
    const col = (u, v) => mix(mix(k[0], k[1], u), mix(k[3], k[2], u), v);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const g = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => lift(inQuad(p, a / N, b / N))), shade = (h) => tint(col((i + 0.5) / N, (j + 0.5) / N), 0.94 + 0.12 * noise(c * 9 + i * 3 + j, h));
      out.tri(g[0], g[1], g[2], slopeColor(shade(1), g[0], g[1], g[2])); out.tri(g[0], g[2], g[3], slopeColor(shade(2), g[0], g[2], g[3]));
    }
  });
}

/** ผนังจากระดับ hi ลง lo : ผ่านจุดมุมทุกระดับที่มีจริง ไม่มีรูที่มุม */
function wall(W, S, e, hi, lo, out, salt) {
  const side = (v) => {
    const line = [];
    for (let l = hi; l >= lo; l--) {
      line.push(S.corner(v, l));
    }
    return line;
  };
  const A = side(e.a), B = side(e.b);
  for (let i = 0; i < A.length - 1; i++) {
    const cuts = [0, 0.3, 1], tones = [SAND, '#A98D5C'];
    for (let k = 0; k < cuts.length - 1; k++) {
      const a = lerp3(A[i], A[i + 1], cuts[k]), b = lerp3(B[i], B[i + 1], cuts[k]), c = lerp3(B[i], B[i + 1], cuts[k + 1]), d = lerp3(A[i], A[i + 1], cuts[k + 1]);
      out.quad(a, b, c, d, tint(rgb(tones[k]), 0.9 + 0.2 * noise(salt, k + i * 7)));
    }
  }
}

/** ขอบนอกของก้อนแผ่นดิน : ชั้นดินลงไปถึงฐาน */
function skirt(W, S, e, out, water) {
  const l = wetDry(W, e.cells[0]), a = S.corner(e.a, l), b = S.corner(e.b, l), tones = [l ? LIP : SAND, ...DIRT], N = 3;
  const at = (t) => { const p = lerp3(a, b, t); return l ? { ...p, y: W.height(p.x, p.z) } : p; }, y = (p, i) => [p.y, p.y - 0.3, -1.1 + p.y * 0.5, -1.8 + p.y * 0.2, SKIRT][i];
  for (let k = 0; k < N; k++) { const p = at(k / N), q = at((k + 1) / N); for (let i = 0; i < 4; i++) out.quad({ ...p, y: y(p, i) }, { ...q, y: y(q, i) }, { ...q, y: y(q, i + 1) }, { ...p, y: y(p, i + 1) }, tint(rgb(tones[i]), 0.92 + 0.16 * noise(e.a + k, i))); }
  if (!l) water.quad({ ...a, y: WATER_Y }, { ...b, y: WATER_Y }, a, b, rgb('#3E8F9C'));
}

/** ปิดรอยแยกที่ขอบนอกตรงจุดที่สองระดับมาเจอกัน (ปากแม่น้ำ ปลายเนิน) */
function seams(W, S, out) {
  const rim = new Set(W.grid.edges.filter((e) => e.cells.length === 1).flatMap((e) => [e.a, e.b]));
  for (const v of rim) {
    const ls = [...new Set(W.grid.around[v].map((c) => wetDry(W, c)))].sort((a, b) => b - a);
    for (let i = 0; i < ls.length - 1; i++) { const a = S.corner(v, ls[i]), b = S.corner(v, ls[i + 1]), m = { ...a, y: b.y }; out.tri(a, b, m, rgb(DIRT[0])); out.quad(m, b, { ...b, y: SKIRT }, { ...a, y: SKIRT }, rgb(DIRT[1])); }
  }
}

function waterTop(W, S, water) {
  const t = (LEVEL_Y[1] - WATER_Y) / (LEVEL_Y[1] - LEVEL_Y[0]);
  const at = (v) => ({ ...(W.grid.around[v].some((c) => W.level[c] > 0) ? lerp3(S.corner(v, 1), S.corner(v, 0), t) : S.corner(v, 0)), y: WATER_Y });
  const shore = (v) => W.grid.around[v].some((c) => W.level[c] > 0), deep = rgb('#2F8796'), pale = rgb('#7FC9BF');
  W.grid.cells.forEach((q, c) => {
    if (W.level[c]) return;
    const p = q.map(at), k = q.map((v) => (shore(v) ? pale : deep));
    water.tri(p[0], p[1], p[2], k[0], k[1], k[2]); water.tri(p[0], p[2], p[3], k[0], k[2], k[3]);
  });
}

/** เส้นโค้งลื่นผ่านจุด (Catmull-Rom) */
export function curve(points, per = 8) {
  const out = [], P = (i) => points[Math.max(0, Math.min(points.length - 1, i))];
  for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < per; k++) {
    const t = k / per, f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    out.push({ x: f(P(i - 1).x, P(i).x, P(i + 1).x, P(i + 2).x), z: f(P(i - 1).z, P(i).z, P(i + 1).z, P(i + 2).z) });
  }
  out.push({ ...points.at(-1) });
  return out;
}
/** ช่องตามทาง → เส้นกลางถนน : เกลี่ยจุดกลางช่องก่อนให้โค้งยาว ไม่ซิกแซก */
export function centerline(W, path) {
  let pts = path.map((c) => ({ x: W.center[c].x, z: W.center[c].z }));
  for (let i = 0; i < 2; i++) pts = pts.map((p, k) => (k && k < pts.length - 1 ? { x: (pts[k - 1].x + p.x * 2 + pts[k + 1].x) / 4, z: (pts[k - 1].z + p.z * 2 + pts[k + 1].z) / 4 } : p));
  return curve(pts);
}
export function sides(line, i, half) {
  const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l * half, nz = (b.x - a.x) / l * half;
  return [{ x: line[i].x - nx, z: line[i].z - nz }, { x: line[i].x + nx, z: line[i].z + nz }];
}

/** ถนนลาดยางเก่า : ขอบบิ่น แผ่นหลุดเป็นดิน เส้นกลางขาดเป็นช่วง */
function asphalt(W, line, out, y) {
  const half = 0.47, strip = 4, at = (p, h) => ({ x: p.x, y: y + h + W.height(p.x, p.z), z: p.z });
  for (let i = 0; i < line.length - 1; i++) {
    const [l0, r0] = sides(line, i, half * (0.93 + 0.12 * noise(i, 3))), [l1, r1] = sides(line, i + 1, half * (0.93 + 0.12 * noise(i + 1, 3)));
    for (let k = 0; k < strip; k++) {
      const f = (l, r, t) => at({ x: l.x + (r.x - l.x) * t, z: l.z + (r.z - l.z) * t }, 0.03), edge = k === 0 || k === strip - 1, n = noise(Math.floor(i / 2) * 5 + k, 9);
      if (edge ? n > 0.8 : n > 0.965) continue;
      out.quad(f(l0, r0, k / strip), f(l1, r1, k / strip), f(l1, r1, (k + 1) / strip), f(l0, r0, (k + 1) / strip), tint(rgb(n > 0.6 ? '#8B8880' : '#7B7974'), 0.92 + 0.16 * noise(i, k)));
    }
    if (i % 8 < 4 && noise(Math.floor(i / 8), 5) > 0.3) { const [a, b] = sides(line, i, 0.028), [c, d] = sides(line, i + 1, 0.028); out.quad(at(a, 0.04), at(c, 0.04), at(d, 0.04), at(b, 0.04), rgb('#D8B45A')); }
  }
}

/** ทางดินขึ้นเขา : ริบบิ้นดินแนบลาด มีก้อนหินริมทาง */
function trail(W, out) {
  const line = centerline(W, W.trail), on = (p) => ({ x: p.x, y: W.height(p.x, p.z) + 0.045, z: p.z });
  for (let i = 6; i < line.length - 1; i++) {
    if (W.height(line[i].x, line[i].z) > 3) break;   // สุดทางใต้แนวหิมะ
    const w = 0.17 + 0.05 * noise(i, 8), [l0, r0] = sides(line, i, w), [l1, r1] = sides(line, i + 1, w);
    out.quad(on(l0), on(l1), on(line[i + 1]), on(line[i]), tint(rgb('#C7A873'), 0.92 + 0.14 * noise(i, 1))); out.quad(on(line[i]), on(line[i + 1]), on(r1), on(r0), tint(rgb('#C7A873'), 0.92 + 0.14 * noise(i, 2)));
    if (i % 3 === 0) out.lump({ ...on(i % 2 ? l0 : r0), y: on(i % 2 ? l0 : r0).y - 0.06 }, 0.07 + 0.05 * noise(i), 0.12, rgb('#A79F92'), i, 5);
  }
}

/** สะพานตรงที่เส้นถนนข้ามน้ำ : พื้นไม้ต่อบนตอม่อปูนเก่า */
function bridge(W, line, out) {
  const wet = (p) => { let best = 0, d = 1e9; W.center.forEach((c, i) => { const q = (c.x - p.x) ** 2 + (c.z - p.z) ** 2; if (q < d) { d = q; best = i; } }); return W.level[best] === 0; };
  const on = line.map(wet), from = Math.max(0, on.indexOf(true) - 5), to = Math.min(line.length - 2, on.lastIndexOf(true) + 5);
  const at = (p, y) => ({ x: p.x, y, z: p.z });
  for (let i = from; i <= to; i++) {
    const t = (i - from) / (to - from || 1), y = 0.05 + Math.sin(t * Math.PI) * 0.2, [l0, r0] = sides(line, i, 0.6), [l1, r1] = sides(line, i + 1, 0.6), n = 0.9 + 0.2 * noise(i, 4);
    out.prism([at(l0, y - 0.12), at(r0, y - 0.12), at(r1, y - 0.12), at(l1, y - 0.12)], 0.14, tint(rgb('#6B4A2E'), n), tint(rgb(i % 2 ? '#9A7145' : '#8A633B'), n));
    if ((i - from) % 4 === 0) for (const p of [l0, r0]) out.box(at(p, y - 0.1), 0.07, 0.46, 0.07, rgb('#5E4128'));
    const y2 = 0.05 + Math.sin((i + 1 - from) / (to - from || 1) * Math.PI) * 0.2;
    for (const [p, q] of [[l0, l1], [r0, r1]]) for (const h of [0.2, 0.33]) out.beam(at(p, y + h), at(q, y2 + h), 0.022, rgb('#7A5636'));
    if ((i - from) % 7 === 4 && on[i]) for (const p of [l0, r0]) out.box(at(p, LEVEL_Y[0]), 0.2, y - LEVEL_Y[0] - 0.1, 0.2, rgb('#9A9C98'));
  }
  return [from, to];
}

export function gridLines(W, S) {
  const pos = [], N = 3;
  W.grid.cells.forEach((q, c) => {
    const p = S.quad(c), dry = wetDry(W, c), y = dry ? 0.045 : WATER_Y - LEVEL_Y[0] + 0.02, at = (a, b, t) => { const g = lerp3(a, b, t); return [g.x, (dry ? W.height(g.x, g.z) : g.y) + y, g.z]; };
    p.forEach((a, k) => { const e = W.grid.near[c][k]; if (!e || e.cell > c || wetDry(W, e.cell) !== dry) for (let i = 0; i < N; i++) pos.push(...at(a, p[(k + 1) % 4], i / N), ...at(a, p[(k + 1) % 4], (i + 1) / N)); });
  });
  return pos;
}

/** → { land, water, road : เส้นกลางถนน } */
export function buildTerrain(W, S) {
  const land = new Bucket(), water = new Bucket();
  cellTops(W, S, land);
  W.grid.edges.forEach((e, i) => {
    if (e.cells.length === 1) return skirt(W, S, e, land, water);
    const [h, l] = e.cells.map((c) => wetDry(W, c)).sort((a, b) => b - a);
    if (h !== l) wall(W, S, e, h, l, land, i);
  });
  seams(W, S, land);
  waterTop(W, S, water);
  const road = centerline(W, W.road), [from, to] = bridge(W, road, land);
  asphalt(W, road.slice(0, from + 2), land, 0); asphalt(W, road.slice(to), land, 0);
  asphalt(W, centerline(W, W.street), land, -0.006);
  trail(W, land);
  return { land, water, road };
}
