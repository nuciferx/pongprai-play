// terrain3d.js — ฉากพื้น 3D pixel-art (R0) ตาม docs/settlers/VISUAL_SPEC_3D_PIXEL.md ข้อ 2 : ก้อนหกเหลี่ยมยกระดับ · ผาหิน · แม่น้ำ · ต้นไม้ · หิน · ยอดเขา · หมอก
// แบ่งพื้นและ InstancedMesh ต้นไม้/หินตาม Chunk 8×8 (ยอดเขาเป็นชั้นเส้นระดับในผืนพื้นเอง) · อ่านแค่ snapshot (map, vis, trees, rocks, rev)
// import จาก sim ได้เฉพาะ map.js (neighbor) ตาม DESIGN I5 · พิกัดโลก : x = px·√3, z = py·√3 (รัศมีหกเหลี่ยม 1 = ระยะช่องติดกัน √3)
import {
  AmbientLight, BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DodecahedronGeometry, Euler, Float32BufferAttribute,
  HemisphereLight, IcosahedronGeometry, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshStandardMaterial, NoToneMapping,
  PCFShadowMap, Quaternion, Scene, Vector3, WebGLRenderer,
} from '../../vendor/three.module.js';
import { neighbor, tileAtPoint } from '../sim/map.js';
import { createCameraRig, resizeViewport, viewRadius } from './camera3d.js';
import { CELL, CELL_BASE, MODE, TEX, addSightFade, createTerrainMaterial } from './textures3d.js';

// ====================== ค่าคงที่ภาพ (ที่เดียวของไฟล์) ======================
const S3 = Math.sqrt(3);
export const CHUNK_SIZE = 8;
const CHUNKS_PER_FRAME = 2, BUILD_MS = 6, LOD = Object.freeze({ near: 24, shadow: 36, zoom: 0.55 });
const MOUNTAIN = Object.freeze({ regular: [5.88, 10.36, 14.84, 19.14], tall: [7.5, 14.5, 22, 30] });
/** y ของผิวบนต่อระดับ 0..7 (โลกเดิม) : 0 ร่องน้ำ · 1 ที่ราบ · 2 เนินป่า · 3 ผาหิน · 4 ฐานเทือกเขา · baseY = ก้นผืนแผ่นดินนอกขอบแผนที่ */
export const TIER = Object.freeze({ y: Object.freeze([-0.35, 0.18, 0.96, 1.88, 2.95, 4.15, 5.35, 6.5]), baseY: -2.6, peakH: 4, patchH: 5, snowH: 6 });
/** hexR = รัศมีหกเหลี่ยม · topGrow = ฝาบนขยายให้ทับรอยต่อ (สเปก) · typeBias = ยกฝาตามชนิดช่องกันฝาซ้อนกระพริบ */
const HEX = Object.freeze({ hexR: 1, topGrow: 1.006, typeBias: 0.002, wallSplit: 0.42, wallJitter: 0.05, eps: 0.001 });
const TOP_COLOR = Object.freeze({
  stream: '#2FB5B2', lowland: '#B38F5E', plain: ['#79A84E', '#79A84E', '#6E9E4A', '#6E9E4A', '#6E9E4A'], upland: '#6E9E4A', forest: '#4C7F3C',
  marsh: '#5B7F55', salt_flat: '#D9C99E', cave: '#8F959C', peak: '#E4E9EE',
});
const TYPE_RANK = Object.freeze({ stream: 0, plain: 1, upland: 1, lowland: 2, forest: 3, marsh: 4, salt_flat: 5, cave: 6, peak: 7 });
const ROCK_TYPES = Object.freeze(['cave', 'peak']);
const WALL_COLOR = Object.freeze({ soil: ['#8C6038', '#5B3E26'], rock: ['#8E949B', '#5E646B'], edge: ['#4A3626', '#2E2118'] });
const FOG_LOOK = Object.freeze({ y: 0.5, top: '#1E2A34', wall: '#141C23', edgeMix: 0.5, edgeTo: '#26323C' });
const SCENE = Object.freeze({
  background: '#2D4452', sun: '#FFE9C4', sunPower: 2.6, sunDir: [-0.55, 0.85, 0.5], sunDist: 120, hemiSky: '#CFE6FF', hemiGround: '#6B5B45', hemiPower: 1.15,
  shadowBias: -0.0004, shadowNormal: 0.03, shadowPad: 1.1, roughness: 0.9, metalness: 0.04,
});
/** ตารางเวลา→แสง (ชั่วโมงในวัน 0–24 · ไล่ต่อเนื่องแบบ smoothstep ระหว่างแถว · ท้ายตารางวนกลับแถว 0)
 *  dir = ทิศไปหาดวงอาทิตย์/จันทร์ · sunI/hemiI/amb = ความแรง · bg = สีพื้นหลัง · fire = ความแรง PointLight กองไฟ (ตัวคูณ) · glow = แสงเรืองของเปลว
 *  smoke = สีแวดล้อมที่ย้อมควัน (rgb) · กลางวัน (09–15) = ค่าเดิมของฉากกลางวัน */
/** แสงกลางคืน 2 แบบ (เจ้าของเกมให้ทำทั้งคู่) : dark = เดือนมืด มองลำบาก นอกรัศมีไฟแทบมองไม่เห็น · moon = แสงจันทร์น้ำเงิน แผนที่ยังอ่านออก */
const MOON = Object.freeze({ sun: '#6F86C8', sunI: 1.15, dir: [0.6, 0.85, -0.4], sky: '#34477E', gnd: '#1C2238', hemiI: 0.9, amb: 0.14, bg: '#0B1224', fire: 1, glow: 1, smoke: [0.30, 0.36, 0.55] });
const DARK = Object.freeze({ sun: '#26304A', sunI: 0.05, dir: [0.6, 0.85, -0.4], sky: '#141A2A', gnd: '#050608', hemiI: 0.1, amb: 0.02, bg: '#030407', fire: 1, glow: 1, smoke: [0.22, 0.2, 0.22] });
export const NIGHT_KINDS = Object.freeze({ dark: DARK, moon: MOON });
export const NIGHT_DEFAULT = 'dark';
const DAY_KEYS = Object.freeze([
  { h: 0,    night: true },
  { h: 4.5,  night: true },
  { h: 6,    sun: '#FFB080', sunI: 2.2,  dir: [-0.95, 0.3, 0.3],  sky: '#9CA8D0', gnd: '#5B4A45', hemiI: 0.75, amb: 0.12, bg: '#5E6288', fire: 0.7,  glow: 0.8,  smoke: [0.8, 0.75, 0.85] },
  { h: 8,    sun: '#FFE2B4', sunI: 2.3,  dir: [-0.85, 0.65, 0.5], sky: '#CFE6FF', gnd: '#6B5B45', hemiI: 1.1,  amb: 0.12, bg: '#2D4452', fire: 0.12, glow: 0.4,  smoke: [1.4, 1.4, 1.5] },
  { h: 10.5, sun: '#FFE9C4', sunI: 2.6,  dir: [-0.55, 0.85, 0.5], sky: '#CFE6FF', gnd: '#6B5B45', hemiI: 1.15, amb: 0.12, bg: '#2D4452', fire: 0.1,  glow: 0.35, smoke: [1.5, 1.5, 1.6] },
  { h: 14.5, sun: '#FFE9C4', sunI: 2.6,  dir: [-0.3, 0.85, 0.55], sky: '#CFE6FF', gnd: '#6B5B45', hemiI: 1.15, amb: 0.12, bg: '#2D4452', fire: 0.1,  glow: 0.35, smoke: [1.5, 1.5, 1.6] },
  { h: 16.5, sun: '#FFD2A0', sunI: 2.3,  dir: [0.5, 0.65, 0.5],   sky: '#E6E0E8', gnd: '#6B5545', hemiI: 1.0,  amb: 0.12, bg: '#4A4A5A', fire: 0.25, glow: 0.5,  smoke: [1.3, 1.2, 1.2] },
  { h: 18,   sun: '#FF8A3C', sunI: 3.2,  dir: [0.9, 0.36, 0.4],   sky: '#F0A070', gnd: '#6A4535', hemiI: 1.0,  amb: 0.12, bg: '#7A4F52', fire: 0.7,  glow: 0.85, smoke: [1.0, 0.7, 0.55] },
  { h: 19.5, sun: '#D8683C', sunI: 1.6,  dir: [0.95, 0.2, 0.3],   sky: '#7E5A86', gnd: '#3A2A3C', hemiI: 0.85, amb: 0.10, bg: '#3A2A4A', fire: 0.95, glow: 1,    smoke: [0.6, 0.45, 0.55] },
  { h: 21,   night: true },
]);
/** ตาราง DAY ของแสงกลางคืนแต่ละแบบ (แถว night: true ใช้ค่าของแบบนั้น) */
const DAY_BY_NIGHT = Object.freeze(Object.fromEntries(Object.entries(NIGHT_KINDS).map(([k, n]) => [k, Object.freeze(DAY_KEYS.map((r) => (r.night ? { ...n, h: r.h } : r)))])));
const FIRE_LIGHT = Object.freeze({ color: '#FF8A3A', intensity: 14, dist: 11, decay: 1.5, y: 0.4, flicker: [0.86, 0.1, 6.3, 0.06, 17] });
const DAY_START = 12;   // เวลาเริ่มต้นถ้าไม่ตั้ง (เที่ยง)

const PROPS = Object.freeze({
  // สัดส่วนเท่าเกม 2D (หน่วย = รัศมีช่อง ; คนสเกลอยู่ใน tools/scene3dChars.js) : หินสูง 0.25–0.35 · ต้นไม้สูง 1.2–1.6 (ต้นไม้ความสูงเต็ม ณ scale 1 = 1.95)
  treeScale: [0.62, 0.82], treeSpread: 0.55, rockScale: [0.8, 1.15], rockRadius: 0.26, rockSquash: 0.7, rockSpread: 0.45,
  treeLeaf: '#3A6B33', trunk: '#5A3D26', rock: '#8D9298',
});
/** ป่าเก่า (sim : snap.oldTrees/oldTier · ต้นดัชนี 0..oldTrees-1 ของช่องเป็นต้นเก่าระดับ oldTier · ต้นที่ปลูกใหม่ระดับ 0)
 *  scale = ตัวคูณขนาดต่อระดับ 0..3 (ระดับ 3 สูงราว 3.4 ≈ 3 เท่าบ้าน) · broadFrom = ระดับที่ใช้ทรงไม้ใหญ่เขตร้อน · fallDur = วินาทีที่ต้นล้มถึงพื้น */
