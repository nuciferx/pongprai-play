// buildings3d.js — แปลง site หนึ่งหลังเป็น geometry เดียว (สีต่อ vertex ใช้กับ propMat) : โมเดลของเจ้าของเกม หรือตัวแทนที่สร้างด้วยโค้ด
// ไม่รู้จัก scene / กล้อง / sim · รับ { type, stage, progress, damaged } คืน geometry (หน่วยโลก · ฐานอยู่ที่ y = 0 · กลางช่องอยู่ที่ x = z = 0)
import {
  BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry,
  AmbientLight, DirectionalLight, PerspectiveCamera, Scene, WebGLRenderer, Float32BufferAttribute, Group, InstancedMesh, Line, LineBasicMaterial, MeshStandardMaterial, Object3D, Mesh, Quaternion, SphereGeometry, Vector3,
} from '../../vendor/three.module.js';
import { BUILD, BUILDINGS, PROSPECT, PROTO } from '../sim/gameDb.js';
import { tileHash } from '../sim/map.js';
import { siteDef } from '../sim/state.js';
import { createPlot, createSowField, fieldGeometry, plotGround, tickFields } from './textures3d.js';
export { createPlot, createSowField, tickFields };   // นาวาดใน textures3d.js (world3d import จากที่นี่ที่เดียว)
import { CHOP_T, FISH_T, HAND, HUNT_T, MODEL_SCALE, PLANT_T, boundsOf, buildRig, buildStaticModel, fishFrame, lerp, nibble, span } from './rig3d.js';

/** ชนิดอาคารใน sim → ชื่อโมเดลใน buildings.json (ที่เดียว) · ชนิดที่ไม่มีที่นี่ใช้ตัวแทนด้วยโค้ด · farm ไม่ใช้โมเดล (วาดเป็นผืนโคลน + กอข้าว)
 *  ชุดยุคกลาง low-poly (bldg_25–52 ปั้น 2026-12-13) ผูกแทนชุดเดิมทั้งหมดตามคำสั่งเจ้าของเกม 2026-12-13 · ชนิดที่ยังไม่มีแบบใหม่ใช้ของเดิม (สะพาน กำแพง อนุสาวรีย์ นั่งร้าน โป่งเกลือ) */
export const MODEL_OF = Object.freeze({
  stone_wall: 'bldg_09_stone_wall', bridge: 'bldg_10_bridge', monument: 'bldg_11_monument', cliff_scaffold: 'bldg_15_cliff_scaffold', salt_lick: 'bldg_16_salt_lick',
  camp_up2: 'bldg_23_camp_lv2', camp_up3: 'bldg_24_camp_lv3', camp_up4: 'bldg_25_camp_lv4',
  storehouse: 'bldg_26_storehouse_fire', townhall: 'bldg_25_camp_lv4', tent: 'bldg_27_home_tent', gable_house: 'bldg_54_river_cottage_a', family_house: 'bldg_56_river_house_a',
  woodcutter: 'bldg_32_woodcutter_hut', nursery: 'bldg_33_nursery', hunter: 'bldg_34_hunter_lodge', fisher: 'bldg_35_fishing_shack', kiln: 'bldg_36_kiln',
  watchtower: 'bldg_37_watchtower', farmstead: 'bldg_38_farmstead', tannery: 'bldg_39_tannery', smokehouse: 'bldg_40_smokehouse', salt_works: 'bldg_41_salt_works',
  prospector: 'bldg_42_prospector_hut', outpost: 'bldg_43_outpost', smelter: 'bldg_44_smelter', forge: 'bldg_45_forge', pen: 'bldg_46_pen',
  quarry: 'bldg_48_stone_quarry', mine: 'bldg_49_mine', clay_pit: 'bldg_51_clay_pit', charcoal_kiln: 'bldg_52_charcoal_kiln',
  cistern: 'bldg_58_cistern',
  [PROTO.ruin]: 'bldg_59_ruin_house_a', [PROTO.home]: 'bldg_61_ruin_home_a', [PROTO.bare]: 'bldg_63_ruin_bare',
  town_home: 'bldg_61_ruin_home_a', town_water: 'bldg_64_town_water', town_kitchen: 'bldg_65_town_kitchen', town_shop: 'bldg_66_town_shop',
  sub_clinic: 'bldg_74_sub_clinic', sub_shop: 'bldg_75_sub_shop',
  town_ruin_home: 'bldg_59_ruin_house_a', town_ruin_garage: 'bldg_67_ruin_garage', town_ruin_diner: 'bldg_68_ruin_diner', town_ruin_grove: 'bldg_72_ruin_grove',
});
/** ของมีค่าจากซาก (ต้นแบบเมือง) → โมเดลใน buildings.json : คนแบก ตั้งข้างอาคารที่ติดตั้ง และหมุนดูในหน้าของที่เจอ */
export const ITEM_MODEL = Object.freeze({ pump: 'bldg_69_item_pump', dryer: 'bldg_70_item_dryer', seed: 'bldg_71_item_seed', citrus: 'bldg_73_item_citrus' });
/** ของที่ติดตั้งแล้วตั้งที่มุมหน้าอาคาร : at = จุดกลาง [x, z] หน่วยโลก · scale = ย่อจากขนาดโมเดลอาคาร · small = ชิ้นที่ของจริงเล็กกว่าชิ้นอื่น */
const ITEM_SPOT = Object.freeze({ at: [0.78, 0.74], scale: 0.95, small: Object.freeze({ seed: 0.4 }) });
export const MODELS_URL = new URL('../../assets/models/buildings.json', import.meta.url);
export const CROPS_URL = new URL('../../assets/models/crops.json', import.meta.url);
export const PROPS_URL = new URL('../../assets/models/props.json', import.meta.url);
export const RES_URL = new URL('../../assets/models/items.json', import.meta.url);

const STAGE = Object.freeze({ planned: 'planned', clearing: 'clearing', framing: 'framing', finishing: 'finishing', done: 'done' });
/** ความสูงโมเดลระหว่างก่อสร้าง (ส่วนของเต็ม) : framing เริ่ม..ถึง · finishing เริ่ม..ถึง · timber = สีไม้ดิบที่ผสมตอนยังขึ้นโครง */
const BUILD_LOOK = Object.freeze({ framing: [0.3, 0.7], finishing: [0.75, 1], timber: '#B58B55', timberMix: 0.55, damagedMul: 0.5, damagedGrey: 0.4 });
const COLOR = Object.freeze({
  wood: '#8A6238', darkWood: '#5B3E26', straw: '#CDAA5E', thatch: '#B58E45', soil: '#6E4F31', clay: '#B5744A', rock: '#8E949B', dark: '#241B14', wall: '#C9A877',
});
const SEG = Object.freeze({ round: 8, stake: 5 });

// ====================== ตัวช่วยประกอบ geometry ======================
/** geometry ที่ไม่มี index + สีเดียวทั้งก้อน · เลื่อนไปที่ at หลังหมุนรอบแกน y */
function piece(geo, hex, at = [0, 0, 0], rotY = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.rotateY(rotY);
  g.translate(...at);
  const c = new Color(hex), n = g.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  const out = new BufferGeometry();
  out.setAttribute('position', g.attributes.position);
  out.setAttribute('color', new Float32BufferAttribute(col, 3));
  return out;
}

/** รวมหลายชิ้น (position + color) เป็น geometry เดียว */
function merge(list) {
  const pos = [], col = [];
  for (const g of list) { pos.push(...g.attributes.position.array); col.push(...g.attributes.color.array); }
  const out = new BufferGeometry();
  out.setAttribute('position', new Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new Float32BufferAttribute(col, 3));
  out.computeVertexNormals();
  return out;
}

const box = (w, h, d, hex, at, rotY) => piece(new BoxGeometry(w, h, d), hex, [at[0], at[1] + h / 2, at[2]], rotY);
const cyl = (r, h, hex, at, seg = SEG.round) => piece(new CylinderGeometry(r, r, h, seg), hex, [at[0], at[1] + h / 2, at[2]]);
const cone = (r, h, hex, at, seg = SEG.round) => piece(new ConeGeometry(r, h, seg), hex, [at[0], at[1] + h / 2, at[2]]);

/** หลังคาจั่ว : สันหลังคาขนานแกน x · ฐานอยู่ที่ y = at[1] */
function gable(w, d, h, hex, at) {
  const [x, y, z] = at, a = [x - w / 2, y, z - d / 2], b = [x + w / 2, y, z - d / 2], c = [x + w / 2, y, z + d / 2], e = [x - w / 2, y, z + d / 2];
  const r1 = [x - w / 2, y + h, z], r2 = [x + w / 2, y + h, z];
  const tris = [[e, c, r2], [e, r2, r1], [b, a, r1], [b, r1, r2], [a, e, r1], [c, b, r2]];
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(tris.flat(2), 3));
  return piece(g, hex);
}

// ====================== ตัวแทนที่ยังไม่มีโมเดล ======================
const shopBox = () => [box(.84,.58,.63,COLOR.rock,[0,0,0]),box(.91,.1,.84,COLOR.clay,[0,.58,0])];
const placeholders = {
  sub_clinic: shopBox, sub_shop: shopBox,
  camp_pile: () => [cyl(0.4, 0.025, COLOR.soil, [0, 0, 0], 7)],   // กองของติดตัว = ลานดินเหยียบ (ของวางเป็นกองตาม stock แยกต่างหาก)
  campfire: () => [cyl(0.32, 0.05, COLOR.rock, [0, 0, 0])],
  tent: () => [cone(0.7, 1.0, COLOR.straw, [0, 0, 0]), box(0.26, 0.46, 0.06, COLOR.dark, [0, 0, 0.5])],
  hut: () => [cyl(0.58, 0.4, COLOR.wall, [0, 0, 0]), cone(0.78, 0.7, COLOR.thatch, [0, 0.4, 0]), box(0.22, 0.34, 0.06, COLOR.dark, [0, 0, 0.58])],
  gable_house: () => [box(1.0, 0.55, 0.75, COLOR.wall, [0, 0, 0]), gable(1.1, 0.9, 0.5, COLOR.thatch, [0, 0.55, 0]), box(0.2, 0.34, 0.06, COLOR.dark, [0, 0, 0.38])],
  [PROTO.ruin]: () => [box(0.72, 0.55, 0.6, COLOR.rock, [0, 0, 0]), gable(0.51, 0.78, 0.31, COLOR.dark, [-0.17, 0.55, 0])],
  [PROTO.home]: () => [box(0.72, 0.55, 0.6, COLOR.wall, [0, 0, 0]), gable(0.86, 0.78, 0.31, COLOR.clay, [0, 0.55, 0])],
  [PROTO.bare]: () => [box(0.8, 0.08, 0.8, COLOR.rock, [0, 0, 0]), box(0.08, 0.37, 0.08, COLOR.rock, [-0.3, 0, -0.3])],
  kiln: () => [piece(new SphereGeometry(0.62, SEG.round, 5, 0, Math.PI * 2, 0, Math.PI / 2), COLOR.clay), box(0.3, 0.24, 0.2, COLOR.dark, [0, 0, 0.52])],
  pen: () => {
    const n = SEG.round, r = 0.78, out = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, am = a + Math.PI / n, len = 2 * r * Math.sin(Math.PI / n);
      out.push(cyl(0.05, 0.42, COLOR.darkWood, [Math.cos(a) * r, 0, Math.sin(a) * r], SEG.stake));
      out.push(box(len, 0.05, 0.04, COLOR.wood, [Math.cos(am) * r * Math.cos(Math.PI / n), 0.26, Math.sin(am) * r * Math.cos(Math.PI / n)], -am - Math.PI / 2));
    }
    return out;
  },
};

