// valleyLand.js — ข้อมูลพื้นดินของแผนที่ใหญ่ (หน่วยเกม) : ความสูง ความชัน แม่น้ำ ทะเลสาบ ทาง · อ่านจาก valley_land.json ครั้งเดียว · ไม่รู้จักภาพ
import { UNIT, VALLEY_LAND } from './configValley.js';
import { askedWild, wildSeed } from './wild/wildSeed.js';

/** เปิดห้องทดลองแผนที่สุ่ม (?map=wild) : พื้นมาจากเลข seed แทนไฟล์ ไม่มีเมือง เขื่อน ซาก · ปกติ = false ทุกอย่างเหมือนเดิม */
export const WILD = askedWild();

const read = async () => {
  if (WILD) return (await import('./wild/wildLand.js')).makeWild(wildSeed());
  const url = new URL(VALLEY_LAND, import.meta.url);
  if (url.protocol !== 'file:') return (await fetch(url)).json();
  const { readFile } = await import('node:fs/promises');   // เทสใน node
  return JSON.parse(await readFile(url, 'utf8'));
};
const raw = await read(), { nx, nz } = raw, step = raw.step * UNIT, x0 = raw.x0 * UNIT, z0 = raw.z0 * UNIT;
const baked = () => Float32Array.from(new Int16Array(Uint8Array.from(atob(raw.heights), (c) => c.charCodeAt(0)).buffer), (v) => v / 100 * UNIT);
const Y = WILD ? raw.y.map((v) => v * UNIT) : baked();
raw.heights = null;

const pair = ([x, z]) => ({ x: x * UNIT, z: z * UNIT });
const wet = ([x, z, y, half]) => ({ x: x * UNIT, z: z * UNIT, y: y * UNIT, half: half * UNIT });
const hold = (v, n) => Math.max(0, Math.min(n, v));

export const GRID = Object.freeze({ nx, nz, step, x0, z0 });
/** ความสูงที่จุดตาราง (i, j) · นอกตาราง = จุดขอบ */
export const nodeY = (i, j) => Y[hold(j, nz - 1) * nx + hold(i, nx - 1)];
/** ความสูงบนผิวสามเหลี่ยมของตาราง (แนวทแยงเดียวกับผืนที่วาดใน valleyGround.js) */
export function landY(x, z) {
  const u = hold((x - x0) / step, nx - 1.001), w = hold((z - z0) / step, nz - 1.001), i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j;
  const p = nodeY(i, j), q = nodeY(i + 1, j + 1);
  if (a > b) { const r = nodeY(i + 1, j); return p + (r - p) * a + (q - r) * b; }
  const s = nodeY(i, j + 1); return p + (s - p) * b + (q - s) * a;
}
/** ความลาดเอียงเรียบ [dy/dx, dy/dz] จากจุดตารางรอบข้าง */
export function tilt(x, z) {
  const u = hold((x - x0) / step, nx - 1.001), w = hold((z - z0) / step, nz - 1.001), i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j;
  const gx = (m, n) => (nodeY(m + 1, n) - nodeY(m - 1, n)) / (2 * step), gz = (m, n) => (nodeY(m, n + 1) - nodeY(m, n - 1)) / (2 * step);
  const mix = (g) => (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b;
  return [mix(gx), mix(gz)];
}
export const FRAME = Object.freeze(Object.fromEntries(['x0', 'z0', 'x1', 'z1'].map((k, i) => [k, raw.frame[i] * UNIT])));
export const RIVER = raw.river.map(wet);
export const STREAMS = raw.streams.map((s) => s.map(wet));
export const LAKES = raw.lakes.map((l) => ({ y: l.level * UNIT, pts: l.pts.map(pair) }));
export const TRACKS = raw.roads.map((r) => ({ name: r.name, points: r.pts.map(pair) }));
/** เฉพาะแผนที่สุ่ม : จุดเริ่ม อัตราไหลของแต่ละสาย และเลขเลื่อนลายป่ากับหญ้า (0 = แผนที่ใหญ่เดิม) */
export const WILD_START = WILD ? raw.start : null, WILD_FLOW = WILD ? { streams: raw.flows, river: raw.riverFlow } : null, SHIFT = WILD ? raw.wild * 13 : 0;
export const ZONES = raw.zones.map((z) => ({ id: z.id, name: z.name, th: z.th, ...pair([z.x, z.z]) }));

/** เหมืองบนเขาสูงของแผนที่สุ่ม (เมตร) : { id, x, z, y, up ทิศขึ้นเขา, peak ยอด } */
export const MINES = WILD ? raw.mines : [];

/** อยู่ในรูปหลายเหลี่ยมไหม */
export function within(pts, x, z) {
  let odd = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) odd = !odd;
  }
  return odd;
}
/** ขอบอ่างแบ่งเป็นแถบตาม z : ถามว่าอยู่ในอ่างไหมโดยดูเฉพาะขอบที่ผ่านแถบนั้น · คำตอบเท่ากับ within ทุกจุด → at(x, z) · at.edges(z) = จำนวนขอบที่ดู */
export function shoreIndex(pts, bin = 0.5) {
  const rows = new Map(), of = (z) => Math.floor(z / bin);
  pts.forEach((a, i) => {
    const b = pts[(i || pts.length) - 1];
    for (let r = of(Math.min(a.z, b.z)); r <= of(Math.max(a.z, b.z)); r++) { if (!rows.has(r)) rows.set(r, []); rows.get(r).push([a, b]); }
  });
  const at = (x, z) => {
    let odd = false;
    for (const [a, b] of rows.get(of(z)) ?? []) if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) odd = !odd;
    return odd;
  };
  at.edges = (z) => rows.get(of(z))?.length ?? 0;
  return at;
}
/** ดัชนีเส้น : lines = [{ points, half | จุดละ half }] → at(x, z) = { edge นอกขอบ (ลบ = ในเส้น), off ห่างกลาง, side ซ้ายหรือขวาของเส้น, y } ของเส้นที่ใกล้สุด · ไกลเกิน span = null */
export function lineIndex(lines, span, bin) {
  const bins = new Map(), key = (i, j) => i * 4096 + j, of = (v) => Math.floor(v / bin) + 2048;
  for (const { points, half } of lines) for (let k = 1; k < points.length; k++) {
    const a = points[k - 1], b = points[k], seg = { a, b, ha: a.half ?? half, hb: b.half ?? half }, m = span + Math.max(seg.ha, seg.hb);
    for (let i = of(Math.min(a.x, b.x) - m); i <= of(Math.max(a.x, b.x) + m); i++) for (let j = of(Math.min(a.z, b.z) - m); j <= of(Math.max(a.z, b.z) + m); j++) {
      const id = key(i, j); if (!bins.has(id)) bins.set(id, []);
      bins.get(id).push(seg);
    }
  }
  return (x, z) => {
    let best = null;
    for (const { a, b, ha, hb } of bins.get(key(of(x), of(z))) ?? []) {
      const dx = b.x - a.x, dz = b.z - a.z, t = hold(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 1);
      const off = Math.hypot(x - a.x - dx * t, z - a.z - dz * t), edge = off - ha - (hb - ha) * t;
      if (!best || edge < best.edge) best = { edge, off, side: dx * (z - a.z) - dz * (x - a.x) < 0 ? -1 : 1, y: (a.y ?? 0) + ((b.y ?? 0) - (a.y ?? 0)) * t };
    }
    return best && best.edge < span ? best : null;
  };
}