const GROWTH = Object.freeze({ scale: [1, 1.45, 1.9, 2.4], broadFrom: 2, fallDur: [1.4, 1.8, 2.3, 2.9] });
/** ไม้ใหญ่เขตร้อน (สูงเต็ม ณ scale 1 ≈ 1.95 เท่าต้นทรงกรวย) : trunk = [รัศมีบน, ล่าง, สูง] · fin = พูพอน [หนา, สูง, ยื่น] · crown = พุ่ม [x, y, z, รัศมี] · squash = บีบพุ่มแนวตั้ง */
const BROAD = Object.freeze({
  trunk: [0.045, 0.085, 1.35], fins: 5, fin: [0.025, 0.26, 0.2], squash: 0.62, leaf: '#2F5E2C', leafLight: '#447A38',
  crown: [[0, 1.62, 0, 0.42], [0.3, 1.45, 0.1, 0.34], [-0.24, 1.5, 0.2, 0.33], [0.05, 1.48, -0.32, 0.35], [-0.15, 1.78, -0.08, 0.3], [0.18, 1.8, 0.14, 0.26]],
});
/** ความโค้งของมุม (ค่าเดียวกับ ROUND ใน isoMap.js ; จุดเริ่มโค้งอยู่กลางขอบพอดี) */
const ROUND = Object.freeze({ segs: 6, handle: 0.55 });
/** ขั้นบันไดตามรอยต่างระดับ (สนามระยะทาง) : riser = ความสูงเป้าหมายต่อขั้น · ledge = ความกว้างลานต่อขั้น (ลาด = กว้าง) · max = จำนวนขั้นสูงสุด
 *  soil = ดิน/หญ้า ขั้นมากและลาด · rock = ผา cave/peak ขั้นน้อยและชัน · bank = ริมน้ำ (ลงถึงระดับ 0) 1–2 ขั้นเล็ก · peak = ชั้นยอดเขา ขั้นถี่กินเข้าไปในลานจนไหล่เขาลาดเป็นกรวย · trail = ทางธรรมชาติขึ้นเขา (map.trails) ขั้นเตี้ยถี่ลาดเป็นเส้นระดับให้คนเดินขึ้น
 *  dark = ลานลึกสุดเข้มลงเท่านี้ · scan = ระยะห่างตัวอย่างบนรังสี · edgeSegs = จุดต่อขอบหกเหลี่ยม · fineReach = ขอบใกล้โค้งขั้นเท่านี้ใช้จุดถี่ */
const TERRACE = Object.freeze({
  soil: Object.freeze({ riser: 0.34, ledge: 0.3, max: 3 }), rock: Object.freeze({ riser: 0.62, ledge: 0.2, max: 3 }), bank: Object.freeze({ riser: 0.3, ledge: 0.24, max: 2 }), trail: Object.freeze({ riser: 0.15, ledge: 0.2, max: 6 }), peak: Object.freeze({ riser: 0.21, ledge: 0.2, max: 5 }),
  mountain: Object.freeze({ riser: 0.94, ledge: 0.115, max: 8 }),
  dark: 0.18, bankEps: 0.02, scan: 0.04, edgeSegs: 8, fineReach: 1.2,
});
const GRID = Object.freeze({ color: '#FFFFFF', opacity: 0.4, lift: 0.04 });
const CORNERS = Array.from({ length: 6 }, (_, i) => [Math.cos(((60 * i - 30) * Math.PI) / 180), Math.sin(((60 * i - 30) * Math.PI) / 180)]);
/** ช่องเทกเจอร์ของผิวบนตามชนิดช่อง (ที่ราบสูงระดับ ≥ 2 ใช้หญ้าเนิน) */
const TOP_CELL = Object.freeze({ stream: CELL.water, lowland: CELL.mud, plain: CELL.grass, upland: CELL.upland, forest: CELL.forest, marsh: CELL.marsh, salt_flat: CELL.salt, cave: CELL.rockTop, peak: CELL.snow });
/** ช่องเทกเจอร์ของผนัง [บน, ล่าง] ต่อชนิด */
const WALL_CELL = Object.freeze({ soil: [CELL.soilU, CELL.soilL], rock: [CELL.rockU, CELL.rockL], edge: [CELL.edgeU, CELL.edgeL] });
const WHITE = Object.freeze([1, 1, 1]);

// ====================== ตัวช่วย ======================
const hash = (a, b, salt = 0) => ((((a * 73856093) ^ (b * 19349663) ^ (salt * 83492791)) >>> 0) % 1000) / 1000;
const lerp = (range, k) => range[0] + (range[1] - range[0]) * k;
const rgb = (hex) => { const c = new Color(hex); return [c.r, c.g, c.b]; };
const shade = (c, k) => c.map((v) => Math.min(1, v * k));
const centerOf = (t) => [t.px * S3, t.py * S3];

export function tileTopY(t, vis, map) {
  if (vis === 0) return FOG_LOOK.y;
  const h = Math.min(TIER.y.length - 1, t.h);
  if (map?.mapV >= 2 && h >= TIER.peakH) return (t.tall ? MOUNTAIN.tall : MOUNTAIN.regular)[h - TIER.peakH];
  return TIER.y[h];
}

const fullVision = new WeakMap();
function effectiveVis(map, vis, pickingCamp) {
  if (!pickingCamp) return vis;
  if (!fullVision.has(map)) fullVision.set(map, new Uint8Array(map.tiles.length).fill(1));
  return fullVision.get(map);
}
const isRock = (t) => ROCK_TYPES.includes(t.type);

function topHex(t) {
  const entry = TOP_COLOR[t.type === 'peak' && t.h < TIER.snowH ? 'cave' : t.type] || TOP_COLOR.plain;
  return Array.isArray(entry) ? entry[Math.min(t.h, entry.length - 1)] : entry;
}
const topCell = (t) => (t.type === 'plain' && t.h >= 2 ? CELL.upland : t.type === 'peak' && t.h < TIER.snowH ? (t.h >= TIER.patchH ? CELL.rockSnow : CELL.rockTop) : TOP_CELL[t.type] ?? CELL.grass);
/** tint = สีเดิมของช่อง ÷ สีฐานของเทกเจอร์ (ให้โทนรวมคงเดิม) */
function topTint(t) {
  const base = rgb(CELL_BASE[topCell(t)]), want = rgb(topHex(t));
  return want.map((v, i) => Math.min(1.3, v / base[i]));
}
/** สีหมอกที่ผสมทับเทกเจอร์ [r,g,b,สัดส่วน] : vis 0 = หมอกเต็ม · vis 2 = ขอบจาง · vis 1 = ไม่ผสม */
function fogMix(vis, fullHex) {
  if (vis === 0) return [...rgb(fullHex), 1];
  return vis === 2 ? [...rgb(FOG_LOOK.edgeTo), FOG_LOOK.edgeMix] : [0, 0, 0, 0];
}

// ====================== ตัวสร้าง geometry (สามเหลี่ยมสีล้วน) ======================
function makeBuilder() { return { pos: [], col: [], wuv: [], tex: [], fog: [], offsets: [0] }; }
/** สามเหลี่ยม a b c (จุด [x,y,z]) สี c · พลิกลำดับให้ด้านหน้าหันตาม ref (ทิศออกนอก) · meta = { uv(v), tex:[cell,mode], fog:[r,g,b,k], shore?(v) → aTex.z } (ไม่ใส่ = สีล้วน) */
function pushTri(b, p, q, r, color, ref, meta) {
  const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2];
  const dot = (uy * vz - uz * vy) * ref[0] + (uz * vx - ux * vz) * ref[1] + (ux * vy - uy * vx) * ref[2];
  const order = dot >= 0 ? [p, q, r] : [p, r, q];
  for (const v of order) {
    b.pos.push(v[0], v[1], v[2]); b.col.push(color[0], color[1], color[2]);
    if (meta) { b.wuv.push(...meta.uv(v)); b.tex.push(meta.tex[0], meta.tex[1], meta.shore ? meta.shore(v) : 0); b.fog.push(...meta.fog); }
  }
}
const pushQuad = (b, p, q, r, s, color, ref, meta) => { pushTri(b, p, q, r, color, ref, meta); pushTri(b, p, r, s, color, ref, meta); };

// ---- ขอบโค้งมนแบบ 2D (isoMap.js : cornerArc / cornerKind / tileGeo) ----
// ทุกมุมของช่องมีเพื่อนบ้าน 2 ช่อง : ต่ำกว่าทั้งคู่ (drop) = ตัดมุมเป็นโค้ง Bezier แล้วลดแผ่นมุมลงเท่าระดับกลางของ 3 ช่อง ·
// สูงกว่าทั้งคู่ (fill) = ยกแผ่นมุมขึ้นเท่าระดับกลาง (ชนิดของช่องที่ระดับนั้น) · ระดับเดียวกันแต่ชนิดต่าง (blend) = แผ่นมุมใช้ชนิดเพื่อนบ้าน
// ผลคือรอบจุดยอดทุกจุดเป็นที่ราบระดับเดียว (ระดับกลาง) ผนังจึงมีแค่ตามเส้นโค้ง กับผนังขอบเกาะ (เพื่อนบ้านนอกแผนที่) ที่เหลือต่อกันสนิทโดยใช้จุดเดียวกัน
/** ARCS[i] = จุดโค้งมุม i (พิกัดสัมพัทธ์กับกลางช่อง รัศมี 1) จากกลางขอบก่อนหน้าไปกลางขอบถัดไป · ปลายโค้งอยู่กลางขอบพอดี */
const ARCS = CORNERS.map((v, i) => {
  const lerp2 = (p, q, f) => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
  const q1 = lerp2(v, CORNERS[(i + 5) % 6], 0.5), q2 = lerp2(v, CORNERS[(i + 1) % 6], 0.5), h1 = lerp2(q1, v, ROUND.handle), h2 = lerp2(q2, v, ROUND.handle);
  return Array.from({ length: ROUND.segs + 1 }, (_, k) => {
    const s = k / ROUND.segs, m = 1 - s, w = [m * m * m, 3 * m * m * s, 3 * m * s * s, s * s * s];
    return [0, 1].map((j) => w[0] * q1[j] + w[1] * h1[j] + w[2] * h2[j] + w[3] * q2[j]);
  });
});