/** หมุดไม้ 4 มุม (ขั้น planned) */
const stakes = () => [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]].map(([x, z]) => cyl(0.045, 0.5, COLOR.wood, [x, 0, z], SEG.stake));
/** ดินเปล่า (ขั้น clearing) */
const bareSoil = () => [cyl(0.8, 0.04, COLOR.soil, [0, 0, 0], 6), ...stakes().slice(0, 2)];

// ====================== โมเดลของเจ้าของเกม ======================
const mixHex = (c, hex, t) => { const k = new Color(hex); c.r += (k.r - c.r) * t; c.g += (k.g - c.g) * t; c.b += (k.b - c.b) * t; };

/** โมเดล → geometry : yScale ยืดความสูง (ระหว่างก่อสร้าง) · timber = ผสมสีไม้ดิบ · damaged = หม่น
 *  place(name) = รายการตัวแปลงจุด (x, y, z หน่วยโลกหลังย่อ) → [x, y, z] ของชิ้นนั้น : แต่ละตัว = หนึ่งสำเนา · [] = ไม่วาด · ไม่ส่ง place = วางตามโมเดล */
export function modelGeometry(model, { yScale = 1, timber, damaged, skip, place }) {
  const pos = [], col = [], c = new Color();
  for (const [name, part] of Object.entries(model.parts)) {
    if (name === WINDOW_GLOW || skip?.test(name)) continue;
    for (const fit of place ? place(name) : [null]) addPart(part, fit, yScale, timber, pos, col, c);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return damaged ? dull(g) : g;
}

function addPart(part, fit, yScale, timber, pos, col, c) {
  for (let i = 0; i < part.pos.length; i += 3) {
    const x = part.pos[i] * MODEL_SCALE, y = part.pos[i + 1] * MODEL_SCALE * yScale, z = part.pos[i + 2] * MODEL_SCALE;
    if (fit) pos.push(...fit(x, y, z)); else pos.push(x, y, z);
  }
  for (let i = 0; i < part.col.length; i += 3) {
    c.setRGB(part.col[i], part.col[i + 1], part.col[i + 2]);
    if (timber) mixHex(c, BUILD_LOOK.timber, BUILD_LOOK.timberMix);
    col.push(c.r, c.g, c.b);
  }
}

/** สีหม่น (อาคารเสียหาย) : ลดความสว่างและเทาลง */
function dull(g) {
  const a = g.attributes.color, c = new Color();
  for (let i = 0; i < a.count; i++) {
    c.setRGB(a.getX(i), a.getY(i), a.getZ(i));
    const grey = (c.r + c.g + c.b) / 3;
    mixHex(c, new Color(grey, grey, grey), BUILD_LOOK.damagedGrey);
    a.setXYZ(i, c.r * BUILD_LOOK.damagedMul + 0.02, c.g * BUILD_LOOK.damagedMul + 0.02, c.b * BUILD_LOOK.damagedMul + 0.02);
  }
  return g;
}

/** ความสูงเทียบของเต็มตามขั้น + progress (0..1 ของทั้งงาน) */
function heightScale(stage, progress) {
  const [lo, hi] = BUILD_LOOK[stage], t = Math.max(0, Math.min(1, progress));
  return lo + (hi - lo) * t;
}

/** ตัวแทนด้วยโค้ดของชนิดนั้นตามขั้น (ยังไม่มีโมเดล) : ระหว่างก่อสร้างยุบลงตามความสูง */
function placeholderGeometry(site) {
  const parts = placeholders[site.type] || placeholders.hut, g = merge(parts());
  if (site.stage === STAGE.framing || site.stage === STAGE.finishing) g.scale(1, heightScale(site.stage, site.progress), 1);
  return site.damaged || site.searched ? dull(g) : g;
}

/** ชนิดนี้เป็นกองไฟ (ใช้ createCampfire แทน mesh) เมื่อก่อสร้างเสร็จ */
export const isFire = (site) => site.type === 'campfire' && site.stage === STAGE.done;
/** กองไฟของหมู่บ้าน (กองไฟแยกของเซฟเก่า หรือแคมป์กลางที่เสร็จ · K8) : ใช้เว้นระยะไฟริมทาง */
export const isVillageFire = (site) => isFire(site) || (site.type === CAMP_TYPE && site.stage === STAGE.done);

/** แคมป์ค้างคืน (snap.camps) : เต็นท์ 3 หลังล้อมกองไฟ หม้อต้มกับสำรับ (กองไฟสร้างแยกด้วย createCampfire · คนที่นอนอยู่ในเต็นท์ world3d ไม่วาด) · ยังไม่โหลดโมเดล = null
 *  เจ้าของเกมสั่งเปลี่ยนจาก bldg_18_night_camp (เสื่อกับเพิง) เมื่อ 2026-12-13 */
const CAMP_MODEL = 'bldg_53_tent_camp';
/** เหมืองปล่อง : เหมืองที่ไม่มีผนังให้หันเข้า (site.face == null · วางทับสายแร่กลางที่สูง) ใช้โมเดลกว้านเหนือปล่องแทน */
const SHAFT_MODEL = 'bldg_50_mine_shaft';
/** บ้านหน้าตาแบบ b (สันขวาง) : เลือกจากเลขช่องแบบกำหนดผลได้ · ภาพอย่างเดียว sim ไม่รู้จัก */
const HOUSE_B_SALT = 11;
const HOUSE_B = Object.freeze({
  gable_house: 'bldg_55_river_cottage_b', family_house: 'bldg_57_river_house_b',
  [PROTO.ruin]: 'bldg_60_ruin_house_b', [PROTO.home]: 'bldg_62_ruin_home_b', town_home: 'bldg_62_ruin_home_b', town_ruin_home: 'bldg_60_ruin_house_b',
});
/** แคมป์กลาง 4 ระดับ (HUB · site.level) : โมเดลที่ปั้นไว้ bldg_22–25 (HOUSING ข้อ 9) */
const CAMP_LEVEL_MODEL = Object.freeze([null, 'bldg_22_camp_lv1', 'bldg_23_camp_lv2', 'bldg_24_camp_lv3', 'bldg_25_camp_lv4']);
function modelNameOf(site) {
  if (site.type === CAMP_TYPE) return CAMP_LEVEL_MODEL[site.level || 1];
  if (site.type === 'mine' && site.face == null) return SHAFT_MODEL;
  if (HOUSE_B[site.type] && tileHash(site.tile ?? 0, 0, HOUSE_B_SALT) >= 0.5) return HOUSE_B[site.type];
  return MODEL_OF[site.type];
}
const GLOW = /^fire_glow/, LAMP_GLOW = /^lamp_glow/, WINDOW_GLOW = 'win_glow';

/** จุดกึ่งกลางฐานเปลวบนเตาแคมป์ พิกัดเทียบกับฐานอาคาร หน่วยโลก */
export function fireSpot(site, models) {
  if (site.type !== CAMP_TYPE) return null;
  const part = models?.[modelNameOf(site)]?.parts?.fire_glow;
  if (!part?.pos?.length) return null;
  const [x0, y0, z0, x1, , z1] = boundsOf(part);
  return new Vector3((x0 + x1) / 2, y0, (z0 + z1) / 2).multiplyScalar(MODEL_SCALE);
}

/** เฉพาะหน้าต่างของบ้านที่พร้อมอยู่ พิกัดเทียบกับฐานอาคาร หน่วยโลก */
export function windowGeometry(site, models) {
  if (!models || site.stage !== STAGE.done || site.damaged) return null;
  const part = models[modelNameOf(site)]?.parts[WINDOW_GLOW];
  if (!part?.pos.length) return null;
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(part.pos, 3));
  return g.scale(MODEL_SCALE, MODEL_SCALE, MODEL_SCALE);
}

/** เปลวของอาคาร (เปลวแบบกองไฟ วาดโดย world3d ผ่าน createFlames) : ชิ้นของโมเดลที่ชื่อตรง part ได้เปลวหนึ่งจุด กว้าง = ความกว้างชิ้น × grow
 *  when : night = ไฟส่องสว่าง จุดตอนมืด · work = ไฟงาน ติดเมื่อมีคนทำงานอยู่ที่ช่องนั้น · front = ปากเตา (เปลวอยู่หน้าชิ้นด้าน +z ไม่จมผนัง) */
export const FLAME_WHEN = Object.freeze({ night: 'night', work: 'work' });
const NIGHT = FLAME_WHEN.night, WORK = FLAME_WHEN.work;
const SITE_FLAME = Object.freeze({
  monument: { part: /^flame_\d/, when: NIGHT, grow: 2.4 },
  watchtower: { part: GLOW, when: NIGHT, grow: 3, open: true }, storehouse: { part: GLOW, when: NIGHT, grow: 2.2, open: true },
  townhall: { part: GLOW, when: NIGHT, grow: 1.8, open: true }, outpost: { part: GLOW, when: NIGHT, grow: 3, open: true },
  tent: { part: GLOW, when: NIGHT, grow: 2.2, open: true }, gable_house: { part: GLOW, when: NIGHT, grow: 2.5, open: true }, family_house: { part: GLOW, when: NIGHT, grow: 2.5, open: true },
  [PROTO.home]: { part: GLOW, when: NIGHT, grow: 2.5, open: true }, town_home: { part: GLOW, when: NIGHT, grow: 2.5, open: true }, town_kitchen: { part: GLOW, when: NIGHT, grow: 2, open: true },
  prospector: { part: LAMP_GLOW, when: NIGHT, grow: 1.6 }, mine: { part: LAMP_GLOW, when: NIGHT, grow: 1.6 },
  smokehouse: { part: GLOW, when: WORK, grow: 2.5, open: true }, forge: { part: GLOW, when: WORK, grow: 1 },
  kiln: { part: GLOW, when: WORK, grow: 1.2, front: true }, smelter: { part: GLOW, when: WORK, grow: 1.1, front: true }, salt_works: { part: GLOW, when: WORK, grow: 1.3, front: true },
});
/** ชิ้นแสงไฟที่ไม่วาดเป็นเนื้อโมเดล : กองไฟเปิด (open) ใช้เปลวจริงแทน กลางวันจึงเหลือแค่วงหินกับฟืน · เตาถ่านใช้สีคุในเนื้อโมเดล ไม่มีเปลว */
const glowSkip = (type) => type === CAMP_TYPE ? GLOW : (SITE_FLAME[type]?.open ? SITE_FLAME[type].part : undefined);
const FLAME_FIT = Object.freeze({ lift: 0.3, out: 0.04 });   // lift = โคนเปลวสูงจากก้นชิ้น (ส่วนของความสูงชิ้น) · out = ระยะยื่นหน้าปากเตา (หน่วยโมเดล)
/** จุดเปลวของอาคารที่เสร็จแล้ว : [{ at: Vector3 (พิกัดในตัว mesh · หน่วยโลก), size, when }] */
export function siteFlames(site, models) {
  const def = SITE_FLAME[site.type], model = models && models[modelNameOf(site)];
  if (!def || !model || site.stage !== STAGE.done || site.damaged) return [];
  return Object.entries(model.parts).filter(([name]) => def.part.test(name)).map(([, part]) => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < part.pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], part.pos[i]); hi[i % 3] = Math.max(hi[i % 3], part.pos[i]); }
    const z = def.front ? hi[2] + FLAME_FIT.out : (lo[2] + hi[2]) / 2, y = lo[1] + (hi[1] - lo[1]) * FLAME_FIT.lift;
    return { at: new Vector3((lo[0] + hi[0]) / 2, y, z).multiplyScalar(MODEL_SCALE), size: (hi[0] - lo[0]) * MODEL_SCALE * def.grow, when: def.when };
  });
}
export const campGeometry = (models) => (models && models[CAMP_MODEL] ? modelGeometry(models[CAMP_MODEL], { yScale: 1 }) : null);

