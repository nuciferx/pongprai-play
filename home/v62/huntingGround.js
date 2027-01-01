// huntingGround.js — ผืนดินของทุ่งรอยเท้า : รูปผืนแบ่งเป็นแผ่นสี่เหลี่ยม (กล้องไม่เห็นแผ่นไหนไม่วาดแผ่นนั้น) + ลายวาดบนพื้น (ใบหญ้า กรวด รอยล้อ) ผสมในเชดเดอร์จากลายซ้ำแผ่นเดียว
import { CanvasTexture, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial, RepeatWrapping } from 'three';
import { makeRng } from 'quad/grid.js';
import { Bucket, mix, rgb, tint } from 'quad/mesh.js';
import { ramp, soft } from 'quad/relief.js';
import { HUNT, HUNT_GROUND as LOOK, HUNT_RING, HUNT_TRAILS } from './configHunting.js';
import { COVER, COVER_GLSL, FLOOR_COVER, FLOOR_SNOW } from './mood/cover.js';
import { toLine } from './plot.js';

const { stream: W, limit, half } = HUNT, HILLS = [HUNT.hill, ...HUNT.hills], FAR = LOOK.far, step = 0.5, sides = [-1, 1];
const pt = (x, y, z) => ({ x, y, z });
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/* ---------- ลายซ้ำ : R = ใบหญ้า · G = กรวดและดินแตก · B = เมฆนุ่ม (ขอบไม่เรียบ) ---------- */
function layer(size, base, paint) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  c.fillStyle = base; c.fillRect(0, 0, size, size);
  // วาดซ้ำเก้าตำแหน่งให้ขอบแผ่นต่อกันสนิท
  const wrap = (x, y, r, draw) => { for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) if (x + dx > -r && x + dx < size + r && y + dy > -r && y + dy < size + r) { c.save(); c.translate(x + dx, y + dy); draw(c); c.restore(); } };
  paint(wrap);
  return c.getImageData(0, 0, size, size).data;
}
const grey = (v, a = 1) => `rgba(${v},${v},${v},${a})`;
function strokes(rng, size) {
  return (wrap) => {
    for (let i = 0; i < 1500; i++) {
      const x = rng() * size, y = rng() * size, l = 9 + rng() * 20, lean = (rng() - 0.5) * 16, v = Math.round(55 + rng() * 175);
      wrap(x, y, 40, (c) => { c.fillStyle = grey(v, 0.75); c.beginPath(); c.moveTo(-1.7, 0); c.quadraticCurveTo(lean * 0.3 - 1, -l * 0.6, lean, -l); c.quadraticCurveTo(lean * 0.3 + 1.6, -l * 0.5, 1.7, 0); c.fill(); });
    }
  };
}
function gravel(rng, size) {
  return (wrap) => {
    for (let i = 0; i < 260; i++) {
      const r = 8 + rng() * 34, v = rng() < 0.5 ? 96 : 158;
      wrap(rng() * size, rng() * size, r, (c) => { const g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, grey(v, 0.3)); g.addColorStop(1, grey(v, 0)); c.fillStyle = g; c.fillRect(-r, -r, 2 * r, 2 * r); });
    }
    for (let i = 0; i < 190; i++) {
      const r = 1.6 + rng() ** 3 * 7, turn = rng() * 6.3, v = Math.round(165 + rng() * 80);
      wrap(rng() * size, rng() * size, 14, (c) => {
        const stone = (dy, color) => { c.fillStyle = color; c.beginPath(); for (let k = 0; k < 6; k++) { const a = turn + k * 1.047; c.lineTo(Math.cos(a) * r * 1.2, Math.sin(a) * r * 0.85 + dy); } c.fill(); };
        stone(1.8, grey(48, 0.7)); stone(0, grey(v));
      });
    }
  };
}
function clouds(rng, size) {
  return (wrap) => {
    for (let i = 0; i < 420; i++) {
      const r = 14 + rng() * 60, v = rng() < 0.5 ? 0 : 255;
      wrap(rng() * size, rng() * size, r, (c) => { const g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, grey(v, 0.34)); g.addColorStop(1, grey(v, 0)); c.fillStyle = g; c.fillRect(-r, -r, 2 * r, 2 * r); });
    }
  };
}
function pattern() {
  const size = LOOK.pixels, rng = makeRng(HUNT.seed + 5), canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const R = layer(size, grey(118), strokes(rng, size)), G = layer(size, grey(128), gravel(rng, size)), B = layer(size, grey(128), clouds(rng, size));
  const c = canvas.getContext('2d'), out = c.createImageData(size, size);
  for (let i = 0; i < out.data.length; i += 4) { out.data[i] = R[i]; out.data[i + 1] = G[i]; out.data[i + 2] = B[i]; out.data[i + 3] = 255; }
  c.putImageData(out, 0, 0);
  const tex = new CanvasTexture(canvas); tex.wrapS = tex.wrapT = RepeatWrapping; tex.anisotropy = 4;
  return tex;
}