const levelAt = (map, vis, n) => (n ? tileTopY(n, vis[n.idx], map) : TIER.baseY);
const biasOf = (type) => (TYPE_RANK[type] || 0) * HEX.typeBias;
const topUv = (v) => [v[0] / TEX.units, v[2] / TEX.units];
const UP = [0, 1, 0];
const EPS = HEX.eps;
/** ชนิดของมุม i : { kind: drop|fill|blend, level, src } หรือ null (มุมแหลมเดิม) */
function cornerKind(map, vis, t, lt, i) {
  const a = neighbor(map, t, (i + 5) % 6), b = neighbor(map, t, i), la = levelAt(map, vis, a), lb = levelAt(map, vis, b), e = HEX.eps;
  if (la < lt - e && lb < lt - e) return { kind: 'drop', level: Math.max(la, lb), src: la >= lb ? a : b };
  if (la > lt + e && lb > lt + e) return { kind: 'fill', level: Math.min(la, lb), src: la <= lb ? a : b };
  const lone = a && b && Math.abs(la - lt) < e && Math.abs(lb - lt) < e && topCell(a) === topCell(b) && topCell(a) !== topCell(t);
  return lone ? { kind: 'blend', level: lt, src: a } : null;
}

const wallLook = (tc, style, owner) => ({ cells: WALL_CELL[style], fog: fogMix(tc.vis[owner.idx], FOG_LOOK.wall) });
const wallStyle = (owner, bottom) => (bottom <= TIER.baseY + HEX.eps ? 'edge' : isRock(owner) ? 'rock' : 'soil');
/** ความใกล้ตลิ่งของจุดบนผิวน้ำช่อง t : 0 = กลางลำน้ำ · 1 = ชิดช่องบก (ไล่ตามระยะถึงขอบที่ติดบก) → aTex.z · weather3d เผยท้องน้ำริมตลิ่งตอนน้ำลด */
function shoreOf(map, t) {
  const [cx, cz] = centerOf(t), land = [];
  CORNERS.forEach((p, e) => { const n = neighbor(map, t, e), q = CORNERS[(e + 1) % 6]; if (n && n.type !== t.type) land.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]); });
  return (v) => land.reduce((s, m) => Math.max(s, Math.min(1, ((v[0] - cx) * m[0] + (v[2] - cz) * m[1]) / (m[0] * m[0] + m[1] * m[1]))), 0);
}
/** ลายผิวบน (meta + tint) ของฝา/แผ่นที่ใช้ชนิดของช่อง src */
function topLook(ctx, src) {
  const vs = ctx.vis[src.idx], cell = topCell(src), water = cell === CELL.water;
  return { meta: { uv: topUv, tex: [cell, water ? MODE.water : MODE.top], fog: fogMix(vs, FOG_LOOK.top), shore: water ? shoreOf(ctx.map, src) : null }, tint: vs === 0 ? WHITE : topTint(src) };
}

// ====================== สนามบันได (distance field) ======================
// รอยต่างระดับ = โค้ง drop (อยู่ในช่องสูง) กับโค้ง fill (อยู่ในช่องต่ำ) · แต่ละโค้ง c มี hi/lo (ระดับสองข้างของผนัง) · n ขั้น กว้างขั้นละ w
// ความสูงของจุด p บนที่ราบระดับ L = min(L, min_c stair_c(ระยะถึงโค้ง c)) เฉพาะโค้งที่ hi = L (ที่ราบเดียวกัน) · stair = lo + (hi-lo)/n · max(1, ceil(d/w))
// ฝาบน/แผ่นมุมทุกชิ้นใช้ฟังก์ชันเดียวกันจึงต่อกันข้ามช่องเอง · mesh แบบรังสีจากศูนย์กลาง : ทุกจุดที่ความสูงเปลี่ยนบนรังสี = ขอบลาน + ผนังเตี้ย
/** ระยะจากจุด p ถึงเส้นหัก pts (พิกัดโลก [x,z]) */
function polyDist(pts, p) {
  let best = Infinity;
  for (let k = 0; k + 1 < pts.length; k++) {
    const ax = pts[k][0], az = pts[k][1], dx = pts[k + 1][0] - ax, dz = pts[k + 1][1] - az, len2 = dx * dx + dz * dz;
    const u = len2 ? Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - az) * dz) / len2)) : 0;
    const x = p[0] - ax - dx * u, z = p[1] - az - dz * u;
    best = Math.min(best, x * x + z * z);
  }
  return Math.sqrt(best);
}

const trailSets = new WeakMap(), PAIR = 65536;
/** ขอบปลายทางธรรมชาติขึ้นเขา (map.trails) เป็นคู่ช่อง ต่ำ × PAIR + สูง (สร้างครั้งเดียวต่อแผนที่) */
function trailEdges(map) {
  let set = trailSets.get(map);
  if (!set) {
    set = new Set((map.trails || []).map((tr) => { const lo = tr.tiles[tr.tiles.length - 1]; return lo * PAIR + neighbor(map, map.tiles[lo], tr.face).idx; }));
    trailSets.set(map, set);
  }
  return set;
}
/** มุมที่ช่องทั้งสาม (ช่องนี้กับเพื่อนบ้านสองช่อง) มีคู่ที่เป็นขอบทางธรรมชาติ : โค้งผนังของมุมนี้แกะเป็นขั้นเส้นระดับลาด */
const onTrail = (map, three) => { const set = trailEdges(map), ts = three.filter(Boolean); return set.size > 0 && ts.some((a) => ts.some((b) => set.has(a.idx * PAIR + b.idx))); };
/** บันไดของผนัง hi → lo : { style, n, w } (n = 1 คือผนังตรง · ผนังขอบเกาะไม่ทำขั้น) */
function stairSpec(map, owner, hi, lo, trail) {
  if (map.mapV >= 2 && owner.h >= TIER.peakH && lo > TIER.baseY && hi - lo > 2) {
    const { max, riser, ledge } = TERRACE.mountain;
    return { style: 'rock', n: Math.min(max, Math.ceil((hi - lo) / riser) + (trail ? 2 : 0)), w: ledge };
  }
  const style = wallStyle(owner, lo), kind = trail ? 'trail' : style === 'rock' ? (owner.type === 'peak' ? 'peak' : 'rock') : lo <= TIER.y[0] + TERRACE.bankEps ? 'bank' : 'soil', spec = TERRACE[kind];
  return { style, n: style === 'edge' ? 1 : Math.max(1, Math.min(spec.max, Math.round((hi - lo) / spec.riser))), w: spec.ledge };
}
/** ข้อมูลช่อง U (จำไว้ใน G.memo) : ระดับ · ชนิดมุม · โค้งผนังของแต่ละมุม (null ถ้าไม่มี) */
function tileData(G, U) {
  const hit = G.memo.get(U.idx);
  if (hit) return hit;
  const y = tileTopY(U, G.vis[U.idx], G.map), [cx, cz] = centerOf(U), kinds = CORNERS.map((_, i) => cornerKind(G.map, G.vis, U, y, i));
  const arcs = kinds.map((k, i) => {
    if (!k || k.kind === 'blend') return null;
    const drop = k.kind === 'drop', hi = drop ? y : k.level, lo = drop ? k.level : y, owner = drop ? U : k.src;
    const pts = ARCS[i].map((p) => [cx + p[0], cz + p[1]]), spec = stairSpec(G.map, owner, hi, lo, onTrail(G.map, [U, neighbor(G.map, U, (i + 5) % 6), neighbor(G.map, U, i)])), pad = (spec.n - 1) * spec.w + EPS, xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]);
    return { pts, hi, lo, owner, ...spec, box: [Math.min(...xs) - pad, Math.min(...zs) - pad, Math.max(...xs) + pad, Math.max(...zs) + pad] };
  });
  const d = { y, kinds, arcs };
  G.memo.set(U.idx, d);
  return d;
}

const around = (map, t) => [0, 1, 2, 3, 4, 5].map((d) => neighbor(map, t, d)).filter(Boolean);
/** โค้งที่มีขั้น (n ≥ 2) ของช่อง t และช่องในระยะ 2 วงรอบ */
function nearArcs(G, t) {
  const hit = G.near.get(t.idx);
  if (hit) return hit;
  const ring = new Map([[t.idx, t]]);
  for (const n of around(G.map, t)) { ring.set(n.idx, n); around(G.map, n).forEach((m) => ring.set(m.idx, m)); }
  const near = [...ring.values()].flatMap((U) => tileData(G, U).arcs).filter((a) => a && a.n >= 2);
  G.near.set(t.idx, near);
  return near;
}
/** ความสูงดิบ (ไม่รวม bias) ของจุด p บนที่ราบระดับ L */
function fieldH(near, p, L) {
  let h = L;
  for (const c of near) {
    if (Math.abs(c.hi - L) > EPS || p[0] < c.box[0] || p[0] > c.box[2] || p[1] < c.box[1] || p[1] > c.box[3]) continue;
    h = Math.min(h, c.lo + ((c.hi - c.lo) * Math.max(1, Math.ceil(polyDist(c.pts, p) / c.w))) / c.n);
  }
  return h;
}