/** geometry ของ site หนึ่งหลัง (null = ไม่ต้องวาดอะไร) · models = ผลโหลด buildings.json + props.json (null ระหว่างยังไม่เสร็จ → ตัวแทน) · rel(x, z) = ความสูงพื้นเทียบจุดวาง (ใช้กับผืนโคลนนา · ไม่ส่ง = พื้นราบ)
 *  probe(x, z) → { rel, ok } = ตรวจพื้นรอบอาคาร (เลือกฝั่งแปลงผักข้างบ้าน · ไม่ส่ง = ฝั่ง +x) */
export function siteGeometry(site, models, rel = null, probe = null) {
  if (site.stage !== STAGE.done && site.upgradeFrom === PROTO.ruin && (site.type === PROTO.home || site.type === PROTO.bare)) {
    const ruin = siteGeometry({ ...site, type: site.upgradeFrom, stage: STAGE.done }, models);
    return merge([ruin, ...stakes()]);
  }
  if (site.stage === STAGE.planned) return merge(stakes());
  if (site.plot) return plotGround(site, rel);
  if (site.type === 'orchard') return orchardGround(site, rel);
  if (site.type === 'farm') { const g = fieldGeometry(site, site.field, rel); return site.damaged ? dull(g) : g; }
  if (site.stage === STAGE.clearing) return merge(bareSoil());
  const model = models && models[modelNameOf(site)];
  if (!model) return placeholderGeometry(site);
  const building = site.stage === STAGE.framing || site.stage === STAGE.finishing;
  const g = modelGeometry(model, { yScale: building ? heightScale(site.stage, site.progress) : 1, timber: site.stage === STAGE.framing, damaged: site.damaged || site.searched, skip: glowSkip(site.type) });
  const plot = site.garden && models[GARDEN_LOOK.model];
  const extra = [...(plot ? [gardenGeometry(site.garden, plot, gardenSide(probe))] : []), ...installedGeometry(site, models)];
  return extra.length ? merge([g, ...extra]) : g;
}

// ====================== สวนส้ม (snap.sites[].orchard · sim fields.js orchardView) ======================
/** สวนจริงปลูกเป็นแถวตรงยาวต่อกันทุกช่อง (ภาพอ้างอิงของเจ้าของเกม : สวนส้มฝาง) : แถวตามแกน x ห่างกัน row ต้นห่างกัน step (ลงตัวกับช่องหกเหลี่ยม ช่องละ 2 แถว × 4 ต้น) · strip = ดินใต้แถว [ครึ่งกว้าง, สี] · look = หญ้าแห้งในร่องและทางดินรอบแปลง
 *  wobble tilt size = เยื้อง เอียง สูงไม่เท่ากัน · young = ระยะต้นเล็กตามส่วนที่โต · stand = ที่ยืนห่างโคน [ต้นเล็ก, ต้นใหญ่, บนบันได] · ladder = [ห่างโคน, ความสูงที่ยืน] */
const ORCHARD_LOOK = Object.freeze({
  row: 0.75, step: Math.sqrt(3) / 4, strip: [0.17, '#5F6B34'], look: Object.freeze({ wild: '#B59F58', verge: Object.freeze([0.2, '#B48A58']) }),
  wobble: 0.02, tilt: 0.08, size: [0.6, 0.7], salt: 133, old: 1.9, young: [0.34, 0.7],
  stand: [0.24, 0.36, 0.5], ladder: [0.36, 0.16], grow: [0.85, 1.1],
});
/** พื้นสวน : หญ้าแห้งต่อกันเป็นผืน แถบดินใต้แนวต้นต่อเนื่องข้ามช่อง */
function orchardGround(site, rel) {
  const L = ORCHARD_LOOK, joins = site.orchard?.joins || 0, g = plotGround({ ...site, plot: { joins } }, rel, L.look), pos = [], col = [], c = new Color(L.strip[1]), edge = L.step * 2;
  const x0 = joins & 8 ? -edge : -edge * 0.84, x1 = joins & 1 ? edge : edge * 0.84, put = (x, z, k) => { pos.push(x, (rel ? rel(x, z) : 0) + 0.026, z); col.push(c.r * k, c.g * k, c.b * k); };
  for (const z of [-L.row / 2, L.row / 2]) for (let i = 0; i < 6; i++) {
    const a = x0 + ((x1 - x0) * i) / 6, b = x0 + ((x1 - x0) * (i + 1)) / 6, k = 0.92 + 0.16 * tileHash(site.tile, i, 71), w = (n) => L.strip[0] * (0.85 + 0.3 * tileHash(site.tile, n, 72)), wa = i ? w(i) : L.strip[0], wb = i < 5 ? w(i + 1) : L.strip[0];
    put(a, z - wa, k); put(a, z + wa, k); put(b, z + wb, k); put(a, z - wa, k); put(b, z + wb, k); put(b, z - wb, k);
  }
  const s = new BufferGeometry();
  s.setAttribute('position', new Float32BufferAttribute(pos, 3));
  s.setAttribute('color', new Float32BufferAttribute(col, 3));
  s.computeVertexNormals();
  return merge([g, s]);
}
const TREE_STAGE = Object.freeze({ wild: 'old', rest: 3, bloom: 4, green: 5, ripe: 6, picked: 3 }), TREE_PICKED = 3, TREE_TRIMMED = 7;
/** โมเดลของต้นที่ k ในสวน (n ต้นแรกทำเสร็จแล้ว) : [ชื่อท้าย orange_, ...] */
function treeParts(o, k, n) {
  const did = k < n;
  if (o.phase === 'dig') return did ? ['hole'] : [];
  if (o.phase === 'plant') return [did ? 0 : 'hole'];
  if (o.phase === 'young') { const at = ORCHARD_LOOK.young.findIndex((to) => o.age < to); return [at < 0 ? 2 : at, ...(o.covered || (o.task === 'cover' && did) ? ['cover'] : [])]; }
  if (o.phase === 'ripe') return [did ? TREE_PICKED : 6];
  if (o.phase === 'picked') return [did ? TREE_TRIMMED : TREE_PICKED];
  return [o.phase === 'rest' && o.trimmed ? TREE_TRIMMED : TREE_STAGE[o.phase]];
}
const orchardShared = { mat: null, geo: {} };
function treeGeo(models, name) {
  const model = models[`orange_${name}`], k = 1 / MODEL_SCALE;
  return model ? (orchardShared.geo[name] ??= modelGeometry(model, {}).scale(k, k, k)) : null;
}
/** ต้นส้มของ site หนึ่ง : update(pose, site, models, rel) วางใหม่เมื่อระยะหรือจำนวนต้นที่ทำเสร็จเปลี่ยน · workSpot(task) = ข้างต้นที่กำลังทำ (เก็บผล = บนบันได) */
export function createOrchard(scene) {
  const st = { key: '', parts: [], trees: [], o: null, pose: null }, L = ORCHARD_LOOK, up = new Object3D();
  const clear = () => { for (const m of st.parts) { scene.remove(m); m.dispose(); } st.parts = []; st.key = ''; };
  const doing = (o) => Math.min(o.n - 1, Math.floor(o.done * o.n));
  function layout(site) {
    const h = (k, s) => tileHash(site.tile, k, L.salt + s), one = site.orchard.n === 1;
    st.trees = Array.from({ length: site.orchard.n }, (_, k) => {
      const back = k > 3, i = back ? 7 - k : k, x = one ? 0 : (i - 1.5) * L.step, z = one ? 0 : (back ? 0.5 : -0.5) * L.row;   // เดินไปแถวหนึ่ง กลับอีกแถว
      return { x: x + (one ? 0 : (h(k, 1) - 0.5) * 2 * L.wobble), z: z + (one ? 0 : (h(k, 2) - 0.5) * 2 * L.wobble), rot: h(k, 3) * Math.PI * 2, lean: [(h(k, 4) - 0.5) * L.tilt, (h(k, 5) - 0.5) * L.tilt], s: (L.size[0] + (L.size[1] - L.size[0]) * h(k, 6)) * (site.orchard.old ? L.old : 1), out: one ? 0.6 : (h(k, 7) - 0.5) * 0.5 };
    });
  }
  /** จุดข้างต้น q ห่างโคน d หันหน้าเข้าหาต้น */
  const beside = (q, d) => ({ x: q.x + Math.sin(q.out) * d, z: q.z + Math.cos(q.out) * d });
  function put(list, name, q, scale, y) {
    const at = list.get(name) || [];
    up.position.set(st.pose.x + q.x, y, st.pose.z + q.z);
    up.rotation.set(q.lean?.[0] || 0, q.rot, q.lean?.[1] || 0);
    up.scale.setScalar(scale);
    up.updateMatrix();
    at.push(up.matrix.clone());
    list.set(name, at);
  }
  function draw(o, models, rel) {
    clear();
    const list = new Map(), n = Math.floor(o.done * o.n + 1e-6), ground = (q) => st.pose.y + (rel ? rel(q.x, q.z) : 0) + 0.015, sprout = o.phase === 'young' ? L.grow[0] + (L.grow[1] - L.grow[0]) * ((o.age * 3) % 1) : 1;
    st.trees.forEach((q, k) => { for (const name of treeParts(o, k, n)) put(list, name, name === 'cover' || name === 'hole' ? { ...q, lean: null } : q, name === 'hole' ? 1 : name === 'cover' ? 0.85 : q.s * sprout, ground(q)); });
    if (o.task === 'pick' && o.done > 0) { const q = st.trees[doing(o)], g = beside(q, L.ladder[0]); put(list, 'gear', { ...g, rot: q.out }, 1, ground(g)); }
    orchardShared.mat ??= new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 });
    for (const [name, at] of list) {
      const geo = treeGeo(models, name);
      if (!geo) continue;
      const m = new InstancedMesh(geo, orchardShared.mat, at.length);
      at.forEach((q, i) => m.setMatrixAt(i, q));
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      scene.add(m);
      st.parts.push(m);
    }
  }
  return {
    update(pose, site, models, rel) {
      const o = st.o = site.orchard, key = `${pose.x}|${pose.y}|${pose.z}|${o.n}|${o.phase}|${o.task}|${Math.floor(o.done * o.n + 1e-6)}|${o.done > 0}|${o.covered}|${o.trimmed}|${o.phase === 'young' ? Math.round(o.age * 30) : 0}`;
      if (!models || key === st.key) return;
      st.pose = pose;
      layout(site);
      draw(o, models, rel);
      st.key = key;
    },
    workSpot(task) {
      const o = st.o, q = o && st.pose && st.trees[doing(o)];
      if (!q || !task.startsWith('tree_')) return null;
      const high = task === 'tree_pick', small = ['dig', 'plant'].includes(o.phase) || (o.phase === 'young' && o.age < L.young[1]), p = beside(q, high ? L.stand[2] : small ? L.stand[0] : L.stand[1]);
      return { x: st.pose.x + p.x, z: st.pose.z + p.z, face: q.out + Math.PI, lift: high ? L.ladder[1] : 0 };
    },
    dispose: clear,
  };
}