/* ---------- รูปผืน ---------- */
/** พงสูงย้อมพื้นเข้มขึ้น เฉลี่ยสี่ช่องรอบจุด */
function coverTint(S, p) {
  if (Math.max(Math.abs(p.x), Math.abs(p.z)) > limit) return 0;
  let weight = 0;
  for (const dx of sides) for (const dz of sides) if (S.field.cellAt({ x: p.x + dx * 0.28, z: p.z + dz * 0.28 })?.cover) weight += 0.25;
  return weight;
}
/** สีหญ้าและตลิ่งต่อจุดยอด (ทางดินผสมทีหลังในเชดเดอร์) */
function floorColor(S, p) {
  const n = soft(p.x, p.z, 7), edge = (n - 0.5) * 0.5;
  let c = mix(rgb('#748A3E'), rgb('#B3A850'), soft(p.x * 0.3, p.z * 0.3, 17));
  c = mix(c, rgb('#5F7A3F'), 0.7 * ramp(W.x - 1, W.x + 4, p.x));
  for (const H of HILLS) c = mix(c, rgb('#4C6A3A'), 0.85 * ramp(H.r, H.r * 0.4, dist(p, H) + edge));
  c = mix(c, rgb('#3F5A24'), coverTint(S, p) * 0.8);
  const bank = mix(rgb('#CDB381'), rgb('#51533C'), ramp(-0.08, -0.42, p.y));
  return tint(mix(c, bank, ramp(W.bank - 0.1, W.bank - 0.8, S.streamOf(p) + edge * 1.1)), 0.9 + n * 0.2);
}
const CUTS = [-W.bank, -(W.bank + W.water) / 2, -W.water, -W.bed, W.bed, W.water, (W.bank + W.water) / 2, W.bank];   // ตัดผืนตามแนวตลิ่ง ผิวน้ำ ท้องน้ำ
/** เส้นแบ่งแผ่น (ทั้งแกน x และ z) : แผ่นริมสุดยื่นไปถึง FAR · ลำธารต้องอยู่ในแผ่นเดียว (แถว x 0–13) */
const EDGES = (() => {
  const n = Math.round(2 * half / LOOK.tile), mid = Array.from({ length: n - 1 }, (_, i) => -half + (i + 1) * LOOK.tile);
  return [-FAR, ...mid, FAR];
})();
function row(S, z) {
  const axis = S.streamX(z), xs = [-FAR, -half, ...EDGES];
  for (let x = -limit; x <= limit; x += step) {
    if (x === W.x) xs.push(...CUTS.map((d) => axis + d));
    else if (Math.abs(x - W.x) >= W.bank + W.swing) xs.push(x);
  }
  xs.push(half, FAR);
  xs.sort((a, b) => a - b);
  return xs.filter((x, i) => !i || x - xs[i - 1] > 1e-9).map((x) => { const p = pt(x, S.height(x, z), z); return { p, c: floorColor(S, p) }; });
}
const zRows = (() => { const out = [-FAR]; for (let z = -half; z <= half + step; z += step) out.push(z > half ? FAR : z); return out; })();
/** แผ่นพื้น (a, b) : แถวใน [EDGES[b], EDGES[b+1]] คอลัมน์ใน [EDGES[a], EDGES[a+1]] */
function tile(rows, a, b) {
  const [x0, x1, z0, z1] = [EDGES[a], EDGES[a + 1], EDGES[b], EDGES[b + 1]], bucket = new Bucket();
  const keep = rows.filter((r) => r.z >= z0 - 1e-9 && r.z <= z1 + 1e-9).map((r) => r.v.filter((q) => q.p.x >= x0 - 1e-9 && q.p.x <= x1 + 1e-9));
  const tri = (u, c, d) => bucket.tri(u.p, c.p, d.p, u.c, c.c, d.c);
  for (let r = 1; r < keep.length; r++) {
    const prev = keep[r - 1], next = keep[r];
    for (let i = 1; i < next.length; i++) { tri(prev[i - 1], next[i - 1], next[i]); tri(prev[i - 1], next[i], prev[i]); }
  }
  return bucket;
}
/** ทางเส้นเดียว : free = ปลายที่ลดความกว้างแล้วหายไปในหญ้า (ปลายที่ลากออกนอกแผนที่ไม่ลด) · closed = ทางวง */
function pathOf(pts, lane, closed = false) {
  const inMap = ([x, z]) => Math.abs(x) < limit && Math.abs(z) < limit;
  const end = (a, b) => (closed || !inMap(a) ? null : { at: a, dir: [(a[0] - b[0]) / Math.hypot(a[0] - b[0], a[1] - b[1]), (a[1] - b[1]) / Math.hypot(a[0] - b[0], a[1] - b[1])] });
  return { pts, lane, ends: [end(pts[0], pts[1]), end(pts.at(-1), pts.at(-2))].filter(Boolean) };
}
const PATHS = [...HUNT_TRAILS.map((t) => pathOf(t, LOOK.lane)), pathOf(HUNT_RING.pts, HUNT_RING.lane, true)];
/** → [ระยะนอกขอบดิน (ติดลบ = ในดิน), ระยะข้างจากกลางทาง] : ปลายทางค่อย ๆ แคบแล้วหายไปในหญ้า */
function beside(p, path) {
  const off = toLine(p, path.pts);
  let taper = 0;
  for (const { at, dir } of path.ends) taper = Math.max(taper, ramp(-3, 1, (p.x - at[0]) * dir[0] + (p.z - at[1]) * dir[1]));
  return [off - path.lane + 2.6 * taper, off];
}
/** aLane = [ระยะนอกขอบดิน (ติดลบ = ในดิน), ระยะข้างจากกลางทาง] ต่อจุดยอด */
function lanes(pos) {
  const out = [];
  for (let i = 0; i < pos.length; i += 3) {
    const p = { x: pos[i], z: pos[i + 2] }, [edge, off] = PATHS.map((t) => beside(p, t)).reduce((a, b) => (b[1] < a[1] ? b : a));
    out.push(Math.min(edge, dist(p, HUNT.start) - LOOK.yard, dist(p, HUNT.camp) - HUNT.camp.dirt, dist(p, HUNT.horse) - LOOK.horse), off);
  }
  return out;
}