function bisect(at, sOut, sIn, hOut) {
  for (let i = 0; i < 12; i++) {
    const m = (sOut + sIn) / 2;
    if (Math.abs(at(m) - hOut) <= EPS) sOut = m; else sIn = m;
  }
  return (sOut + sIn) / 2;
}
/** จุดที่ความสูงเปลี่ยนบนรังสี o → b (s = 1 ที่ b · 0 ที่ o) : { h0 ความสูงที่ b, stops: [{ s, to }] จากขอบเข้าใน } */
function rayStops(rel, L, o, b) {
  const minX = Math.min(o[0], b[0]), maxX = Math.max(o[0], b[0]), minZ = Math.min(o[1], b[1]), maxZ = Math.max(o[1], b[1]);
  rel = rel.filter(({ box }) => maxX >= box[0] && maxZ >= box[1] && minX <= box[2] && minZ <= box[3]);
  if (!rel.length) return { h0: L, stops: [] };
  const at = (s) => fieldH(rel, [o[0] + (b[0] - o[0]) * s, o[1] + (b[1] - o[1]) * s], L), stops = [];
  const ns = Math.max(4, Math.ceil(Math.hypot(b[0] - o[0], b[1] - o[1]) / TERRACE.scan)), h0 = at(1);
  let sPrev = 1, hPrev = h0;
  for (let i = 1; i <= ns; i++) {
    const s = 1 - i / ns, h = at(s);
    if (Math.abs(h - hPrev) > EPS) stops.push({ s: bisect(at, sPrev, s, hPrev), to: h });
    sPrev = s; hPrev = h;
  }
  return { h0, stops };
}
/** ทำให้ทุกรังสีมี R+1 วง : วงที่เกินไปยุบอยู่ที่จุดขอบ (ความกว้างลาน 0 ความสูงผนัง 0) */
function padRay(r, b, o, R) {
  const pad = R - r.stops.length, P = [], lv = [];
  for (let j = 0; j <= R; j++) {
    const k = j - pad, s = k <= 0 ? 1 : r.stops[k - 1].s;
    P.push([o[0] + (b[0] - o[0]) * s, o[1] + (b[1] - o[1]) * s]);
    lv.push(k <= 0 ? r.h0 : r.stops[k - 1].to);
  }
  return { P, lv };
}

// ---- ปล่อยสามเหลี่ยมของ 1 ชิ้น (region = ฝาบน หรือแผ่นมุม) ----
const vert = (ctx, reg, p, h) => { const q = ctx.grow(p); return [q[0], h + reg.bias, q[1]]; };
/** ผนังตั้งระหว่าง a กับ b ({ p ถิ่นโลก, top, bot, u }) · แบ่งบน/ล่างตามเทกเจอร์ผนังเดิม · face = +1 หันออกจาก ref */
function wallEdge(ctx, a, b, look, tint, ref) {
  if (a.top - a.bot < EPS && b.top - b.bot < EPS) return;
  const mid = (e) => e.top - (e.top - e.bot) * HEX.wallSplit, V = (e, y) => [e.p[0], y, e.p[1], e.u];
  const meta = (cell) => ({ uv: (v) => [v[3] / TEX.units, v[1] / TEX.units], tex: [cell, MODE.wall], fog: look.fog });
  pushQuad(ctx.b, V(a, a.top), V(b, b.top), V(b, mid(b)), V(a, mid(a)), tint, ref, meta(look.cells[0]));
  pushQuad(ctx.b, V(a, mid(a)), V(b, mid(b)), V(b, b.bot), V(a, a.bot), tint, ref, meta(look.cells[1]));
}

function emitTreads(ctx, reg, ring, r) {
  const { rays, R, Ha } = ring, A = rays[r], B = rays[(r + 1) % rays.length], same = (q, j) => q.P[j][0] === q.P[j + 1][0] && q.P[j][1] === q.P[j + 1][1];
  const V = (q, k, j) => (k > R ? vert(ctx, reg, reg.o, Ha) : vert(ctx, reg, q.P[k], q.lv[j]));
  for (let j = 0; j <= R; j++) {
    if (j < R && same(A, j) && same(B, j)) continue;
    const depth = reg.span > EPS ? Math.min(1, (reg.L - (A.lv[j] + B.lv[j]) / 2) / reg.span) : 0, tint = shade(reg.look.tint, 1 - TERRACE.dark * depth);
    if (j === R) pushTri(ctx.b, V(A, j, j), V(A, j + 1, j), V(B, j, j), tint, UP, reg.look.meta);
    else pushQuad(ctx.b, V(A, j, j), V(A, j + 1, j), V(B, j + 1, j), V(B, j, j), tint, UP, reg.look.meta);
  }
}
/** ผนังเตี้ยของขั้นภายในชิ้น : วงที่ j ระหว่างรังสี r กับถัดไป */
function emitRisers(ctx, reg, ring, r, bu) {
  const n = ring.rays.length, A = ring.rays[r], B = ring.rays[(r + 1) % n];
  if (!reg.riser) return;
  for (let j = 1; j <= ring.R; j++) {
    const end = (q, u) => ({ p: ctx.grow(q.P[j]), top: Math.max(q.lv[j - 1], q.lv[j]) + reg.bias, bot: Math.min(q.lv[j - 1], q.lv[j]) + reg.bias, u });
    const face = A.lv[j - 1] + B.lv[j - 1] >= A.lv[j] + B.lv[j] ? -1 : 1, m = [(A.P[j][0] + B.P[j][0]) / 2 - reg.o[0], 0, (A.P[j][1] + B.P[j][1]) / 2 - reg.o[1]];
    wallEdge(ctx, end(A, bu[r]), end(B, bu[r + 1]), reg.riser, reg.wallTint, [m[0] * face, 0, m[2] * face]);
  }
}
/** ผนังรอบนอกของชิ้นตามส่วนของขอบ (โค้ง drop/fill · ขอบเกาะ) : จากความสูงขอบของชิ้นลงถึงความสูงฝั่งตรงข้าม */
function emitWall(ctx, reg, ring, r, bu) {
  const pc = reg.B[r].piece;
  if (!pc.wall) return;
  const n = ring.rays.length, rays = [ring.rays[r], ring.rays[(r + 1) % n]], pts = [reg.B[r].p, reg.B[(r + 1) % n].p];
  const ends = rays.map((q, k) => {
    const yin = q.lv[0] + reg.bias, yout = pc.island ? TIER.baseY : fieldH(ctx.near, pts[k], pc.across) + pc.biasAcross;
    return { p: ctx.grow(pts[k]), top: Math.max(yin, yout), bot: Math.min(yin, yout), u: bu[r + k], out: yin >= yout };
  });
  const face = ends[0].out || ends[1].out ? 1 : -1, mx = (ends[0].p[0] + ends[1].p[0]) / 2 - ctx.c[0], mz = (ends[0].p[1] + ends[1].p[1]) / 2 - ctx.c[1];
  wallEdge(ctx, ends[0], ends[1], pc.look, reg.wallTint, [mx * face, 0, mz * face]);
}

const boundaryRuns = (B, start) => {
  const bu = [start];
  B.forEach((q, i) => bu.push(bu[i] + Math.hypot(B[(i + 1) % B.length].p[0] - q.p[0], B[(i + 1) % B.length].p[1] - q.p[1])));
  return bu;
};
/** ชิ้น reg = { o: จุดศูนย์รังสี, B: [{ p, piece }] ขอบปิด, L: ระดับดิบ, bias, src: ช่องที่ให้เทกเจอร์, salt } */
function meshRegion(ctx, reg) {
  const rel = ctx.near.filter((c) => Math.abs(c.hi - reg.L) <= EPS), n = reg.B.length;
  const raw = reg.B.map((q) => (rel.length ? rayStops(rel, reg.L, reg.o, q.p) : { h0: reg.L, stops: [] }));
  const R = Math.max(0, ...raw.map((q) => q.stops.length)), big = rel.reduce((m, c) => (!m || c.hi - c.lo > m.hi - m.lo ? c : m), null);
  const ring = { R, rays: raw.map((q, i) => padRay(q, reg.B[i].p, reg.o, R)), Ha: fieldH(rel, reg.o, reg.L) };
  reg.look = topLook(ctx, reg.src);
  reg.span = rel.reduce((m, c) => Math.max(m, reg.L - c.lo), 0);
  reg.riser = big && wallLook(ctx, big.style, big.owner);
  reg.wallTint = shade(WHITE, 1 + (hash(ctx.t.idx, reg.salt, 5) - 0.5) * 2 * HEX.wallJitter);
  const bu = boundaryRuns(reg.B, hash(ctx.t.idx, reg.salt, 9) * TEX.units);
  for (let r = 0; r < n; r++) { emitTreads(ctx, reg, ring, r); emitRisers(ctx, reg, ring, r, bu); emitWall(ctx, reg, ring, r, bu); }
}

// ---- ขอบของแต่ละชิ้น ----
const FLAT = Object.freeze({ wall: false });
const HALF = TERRACE.edgeSegs / 2, range = (a, b) => Array.from({ length: b - a }, (_, k) => a + k);
const FRAC = Object.freeze({ inFine: range(HALF, 2 * HALF), inCoarse: [HALF], outFine: range(1, HALF), outCoarse: [] });
const lerpPt = (a, c, f) => [a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f];
/** จุดบนขอบ e (มุม e → e+1) ที่ f/edgeSegs · ใช้ชุดเศษส่วนเดียวกันทั้งสองช่องที่ใช้ขอบร่วม */
const edgePt = (e, f) => lerpPt(CORNERS[e], CORNERS[(e + 1) % 6], f / TERRACE.edgeSegs);
/** ขอบ e ถี่ (มีโค้งขั้นอยู่ใกล้) หรือไม่ · ตัดสินจากโค้งรอบช่องทั้งคู่ที่ใช้ขอบร่วม จึงตรงกันทั้งสองฝั่ง */
const edgeFine = (near, t, e) => {
  const [cx, cz] = centerOf(t), a = edgePt(e, TERRACE.edgeSegs / 2), mid = [cx + a[0], cz + a[1]];
  return near.some((c) => polyDist(c.pts, mid) < TERRACE.fineReach);
};
/** จุดของครึ่งขอบ (ปลายกลางขอบ → มุม i → กลางขอบถัดไป ไม่รวมกลางขอบถัดไป) พร้อมชนิดส่วนของขอบ */
function cornerEdgePts(ctx, i, fine) {
  const e0 = (i + 5) % 6, W = ctx.world, pc = (e) => (ctx.map && neighbor(ctx.map, ctx.t, e) ? FLAT : ctx.island), out = [];
  (fine[e0] ? FRAC.inFine : FRAC.inCoarse).forEach((f) => out.push({ p: W(edgePt(e0, f)), piece: pc(e0) }));
  out.push({ p: W(CORNERS[i]), piece: pc(i) });
  (fine[i] ? FRAC.outFine : FRAC.outCoarse).forEach((f) => out.push({ p: W(edgePt(i, f)), piece: pc(i) }));
  return out;
}
/** ขอบฝาบน : มุมที่โค้ง = จุดโค้ง (ผนังตามชนิด drop/fill) · มุมแหลม = ครึ่งขอบ + ยอดมุม */
function capBoundary(ctx, d, fine) {
  const B = [];
  d.kinds.forEach((k, i) => {
    if (!k) return B.push(...cornerEdgePts(ctx, i, fine));
    const arc = d.arcs[i], piece = arc ? { wall: true, across: k.level, biasAcross: k.src ? biasOf(k.src.type) : 0, look: wallLook(ctx, arc.style, arc.owner) } : FLAT;
    ARCS[i].slice(0, -1).forEach((p) => B.push({ p: ctx.world(p), piece }));
  });
  return B;
}
/** แผ่นมุม i : ครึ่งขอบ → มุม → ครึ่งขอบ → กลับตามโค้ง */
function plateBoundary(ctx, i, fine) {
  const B = cornerEdgePts(ctx, i, fine), arc = ARCS[i];
  B.push({ p: ctx.world(arc[ARCS[i].length - 1]), piece: FLAT });
  for (let k = arc.length - 2; k >= 1; k--) B.push({ p: ctx.world(arc[k]), piece: FLAT });
  return B;
}