const plotKey = (p) => (p ? `${p.joins}${p.worn || p.tilled ? 'b' : 'w'}` : '');
/** กุญแจสร้างใหม่ : id / ขั้น / progress ปัดเป็นขั้นหยาบ / เสียหาย / โมเดลโหลดเสร็จ / ขั้นของแปลงผัก / ระดับ / ชนิดพืช */
export const siteKey = (site, loaded) => `${site.id}|${site.type}|${site.upgradeFrom || ''}|${site.stage}|${Math.round(site.progress * 10)}|${site.damaged ? 1 : 0}|${loaded ? 1 : 0}|${site.sow ? 1 : 0}|${gardenKey(site.garden)}|${site.level || 0}|${site.field || ''}|${site.installed || ''}|${plotKey(site.plot || site.orchard)}|${site.front ?? ""}|${site.searched ? 1 : 0}`;

/** ของที่ติดตั้งแล้วข้างอาคาร · ไม่มี = [] */
function installedGeometry(site, models) {
  const model = models[ITEM_MODEL[site.installed]], { at } = ITEM_SPOT, scale = ITEM_SPOT.scale * (ITEM_SPOT.small[site.installed] || 1);
  return model ? [modelGeometry(model, {}).scale(scale, scale, scale).translate(at[0], 0, at[1])] : [];
}

// ====================== สวนผักข้างบ้านจั่ว (snap.sites[].garden · sim fields.js) ======================
/** โมเดลแปลงผัก (ดิน ขอบ ร่อง 3 แถว กอผัก crop_<แถว>_<ลำดับ> ค้างไม้เลื้อย) วางชิดผนังข้างบ้าน หมุนให้ด้านยาวขนานผนังข้าง (แกน z) ค้างอยู่ด้านหลัง
 *  at = ระยะกลางแปลงจากกลางช่องตามแกน x (ฝั่งที่พื้นราบ +x ก่อน) · scale = ย่อจากขนาดโมเดลอาคาร · minCrop = ขนาดกอตอนเพิ่งหว่าน · ripe/ripeMix = สีผสมกอผักที่สุก · vineFrom = ระยะโตที่เถาบนค้างเริ่มขึ้น
 *  probe = จุดตรวจพื้น [x, z] ของฝั่ง +x (ต้องราบและไม่ใช่ลำธาร) · stand = ที่ยืนของคนดูแล [x เทียบ at ด้านนอกแปลง, z] หันหน้าเข้าหาบ้าน (ไม่บังแปลงจากกล้อง) · clear = ครึ่งกว้าง/ครึ่งลึกที่กองของข้างอาคารต้องหลบ · keySteps = ขั้นหยาบของกุญแจ */
const GARDEN_LOOK = Object.freeze({
  model: 'bldg_03_farm_garden', at: 0.88, scale: 0.42, minCrop: 0.25, ripe: '#D9A441', ripeMix: 0.35, vineFrom: 0.4,
  probe: Object.freeze([[0.88, 0], [1.1, 0.28], [1.1, -0.28], [0.68, 0.28], [0.68, -0.28]]), stand: [0.33, 0.08], clear: [0.45, 0.6], keySteps: 12,
});
const CROP_PART = /^crop_\d+_\d+$/, FURROW_PART = /^furrow_/, VINE_PART = 'trellis_vine', CROP_EMPTY = 0, CROP_RIPE = 3;
const gardenScale = () => MODEL_SCALE * GARDEN_LOOK.scale;

/** ฝั่งของแปลง (+1 = +x · −1 = −x) : ฝั่งแรกที่จุดตรวจพื้นราบทุกจุด · ไม่มีหรือไม่ส่ง probe = +1 */
export function gardenSide(probe) {
  if (!probe) return 1;
  return [1, -1].find((side) => GARDEN_LOOK.probe.every(([x, z]) => probe(x * side, z).ok)) ?? 1;
}

/** กุญแจของแปลง (เปลี่ยนเมื่อขั้น / ระยะโตหยาบ / จำนวนกอที่เห็นเปลี่ยน) · ไม่มีแปลง = '' */
const gardenKey = (g) => (g ? `${g.crop}.${Math.round(g.grow * GARDEN_LOOK.keySteps)}.${Math.round(g.shown * GARDEN_LOOK.keySteps)}` : '');

/** จุดฐานกลางของชิ้น (ใช้ย่อกอผักลงหาโคนกอ) */
function partBase(pos) {
  let x = 0, z = 0, y = Infinity;
  for (let i = 0; i < pos.length; i += 3) { x += pos[i]; z += pos[i + 2]; y = Math.min(y, pos[i + 1]); }
  return { x: (x * 3) / pos.length, y, z: (z * 3) / pos.length };
}

/** ชิ้นที่วาดและขนาด (1 = เต็ม · 0 = ไม่วาด) : ร่องปรากฏเมื่อเริ่มหว่าน · กอผักตามลำดับแถวไม่เกินส่วนที่เห็น โตตาม grow · เถาบนค้างขึ้นเมื่อโตถึง vineFrom */
function gardenPartSize(name, g, crops) {
  const L = GARDEN_LOOK, sowing = g.crop !== CROP_EMPTY || g.shown > 0;
  if (FURROW_PART.test(name)) return sowing ? 1 : 0;
  if (name === VINE_PART) return g.grow >= L.vineFrom ? g.grow : 0;
  if (!CROP_PART.test(name)) return 1;
  return sowing && crops.indexOf(name) < Math.ceil(crops.length * g.shown) ? L.minCrop + (1 - L.minCrop) * g.grow : 0;
}

/** geometry แปลงผักข้างบ้าน (หน่วยโลก เทียบกลางช่อง) : g = snapshot garden { crop, grow, shown } · side = ฝั่งของแปลง */
function gardenGeometry(g, model, side) {
  const L = GARDEN_LOOK, S = gardenScale(), crops = Object.keys(model.parts).filter((n) => CROP_PART.test(n)).sort(), pos = [], col = [], c = new Color();
  for (const [name, part] of Object.entries(model.parts)) {
    const k = gardenPartSize(name, g, crops), b = k > 0 && k !== 1 ? partBase(part.pos) : null, ripe = g.crop === CROP_RIPE && CROP_PART.test(name);
    if (k <= 0) continue;
    for (let i = 0; i < part.pos.length; i += 3) {
      const [mx, my, mz] = b ? [b.x + (part.pos[i] - b.x) * k, b.y + (part.pos[i + 1] - b.y) * k, b.z + (part.pos[i + 2] - b.z) * k] : [part.pos[i], part.pos[i + 1], part.pos[i + 2]];
      pos.push(side * (L.at + mz * S), my * S, -mx * S);   // ด้านยาวของโมเดล (x) → แกน z ของโลก · ค้าง (+x ของโมเดล) อยู่ด้านหลัง
      c.setRGB(part.col[i], part.col[i + 1], part.col[i + 2]);
      if (ripe) mixHex(c, L.ripe, L.ripeMix);
      col.push(c.r, c.g, c.b);
    }
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new Float32BufferAttribute(col, 3));
  return out;
}

/** ที่ยืนของคนดูแลแปลง (เทียบกลางช่อง) : ขอบนอกแปลง หันเข้าแปลงและบ้าน · probe ใช้เลือกฝั่งเดียวกับภาพแปลง */
export function gardenStand(probe) {
  const side = gardenSide(probe), [dx, z] = GARDEN_LOOK.stand;
  return { x: side * (GARDEN_LOOK.at + dx), z, face: (-side * Math.PI) / 2 };
}

/** จุดนี้ (เทียบกลางช่อง) ทับแปลงผักฝั่ง side ไหม (กองของข้างอาคารหลบ) */
const onGarden = (x, z, side) => Math.abs(x - side * GARDEN_LOOK.at) < GARDEN_LOOK.clear[0] && Math.abs(z) < GARDEN_LOOK.clear[1];

// ====================== กองของข้างอาคาร (จาก site.stock) ======================
const tiered = (model) => Object.freeze({ model, tiered: true });
const flat = (model) => Object.freeze({ model, tiered: false });
/** ทรัพยากรของ sim → โมเดลกอง · tiered = มีชิ้น lv1..lv3 ซ้อนทีละระดับ · flat = กองเดียว ย่อขนาดตามจำนวน · ไม่อยู่ในตารางไม่วาด */
const pileOf = (id) => tiered('item_' + id + '_pile');
export const PILE_MODEL = Object.freeze({
  wood: pileOf('wood'), clay: pileOf('clay'), stone: pileOf('stone'), food: pileOf('food'), herb: pileOf('herb'), pottery: pileOf('pottery'), hide: pileOf('hide'),
  salt: pileOf('salt'), copper_ore: pileOf('copper'), tin_ore: pileOf('tin'), bronze: pileOf('bronze'),
  clothes: pileOf('clothes'),
  charcoal: pileOf('charcoal'), leather: pileOf('leather'), meat: pileOf('meat'), fish: pileOf('fish'), smoked: pileOf('smoked'), sapling: pileOf('sapling'), rice: pileOf('rice'),
  scrap: pileOf('tin'),
  tools: flat('prop_06_weapon_rack'), spear_wood: flat('prop_06_weapon_rack'), spear_brz: flat('prop_06_weapon_rack'),
});
/**
 * levelAt = สัดส่วนของเพดานที่ขึ้นระดับ 2 และ 3 · flatScale = ขนาดกอง prop ที่จำนวนน้อยสุด → เต็ม (เป็นขั้นตาม flatSteps) · storeCap = เพดานต่อชนิดของคลัง/กองติดตัว (อาคารเก็บรวมไม่มี outputCap)
 * slots = จุดวาง [x, z] หน่วยโลกจากกลางช่อง สลับหน้า/หลัง เว้น x = 0 หน้าอาคารไว้เป็นทางเข้า (แคมป์กลางวางรอบฐานนอกไม่ให้ทับเต็นท์และกองไฟ)
 */
const PILE = Object.freeze({
  levelAt: [1 / 3, 2 / 3], flatScale: [0.6, 1], flatSteps: 4, storeCap: 20, yawStep: 1.1,
  slots: Object.freeze([[-0.45, 0.9], [-0.45, -0.9], [0.45, 0.95], [0.45, -0.95], [1.05, 0.45], [-1.05, -0.45], [1.05, -0.45], [-1.05, 0.45]]),
});
const CAMP_TYPE = 'camp_pile';
const TIER_SKIP = Object.freeze([null, /^lv[23]$/, /^lv3$/, null]);

/** เพดานของกองต่อชนิดในอาคารนี้ */
function pileCap(site) {
  const b = siteDef(site) || BUILDINGS[site.type] || {};
  return b.outputCap ?? (b.storageCap ? PILE.storeCap : BUILD.outputCap);
}

/** ชนิด + จำนวน → ระดับ 1..3 ของกอง tiered หรือขั้นขนาด 1..flatSteps ของกอง flat */
function pileStep(entry, n, cap) {
  const r = Math.min(1, n / cap);
  if (entry.tiered) return 1 + PILE.levelAt.filter((t) => r >= t).length;
  return Math.max(1, Math.ceil(r * PILE.flatSteps));
}

