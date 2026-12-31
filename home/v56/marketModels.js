// วางโมเดลชุด bl_market (scale 1) ลงตลาด · คีย์ที่ยังไม่มีโมเดลใช้กล่องสีเทาขนาดตาม MODEL ในผัง (อาคาร shell วาดเป็นผนังตามรอยชน)
import { Bucket, rgb, tint } from 'quad/mesh.js';
import { BUILDINGS, MODEL, PROPS, WALL, WALL_LINES, WALL_PIECES, footprint, height } from './marketPlan.js';

const p = (x, y, z) => ({ x, y, z });

/** คีย์ในผัง (marketPlan.js) → คีย์โมเดลจริงใน art.bl_market · คีย์ที่ไม่ได้ระบุใช้ชื่อเดียวกัน · ไม่มีโมเดล = กล่องสีเทา */
const ART_KEY = Object.freeze({
  market_belltower: 'market_bell', market_house: 'market_gran', market_granary: 'market_barn', market_apothecary: 'market_apoth',
  market_forge: 'market_smithy', market_weaver: 'market_weave',
});

/** o = { key, x, z, yaw } : มีโมเดล art.bl_market[key] วางโมเดล · ไม่มี = กล่องตามรอยชน (footprint) */
export function put(b, art, o, y = height(o.x, o.z)) {
  const m = art.bl_market?.[ART_KEY[o.key] ?? o.key];
  if (m) return b.model(m, p(o.x, y, o.z), 1, o.yaw ?? 0);
  const [, , h, color] = MODEL[o.key], c = rgb(color);
  for (const f of footprint({ yaw: 0, ...o })) b.box(p(f.x, y, f.z), f.w, h, f.d, c, 0, tint(c, 1.18));
}
/** กำแพงซากและหอยามใช้โมเดลชุดเดียวกับลานหน้าประตู (art.bl_gate) ให้มองจากสองฝั่งเป็นกำแพงเดียวกัน */
const TOWER = Object.freeze({ key: 'market_tower', model: 'gate_tower', yaw: -Math.PI / 2 });

/** กำแพงซาก : มีโมเดลวางตามแนว ไม่มีใช้กล่องตามท่อนกันชน */
function wall(b, art) {
  const model = art.bl_gate?.gate_wall;
  if (model) {
    for (const o of wallSpots()) b.model(model, p(o.x, height(o.x, o.z), o.z), 1, o.yaw);
    return;
  }
  const [, , h, color] = MODEL.market_wall, c = rgb(color);
  for (const w of WALL_PIECES) b.box(p(w.x, height(w.x, w.z), w.z), w.len, h, 1.4, c, w.yaw, tint(c, 1.18));
}
/** จุดวางท่อนกำแพงยาว WALL.model ทุกแนวรวมส่วนต่อนอกเขต → [{ x, z, yaw }] */
export const wallSpots = () => WALL_LINES.flatMap((line) => line.slice(1).flatMap((c, i) => {
  const a = line[i], dx = c.x - a.x, dz = c.z - a.z, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / WALL.model)), yaw = Math.atan2(-dz, dx);
  return Array.from({ length: n }, (_, k) => ({ x: a.x + dx * (k + 0.5) / n, z: a.z + dz * (k + 0.5) / n, yaw }));
}));
/** โมเดลชุดเดิม : list = อาคารที่ชุดปั้นไม่มี · walls = วาดกำแพงด้วยไหม */
export function buildings(art, list = BUILDINGS, walls = true) {
  const b = new Bucket(), tower = art.bl_gate?.[TOWER.model];
  for (const o of list) {
    if (tower && o.key === TOWER.key) b.model(tower, p(o.x, height(o.x, o.z), o.z), 1, TOWER.yaw);
    else put(b, art, o);
  }
  if (walls) wall(b, art);
  return b;
}
/** ของประกอบ : ของที่เครื่องซ่อมวาดเอง (rig · marketRigs.js) ข้าม */
export function props(art, list = PROPS) {
  const b = new Bucket();
  for (const o of list) if (!o.rig) put(b, art, o);
  return b;
}
/** ภาพของที่ยังไม่ได้เก็บ (market_find_crate / sack / basket ตาม f.look) · got[i] = 1 ยังอยู่ */
export function pickups(art, S, got) {
  const b = new Bucket();
  S.finds.forEach((f, i) => { if (got[i]) put(b, art, { key: f.look, x: f.x, z: f.z, yaw: f.yaw }); });
  return b;
}