function addTile(G, t) {
  const d = tileData(G, t), near = nearArcs(G, t), [cx, cz] = centerOf(t), g = HEX.hexR * HEX.topGrow;
  const ctx = { b: G.b, vis: G.vis, map: G.map, t, near, c: [cx, cz], world: (p) => [cx + p[0], cz + p[1]], grow: (p) => [cx + (p[0] - cx) * g, cz + (p[1] - cz) * g] };
  ctx.island = { wall: true, island: true, look: wallLook(ctx, 'edge', t) };
  const fine = CORNERS.map((_, e) => near.length > 0 && edgeFine(near, t, e));
  meshRegion(ctx, { o: [cx, cz], B: capBoundary(ctx, d, fine), L: d.y, bias: biasOf(t.type), src: t, salt: 0 });
  d.kinds.forEach((k, i) => {
    if (!k || !k.src) return;
    const apex = ctx.world(lerpPt(CORNERS[i], ARCS[i][ROUND.segs / 2], 0.5));
    meshRegion(ctx, { o: apex, B: plateBoundary(ctx, i, fine), L: k.level, bias: biasOf(k.src.type), src: k.src, salt: 1 + i });
  });
  G.b.offsets.push(G.b.pos.length / 3);
}

function toGeometry(b) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(b.pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(b.col, 3));
  if (b.wuv && b.wuv.length) {
    g.setAttribute('aWuv', new Float32BufferAttribute(b.wuv, 2));
    g.setAttribute('aTex', new Float32BufferAttribute(b.tex, 3));
    g.setAttribute('aFog', new Float32BufferAttribute(b.fog, 4));
  }
  g.computeVertexNormals();
  return g;
}

const sampleFields = new WeakMap();
function sampleField(snap) {
  const { map, rev } = snap, vis = effectiveVis(map, snap.vis, snap.pickingCamp);
  if (!rev) return terrainField(map, vis);
  let G = sampleFields.get(map);
  if (G?.vis === vis && G.revision === rev.vis) return G;
  G = { ...terrainField(map, vis), revision: rev.vis };
  sampleFields.set(map, G);
  return G;
}
const terrainField = (map, vis) => ({ map, vis, memo: new Map(), near: new Map() });
const chunkCols = (map) => Math.ceil(map.w / CHUNK_SIZE);
const chunkId = (map, t) => Math.floor(t.y / CHUNK_SIZE) * chunkCols(map) + Math.floor(t.x / CHUNK_SIZE);

function chunkTiles(map, id) {
  const x = (id % chunkCols(map)) * CHUNK_SIZE, y = Math.floor(id / chunkCols(map)) * CHUNK_SIZE, out = [];
  for (let j = y; j < Math.min(y + CHUNK_SIZE, map.h); j++) {
    const start = j * map.w + x;
    out.push(...map.tiles.slice(start, start + Math.min(CHUNK_SIZE, map.w - x)));
  }
  return out;
}

/** เก็บช่วง vertex ต่อช่อง เพื่อคัดลอกส่วนที่อยู่นอก 3 วงจาก geometry เดิมได้ตรงตัว */
function joinTiles(b, old, tiles, dirty) {
  const patch = toGeometry(b), geo = new BufferGeometry(), offsets = [0];
  let j = 0;
  const parts = tiles.map((t, i) => {
    const fresh = dirty.has(t.idx), src = fresh ? b.offsets : old.userData.offsets, k = fresh ? j++ : i;
    offsets.push(offsets[i] + src[k + 1] - src[k]);
    return { attrs: fresh ? patch.attributes : old.attributes, from: src[k], to: src[k + 1] };
  });
  for (const [key, { itemSize: size }] of Object.entries(old.attributes)) {
    const data = new Float32Array(size * offsets.at(-1));
    parts.forEach(({ attrs, from, to }, i) => data.set(attrs[key].array.subarray(from * size, to * size), offsets[i] * size));
    geo.setAttribute(key, new BufferAttribute(data, size));
  }
  geo.userData.offsets = offsets;
  return geo;
}

function finishChunk(geo, offsets = geo.userData.offsets) {
  geo.userData.offsets = offsets;
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}
/** คืน Mesh เรียงตามแถวของ Chunk โดยใช้สนามความสูงร่วมกันทั้งโลก */
export function buildTerrainChunks(map, vis, opts = {}) {
  const G = terrainField(map, effectiveVis(map, vis, opts.pickingCamp));
  const material = opts.material ?? new MeshStandardMaterial({ vertexColors: true });
  return Array.from({ length: chunkCols(map) * Math.ceil(map.h / CHUNK_SIZE) }, (_, id) => {
    G.b = makeBuilder();
    for (const t of chunkTiles(map, id)) addTile(G, t);
    const mesh = new Mesh(finishChunk(toGeometry(G.b), G.b.offsets), material);
    mesh.frustumCulled = mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.chunk = id;
    return mesh;
  });
}

export function buildTerrainGeometry(map, vis) {
  const G = { ...terrainField(map, vis), b: makeBuilder() };
  for (const t of map.tiles) addTile(G, t);
  return toGeometry(G.b);
}
/** เส้นขอบหกเหลี่ยมของช่องที่เห็นแล้ว (ตารางซ่อน)
 *  opts.colorOf(t) → [r, g, b] | null : ใส่สีต่อช่อง (null = ข้ามช่องนั้น) · opts.inset = ย่อขอบเข้าหากลางช่อง (ช่องติดกันไม่ทับเส้นกัน) · opts.lift = ยกเส้นพ้นพื้น */