/** รายการกองของ site : [{ res, entry, step }] เรียงตามชื่อ (คงที่) · ข้ามกองไฟ (มีท่อนฟืนของตัวเอง) */
function pileList(site) {
  if (isFire(site)) return [];
  const cap = pileCap(site);
  return Object.keys(site.stock || {}).sort()
    .filter((r) => site.stock[r] > 0 && PILE_MODEL[r])
    .slice(0, PILE.slots.length)
    .map((res) => ({ res, entry: PILE_MODEL[res], step: pileStep(PILE_MODEL[res], site.stock[res], cap) }));
}

/** กุญแจสร้างกองใหม่ : เปลี่ยนเฉพาะเมื่อชนิด/ระดับ/ขั้นขนาดเปลี่ยน (ว่าง = '') */
export function pileKey(site, loaded) {
  const list = pileList(site);
  return list.length ? `${loaded ? 1 : 0}|${list.map((p) => `${p.res}${p.step}`).join(',')}` : '';
}

/** กองหนึ่งกองที่จุด (sx, sz) บนพื้นสูง y ของจุดนั้น → geometry · i = ลำดับกอง (กำหนดหมุนต่างกัน) */
function onePile(p, models, i, [sx, sz], y) {
  const flatK = PILE.flatScale, model = models[p.entry.model];
  const g = p.entry.tiered
    ? modelGeometry(model, { yScale: 1, skip: TIER_SKIP[p.step] })
    : modelGeometry(model, { yScale: 1 }).scale(...Array(3).fill(flatK[0] + (flatK[1] - flatK[0]) * (p.step - 1) / (PILE.flatSteps - 1)));
  return g.rotateY(i * PILE.yawStep).translate(sx, y, sz);
}

/** จุดวางของกองถัดไป : ข้ามจุดที่ probe บอกว่าวางไม่ได้ (ลาดผา/น้ำ) หรือถูกใช้แล้ว · probe(x, z) → { rel, ok } (null = วางได้ทุกจุด ความสูง 0) */
function pickSlots(count, k, probe) {
  const out = [], used = new Set();
  for (let n = 0; n < count; n++) {
    const i = PILE.slots.findIndex(([x, z], j) => !used.has(j) && (!probe || probe(x * k, z * k).ok));
    if (i < 0) break;
    used.add(i);
    const [x, z] = PILE.slots[i];
    out.push({ at: [x * k, z * k], y: probe ? probe(x * k, z * k).rel : 0 });
  }
  return out;
}

/** geometry กองของทั้งหมดของ site (หน่วยโลก · วางที่จุดกลางช่องเหมือน siteGeometry) · ไม่มีของหรือโมเดลยังไม่โหลด = null */
export function pileGeometry(site, models, probe = null) {
  const list = models ? pileList(site).filter((p) => models[p.entry.model]) : [];
  const side = site.garden ? gardenSide(probe) : 0, free = side ? (x, z) => (onGarden(x, z, side) ? { ok: false, rel: 0 } : probe ? probe(x, z) : { ok: true, rel: 0 }) : probe;   // บ้านที่มีแปลงผัก : กองของไม่ทับแปลง
  const slots = pickSlots(list.length, 1, free);
  return slots.length ? merge(slots.map((sl, i) => onePile(list[i], models, i, sl.at, sl.y))) : null;
}

// ====================== สายแร่ที่นักหาแร่เจอ (snap.ore) ======================
/** กองแร่บนช่องที่เจอสาย : ใช้โมเดลกองชั้น lv ตามสัดส่วนที่เหลือ (หมด = ไม่วาด) · scale = ขนาดเทียบกองข้างอาคาร */
const ORE_MARK = Object.freeze({ model: { copper_ore: 'item_copper_pile', tin_ore: 'item_tin_pile' }, scale: 0.8 });

const oreStep = (v) => pileStep(tiered(''), v.left, PROSPECT.units);

/** กุญแจของจุดแร่หนึ่งจุด (สร้างใหม่เมื่อชั้นเปลี่ยน) · '' = ไม่วาด */
export function oreKey(v, loaded) {
  if (!v.left || !ORE_MARK.model[v.res]) return '';
  return `${loaded ? 1 : 0}|${v.res}|${oreStep(v)}`;
}

/** geometry กองแร่ของสายหนึ่ง (หน่วยโลก ที่กลางช่อง) · โมเดลยังไม่โหลด = null */
export function oreGeometry(v, models) {
  const model = models && models[ORE_MARK.model[v.res]];
  if (!model || !v.left) return null;
  return modelGeometry(model, { yScale: 1, skip: TIER_SKIP[oreStep(v)] }).scale(ORE_MARK.scale, ORE_MARK.scale, ORE_MARK.scale).rotateY(tileHash(v.tile, 0, 7) * Math.PI * 2);
}

// ====================== ของถือและเอฟเฟกต์ประจำงาน (นายพราน คนตกปลา คนตัดไม้ คนปลูก นักหาแร่ ผู้สูงอายุ) ======================
/** ชิ้นของถือจาก chars.json : [โมเดล, ชิ้น, จุดจับ ('center' | พิกัดโมเดล)] · เลื่อนจุดจับไปที่ origin (ไม่แก้ไฟล์โมเดล) */
const HELD = Object.freeze({
  bow: ['char_05_hunter', ['bow'], 'center'], arrow: ['char_05_hunter', ['arrow'], [0.28, 0.44, 0.01]],
  rod: ['char_06_fisher', ['rod'], [0.28, 0.43, 0.13]], fishHold: ['char_06_fisher', ['fish_hold'], 'center'], cane: ['char_09_elder', ['cane'], [0, 0, 0]],
});
/** ขวานจาก chars.json (ด้ามเอียงในโมเดล) : หมุนให้ด้ามชี้ +Y จุดจับที่ origin แบบเดียวกับ tools.json · grip = ตำแหน่งจับตามด้ามนับจากปลายล่าง · end = ส่วนปลายด้ามที่ใช้หาแนวด้าม */
const AXE = Object.freeze({ model: 'char_01_woodcutter', handle: 'axe_handle', head: 'axe_head', end: 0.2, grip: 0.12 });
const BOW = Object.freeze({ half: 0.31, back: -0.08, string: '#E8DFC8', arrowAt: 0.25 });
/** ลูกศรบิน : arc = ความโค้ง · endY = ความสูงที่ปักกวาง · missAlong/missSide = ที่ตกเลยเป้า · stuck = ก้มหัวปักดิน */
const SHOT = Object.freeze({ arc: 0.18, endY: 0.22, missY: 0.02, missAlong: 0.5, missSide: 0.35, stuck: -0.6 });
const ROD = Object.freeze({ tip: [0, 0.42, 0.93], pitch0: Math.atan2(0.42, 0.93) });
/** สายเบ็ด seg จุด · reach = ที่ตกทุ่นอยู่ส่วนนี้ของระยะถึงช่องน้ำ · near = จุดที่ปลาถูกดึงเข้าฝั่ง · arc = ความโค้งทุ่นบิน */
const LINE = Object.freeze({ seg: 18, color: '#2E2A26', sag: 0.22, taut: 0.02, hang: 0.3, reach: 0.7, near: 0.45, arc: 0.6, bob: [0.035, 0.05], splashEvery: 0.35 });
const FISH_RIG = Object.freeze({ model: 'animal_02_fish', joints: { body: { pivot: [0, 0.08, 0.04], parts: ['body'] }, tail: { parent: 'body', pivot: [0, 0.08, -0.05], parts: ['tail'] } } });
const FELL_FX = Object.freeze({ fallDur: 1.4, buck: 0.7, trunkY: 0.18, logY: 0.08, along: 0.5, chips: 8, leaves: 30, dirt: 14, crown: 1.4, front: 0.3, bits: { dig: 8, tap: 6 }, sapling: 'item_sapling_carry' });
const Z_AXIS = new Vector3(0, 0, 1), Y_AXIS = new Vector3(0, 1, 0);