/* ---------- วัสดุ ---------- */
const VARY = 'varying vec2 vLane; varying vec2 vFloor;\n';
export function floorMaterial(tex) {
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.96 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, COVER, { uTile: { value: tex }, uDirt: { value: new Color(LOOK.dirt) }, uDust: { value: new Color(LOOK.dust) } });
    sh.vertexShader = 'attribute vec2 aLane;\n' + VARY + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLane = aLane; vFloor = position.xz;');
    sh.fragmentShader = 'uniform sampler2D uTile; uniform vec3 uDirt; uniform vec3 uDust;\n' + VARY + COVER_GLSL + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 a = texture2D(uTile, vFloor / 4.2).rgb, b = texture2D(uTile, vFloor.yx / 11.3 + 0.37).rgb;
      float rough = (b.b - 0.5) * 1.5 + (a.b - 0.5) * 0.7;
      float dirt = smoothstep(0.16, -0.16, vLane.x + rough);
      float rut = smoothstep(0.24, 0.05, abs(vLane.y - 0.62 + (b.b - 0.5) * 0.25));
      float crown = smoothstep(0.34, 0.1, vLane.y + rough * 0.35) * smoothstep(0.42, 0.6, b.b + a.r * 0.25);
      dirt *= 1.0 - 0.75 * crown;
      vec3 grass = diffuseColor.rgb * (0.62 + 0.8 * a.r) * (0.9 + 0.2 * b.b);
      vec3 soil = mix(uDirt, uDust, clamp(b.b * 0.9 + a.b * 0.3 - 0.1, 0.0, 1.0)) * (0.62 + 0.76 * a.g) * (1.0 - 0.2 * rut);${FLOOR_COVER}
      float rim = smoothstep(0.5, 0.0, abs(vLane.x + rough)) * 0.16;
      diffuseColor.rgb = mix(grass, soil, dirt) * (1.0 - rim);${FLOOR_SNOW}`);
  };
  return mat;
}

export function groundPattern(v) {
  return v.huntingPattern ??= pattern();
}

export function createGround(v, S) {
  const tex = groundPattern(v), mat = floorMaterial(tex), rows = zRows.map((z) => ({ z, v: row(S, z) })), n = EDGES.length - 1;
  for (let b = 0; b < n; b++) {
    for (let a = 0; a < n; a++) {
      const bucket = tile(rows, a, b), floor = bucket.geometry();
      floor.setAttribute('aLane', new Float32BufferAttribute(lanes(bucket.pos), 2));
      const land = new Mesh(floor, mat);
      land.receiveShadow = true;
      v.scene.add(land);
    }
  }
  return { update() {} };
}