export function buildGridGeometry(map, vis, opts = {}) {
  const pos = [], col = [], inset = opts.inset || 1, lift = opts.lift || GRID.lift;
  for (const t of map.tiles) {
    const c = opts.colorOf ? opts.colorOf(t) : WHITE;
    if (vis[t.idx] === 0 || !c) continue;
    const [cx, cz] = centerOf(t), y = tileTopY(t, vis[t.idx], map) + (TYPE_RANK[t.type] || 0) * HEX.typeBias + lift;
    for (let i = 0; i < 6; i++) {
      const a = CORNERS[i], b = CORNERS[(i + 1) % 6];
      pos.push(cx + a[0] * inset, y, cz + a[1] * inset, cx + b[0] * inset, y, cz + b[1] * inset);
      col.push(...c, ...c);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  if (opts.colorOf) g.setAttribute('color', new Float32BufferAttribute(col, 3));
  return g;
}

// ====================== ต้นไม้ หิน ยอดเขา (geometry รวมสีต่อ vertex แล้ว instance) ======================
function paint(geometry, hex, y = 0) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry, n = g.attributes.position.count, c = rgb(hex), col = [];
  for (let i = 0; i < n; i++) col.push(c[0], c[1], c[2]);
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.translate(0, y, 0);
  return g;
}

function mergeGeoms(list) {
  const pos = [], col = [];
  for (const g of list) { pos.push(...g.attributes.position.array); col.push(...g.attributes.color.array); }
  return toGeometry({ pos, col });
}

const treeGeometry = () => mergeGeoms([
  paint(new CylinderGeometry(0.07, 0.1, 0.4, 5), PROPS.trunk, 0.2),
  paint(new ConeGeometry(0.5, 0.9, 6), PROPS.treeLeaf, 0.75), paint(new ConeGeometry(0.38, 0.8, 6), PROPS.treeLeaf, 1.2), paint(new ConeGeometry(0.24, 0.7, 6), PROPS.treeLeaf, 1.6),
]);
const broadLowGeometry = () => mergeGeoms([
  paint(new CylinderGeometry(...BROAD.trunk, 4, 1, true), PROPS.trunk, BROAD.trunk[2] / 2),
  paint(new IcosahedronGeometry(0.68).scale(1, BROAD.squash, 1), BROAD.leaf, 1.47),
  paint(new IcosahedronGeometry(0.43).scale(1, BROAD.squash, 1).translate(-0.08, 0, 0.04), BROAD.leafLight, 1.74),
]);
const broadGeometry = () => {
  const B = BROAD, [r0, r1, h] = B.trunk, [fw, fh, fd] = B.fin, parts = [paint(new CylinderGeometry(r0, r1, h, 6), PROPS.trunk, h / 2)];
  for (let k = 0; k < B.fins; k++) parts.push(paint(new BoxGeometry(fw, fh, fd).translate(0, 0, fd / 2 + r1 * 0.4).rotateY((k / B.fins) * Math.PI * 2), PROPS.trunk, fh / 2));
  B.crown.forEach(([x, y, z, r], i) => parts.push(paint(new IcosahedronGeometry(r, 0).scale(1, B.squash, 1).translate(x, 0, z), i % 2 ? B.leafLight : B.leaf, y)));
  return mergeGeoms(parts);
};
/** ระดับป่าเก่าของต้นดัชนี i ในช่อง (snapshot เก่าไม่มีข้อมูล = 0) */
const tierOf = (snap, tile, i) => (snap.oldTrees && i < snap.oldTrees[tile] ? snap.oldTier[tile] : 0);
const TREE_KIND = Object.freeze(['tree', 'broad']);
const kindOf = (tier) => (tier >= GROWTH.broadFrom ? 1 : 0);
const rockGeometry = () => {
  const g = new DodecahedronGeometry(PROPS.rockRadius, 0);
  g.scale(1, PROPS.rockSquash, 1);
  return mergeGeoms([paint(g, PROPS.rock, PROPS.rockRadius * PROPS.rockSquash * 0.6)]);
};
/** รายการ instance : { x, y, z, s, rot, sy, color? } จากช่องที่เห็นเต็ม (vis 1) */
export function collectProps(snap, tiles = snap.map.tiles) {
  const out = { trees: [[], []], rocks: [], slot: new Map() }, { map, trees, rocks } = snap;
  const vis = effectiveVis(map, snap.vis, snap.pickingCamp), G = terrainField(map, vis);
  for (const t of tiles) {
    if (vis[t.idx] !== 1 || (!trees[t.idx] && !rocks[t.idx])) continue;
    const [cx, cz] = centerOf(t), y = tileTopY(t, 1, map), near = nearArcs(G, t).filter((c) => Math.abs(c.hi - y) <= EPS), at = [cx, y, cz];
    for (let i = 0; i < trees[t.idx]; i++) {
      const tier = tierOf(snap, t.idx, i), list = out.trees[kindOf(tier)], p = placeOnCap(near, t, at, PROPS.treeSpread, PROPS.treeScale, 20 + i);
      out.slot.set(t.idx + ':' + i, [kindOf(tier), list.length]);
      list.push({ ...p, s: p.s * GROWTH.scale[tier] });
    }
    if (rocks[t.idx]) out.rocks.push(placeOnCap(near, t, at, PROPS.rockSpread, PROPS.rockScale, 31));
  }
  return out;
}
/** ความสูงพื้นที่จุดโลก (x, z) : { y ผิวบนจริง, tile ช่องที่ใกล้สุด, flat อยู่บนฝาเต็มระดับ (ไม่ใช่ลาน/ขั้น), dist ระยะถึงกลางช่อง } · ใช้วางตัวละครให้เท้าแตะพื้น */
export function groundAt(snap, x, z) {
  const { map } = snap, px = x / S3, py = z / S3;
  const row = Math.max(0, Math.min(map.h - 1, Math.round(z / 1.5)));
  const col = Math.max(0, Math.min(map.w - 1, Math.round(px - (row & 1) / 2)));
  const center = tileAtPoint(map, px, py) ?? map.tiles[row * map.w + col];
  let tile = center, dist = Infinity;
  for (const u of [center, ...around(map, center)]) {
    const d = Math.hypot(u.px * S3 - x, u.py * S3 - z);
    if (d < dist || (d === dist && u.idx < tile.idx)) { dist = d; tile = u; }
  }
  return { ...groundOn(snap, tile, x, z), tile, dist };
}
/** ความสูงพื้นที่จุด (x, z) เมื่อรู้แล้วว่าอยู่บนช่อง tile (ไม่ต้องไล่หาช่องที่ใกล้สุด) : { y, flat } */
export function groundOn(snap, tile, x, z) {
  const G = sampleField(snap);
  const y = tileTopY(tile, G.vis[tile.idx], snap.map), near = nearArcs(G, tile).filter((c) => Math.abs(c.hi - y) <= EPS), h = fieldH(near, [x, z], y);
  return { y: h + biasOf(tile.type), flat: h >= y - EPS };
}
/** วางต้นไม้/หินบนฝาบนที่ยังเต็มระดับ (ไม่ลอยเหนือขั้น) : สุ่มใหม่ถ้าตกบนลาน · ไม่ได้จริงวางกลางช่อง */
function placeOnCap(near, t, [cx, y, cz], spread, scaleRange, salt) {
  for (let a = 0; a < 8; a++) {
    const p = propAt(t, cx, y, cz, spread, scaleRange, salt + a * 101);
    if (!near.length || fieldH(near, [p.x, p.z], y) >= y - EPS) return p;
  }
  return { ...propAt(t, cx, y, cz, spread, scaleRange, salt), x: cx, z: cz };
}

function propAt(t, cx, y, cz, spread, scaleRange, salt) {
  const ang = hash(t.x, t.y, salt) * Math.PI * 2, rad = Math.sqrt(hash(t.x, t.y, salt + 1)) * spread;
  return { x: cx + Math.cos(ang) * rad, y, z: cz + Math.sin(ang) * rad, s: lerp(scaleRange, hash(t.x, t.y, salt + 2)), rot: hash(t.x, t.y, salt + 3) * Math.PI * 2, k: hash(t.x, t.y, salt + 4) };
}
/** items : { x, y, z, s, sy?, rot | q (ควอเทอร์เนียนทับ rot), color? ([r,g,b] คูณสีเวอร์เท็กซ์) } */
function makeInstances(geometry, material, items) {
  const mesh = new InstancedMesh(geometry, material, Math.max(1, items.length)), m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), c = new Color();
  mesh.count = items.length;
  items.forEach((p, i) => {
    const sy = p.sy || p.s;
    m.compose(new Vector3(p.x, p.y, p.z), p.q || q.setFromAxisAngle(up, p.rot), new Vector3(p.s, sy, p.s));
    mesh.setMatrixAt(i, m);
    if (p.color) mesh.setColorAt(i, c.setRGB(...p.color));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = true;
  mesh.computeBoundingBox();
  mesh.computeBoundingSphere();
  return mesh;
}

// ====================== ป่าจาก snapshot.forest (H13) ======================
/** ตอ ต้นที่ล้มนอนอยู่ กล้าตามระยะโต กองท่อนไม้ · ตำแหน่งในช่อง = ตำแหน่งต้นไม้ดัชนีที่ n.. (n = จำนวนต้นยืนของช่อง : ต้นยืนใช้ดัชนี 0..n-1 ต้นที่เพิ่งล้มและตอใช้ n..) · กล้าและกองใช้ salt แยก
 *  fall = ทิศล้มของต้น (hash คงที่ ใช้ทั้งตอนกำลังล้มและตอนนอนอยู่) · dur = วินาทีที่ล้มจนถึงพื้น · เด้งตอนกระแทกพื้น bounce วินาที สูง amp */
const FOREST = Object.freeze({
  stump: { r: [0.065, 0.085], h: 0.13, color: '#5A3D26', cut: '#D9B27A' },
  log: { r: [0.05, 0.085], len: 1.15, color: '#5A3D26' },
  young: { size: [0.06, 0.62], tint: [[1.9, 1.85, 1.0], [1.5, 1.5, 1.0], [1.15, 1.15, 1.0]], salt: 140 },
  pile: { salt: 77, r: 0.05, len: 0.36, color: '#8A6238', rows: [4, 3, 2, 1], gap: 2.05, rise: 1.75 },
  fall: { dur: 1.4, pow: 2.4, bounce: 0.45, amp: 0.07, dirSalt: 90 },
});
const HALF_PI = Math.PI / 2;

const stumpGeometry = () => mergeGeoms([
  paint(new CylinderGeometry(FOREST.stump.r[0], FOREST.stump.r[1], FOREST.stump.h, 6), FOREST.stump.color, FOREST.stump.h / 2),
  paint(new CylinderGeometry(FOREST.stump.r[0] * 0.92, FOREST.stump.r[0] * 0.92, 0.01, 6), FOREST.stump.cut, FOREST.stump.h),
]);
const logGeometry = () => mergeGeoms([paint(new CylinderGeometry(FOREST.log.r[0], FOREST.log.r[1], FOREST.log.len, 5), FOREST.log.color, FOREST.log.len / 2)]);
const pileLogGeometry = () => mergeGeoms([paint(new CylinderGeometry(FOREST.pile.r, FOREST.pile.r, FOREST.pile.len, 6).rotateZ(HALF_PI), FOREST.pile.color)]);
/** ต้นไม้ดัชนี i ของช่อง : { x, y, z, s, rot, fall } (ใช้สูตรเดียวกับ collectProps จึงตรงกับต้นยืน) · แคชใน st.placed */
function treePlace(ctx, snap, tileIdx, i) {
  const key = tileIdx + ':' + i, hit = ctx.st.placed.get(key);
  if (hit) return hit;
  const t = snap.map.tiles[tileIdx], G = sampleField(snap), [cx, cz] = centerOf(t), y = tileTopY(t, 1, snap.map);
  const near = nearArcs(G, t).filter((c) => Math.abs(c.hi - y) <= EPS);
  const p = { ...placeOnCap(near, t, [cx, y, cz], PROPS.treeSpread, PROPS.treeScale, 20 + i), fall: hash(t.x, t.y, FOREST.fall.dirSalt + i) * Math.PI * 2 };
  ctx.st.placed.set(key, p);
  return p;
}
/** ต้นดัชนี i พร้อมขนาดตามระดับป่าเก่า : { ...treePlace, s, tier, dur (วินาทีล้ม) } */
function treeView(ctx, snap, tileIdx, i) {
  const tier = tierOf(snap, tileIdx, i), p = treePlace(ctx, snap, tileIdx, i);
  return { ...p, s: p.s * GROWTH.scale[tier], tier, dur: GROWTH.fallDur[tier] };
}
/** ต้นนอน : หมุนล้มไปทาง fall (แกน x ของตัวเองหลังหมุน y) */
const lying = (p, angle = HALF_PI) => new Quaternion().setFromEuler(new Euler(angle, p.fall, 0, 'YXZ'));
/** กองท่อนไม้ซ้อนชั้น : แถวล่างยาวสุดไล่ขึ้น · n ท่อน (ไม่เกินจำนวนช่องในผัง) */
function pileLogs(center, n, rot) {
  const P = FOREST.pile, out = [], c = Math.cos(rot), sn = Math.sin(rot);
  P.rows.forEach((len, row) => {
    for (let k = 0; k < len && out.length < n; k++) {
      const off = (k - (len - 1) / 2) * P.r * P.gap;
      out.push({ x: center.x + off * c, y: center.y + P.r + row * P.r * P.rise, z: center.z - off * sn, s: 1, rot });
    }
  });
  return out;
}
/** รายการ instance ของป่า : { stumps, fallen (ยังมีกิ่ง), logs (ลิดกิ่งแล้ว), young, pile } */
function forestItems(ctx, snap) {
  const out = { stumps: [], fallen: [[], []], logs: [], young: [], pile: [] }, F = FOREST, limbed = ctx.st.limbed;
  for (const f of snap.forest || []) {
    const n = snap.trees[f.tile], at = (i) => treePlace(ctx, snap, f.tile, i);
    for (let j = 0; j < f.stumps; j++) out.stumps.push({ ...at(n + j), s: 1 });
    if (!f.fallen) limbed.delete(f.tile);
    for (let j = 0; j < f.fallen; j++) {
      const tier = (f.fallenTier && f.fallenTier[j]) || 0, list = limbed.has(f.tile) ? out.logs : out.fallen[kindOf(tier)];
      list.push({ ...at(n + j), s: at(n + j).s * GROWTH.scale[tier], q: lying(at(n + j)) });
    }
    f.young.forEach((g, k) => out.young.push({ ...at(F.young.salt + k), s: F.young.size[0] + (F.young.size[1] - F.young.size[0]) * g, color: F.young.tint[f.stage[k]] }));
    if (f.pile.wood > 0) { const c = at(F.pile.salt); out.pile.push(...pileLogs(c, f.pile.wood, c.rot)); }
  }
  return out;
}

function rebuildForest(ctx, snap) {
  const { scene, st, propMat, geos } = ctx, it = forestItems(ctx, snap);
  for (const m of st.forest) { scene.remove(m); m.dispose(); }
  const sets = [[geos.stump, it.stumps], [geos.tree, it.fallen[0]], [geos.broad, it.fallen[1]], [geos.log, it.logs], [geos.tree, it.young], [geos.pileLog, it.pile]];
  st.forest = sets.filter(([, list]) => list.length).map(([g, list]) => makeInstances(g, propMat, list));
  if (st.forest.length) scene.add(...st.forest);
}
/** ต้นไม้ล้ม (ช่วง fell_fall) : มุมเอียงตามอายุ · เร่งขึ้นเรื่อย ๆ แล้วเด้งนิดตอนกระแทกพื้น */
function fallAngle(age, dur = FOREST.fall.dur) {
  const F = FOREST.fall, k = age / dur;
  if (k < 1) return HALF_PI * k ** F.pow;
  const b = (age - dur) / F.bounce;
  return b < 1 ? HALF_PI - F.amp * Math.sin(Math.PI * b) * (1 - b) : HALF_PI;
}
/** คืนต้นยืนที่ซ่อนไว้ (ที่ไม่อยู่ใน keep หรือ mesh ถูกสร้างใหม่แล้ว) */
function restoreFelled(st, keep) {
  st.hidden = st.hidden.filter((h) => {
    if (!st.props.has(h.mesh)) return false;
    if (keep.has(h.key)) return true;
    h.mesh.setMatrixAt(h.index, h.matrix);
    h.mesh.instanceMatrix.needsUpdate = true;
    return false;
  });
}
/** ซ่อนต้นยืนที่ slot = [mesh ของ Chunk, ดัชนี] (เก็บเมทริกซ์เดิมไว้คืน) */
function hideStanding(st, key, slot) {
  if (!slot) return;
  const [mesh, index] = slot;
  if (!mesh || index < 0 || index >= mesh.count || st.hidden.some((h) => h.key === key)) return;
  const m = new Matrix4();
  mesh.getMatrixAt(index, m);
  st.hidden.push({ key, mesh, index, matrix: m.clone() });
  mesh.setMatrixAt(index, new Matrix4().makeScale(0, 0, 0));
  mesh.instanceMatrix.needsUpdate = true;
}
/** list = [{ tile, age }] ต้นที่กำลังล้มตอนนี้ (age = วินาทีนับจากเริ่มล้ม) · ต้นที่ล้มคือต้นสุดท้ายของช่อง */
function applyFelling(ctx, list) {
  const { st, scene, propMat, geos } = ctx, snap = st.snap, keep = new Set(list.map((e) => e.tile));
  restoreFelled(st, keep);
  for (const [tile, m] of st.falling) if (!keep.has(tile)) { scene.remove(m); st.falling.delete(tile); }
  for (const { tile, age } of list) {
    const i = snap.trees[tile] - 1;
    if (i < 0) continue;
    const p = treeView(ctx, snap, tile, i), slot = st.slot.get(tile + ':' + i);
    const standing = slot?.[0], geo = standing?.geometry ?? geos[TREE_KIND[kindOf(p.tier)]];
    hideStanding(st, tile, slot);
    let m = st.falling.get(tile);
    if (!m) { m = new Mesh(geo, propMat); m.rotation.order = 'YXZ'; scene.add(m); st.falling.set(tile, m); }
    m.geometry = geo;
    m.castShadow = standing?.castShadow ?? true;
    m.position.set(p.x, p.y, p.z);
    m.scale.setScalar(p.s);
    m.rotation.set(fallAngle(age, p.dur), p.fall, 0);
  }
}

// ====================== ฉาก ======================
function makeLights(scene) {
  const sun = new DirectionalLight(SCENE.sun, SCENE.sunPower);
  sun.castShadow = true;
  sun.shadow.bias = SCENE.shadowBias;
  sun.shadow.normalBias = SCENE.shadowNormal;
  const hemi = new HemisphereLight(SCENE.hemiSky, SCENE.hemiGround, SCENE.hemiPower), amb = new AmbientLight('#FFFFFF', 0.12);
  scene.add(sun, sun.target, hemi, amb);
  return { sun, hemi, amb, dir: SCENE.sunDir };
}

// ====================== กลางวัน–กลางคืน ======================
const mixN = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const colorOf = (hex) => new Color(hex);
/** ผสมสองแถวของ DAY ที่สัดส่วน t : สีผสมใน Color, เวกเตอร์ทิศ normalize */
function mixKeys(a, b, t) {
  const col = (k) => colorOf(a[k]).lerp(colorOf(b[k]), t);
  const dir = a.dir.map((v, i) => mixN(v, b.dir[i], t)), len = Math.hypot(...dir);
  return {
    sun: col('sun'), sky: col('sky'), gnd: col('gnd'), bg: col('bg'), dir: dir.map((v) => v / len),
    sunI: mixN(a.sunI, b.sunI, t), hemiI: mixN(a.hemiI, b.hemiI, t), amb: mixN(a.amb, b.amb, t),
    fire: mixN(a.fire, b.fire, t), glow: mixN(a.glow, b.glow, t), smoke: a.smoke.map((v, i) => mixN(v, b.smoke[i], t)),
  };
}
/** แสงของเวลา (นาทีของวัน 0–1440) : คืนค่าที่ผสมแล้ว · night = แบบกลางคืนใน NIGHT_KINDS */
export function daylightAt(minute, night = NIGHT_DEFAULT) {
  const DAY = DAY_BY_NIGHT[night] || DAY_BY_NIGHT[NIGHT_DEFAULT];
  const h = (((minute / 60) % 24) + 24) % 24, last = DAY.length - 1;
  if (h >= DAY[last].h) return mixKeys(DAY[last], { ...DAY[0], h: 24 }, smooth((h - DAY[last].h) / (24 - DAY[last].h)));
  let i = 0;
  while (DAY[i + 1].h <= h) i += 1;
  return mixKeys(DAY[i], DAY[i + 1], smooth((h - DAY[i].h) / (DAY[i + 1].h - DAY[i].h)));
}
/** ตั้งแสง/สีพื้นหลังตามเวลา : คืน look (fire/glow/smoke ให้ระบบกองไฟใช้) */
function applyDaylight(ctx, minute) {
  const L = daylightAt(minute, ctx.st.night), l = ctx.lights;
  l.sun.color.copy(L.sun); l.sun.intensity = L.sunI; l.dir = L.dir;
  l.hemi.color.copy(L.sky); l.hemi.groundColor.copy(L.gnd); l.hemi.intensity = L.hemiI; l.amb.intensity = L.amb;
  ctx.scene.background.copy(L.bg);
  ctx.st.look = { fire: L.fire, glow: L.glow, smoke: L.smoke, minute };
  return ctx.st.look;
}
/** วางแสงอาทิตย์ตามโฟกัสกล้อง และคลุมเงาเฉพาะส่วนที่เห็น */
function aimSun(lights, rig, aspect) {
  const st = rig.state, d = lights.dir, len = Math.hypot(...d), sun = lights.sun;
  const half = viewRadius(st, aspect) * SCENE.shadowPad, dist = Math.max(SCENE.sunDist, half + 2);
  sun.target.position.set(st.fx, st.fy, st.fz);
  sun.position.set(...d).multiplyScalar(dist / len).add(sun.target.position);
  const sc = sun.shadow.camera;
  sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.near = dist - half; sc.far = dist + half;
  sc.updateProjectionMatrix();
  sun.target.updateMatrixWorld();
}

function makeRenderer(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;   // r187 ไม่มี PCFSoftShadowMap แล้ว (PCFShadowMap คือแบบนุ่มตัวเดียวกัน)
  return renderer;
}
function applySize({ st, canvas, renderer, lights }) {
  st.aspect = resizeViewport(canvas, renderer, lights.sun.shadow, st.crisp);
}

function aimSight({ rig, sight }) {
  sight.uEye.value.copy(rig.camera.position);
  sight.uFocus.value.set(rig.state.fx, rig.state.fy, rig.state.fz);
}
function clearProps({ scene, st }, chunk) {
  for (const mesh of chunk.userData.props || []) {
    scene.remove(mesh); mesh.dispose(); st.props.delete(mesh);
  }
  for (const key of chunk.userData.keys || []) st.slot.delete(key);
}

function rebuildProps(ctx, chunk, tiles) {
  const { scene, st, geos } = ctx, p = collectProps(st.snap, tiles);
  clearProps(ctx, chunk);
  const batch = [...p.trees, p.rocks].map((items, i) => {
    if (!items.length) return null;
    const kind = TREE_KIND[i] ?? 'rock';
    const m = makeInstances(geos[kind], kind === 'rock' ? ctx.propMat : ctx.treeMat, items);
    m.userData = { kind, chunk: chunk.userData.chunk };
    st.props.add(m); scene.add(m);
    return m;
  });
  chunk.userData.props = batch.filter(Boolean);
  chunk.userData.keys = [...p.slot.keys()];
  for (const [key, [kind, index]] of p.slot) st.slot.set(key, [batch[kind], index]);
}

function includeLowBounds({ broad, broadLow }) {
  for (const geo of [broad, broadLow]) { geo.computeBoundingBox(); geo.computeBoundingSphere(); }
  broad.boundingBox.union(broadLow.boundingBox);
  broad.boundingSphere.union(broadLow.boundingSphere);
}

function updateLOD({ st, rig, geos }) {
  const { fx, fz, zoom } = rig.state;
  for (const m of st.props) {
    const sphere = m.boundingSphere, d = Math.hypot(sphere.center.x - fx, sphere.center.z - fz) - sphere.radius;
    m.castShadow = d < LOD.shadow && zoom >= LOD.zoom;
    if (m.userData.kind === 'broad') m.geometry = d < LOD.near && zoom >= LOD.zoom ? geos.broad : geos.broadLow;
  }
}

function rebuildGrid({ st, scene, gridMat }) {
  if (st.gridMesh) { scene.remove(st.gridMesh); st.gridMesh.geometry.dispose(); st.gridMesh = null; }
  if (!st.grid || !st.snap) return;
  st.gridMesh = new LineSegments(buildGridGeometry(st.snap.map, st.snap.vis), gridMat);
  scene.add(st.gridMesh);
}
/** มุมขึ้นกับเพื่อนบ้าน 1 วง และสนามบันไดอ่านมุมอีก 2 วง */
function queueChanges(st, vis) {
  const { map, lastVis } = st, changed = new Set();
  for (let i = 0; i < vis.length; i++) if (vis[i] !== lastVis[i]) changed.add(map.tiles[i]);
  lastVis.set(vis);
  let ring = [...changed];
  for (let i = 0; i < 3 && ring.length; i++) {
    const next = new Set(ring.flatMap((t) => around(map, t)).filter((t) => !changed.has(t)));
    ring = [...next];
    for (const t of ring) changed.add(t);
  }
  for (const t of changed) {
    const id = chunkId(map, t);
    if (st.job?.id === id) st.job = null;
    if (!st.pending.has(id)) st.pending.set(id, new Set());
    st.pending.get(id).add(t.idx);
  }
}

function nextChunk(st, { fx, fz }) {
  let id, best = Infinity;
  for (const key of st.pending.keys()) {
    const c = st.terrainChunks[key].geometry.boundingSphere.center;
    const d = (c.x - fx) ** 2 + (c.z - fz) ** 2;
    if (d < best) { best = d; id = key; }
  }
  const G = terrainField(st.map, st.lastVis);
  G.b = makeBuilder();
  return { id, G, tiles: chunkTiles(st.map, id), index: 0 };
}

/** ผาสูงอาจใช้หลายเฟรม เก็บงานที่ทำไปแล้วไว้และเปลี่ยนทั้งก้อนเมื่อเสร็จเท่านั้น */
function flushChunks(ctx) {
  const { st, rig } = ctx;
  if (!st.pending.size) return;
  const until = performance.now() + BUILD_MS;
  for (let n = 0; n < CHUNKS_PER_FRAME && st.pending.size; n++) {
    const job = (st.job ??= nextChunk(st, rig.state));
    const { id, G, tiles } = job, dirty = st.pending.get(id);
    while (job.index < tiles.length) {
      const t = tiles[job.index++];
      if (dirty.has(t.idx)) addTile(G, t);
      if (performance.now() >= until) return;
    }
    const mesh = st.terrainChunks[id], geo = finishChunk(joinTiles(G.b, mesh.geometry, tiles, dirty));
    mesh.geometry.dispose();
    mesh.geometry = geo;
    rebuildProps(ctx, mesh, tiles);
    st.pending.delete(id);
    st.job = null;
    if (performance.now() >= until) return;
  }
}

function rebuildAll(ctx, snap) {
  const { st, scene, rig } = ctx, { map, vis } = snap;
  for (const m of st.terrainChunks) { clearProps(ctx, m); scene.remove(m); m.geometry.dispose(); }
  st.job = null; st.pending.clear();
  st.lastVis = Uint8Array.from(vis);
  st.map = map;
  const [maxX, maxZ] = centerOf(map.tiles[map.tiles.length - 1]);
  rig.setBounds({ minX: 0, maxX, minZ: 0, maxZ, minY: TIER.baseY, maxY: map.mapV >= 2 ? MOUNTAIN.tall.at(-1) : TIER.y.at(-1) });
  st.terrainChunks = buildTerrainChunks(map, vis, { material: ctx.terrainTex.material });
  scene.add(...st.terrainChunks);
}

function syncNature(ctx, reset) {
  const { st } = ctx, { trees, rocks, oldTrees, oldTier } = st.snap, changed = new Set();
  if (reset) st.nature = new Uint32Array(trees.length);
  for (let i = 0; i < trees.length; i++) {
    const value = trees[i] | (rocks[i] << 8) | (oldTrees?.[i] << 16) | (oldTier?.[i] << 24);
    if (value !== st.nature[i]) changed.add(chunkId(st.map, st.map.tiles[i]));
    st.nature[i] = value;
  }
  for (const id of changed) rebuildProps(ctx, st.terrainChunks[id], chunkTiles(st.map, id));
}
function applySnapshot(ctx, snap) {
  const { st } = ctx, first = st.map !== snap.map, reset = first || st.pickingCamp !== !!snap.pickingCamp;
  st.pickingCamp = !!snap.pickingCamp;
  const vis = effectiveVis(snap.map, snap.vis, snap.pickingCamp);
  st.snap = vis === snap.vis ? snap : { ...snap, vis };
  const fog = reset || st.revVis !== snap.rev.vis, nature = reset || st.revNature !== snap.rev.nature;
  if (first) { applyFelling(ctx, []); st.limbed.clear(); }
  if (reset) rebuildAll(ctx, st.snap);
  else if (fog) queueChanges(st, vis);
  if (fog) st.placed.clear();
  if (nature) syncNature(ctx, reset);
  if (nature || fog) rebuildForest(ctx, st.snap);
  if (fog && st.grid) rebuildGrid(ctx);
  st.revVis = snap.rev.vis; st.revNature = snap.rev.nature;
  return st.snap;
}
/** สร้างตัววาดพื้น 3D บน canvas · opts: { tilt, yaw, zoom, crisp, grid } */
export function createTerrain3d(canvas, opts = {}) {
  const scene = new Scene(), renderer = makeRenderer(canvas), lights = makeLights(scene), rig = createCameraRig(canvas, {
    ...opts, heightAt: (x, z) => st.snap ? groundAt(st.snap, x, z).y : 0,
  });
  scene.background = new Color(SCENE.background);
  const ctx = {
    canvas, renderer, scene, rig, lights,
    terrainTex: createTerrainMaterial(SCENE.roughness, SCENE.metalness),
    propMat: new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: SCENE.roughness, metalness: SCENE.metalness }),
    gridMat: new LineBasicMaterial({ color: GRID.color, transparent: true, opacity: GRID.opacity }),
    geos: { tree: treeGeometry(), broad: broadGeometry(), broadLow: broadLowGeometry(), rock: rockGeometry(), stump: stumpGeometry(), log: logGeometry(), pileLog: pileLogGeometry() },
    st: { crisp: !!opts.crisp, grid: !!opts.grid, map: null, snap: null, revVis: -1, revNature: -1, clock: 0, night: NIGHT_KINDS[opts.night] ? opts.night : NIGHT_DEFAULT, terrainChunks: [], pending: new Map(), props: new Set(), forest: [], placed: new Map(), slot: new Map(), hidden: [], falling: new Map(), limbed: new Set(), gridMesh: null, aspect: 1, look: null },
  };
  const { st } = ctx;
  includeLowBounds(ctx.geos);
  applySize(ctx);
  ctx.treeMat = ctx.propMat.clone();
  ctx.sight = addSightFade(ctx.treeMat);
  applyDaylight(ctx, DAY_START * 60);
  return {
    rig, renderer, scene, propMat: ctx.propMat,
    lights, terrainMat: ctx.terrainTex.material, treeMat: ctx.treeMat,   // ให้ weather3d ปรับแสงหลัง setMinute และแปะ shader ฤดู
    setMinute: (m) => applyDaylight(ctx, m),
    setNight(kind) { if (NIGHT_KINDS[kind]) st.night = kind; return applyDaylight(ctx, st.look ? st.look.minute : DAY_START * 60); },
    getNight: () => st.night,
    getLook: () => st.look,
    fireLight: FIRE_LIGHT,
    snapshot: () => st.snap,
    get terrainChunks() { return st.terrainChunks; },
    treeAt: (tile, i) => treeView(ctx, st.snap, tile, i),
    setFelling: (list) => applyFelling(ctx, list),
    markLimbed(tile) { if (!st.limbed.has(tile)) { st.limbed.add(tile); rebuildForest(ctx, st.snap); } },
    resize: () => applySize(ctx),
    setSnapshot: (snap) => applySnapshot(ctx, snap),
    setCrisp(on) { st.crisp = on; applySize(ctx); },
    isCrisp: () => st.crisp,
    setGrid(on) { st.grid = on; rebuildGrid(ctx); },
    isGrid: () => st.grid,
    render(dt, beforeDraw) {
      rig.update(dt, st.aspect);
      st.clock += dt;
      ctx.terrainTex.setTime(st.clock);
      flushChunks(ctx);
      updateLOD(ctx);
      beforeDraw?.();
      aimSun(lights, rig, st.aspect);
      aimSight(ctx);
      renderer.render(scene, rig.camera);
    },
    stats() { const r = renderer.info.render; return { calls: r.calls, triangles: r.triangles, width: renderer.domElement.width, height: renderer.domElement.height }; },
  };
}
