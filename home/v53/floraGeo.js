// floraGeo.js — ปั้นกอพงผสมด้วยโค้ด : หญ้า ข้าวโพด อ้อย กก (ทดลอง · ?grass=mix)
// ทึบ สีรายจุด ไม่ใช้ alphaTest · ยอดสูงสุดปรับเป็น y = 1 ให้ pose.scale.y คุมความสูงจริง · กอกว้างราว 0.6
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { makeRng } from 'quad/grid.js';

const hex = list => list.map(h => new Color(h));
const PAL = {
  grass: hex(['#354628', '#7a9442', '#d8c872']), grass2: hex(['#354628', '#8ca546', '#c2cb60']),
  cornLeaf: hex(['#3f5a2c', '#6f8f3e', '#b59a5c']), cornStem: hex(['#4a6030', '#7f9a44', '#9aa050']), tassel: new Color('#d9c28a'),
  caneStem: hex(['#5a4632', '#8a8048', '#9a8d4c']), caneLeaf: hex(['#4c6a34', '#6f8a48', '#c9be64']), node: new Color('#3e3324'),
  reedStem: hex(['#3d4a2c', '#5f7a44', '#7f8f50']), reedLeaf: hex(['#2f4426', '#5a7644', '#a8a060']), plume: new Color('#a8875a'),
};

const shade = (c, t) => t < 0.6 ? c[0].clone().lerp(c[1], t / 0.6) : c[1].clone().lerp(c[2], (t - 0.6) / 0.4);
function vert(o, x, y, z, c) { o.pos.push(x, y, z); o.col.push(c.r, c.g, c.b); return o.pos.length / 3 - 1; }

/** ใบ/แถบ : จาก (x,y0,z) หันทาง turn ยื่น reach (ยกกำลัง 1+bow) ขึ้น rise ห้อย droop · ท่อนปลายแหลม */
function ribbon(o, { x = 0, z = 0, y0 = 0, turn, reach, rise, droop = 0, bow = 0, width, segs, cols }) {
  const dx = Math.cos(turn), dz = Math.sin(turn), first = o.pos.length / 3;
  for (let s = 0; s <= segs; s++) {
    const t = s / segs, out = reach * t ** (1 + bow), y = y0 + rise * t - droop * t * t;
    const half = s === segs ? 0 : width * (1 - t * 0.85) / 2, c = shade(cols, t);
    for (const side of s === segs ? [0] : [-1, 1]) vert(o, x + dx * out - dz * half * side, y, z + dz * out + dx * half * side, c);
  }
  for (let s = 0; s < segs; s++) {
    const a = first + s * 2;
    if (s === segs - 1) o.idx.push(a, a + 1, a + 2);
    else o.idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
  }
  return { x: x + dx * reach, y: y0 + rise - droop, z: z + dz * reach };
}

/** ลำปริซึมสามด้าน segs ท่อน · node = สีข้อปล้อง */
function stem(o, { x, z, y1, r, segs, cols, node }) {
  const first = o.pos.length / 3;
  for (let s = 0; s <= segs; s++) {
    const t = s / segs, c = node && s > 0 && s < segs ? node : shade(cols, t);
    for (let k = 0; k < 3; k++) vert(o, x + Math.cos(k * 2.094) * r * (1 - t * 0.3), y1 * t, z + Math.sin(k * 2.094) * r * (1 - t * 0.3), c);
  }
  for (let s = 0; s < segs; s++) {
    for (let k = 0; k < 3; k++) {
      const a = first + s * 3 + k, b = first + s * 3 + (k + 1) % 3;
      o.idx.push(a, b, b + 3, a, b + 3, a + 3);
    }
  }
}

/** ช่อ/พู่ : เพชรไขว้สองแผ่น 4 สามเหลี่ยม */
function plume(o, { x, y, z, h, w, col }) {
  for (const [ax, az] of [[w, 0], [0, w]]) {
    const b = vert(o, x, y, z, col), l = vert(o, x - ax, y + h * 0.45, z - az, col);
    const t = vert(o, x, y + h, z, col), r = vert(o, x + ax, y + h * 0.45, z + az, col);
    o.idx.push(b, r, t, b, t, l);
  }
}