/** รวมชิ้นเป็น geometry เดียว เลื่อนจุดจับไป origin */
function heldGeometry(model, names, grip) {
  const parts = names.map((n) => model.parts[n]).filter(Boolean), b = boundsOf({ pos: parts.flatMap((p) => Array.from(p.pos)) });
  const at = grip === 'center' ? [0, 1, 2].map((i) => (b[i] + b[i + 3]) / 2) : grip, pos = [], col = [];
  for (const p of parts) for (let i = 0; i < p.pos.length; i++) { pos.push(p.pos[i] - at[i % 3]); col.push(p.col[i]); }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** จุดเฉลี่ยของจุดปลายด้าม (ล่าง/บน) ของชิ้นด้าม */
function handleEnds(part) {
  const b = boundsOf(part), cut = (b[4] - b[1]) * AXE.end, lo = new Vector3(), hi = new Vector3(), v = new Vector3();
  let nl = 0, nh = 0;
  for (let i = 0; i < part.pos.length; i += 3) {
    v.set(part.pos[i], part.pos[i + 1], part.pos[i + 2]);
    if (v.y < b[1] + cut) { lo.add(v); nl += 1; } else if (v.y > b[4] - cut) { hi.add(v); nh += 1; }
  }
  return [lo.divideScalar(nl), hi.divideScalar(nh)];
}

/** โมเดลเครื่องมือ 'tool_axe' (รูปแบบเดียวกับ tools.json : ด้ามชี้ +Y จุดจับที่ origin ใบขวานยื่นไป +Z) จากชิ้นขวานของคนตัดไม้ · ไม่มีชิ้น = null */
function axeModel(chars) {
  const m = chars[AXE.model], hd = m && m.parts[AXE.handle], hh = m && m.parts[AXE.head];
  if (!hd || !hh) return null;
  const [lo, hi] = handleEnds(hd), dir = hi.clone().sub(lo), grip = lo.clone().addScaledVector(dir, AXE.grip), q = new Quaternion().setFromUnitVectors(dir.normalize(), Y_AXIS), v = new Vector3();
  const conv = (part, flip) => {
    const pos = new Float32Array(part.pos.length);
    for (let i = 0; i < pos.length; i += 3) { v.set(part.pos[i], part.pos[i + 1], part.pos[i + 2]).sub(grip).applyQuaternion(q); pos.set(flip ? [-v.x, v.y, -v.z] : [v.x, v.y, v.z], i); }
    return { pos, col: part.col };
  };
  const probe = conv(hh, false);
  let zs = 0;
  for (let i = 2; i < probe.pos.length; i += 3) zs += probe.pos[i];
  return { parts: { handle: conv(hd, zs < 0), head: conv(hh, zs < 0) } };
}

/** Mesh ของถือ (geometry ใช้ร่วมกันทุกคน ไม่ dispose ตอนลบคน) */
function heldMesh(kit, key) {
  const [model, names, grip] = HELD[key];
  if (!kit.geo.has(key)) kit.geo.set(key, heldGeometry(kit.chars[model], names, grip));
  const m = new Mesh(kit.geo.get(key), kit.mat);
  m.castShadow = true;
  m.userData.shared = true;
  return m;
}

/** ของถือที่ติดกับลำตัวของคนหนึ่งคน (สร้างครั้งแรกที่ใช้) */
function item(kit, rec, key) {
  if (!rec.gear[key]) { rec.gear[key] = heldMesh(kit, key); rec.rig.body.add(rec.gear[key]); }
  return rec.gear[key];
}

/** ของในโลก (ลูกศรบิน สาย ทุ่น ปลา กล้า) อยู่ใน Group ของคนนั้นบน scene : ลบพร้อมคน */
function worldGroup(kit, rec) {
  if (!rec.world) { rec.world = new Group(); kit.scene.add(rec.world); }
  return rec.world;
}

function worldItem(kit, rec, key, make) {
  if (!rec.gear[key]) { rec.gear[key] = make(); worldGroup(kit, rec).add(rec.gear[key]); }
  return rec.gear[key];
}

const once = (rec, key) => (rec.fired.has(key) ? false : (rec.fired.add(key), true));
const front = (rec, d, y = 0) => { const r = rec.rig.root, yaw = r.rotation.y; return { x: r.position.x + Math.sin(yaw) * d, y: r.position.y + y, z: r.position.z + Math.cos(yaw) * d }; };

// ---------- นายพราน ----------
/** ธนูในมือซ้าย (หันท้องธนูเข้าเป้าตามน้ำหนัก aimW) + สายธนูตึงจากปลายบน → จุดพาด → ปลายล่าง · คืนจุดพาด/จุดจับ (พิกัดตัว) */
function placeBow(kit, rec, aimW, draw) {
  const rig = rec.rig, bow = item(kit, rec, 'bow'), line = worldLine(rec, 'string', 3, BOW.string, rig.body);
  bow.visible = line.visible = true;
  bow.position.copy(rig.point('armL', HAND));
  bow.rotation.set(0, -Math.PI / 2 * aimW, 0);
  const tip = (k) => new Vector3(0, k * BOW.half, BOW.back).applyEuler(bow.rotation).add(bow.position), nock = tip(0).lerp(rig.point('armR', HAND), draw), arr = line.geometry.attributes.position;
  [tip(1), nock, tip(-1)].forEach((v, i) => arr.setXYZ(i, v.x, v.y, v.z));
  arr.needsUpdate = true;
  return { nock, grip: bow.position.clone() };
}

/** เส้น n จุด (ไม่ใช่ของ shared : geometry ของตัวเอง) ใต้ parent */
function worldLine(rec, key, n, color, parent) {
  if (rec.gear[key]) return rec.gear[key];
  const g = new BufferGeometry(), line = new Line(g, new LineBasicMaterial({ color }));
  g.setAttribute('position', new Float32BufferAttribute(new Float32Array(n * 3), 3));
  line.frustumCulled = false;
  parent.add(line);
  rec.gear[key] = line;
  return line;
}

/** ปล่อยลูกศร : เก็บจุดพาดในโลก + เป้า (โดน = ปักที่ช่องเป้า · พลาด = เลยเป้าไปข้างหน้า/ข้างเล็กน้อย) */
function launch(kit, rec, a, task, snap, nock) {
  const T = snap.map.tiles[a.aim], u = kit.env.unit, ax = T.px * u, az = T.py * u, from = rec.rig.body.localToWorld(nock.clone()), hit = task === 'hunt_hit';
  const len = Math.hypot(ax - from.x, az - from.z) || 1, ux = (ax - from.x) / len, uz = (az - from.z) / len;
  const ex = hit ? ax : ax + ux * SHOT.missAlong - uz * SHOT.missSide, ez = hit ? az : az + uz * SHOT.missAlong + ux * SHOT.missSide;
  const end = new Vector3(ex, kit.env.ground(snap, ex, ez) + (hit ? SHOT.endY : SHOT.missY), ez);
  const mesh = worldItem(kit, rec, 'arrowFly', () => { const m = heldMesh(kit, 'arrow'); m.scale.setScalar(MODEL_SCALE); return m; });
  rec.shot = { t0: rec.poseT0, from, end, hit, mesh };
}

/** ลูกศรที่บินอยู่ : โค้งจากจุดพาดไปเป้า · โดน = หายเมื่อถึง · พลาด = ปักดินค้างไว้ SHOT stay วินาที */
function flyArrow(rec, t) {
  const s = rec.shot;
  if (!s) return;
  const k = (t - s.t0 - HUNT_T.release) / HUNT_T.fly, kk = Math.min(1, k), arcAt = (x) => SHOT.arc * 4 * x * (1 - x);
  s.mesh.visible = k >= 0 && (s.hit ? k < 1 : k < 1 + HUNT_T.stay / HUNT_T.fly);
  if (!s.mesh.visible) return;
  const pos = s.from.clone().lerp(s.end, kk), k2 = Math.min(1, kk + 0.02), ahead = s.from.clone().lerp(s.end, k2);
  pos.y += arcAt(kk);
  ahead.y += arcAt(k2);
  const dir = k >= 1 ? s.end.clone().sub(s.from).normalize().add(new Vector3(0, SHOT.stuck, 0)).normalize() : ahead.sub(pos).normalize();
  s.mesh.position.copy(pos);
  s.mesh.quaternion.setFromUnitVectors(Z_AXIS, dir);
}

/** นายพราน : ถือธนูตลอดงานล่า · พาดลูกศร → ง้าง → เล็ง → ปล่อย (hunt_hit/miss) */
function huntGear(kit, rec, a, task, t, snap) {
  const shooting = task === 'hunt_hit' || task === 'hunt_miss', age = a.age, H = HUNT_T;
  const aimW = task === 'hunt_draw' ? span(age, ...H.nock) : shooting ? 1 - span(age, ...H.lower) : 0;
  const draw = task === 'hunt_draw' ? span(age, ...H.draw) : shooting && age < H.release ? 1 : 0;
  const { nock, grip } = placeBow(kit, rec, aimW, draw), arrow = item(kit, rec, 'arrow');
  arrow.visible = (task === 'hunt_draw' && age >= H.nock[0] + BOW.arrowAt) || (shooting && age < H.release);
  if (arrow.visible) { arrow.position.copy(nock); arrow.quaternion.setFromUnitVectors(Z_AXIS, grip.clone().sub(nock).normalize()); }
  if (shooting && a.aim != null && once(rec, 'shot')) launch(kit, rec, a, task, snap, nock);
}

// ---------- คนตกปลา ----------
/** จุดตกทุ่น W (ในช่องน้ำของ aim) กับจุดที่ปลาถูกดึงเข้าฝั่ง near · y = พื้นที่ W */
function waterSpot(kit, rec, a, snap) {
  const P = rec.rig.root.position, T = snap.map.tiles[a.aim], u = kit.env.unit, x = lerp(P.x, T.px * u, LINE.reach), z = lerp(P.z, T.py * u, LINE.reach), y = kit.env.ground(snap, x, z);
  return { W: new Vector3(x, y, z), near: new Vector3(lerp(P.x, x, LINE.near), y, lerp(P.z, z, LINE.near)) };
}

const bobberMesh = (kit) => {
  const g = new BoxGeometry(LINE.bob[0], LINE.bob[1], LINE.bob[0]), col = [], pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) col.push(...(pos.getY(i) > 0 ? [0.85, 0.12, 0.08] : [0.95, 0.93, 0.88]));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  return new Mesh(g, kit.mat);
};

/** สายเบ็ด : โค้งกำลังสองจากปลายคัน a ถึงปลายสาย b หย่อนลงตาม sag */
function drawLine(line, a, b, sag) {
  const arr = line.geometry.attributes.position, mid = a.clone().lerp(b, 0.5).add(new Vector3(0, -sag, 0));
  for (let i = 0; i < LINE.seg; i++) {
    const k = i / (LINE.seg - 1), m = 1 - k;
    arr.setXYZ(i, m * m * a.x + 2 * m * k * mid.x + k * k * b.x, m * m * a.y + 2 * m * k * mid.y + k * k * b.y, m * m * a.z + 2 * m * k * mid.z + k * k * b.z);
  }
  arr.needsUpdate = true;
}

/** ปลาที่ติดเบ็ด วางที่ p หันตาม yaw ดิ้น (ลำตัวบิด หางสะบัด) */
function wriggle(rig, p, yaw, now, pitch = 0) {
  rig.root.visible = true;
  rig.root.position.copy(p);
  rig.root.rotation.set(pitch + Math.sin(now * 23) * 0.25, yaw + Math.sin(now * 17) * 0.5, Math.sin(now * 29) * 0.3, 'YXZ');
  rig.pose({ tail: [0, Math.sin(now * 45) * 0.8, 0] });
}

/** ทุ่นบินจากปลายคันไปตกน้ำ (e = วินาทีนับจากเหวี่ยง) แล้วลอยขึ้นลง · ปลาตอดทำให้ทุ่นจมและมีวงน้ำ */
function bobberEnd(kit, rec, a, task, t, tip, sp) {
  const bob = worldItem(kit, rec, 'bob', () => bobberMesh(kit)), F = FISH_T, { W } = sp, e = task === 'fish_cast' ? a.age : a.castAge;
  bob.visible = e >= F.fly[0];
  if (!bob.visible) return { p: tip.clone().add(new Vector3(0, -LINE.hang, 0)), sag: 0 };
  const k = span(e, ...F.fly), p = tip.clone().lerp(W, k);
  if (k < 1) { p.y += LINE.arc * 4 * k * (1 - k); bob.position.copy(p); return { p, sag: 0.05 }; }
  if (once(rec, 'land')) kit.fx.ring(W.x, W.y, W.z, 0.6, t);
  const nib = task === 'fish_wait' ? nibble(a.age, a.nibOff) : 0, idx = Math.floor((a.age + a.nibOff) / F.nibble);
  if (nib > 0 && once(rec, 'nib' + idx)) kit.fx.ring(W.x, W.y, W.z, 0.45, t);
  p.set(W.x, W.y + 0.01 + Math.sin(t * 3) * 0.008 - nib * 0.035, W.z);
  bob.position.copy(p);
  return { p, sag: LINE.sag };
}

/** ปลาที่ติดเบ็ด : rig ปลาอยู่ใน Group ของโลก (root.userData.rig) ซ่อนไว้จนกว่าจะใช้ */
function hookedFish(kit, rec) {
  return worldItem(kit, rec, 'hooked', () => {
    const r = buildRig(kit.animals[FISH_RIG.model], FISH_RIG, kit.mat);
    r.root.userData.rig = r;
    return r.root;
  }).userData.rig;
}

/** ยกปลาขึ้นจากน้ำ (lift) แล้วห้อยปลายสายเข้ามือซ้าย (swing) · หลังจากนั้นปลาอยู่ในมือ (fishHold) */
function gotEnd(kit, rec, a, t, hang, near, yaw) {
  const F = FISH_T, rig = hookedFish(kit, rec), hold = item(kit, rec, 'fishHold'), k = span(a.age, ...F.lift), k2 = span(a.age, ...F.swing);
  hold.position.copy(rec.rig.point('armL', HAND));
  hold.visible = a.age >= F.swing[1];
  if (once(rec, 'lift')) kit.fx.splash(near.x, near.y, near.z, 1, t);
  if (hold.visible) { rig.root.visible = false; return { p: hang, sag: 0 }; }
  const p = near.clone().lerp(hang, k).lerp(rec.rig.body.localToWorld(hold.position.clone()), k2);
  wriggle(rig, p, yaw + Math.PI / 2, t, -1.3);
  return { p, sag: 0 };
}