const spot = (rng, max) => { const a = rng() * 6.283, d = rng() * max; return { x: Math.cos(a) * d, z: Math.sin(a) * d }; };

function grass(o, rng) {
  for (let i = 0; i < 14; i++) {
    const turn = rng() * 6.283, foot = rng() * 0.16;
    ribbon(o, { x: Math.cos(turn) * foot, z: Math.sin(turn) * foot, turn, reach: 0.15 + rng() * 0.35, rise: 0.55 + rng() * 0.45,
      bow: 1, width: 0.13 * (0.8 + rng() * 0.4), segs: 2, cols: i % 2 ? PAL.grass : PAL.grass2 });
  }
}

function corn(o, rng) {
  for (let n = 0; n < 2; n++) {
    const { x, z } = spot(rng, 0.14), H = 0.82 + rng() * 0.06, face = rng() * 6.283;
    stem(o, { x, z, y1: H, r: 0.028, segs: 2, cols: PAL.cornStem });
    for (let k = 0; k < 4; k++) {
      ribbon(o, { x, z, y0: H * (0.22 + 0.17 * k), turn: face + k * Math.PI + (rng() - 0.5) * 0.6, reach: 0.26 + rng() * 0.1,
        rise: 0.14, droop: 0.2, width: 0.11, segs: 3, cols: PAL.cornLeaf });
    }
    plume(o, { x, y: H, z, h: 0.16, w: 0.035, col: PAL.tassel });
  }
}

function cane(o, rng) {
  for (let n = 0; n < 2; n++) {
    const { x, z } = spot(rng, 0.12), H = 0.68 + rng() * 0.08;
    stem(o, { x, z, y1: H, r: 0.03, segs: 3, cols: PAL.caneStem, node: PAL.node });
    for (let k = 0; k < 5; k++) {
      ribbon(o, { x, z, y0: H * (0.8 + rng() * 0.2), turn: rng() * 6.283, reach: 0.28 + rng() * 0.16,
        rise: 0.32, droop: 0.22, width: 0.09, segs: 2, cols: PAL.caneLeaf });
    }
  }
  for (let k = 0; k < 2; k++) ribbon(o, { turn: rng() * 6.283, reach: 0.25, rise: 0.3, bow: 1, width: 0.08, segs: 2, cols: PAL.caneLeaf });
}

function reed(o, rng) {
  for (let i = 0; i < 7; i++) {
    const { x, z } = spot(rng, 0.12), top = ribbon(o, { x, z, turn: rng() * 6.283, reach: 0.02 + rng() * 0.06,
      rise: 0.78 + rng() * 0.2, bow: 1, width: 0.03, segs: 2, cols: PAL.reedStem });
    if (i < 4) plume(o, { ...top, h: 0.14, w: 0.035, col: PAL.plume });
  }
  for (let k = 0; k < 6; k++) {
    ribbon(o, { turn: rng() * 6.283, reach: 0.2 + rng() * 0.1, rise: 0.35, bow: 1, width: 0.07, segs: 2, cols: PAL.reedLeaf });
  }
}

const MAKE = { grass, corn, cane, reed };

/** กอหนึ่งแบบของชนิด kind → BufferGeometry ยอดสูง y = 1 */
export function floraClump(kind, seed = 7) {
  const o = { pos: [], col: [], idx: [] };
  MAKE[kind](o, makeRng(seed));
  let top = 0;
  for (let i = 1; i < o.pos.length; i += 3) top = Math.max(top, o.pos[i]);
  for (let i = 1; i < o.pos.length; i += 3) o.pos[i] /= top;
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(o.pos, 3));
  geo.setAttribute('color', new Float32BufferAttribute(o.col, 3));
  geo.setIndex(o.idx);
  return geo;
}