/** ปลายสายตามท่า : ทุ่น (cast/wait) · ปลาติดเบ็ด (pull/got) · ปลาหลุด (lost) */
function fishEnd(kit, rec, a, task, t, tip, sp) {
  const F = FISH_T, hang = tip.clone().add(new Vector3(0, -LINE.hang, 0)), { W, near } = sp, yaw = rec.rig.root.rotation.y, hooked = hookedFish(kit, rec);
  const bob = worldItem(kit, rec, 'bob', () => bobberMesh(kit));
  hooked.root.visible = bob.visible = false;
  if (task === 'fish_cast' || task === 'fish_wait') return bobberEnd(kit, rec, a, task, t, tip, sp);
  if (task === 'fish_pull') {
    const p = W.clone().lerp(near, span(a.age, F.reel[0], 0.9));
    if (once(rec, 'sp' + Math.floor(a.age / LINE.splashEvery))) kit.fx.splash(p.x, p.y, p.z, 0.55, t);
    wriggle(hooked, p, yaw + Math.PI, t, -0.3);
    return { p, sag: LINE.taut };
  }
  if (task === 'fish_got') return gotEnd(kit, rec, a, t, hang, near, yaw);
  return lostEnd(kit, rec, a, t, { hang, sp, yaw, hooked });
}

/** ปลาหลุด : กระโดดโค้งหนีไปทางทุ่น แล้วสายห้อยว่าง */
function lostEnd(kit, rec, a, t, { hang, sp, yaw, hooked }) {
  const { W, near } = sp, k = a.age / FISH_T.escape, mid = (x) => lerp(x[0], x[1], 0.5);
  if (once(rec, 'esc')) kit.fx.splash(near.x, near.y, near.z, 1, t);
  if (k <= 1) wriggle(hooked, new Vector3(lerp(near.x, mid([near.x, W.x]), k), W.y + 0.3 * 4 * k * (1 - k), lerp(near.z, mid([near.z, W.z]), k)), yaw, t, -(1 - 2 * k) * 1.1);
  else if (once(rec, 'esc2')) kit.fx.splash(mid([near.x, W.x]), W.y, mid([near.z, W.z]), 0.8, t);
  return k < 0.4 ? { p: near.clone(), sag: 0.1 } : { p: hang, sag: 0 };
}

/** คนตกปลา : คันเบ็ดในมือขวา สายจากปลายคันถึงปลายสาย (ทุ่น/ปลา) */
function fishGear(kit, rec, a, task, t, snap) {
  const fr = fishFrame(task, a.age, a.castAge, a.nibOff), rod = item(kit, rec, 'rod'), line = worldLine(rec, 'line', LINE.seg, LINE.color, worldGroup(kit, rec));
  rod.visible = line.visible = true;
  rod.position.copy(rec.rig.point('armR', HAND));
  rod.rotation.set(-(fr.rod - ROD.pitch0), 0, 0);
  const tip = rec.rig.body.localToWorld(new Vector3(...ROD.tip).applyEuler(rod.rotation).add(rod.position));
  const end = a.aim == null ? { p: tip.clone().add(new Vector3(0, -LINE.hang, 0)), sag: 0 } : fishEnd(kit, rec, a, task, t, tip, waterSpot(kit, rec, a, snap));
  drawLine(line, tip, end.p, end.sag);
}

// ---------- คนตัดไม้ คนปลูก นักหาแร่ ผู้สูงอายุ ----------
/** ฟันถึงเป้า (ถึง hitFrac ของคาบ) : จริงครั้งเดียวต่อคาบ (salt แยกรอบใหญ่ เช่น รอบขุดของคนปลูก) */
function hitKey(rec, age, period, salt = 0) {
  const c = (age % period) / period, n = Math.floor(age / period);
  return c >= CHOP_T.hitFrac && once(rec, 'h' + salt + ':' + n);
}

/** เศษไม้ปลิวตอนฟัน/ลิดกิ่ง/ตัดท่อน · ใบและดินตอนต้นไม้กระแทกพื้น (fell_fall) · tr = ต้นไม้ที่ทำอยู่ (rec.cur.tree) */
function fellFx(kit, rec, a, task, t) {
  const tr = rec.cur && rec.cur.tree, F = FELL_FX;
  if (!tr) return;
  const log = { x: tr.x + Math.sin(tr.fall) * F.along, y: tr.y + F.logY, z: tr.z + Math.cos(tr.fall) * F.along };
  if (task === 'fell_chop' && hitKey(rec, a.age, CHOP_T.swing)) kit.fx.bits('chip', tr.x, tr.y + F.trunkY, tr.z, F.chips, t);
  else if (task === 'fell_limb' && hitKey(rec, a.age, CHOP_T.limb)) kit.fx.bits('chip', log.x, log.y, log.z, F.chips, t);
  else if (task === 'fell_buck' && hitKey(rec, a.age, F.buck)) kit.fx.bits('chip', log.x, log.y, log.z, F.chips / 2, t);
  else if (task === 'fell_fall' && a.age >= (tr.dur || F.fallDur) && once(rec, 'thud')) {   // ต้นเก่า (tr.tier) ล้มนานกว่า ยอดไกลกว่า ฝุ่นใบมากกว่า
    const reach = (tr.s || 1) * F.crown, big = 1 + (tr.tier || 0), end = { x: tr.x + Math.sin(tr.fall) * reach, z: tr.z + Math.cos(tr.fall) * reach };
    kit.fx.bits('leaf', end.x, tr.y + 0.15, end.z, F.leaves * big, t);
    kit.fx.bits('dirt', end.x, tr.y + 0.05, end.z, F.dirt * big, t);
  }
}

/** คนปลูก : ขุดด้วยจอบ (ดินกระเด็น) → คุกเข่าวางกล้า → ตบดิน วนซ้ำ · กล้าอยู่ข้างหน้าตอนวางและตบ */
function plantFx(kit, rec, a, t) {
  const c = a.age % PLANT_T.cycle, at = front(rec, FELL_FX.front, 0.02), sap = worldItem(kit, rec, 'sapling', () => {
    const m = kit.res[FELL_FX.sapling] ? buildStaticModel(kit.res[FELL_FX.sapling], kit.mat, { scale: MODEL_SCALE }) : new Group();
    m.userData.shared = true;
    return m;
  });
  sap.visible = c >= PLANT_T.dig;
  sap.position.set(at.x, at.y, at.z);
  if (c < PLANT_T.dig && hitKey(rec, c, CHOP_T.swing, Math.floor(a.age / PLANT_T.cycle))) kit.fx.bits('dirt', at.x, at.y, at.z, FELL_FX.bits.dig, t);
}

/** นักหาแร่เคาะหิน : ดินและเศษหินกระเด็นหน้าตัวทุกครั้งที่ค้อนถึง */
function tapFx(kit, rec, a, t) {
  if (!hitKey(rec, a.age, CHOP_T.tap)) return;
  const at = front(rec, FELL_FX.front, 0.02);
  kit.fx.bits('dirt', at.x, at.y, at.z, FELL_FX.bits.tap, t);
  kit.fx.bits('chip', at.x, at.y, at.z, FELL_FX.bits.tap / 2, t);
}

/** ผู้สูงอายุถือไม้เท้า : ติดกับลำตัวที่จุดเดิมในโมเดล (ปลายไม้เท้าแตะพื้น) · ยกขึ้นนิดตามก้าวตอนเดิน */
function caneGear(kit, rec, a) {
  const cane = item(kit, rec, 'cane');
  cane.visible = true;
  cane.position.y = a.pose === 'walk' ? Math.max(0, Math.sin(a.phase * 8)) * 0.04 : 0;
}

/** createWorkGear(scene, models, mat, env) → { tools, apply(rec, a, task, t, snap), draw(now) } · env = { unit, ground(snap, x, z), fx, onPersonPose?(id, position) }
 *  rec = ตัวเก็บของคนหนึ่งคน (rig, gear, world, fired, shot, cur, poseT0) จาก createActors · a.age/castAge/nibOff = อายุท่า/เวลาเหวี่ยง/เฟสปลาตอด */
export function createWorkGear(scene, models, mat, env) {
  const fx = env.fx, kit = { scene, mat, env, fx, chars: models.chars, animals: models.animals, res: models.res || {}, geo: new Map() }, axe = axeModel(models.chars);
  return {
    tools: axe ? { tool_axe: axe } : {},
    apply(rec, a, task, t, snap) {
      env.onPersonPose?.(a.id, rec.rig.root.position);
      for (const o of Object.values(rec.gear)) o.visible = false;
      if (a.cane) caneGear(kit, rec, a);
      if (task && task.startsWith('hunt_')) huntGear(kit, rec, a, task, t, snap);
      else if (task && task.startsWith('fish_')) fishGear(kit, rec, a, task, t, snap);
      else if (a.role === 'hunter' && !a.carry && (a.pose === 'walk' || a.pose === 'stand')) placeBow(kit, rec, 0, 0);
      const inHand = !!(rec.gear.bow && rec.gear.bow.visible) || !!(rec.gear.rod && rec.gear.rod.visible);
      if (task && task.startsWith('fell_')) fellFx(kit, rec, a, task, t);
      else if (task === 'plant') plantFx(kit, rec, a, t);
      else if (task === 'prospect') tapFx(kit, rec, a, t);
      flyArrow(rec, t);
      return inHand;
    },
    draw: (now) => fx.draw(now),
  };
}

// ====================== ของที่เจอ หมุนดูได้ (หน้าเต็มจอ · ต้นแบบเมือง) ======================
const VIEWER = Object.freeze({ fov: 32, dist: 4.3, lookY: 0.78, height: 1.35, spin: 0.5, drag: 0.01, pixelRatio: 2, small: Object.freeze({ seed: 0.6 }) });
/** viewItem(canvas, item) → dispose() : โมเดลของชิ้นเดียวหมุนช้า ๆ ลากนิ้วหรือเมาส์หมุนเองได้ · โหลดโมเดลเอง */
export function viewItem(canvas, item) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true }), scene = new Scene(), camera = new PerspectiveCamera(VIEWER.fov, 1, 0.1, 20), sun = new DirectionalLight('#FFF1D6', 2.6);
  const st = { mesh: null, drag: null, raf: 0, last: performance.now(), dead: false };
  sun.position.set(2.5, 4, 3);
  scene.add(new AmbientLight('#DDE6F0', 1.5), sun);
  camera.position.set(0, VIEWER.lookY + VIEWER.height, VIEWER.dist);
  camera.lookAt(0, VIEWER.lookY, 0);
  fetch(MODELS_URL).then((r) => r.json()).then((models) => {
    if (st.dead) return;
    st.mesh = new Mesh(modelGeometry(models[ITEM_MODEL[item]], {}).scale(1 / MODEL_SCALE, 1 / MODEL_SCALE, 1 / MODEL_SCALE), new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true }));
    const small = VIEWER.small[item] || 1;
    st.mesh.scale.setScalar(small);
    st.mesh.position.y = VIEWER.lookY * (1 - small);
    scene.add(st.mesh);
  }).catch((err) => console.warn('item model', err));
  canvas.addEventListener('pointerdown', (e) => { st.drag = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (st.drag === null || !st.mesh) return; st.mesh.rotation.y += (e.clientX - st.drag) * VIEWER.drag; st.drag = e.clientX; });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { st.drag = null; });
  function draw(now) {
    const w = canvas.clientWidth, h = canvas.clientHeight, dt = Math.min(0.1, (now - st.last) / 1000);
    st.last = now;
    st.raf = requestAnimationFrame(draw);
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(VIEWER.pixelRatio, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (st.mesh && st.drag === null) st.mesh.rotation.y += dt * VIEWER.spin;
    renderer.render(scene, camera);
  }
  st.raf = requestAnimationFrame(draw);
  return () => { st.dead = true; cancelAnimationFrame(st.raf); st.mesh?.geometry.dispose(); st.mesh?.material.dispose(); renderer.dispose(); renderer.forceContextLoss(); };
}

// ซากยานพาหนะและเสาไฟชิดขอบถนน เว้นกลางช่องสำหรับทีมสำรวจ
const STREET = Object.freeze({ car:'bldg_76_sub_car', bus:'bldg_79_sub_bus', lamp:'bldg_77_sub_lamp', sign:'bldg_78_sub_sign', grass:['#90AA43','#557437','#709336'] });
export function streetSign(models) {
  const geo = modelGeometry(models[STREET.sign], {}), color = geo.attributes.color;
  for (let i = 0; i < color.count; i++) if (color.getX(i) > .9) color.setXYZ(i, 1.85, 1.26, .06);   // แผ่นป้ายสีขาวเป็นเหลืองสด ให้เด่นที่สุดริมหมอก
  return geo;
}
export function streetFurniture(edges, models, center, height) {
  const parts = [];
  for (const { t,k,yaw } of edges) {
    const [cx,cz] = center(t), rnd = salt => tileHash(t.x,t.y,salt), side = rnd(173)<.5 ? -1 : 1;
    const spot = (x,z) => [x,height(t,x,z)+.014,z], at = (r,d) => spot(cx+r*Math.cos(yaw)+d*Math.sin(yaw), cz-r*Math.sin(yaw)+d*Math.cos(yaw));
    const place = (name,r,d,angle) => parts.push(modelGeometry(models[name],{}).rotateY(angle).translate(...at(r,d)));
    if (k%3===0) place(k===3 ? STREET.bus : STREET.car,side*.394,.09,yaw+(rnd(94)-.5)*.41);
    if (k%2===0) place(STREET.lamp,-side*.68,-.32,yaw+(side<0 ? Math.PI : 0));
    for (let i=0;i<8;i++) {
      parts.push(cone(.064+rnd(i)*.094,.12+rnd(37+i)*.21,STREET.grass[i%3],at((i%2 ? 1 : -1)*(.52+rnd(9+i)*.22),1.39*(rnd(i+22)-.5)),5));
    }
  }
  return merge(parts);
}

// ====================== ถนนทรุด : ถนนเก่าข้ามเนิน = ดินถล่มเป็นทางลาด · จุดที่มีราวเหล็กบนทางราบ = หลุมดินกลางถนน ======================
/** lip = ขอบเนินห่างกลางช่องบน (สัดส่วนของระยะถึงช่องถัดไป) · half = ครึ่งความกว้างทาง · reach = ห่างแนวกลางไม่เกินนี้ถือว่าอยู่บนทางลาด · flare = เชิงดินผายออก [น้อยสุด, บวกสุ่ม] · cuts = หั่นตามยาวกี่ท่อน · flat = ครึ่งความยาวหลุมบนทางราบ · rail = [สูง, หนา, แผ่นสูง] · stub = ตอเสาหลังรื้อ */
const SLUMP = Object.freeze({ lip: 0.28, half: 0.5, reach: 0.7, flare: [0.22, 0.34], cuts: 5, flat: 0.72, rail: [0.34, 0.05, 0.11], stub: 0.07, post: 0.065, posts: 5,
  dirt: ['#7A5636', '#8A6440', '#6B4A2E'], edge: ['#5E6B34', '#6F5A34'], slab: ['#55585C', '#63666A'], rust: ['#A65A32', '#8C4A2C'], iron: '#6E5A4E' });
/** จุดถนนทรุดที่เห็นแล้วทุกจุด : [{ a, b : ปลายบน ปลายล่าง [x, y, z], flat, rail : มีราวเหล็ก, seed }] · slump = ช่องที่มีราวเหล็ก · height(t, x, z) = ความสูงพื้น */
export function roadSlumps(tiles, visible, center, height, slump) {
  const out = [], mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), at = (t, x, z) => [x, height(t, x, z), z];
  tiles.forEach((p, i) => {
    const q = tiles[i + 1];
    if (!q || p.h === q.h || !visible(p.idx) || !visible(q.idx)) return;
    const [hi, lo] = p.h > q.h ? [p, q] : [q, p];
    out.push({ a: at(hi, ...mix(center(hi), center(lo), SLUMP.lip)), b: at(lo, ...center(lo)), flat: false, rail: lo.idx === slump && !out.some((s) => s.rail), seed: lo.idx });
  });
  const k = tiles.findIndex((t) => t.idx === slump), t = tiles[k];
  if (!t || !visible(slump) || out.some((s) => s.rail)) return out;
  const [x, z] = center(t), from = center(tiles[k - 1] || t), to = center(tiles[k + 1] || t), yaw = Math.atan2(to[0] - from[0], to[1] - from[1]), dx = Math.sin(yaw) * SLUMP.flat, dz = Math.cos(yaw) * SLUMP.flat;
  return [...out, { a: at(t, x - dx, z - dz), b: at(t, x + dx, z + dz), flat: true, rail: true, seed: t.idx }];
}
/** ที่จุด (x, z) : y = ความสูงทางลาด (ทางราบหรือนอกจุดทรุด = null) · torn = ยางมะตอยแตกหาย */
export function slumpAt(slumps, x, z) {
  for (const { a, b, flat } of slumps) {
    const dx = b[0] - a[0], dz = b[2] - a[2], k = ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz), d = Math.hypot(a[0] + dx * k - x, a[2] + dz * k - z);
    if (k > -0.02 && k < 1.02 && d < SLUMP.reach) return { y: flat ? null : a[1] + (b[1] - a[1]) * k, torn: true };
  }
  return { y: null, torn: false };
}
/** คานจากจุด p ถึง q กว้าง w สูง h */
function beam(p, q, w, h, hex) {
  const flat = Math.hypot(q[0] - p[0], q[2] - p[2]), g = new BoxGeometry(w, h, Math.hypot(flat, q[1] - p[1]) + w).rotateX(-Math.atan2(q[1] - p[1], flat));
  return piece(g, hex, [0, 1, 2].map((i) => (p[i] + q[i]) / 2), Math.atan2(q[0] - p[0], q[2] - p[2]));
}
function quad(a, b, c, d, hex) {
  const up = (c[0] - a[0]) * (b[2] - d[2]) - (c[2] - a[2]) * (b[0] - d[0]) > 0, g = new BufferGeometry();   // หงายขึ้นเสมอ
  g.setAttribute('position', new Float32BufferAttribute((up ? [a, b, c, a, c, d] : [a, c, b, a, d, c]).flat(), 3));
  return piece(g, hex);
}
/** ผิวดินของจุดทรุด : หน้าตัดแต่ละท่อน = เชิงซ้าย ไหล่ซ้าย ไหล่ขวา เชิงขวา */
function slumpDirt({ flat }, rnd, at, ground) {
  const S = SLUMP, rows = Array.from({ length: S.cuts + 1 }, (_, i) => {
    const k = i / S.cuts, wide = flat ? Math.sin(Math.PI * (0.1 + 0.8 * k)) * (0.9 + rnd(i) * 0.25) : 1;
    const foot = (s) => { const p = at(k, s * wide * (S.half + (flat ? 0.1 : S.flare[0] + rnd(i * 2 + (s > 0)) * S.flare[1]))); return [p[0], flat ? p[1] + 0.006 : Math.min(p[1], ground(p[0], p[2])) - 0.03, p[2]]; };
    const top = (s) => { const p = at(k, s * wide * S.half * (flat ? 0.62 : 1)); return [p[0], p[1] + (flat ? 0.011 : 0.004), p[2]]; };
    return [foot(-1), top(-1), top(1), foot(1)];
  });
  return rows.slice(1).flatMap((r, i) => [0, 1, 2].map((j) => quad(rows[i][j], rows[i][j + 1], r[j + 1], r[j], j === 1 ? S.dirt[(i + (flat ? 2 : 0)) % 3] : flat ? S.dirt[i % 2] : S.edge[(i + j) % 2])));
}
/** แผ่นยางมะตอยแตกเอียงค้างริมทาง */
function slumpSlabs(rnd, at) {
  return [[0.12, -0.42], [0.35, 0.46], [0.62, -0.5], [0.86, 0.4], [0.5, 0.56]].map(([k, s], i) => {
    const g = new BoxGeometry(0.2 + rnd(i + 20) * 0.16, 0.05, 0.17 + rnd(i + 30) * 0.12).rotateZ((rnd(i + 40) - 0.5) * 0.7).rotateX((rnd(i + 50) - 0.5) * 0.7), p = at(k, s);
    return piece(g, SLUMP.slab[i % 2], [p[0], p[1] + 0.05, p[2]], rnd(i + 60) * 3);
  });
}
const slumpRnd = ({ seed }) => (k) => tileHash(seed, k, 83), railSide = (rnd) => (rnd(70) < 0.5 ? -1 : 1);
/** ที่ยืนของคนรื้อราว : ริมราวด้านใน หันหน้าเข้าราว · nth = คนที่เท่าไรที่อยู่ตรงนั้น */
export function railStand(slump, nth) {
  const { a, b } = slump, yaw = Math.atan2(b[0] - a[0], b[2] - a[2]), side = railSide(slumpRnd(slump)), s = side * SLUMP.half * 0.66, k = nth % 2 ? 0.28 : 0.72;
  return { x: a[0] + (b[0] - a[0]) * k + Math.cos(yaw) * s, z: a[2] + (b[2] - a[2]) * k - Math.sin(yaw) * s, face: yaw + (side * Math.PI) / 2 };
}
/** ราวเหล็กสนิมคดข้างเดียว · รื้อแล้ว = เหลือตอเสา */
function slumpRail(rnd, at, stripped) {
  const S = SLUMP, [tall, thick, plate] = S.rail, n = S.posts - 1, side = railSide(rnd), out = [];
  const spots = Array.from({ length: S.posts }, (_, i) => { const bend = Math.sin((Math.PI * i) / n); return { foot: at(-0.12 + (1.24 * i) / n, side * (S.half + 0.14 + bend * 0.07)), drop: bend * (0.06 + rnd(71) * 0.08) }; });
  spots.forEach(({ foot: [x, y, z], drop }, i) => {
    out.push(box(S.post, stripped ? S.stub : tall - drop, S.post, S.iron, [x, y - 0.02, z]));
    const next = spots[i + 1];
    if (next && !stripped) out.push(beam([x, y + tall - drop - plate / 2, z], [next.foot[0], next.foot[1] + tall - next.drop - plate / 2, next.foot[2]], thick, plate, S.rust[i % 2]));
  });
  return out;
}
/** โครงจุดทรุดหนึ่งจุด · ground(x, z) = ความสูงพื้นจริง · stripped = รื้อราวไปแล้ว */
export function slumpGeometry(slump, ground, stripped) {
  const { a, b, flat, rail } = slump, yaw = Math.atan2(b[0] - a[0], b[2] - a[2]), rnd = slumpRnd(slump);
  const at = (k, s) => { const x = a[0] + (b[0] - a[0]) * k + Math.cos(yaw) * s, z = a[2] + (b[2] - a[2]) * k - Math.sin(yaw) * s; return [x, k < 0 || k > 1 || flat ? ground(x, z) : a[1] + (b[1] - a[1]) * k, z]; };
  return merge([...slumpDirt(slump, rnd, at, ground), ...slumpSlabs(rnd, at), ...(rail ? slumpRail(rnd, at, stripped) : [])]);
}
