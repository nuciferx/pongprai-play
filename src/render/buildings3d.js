// buildings3d.js — แปลง site หนึ่งหลังเป็น geometry เดียว (สีต่อ vertex ใช้กับ propMat) : โมเดลของเจ้าของเกม หรือตัวแทนที่สร้างด้วยโค้ด
// ไม่รู้จัก scene / กล้อง / sim · รับ { type, stage, progress, damaged } คืน geometry (หน่วยโลก · ฐานอยู่ที่ y = 0 · กลางช่องอยู่ที่ x = z = 0)
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DodecahedronGeometry, DynamicDrawUsage, Euler,
  Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Line, LineBasicMaterial, MeshStandardMaterial, Object3D, Matrix4, Mesh, NormalBlending, PointLight, Quaternion, ShaderMaterial, SphereGeometry, Vector3,
} from '../../vendor/three.module.js';
import { BUILD, BUILDINGS, FARM_SOW, PROSPECT } from '../sim/gameDb.js';
import { tileHash } from '../sim/map.js';
import { CHOP_T, FISH_T, HAND, HUNT_T, MODEL_SCALE, PLANT_T, boundsOf, buildRig, buildStaticModel, fishFrame, lerp, nibble, span } from './rig3d.js';

/** ชนิดอาคารใน sim → ชื่อโมเดลใน buildings.json (ที่เดียว) · ชนิดที่ไม่มีที่นี่ใช้ตัวแทนด้วยโค้ด · farm ไม่ใช้โมเดล (วาดเป็นผืนโคลน + กอข้าว) */
export const MODEL_OF = Object.freeze({
  storehouse: 'bldg_06_storehouse', watchtower: 'bldg_07_watchtower', outpost: 'bldg_08_outpost', stone_wall: 'bldg_09_stone_wall',
  bridge: 'bldg_10_bridge', smelter: 'bldg_01_smelter', monument: 'bldg_11_monument',
  tent: 'bldg_01_straw_tent', gable_house: 'bldg_03_gable_house', kiln: 'bldg_04_kiln',   // ชุดต้นเกม (2026-12-09)
  woodcutter: 'bldg_05_woodcutter_hut', nursery: 'bldg_06_nursery', clay_pit: 'bldg_07_clay_pit', quarry: 'bldg_08_stone_quarry',
  hunter: 'bldg_09_hunter_lodge', fisher: 'bldg_10_fishing_shack', smokehouse: 'bldg_05_smokehouse', forge: 'bldg_02_forge',   // townhall ยังไม่มีโมเดล ใช้ตัวแทน
  charcoal_kiln: 'bldg_11_charcoal_kiln', tannery: 'bldg_12_tannery', prospector: 'bldg_13_prospector_hut',   // ชุดของเจ้าของเกม (2026-12-09)
  cliff_scaffold: 'bldg_15_cliff_scaffold', salt_lick: 'bldg_16_salt_lick', mine: 'bldg_17_mine',   // ปั้นจาก tools/art/buildingModels.mjs
});
export const MODELS_URL = new URL('../../assets/models/buildings.json', import.meta.url);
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
const placeholders = {
  camp_pile: () => [cyl(0.4, 0.025, COLOR.soil, [0, 0, 0], 7)],   // กองของติดตัว = ลานดินเหยียบ (ของวางเป็นกองตาม stock แยกต่างหาก)
  campfire: () => [cyl(0.32, 0.05, COLOR.rock, [0, 0, 0])],
  tent: () => [cone(0.7, 1.0, COLOR.straw, [0, 0, 0]), box(0.26, 0.46, 0.06, COLOR.dark, [0, 0, 0.5])],
  hut: () => [cyl(0.58, 0.4, COLOR.wall, [0, 0, 0]), cone(0.78, 0.7, COLOR.thatch, [0, 0.4, 0]), box(0.22, 0.34, 0.06, COLOR.dark, [0, 0, 0.58])],
  gable_house: () => [box(1.0, 0.55, 0.75, COLOR.wall, [0, 0, 0]), gable(1.1, 0.9, 0.5, COLOR.thatch, [0, 0.55, 0]), box(0.2, 0.34, 0.06, COLOR.dark, [0, 0, 0.38])],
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

/** โมเดล → geometry : yScale ยืดความสูง (ระหว่างก่อสร้าง) · timber = ผสมสีไม้ดิบ · damaged = หม่น */
function modelGeometry(model, { yScale, timber, damaged, skip }) {
  const pos = [], col = [], c = new Color();
  for (const [name, part] of Object.entries(model.parts)) {
    if (skip && skip.test(name)) continue;
    for (let i = 0; i < part.pos.length; i += 3) pos.push(part.pos[i] * MODEL_SCALE, part.pos[i + 1] * MODEL_SCALE * yScale, part.pos[i + 2] * MODEL_SCALE);
    for (let i = 0; i < part.col.length; i += 3) {
      c.setRGB(part.col[i], part.col[i + 1], part.col[i + 2]);
      if (timber) mixHex(c, BUILD_LOOK.timber, BUILD_LOOK.timberMix);
      col.push(c.r, c.g, c.b);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return damaged ? dull(g) : g;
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
  return site.damaged ? dull(g) : g;
}

/** ชนิดนี้เป็นกองไฟ (ใช้ createCampfire แทน mesh) เมื่อก่อสร้างเสร็จ */
export const isFire = (site) => site.type === 'campfire' && site.stage === STAGE.done;

/** แคมป์ค้างคืน (snap.camps) : เสื่อและเพิงรอบกองไฟ (กองไฟสร้างแยกด้วย createCampfire) · ยังไม่โหลดโมเดล = null */
const CAMP_MODEL = 'bldg_18_night_camp';
/** เหมืองปล่อง : เหมืองที่ไม่มีผนังให้หันเข้า (site.face == null · วางทับสายแร่กลางที่สูง) ใช้โมเดลกว้านเหนือปล่องแทน */
const SHAFT_MODEL = 'bldg_19_mine_shaft';
const modelNameOf = (site) => (site.type === 'mine' && site.face == null ? SHAFT_MODEL : MODEL_OF[site.type]);
export const campGeometry = (models) => (models && models[CAMP_MODEL] ? modelGeometry(models[CAMP_MODEL], { yScale: 1 }) : null);

/** geometry ของ site หนึ่งหลัง (null = ไม่ต้องวาดอะไร) · models = ผลโหลด buildings.json + props.json (null ระหว่างยังไม่เสร็จ → ตัวแทน) · rel(x, z) = ความสูงพื้นเทียบจุดวาง (ใช้กับผืนโคลนนา · ไม่ส่ง = พื้นราบ) */
export function siteGeometry(site, models, rel = null) {
  if (site.stage === STAGE.planned) return merge(stakes());
  if (site.type === 'farm') return mudGeometry(site, rel);
  if (site.stage === STAGE.clearing) return merge(bareSoil());
  const model = models && models[modelNameOf(site)];
  if (!model) return placeholderGeometry(site);
  const building = site.stage === STAGE.framing || site.stage === STAGE.finishing;
  return modelGeometry(model, { yScale: building ? heightScale(site.stage, site.progress) : 1, timber: site.stage === STAGE.framing, damaged: site.damaged });
}

/** กุญแจสร้างใหม่ : เปลี่ยนเมื่อ id / ขั้น / progress ปัดเป็นขั้นหยาบ / เสียหาย / โมเดลโหลดเสร็จ */
export const siteKey = (site, loaded) => `${site.id}|${site.stage}|${Math.round(site.progress * 10)}|${site.damaged ? 1 : 0}|${loaded ? 1 : 0}|${site.sow ? 1 : 0}`;

// ====================== กองของข้างอาคาร (จาก site.stock) ======================
const tiered = (model) => Object.freeze({ model, tiered: true });
const flat = (model) => Object.freeze({ model, tiered: false });
/** ทรัพยากรของ sim → โมเดลกอง · tiered = มีชิ้น lv1..lv3 ซ้อนทีละระดับ · flat = กองเดียว ย่อขนาดตามจำนวน · ไม่อยู่ในตารางไม่วาด */
const pileOf = (id) => tiered('item_' + id + '_pile');
export const PILE_MODEL = Object.freeze({
  wood: pileOf('wood'), clay: pileOf('clay'), stone: pileOf('stone'), food: pileOf('food'), herb: pileOf('herb'), pottery: pileOf('pottery'), hide: pileOf('hide'),
  salt: pileOf('salt'), copper_ore: pileOf('copper'), tin_ore: pileOf('tin'), bronze: pileOf('bronze'),
  charcoal: pileOf('charcoal'), leather: pileOf('leather'), meat: pileOf('meat'), fish: pileOf('fish'), smoked: pileOf('smoked'), sapling: pileOf('sapling'), rice: pileOf('rice'),
  spear_wood: flat('prop_06_weapon_rack'), spear_brz: flat('prop_06_weapon_rack'),
});
/**
 * levelAt = สัดส่วนของเพดานที่ขึ้นระดับ 2 และ 3 · flatScale = ขนาดกอง prop ที่จำนวนน้อยสุด → เต็ม (เป็นขั้นตาม flatSteps) · storeCap = เพดานต่อชนิดของคลัง/กองติดตัว (อาคารเก็บรวมไม่มี outputCap)
 * slots = จุดวาง [x, z] หน่วยโลกจากกลางช่อง สลับหน้า/หลัง เว้น x = 0 หน้าอาคารไว้เป็นทางเข้า · campScale = กองติดตัวไม่มีตัวอาคาร วางชิดกลางช่อง
 */
const PILE = Object.freeze({
  levelAt: [1 / 3, 2 / 3], flatScale: [0.6, 1], flatSteps: 4, storeCap: 20, campScale: 0.5, yawStep: 1.1,
  slots: Object.freeze([[-0.45, 0.9], [-0.45, -0.9], [0.45, 0.95], [0.45, -0.95], [1.05, 0.45], [-1.05, -0.45], [1.05, -0.45], [-1.05, 0.45]]),
});
const CAMP_TYPE = 'camp_pile';
const TIER_SKIP = Object.freeze([null, /^lv[23]$/, /^lv3$/, null]);

/** เพดานของกองต่อชนิดในอาคารนี้ */
function pileCap(type) {
  const b = BUILDINGS[type] || {};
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
  const cap = pileCap(site.type);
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
  const slots = pickSlots(list.length, site.type === CAMP_TYPE ? PILE.campScale : 1, probe);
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

// ====================== นาข้าว : ผืนโคลนขอบไม่เรียบ + กอข้าวที่หว่าน (H7) ======================
/** fit = หดระยะ ox oy (หน่วยผัง × unit) · lift = ความสูงกอเหนือพื้น · ripeCrop = ค่า crop ที่หมายถึงสุก · extra = กอบริวารต่อจุดหว่าน [ระยะ, ขนาด] · inner = ขอบเขตที่กอต้องอยู่ในโคลน (ส่วนของขอบ) · spread = ขยายการกระจายกอออกจากกลาง · colorCurve = ยกกำลังของ grow ตอนผสมสี (ครึ่งทางยังเขียว) */
const SOW_VIEW = Object.freeze({
  fit: 0.65, lift: 0.02, unit: Math.sqrt(3), ripeCrop: 3, growStep: 50, young: '#A8D46A', gold: '#E6C84E', minScale: 0.12, blade: [0.014, 0.2, 3], blades: 5, tilt: [0.05, 0.38],
  extra: Object.freeze([[0.09, 0.8], [0.075, 0.68]]), inner: 0.92, spread: 1.25, colorCurve: 2,
});
/** ผืนโคลน : rim = จำนวนจุดขอบ · pad = ขยายเกินรัศมีหว่าน · waves = [ความถี่, แอมพลิจูด] ของขอบ · grow = สัดส่วนผืนตามขั้นก่อสร้าง [เริ่ม, ถึง] · ring = วงกลางที่ยกตามพื้น */
const MUD = Object.freeze({
  rim: 40, pad: 1.12, lift: 0.02, ring: 0.55, color: '#6E5A3C', wet: '#54432B', rimColor: '#5E4A31', waves: [[3, 0.16], [5, 0.09]], salt: 71,
  grow: Object.freeze({ clearing: [0.3, 0.5], framing: [0.5, 0.75], finishing: [0.75, 1] }),
});
const TWO_PI = Math.PI * 2;
const mudPhase = (id) => tileHash(Number(id) || 0, 7, MUD.salt) * TWO_PI;
/** รัศมีขอบนาที่มุม a (หน่วยโลก) : คลื่นต่ำ ๆ สองชั้น เฟสต่างกันตาม id ของ site */
const mudEdge = (a, phase) => FARM_SOW.radius * SOW_VIEW.unit * SOW_VIEW.fit * MUD.pad * (1 + MUD.waves.reduce((sum, [k, amp], i) => sum + amp * Math.sin(k * a + phase * (i + 1) + i), 0));

/** ผืนโคลนของนา : พัดสามเหลี่ยมสองวงจากกลางไปขอบ · ขยายตามขั้นก่อสร้าง (done = เต็ม) · สีต่อ vertex (กลางเข้ม ขอบหม่น) */
function mudGeometry(site, rel) {
  const range = MUD.grow[site.stage], k = range ? range[0] + (range[1] - range[0]) * Math.max(0, Math.min(1, site.progress)) : 1, phase = mudPhase(site.id);
  const at = (a, f) => { const r = mudEdge(a, phase) * k * f, x = Math.cos(a) * r, z = Math.sin(a) * r; return [x, (rel ? rel(x, z) : 0) + MUD.lift, z]; };
  const ang = (i) => (i / MUD.rim) * TWO_PI, pos = [], col = [], c = [new Color(MUD.wet), new Color(MUD.color), new Color(MUD.rimColor)];
  const tri = (p, q, r, cs) => { pos.push(...p, ...q, ...r); cs.forEach((cc) => col.push(cc.r, cc.g, cc.b)); };
  const mid = [0, (rel ? rel(0, 0) : 0) + MUD.lift, 0];
  for (let i = 0; i < MUD.rim; i++) {
    const a = ang(i), b = ang(i + 1);
    tri(mid, at(b, MUD.ring), at(a, MUD.ring), [c[0], c[1], c[1]]);
    tri(at(a, MUD.ring), at(b, MUD.ring), at(b, 1), [c[1], c[1], c[2]]);
    tri(at(a, MUD.ring), at(b, 1), at(a, 1), [c[1], c[2], c[2]]);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return site.damaged ? dull(g) : g;
}

/** กอข้าว : ใบแหลม 5 ใบเอนออกรอบโคน รวมเป็น geometry เดียว */
function clumpGeometry() {
  const pos = [], m = new Matrix4(), q = new Quaternion(), [r, h, seg] = SOW_VIEW.blade;
  for (let i = 0; i < SOW_VIEW.blades; i++) {
    const g = new ConeGeometry(r, h, seg).toNonIndexed(), a = (i / SOW_VIEW.blades) * Math.PI * 2;
    g.translate(0, h / 2, 0);
    q.setFromAxisAngle(new Vector3(Math.cos(a + Math.PI / 2), 0, Math.sin(a + Math.PI / 2)), i === 0 ? SOW_VIEW.tilt[0] : SOW_VIEW.tilt[1]);
    g.applyMatrix4(m.makeRotationFromQuaternion(q));
    pos.push(...g.attributes.position.array);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

let sowShared = null;
const sowParts = () => (sowShared ??= { geo: clumpGeometry(), mat: new MeshStandardMaterial({ flatShading: true, roughness: 0.85 }), tmp: new Object3D(), young: new Color(SOW_VIEW.young), gold: new Color(SOW_VIEW.gold), col: new Color() });

/** จุดหว่านหนึ่งจุด → กอหลัก + กอบริวาร (ตำแหน่ง/ขนาดสัมพัทธ์) · ดึงเข้าในขอบโคลนไม่ให้กอหลุดผืน */
function clumpsOf([ox, oy, size], i, phase) {
  const u = SOW_VIEW.unit * SOW_VIEW.fit, a = Math.atan2(oy, ox), reach = Math.min(Math.hypot(ox, oy) * u * SOW_VIEW.spread, mudEdge(a, phase) * SOW_VIEW.inner), x = Math.cos(a) * reach, z = Math.sin(a) * reach;
  const out = [{ x, z, s: size, rot: (i * 2.399) % TWO_PI }];
  SOW_VIEW.extra.forEach(([d, k], j) => { const b = i * 2.399 + (j + 1) * 2.1; out.push({ x: x + Math.cos(b) * d, z: z + Math.sin(b) * d, s: size * k, rot: b * 1.7 }); });
  return out;
}

/** นาข้าวของ site หนึ่ง : สร้าง mesh ครั้งเดียว · update(pose, sow, crop, id, rel) ทำงานเฉพาะเมื่อกุญแจเปลี่ยน · คืน { update, dispose } */
export function createSowField(scene) {
  const P = sowParts(), per = 1 + SOW_VIEW.extra.length, mesh = new InstancedMesh(P.geo, P.mat, FARM_SOW.spots * per);
  let key = '';
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  return {
    update(pose, sow, crop, id, rel) {
      const ripe = crop === SOW_VIEW.ripeCrop, g = ripe ? 1 : sow.grow, k = `${pose.x}|${pose.y}|${pose.z}|${sow.spots.length}|${Math.round(g * SOW_VIEW.growStep)}|${sow.spots[0] && sow.spots[0][0]}`;
      if (k === key) return;
      key = k;
      const phase = mudPhase(id), grow = SOW_VIEW.minScale + (1 - SOW_VIEW.minScale) * g;
      P.col.copy(P.young).lerp(P.gold, g ** SOW_VIEW.colorCurve);
      let n = 0;
      sow.spots.forEach((spot, i) => clumpsOf(spot, i, phase).forEach((c) => {
        P.tmp.position.set(pose.x + c.x, pose.y + (rel ? rel(c.x, c.z) : 0) + SOW_VIEW.lift, pose.z + c.z);
        P.tmp.rotation.set(0, c.rot, 0);
        P.tmp.scale.setScalar(c.s * grow);
        P.tmp.updateMatrix();
        mesh.setMatrixAt(n, P.tmp.matrix);
        mesh.setColorAt(n++, P.col);
      }));
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    dispose() { scene.remove(mesh); mesh.dispose(); },
  };
}

// ====================== กองไฟ (อาคารชนิดพิเศษ : มีเปลว ควัน ประกาย และแสง) ======================
// ดัดแปลงจาก Cinderwatch src/40-fx.js (MIT, Copyright kevintngo) ผ่าน F:/game/pp3/docs/invent/world2/proto/diorama_fx.js · พอร์ตเป็น ES module (three r187) · สุ่มด้วยตัวสุ่มมี seed
/** scale = หน่วยโลกต่อเมตรต้นฉบับ · ring/logs = วงหินและฟืน (หน่วยต้นฉบับ) */
const FIRE = Object.freeze({
  scale: 0.37, seed: 20260501, lightY: 0.42, y: 0.12, size: 0.85, layers: 2, smoke: 3, embers: 1, glow: 1, color: [2, 1.1, 0.4],
  ring: { n: 7, r: 0.78, size: 0.27, color: '#8A8076' }, logs: { n: 4, len: 0.85, r: 0.075, color: '#4A3322' },
  smokeLit: 12, prewarm: 3, prewarmStep: 1 / 30,
});
/** ข้อมูลเปลว/ประกาย/ควันตามต้นฉบับ (diorama_fx_data.js) · cap ลดลงเหลือกองไฟกองเดียว */
const FX = Object.freeze({
  cap: { add: 500, alpha: 160, parts: 220, smokes: 100 },
  flame: { bright: 3.3, heightRatio: 1.55, layerNarrow: 0.28, layerTall: 0.2, layerShift: 0.16, baseDrop: 0.08, flicker: { base: 0.88, amp: 0.12, rate: 8 }, glowSize: 4.2, glowAlpha: 0.2, glowCol: [1, 0.5, 0.16] },
  ember: { rate: [2.2, 5], spread: 0.25, yRange: [0.3, 1.1], vel: [-0.3, 0.3], up: [0.8, 2.0], upSize: 0.3, life: [0.8, 2.0], size: [0.045, 0.085], colR: [1.8, 3.2], colG: [0.7, 1.4], colB: 0.25, drag: 0.25, rise: 0.3, wobPower: 1.4 },
  smoke: { life: [2.5, 4.5], vel: [-0.15, 0.15], up: [0.9, 1.5], size: 0.7, grow: 1.6, col: [0.36, 0.35, 0.37], alpha: 0.6, drag: 0.25, rise: 0.1, wind: [0.12, 0.05], startY: 1.3, spread: 0.2 },
  light: { soft: 3.0 },
});
const LIGHT_FLICKER_SALT = [1, 2];

// ====================== ตัวสุ่มมี seed + noise 1 มิติ ======================
function makeRng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const h1 = (i, s) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
export const n1 = (x, s) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return h1(i, s) * (1 - u) + h1(i + 1, s) * u; };
const swapRemove = (a, i) => { a[i] = a[a.length - 1]; a.pop(); };

// ====================== shader ======================
const VERT = `
attribute vec3 iPos; attribute vec4 iSize; attribute vec4 iCol; attribute vec4 iMisc;
varying vec2 vUv; varying vec4 vCol; varying vec4 vMisc;
#ifdef LIT
uniform vec3 uLightPos; uniform vec3 uLightCol; uniform vec3 uAmb; uniform float uSoft; uniform float uInvScale2;
#endif
void main(){
  vUv = position.xy; vCol = iCol; vMisc = iMisc;
  vec2 q = position.xy; q.y += iSize.w;
  float c = cos(iSize.z), s = sin(iSize.z); q = vec2(q.x * c - q.y * s, q.x * s + q.y * c) * iSize.xy * 0.5;
  #ifdef LIT
  vec3 d = uLightPos - iPos; vCol.rgb *= uAmb + uLightCol / (dot(d, d) * uInvScale2 + uSoft);
  #endif
  vec4 mv = viewMatrix * vec4(iPos, 1.0); mv.xy += q; gl_Position = projectionMatrix * mv;
}`;
const NOISE = `
float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;
const FRAG_ADD = `
varying vec2 vUv; varying vec4 vCol; varying vec4 vMisc; uniform float uTime;
${NOISE}
void main(){
  int type = int(vMisc.x + 0.5); float seed = vMisc.y; vec2 p = vUv; float r = length(p);
  vec3 col = vCol.rgb; float a = 0.0;
  if (type == 0) { a = smoothstep(1.0, 0.0, r); a *= a; }
  else if (type == 1) {
    float y = p.y * 0.5 + 0.5, t = uTime * 1.5 + seed * 17.0;
    float n1 = noise(vec2(p.x * 2.6 + seed * 7.0, y * 3.2 - t * 2.3)), n2 = noise(vec2(p.x * 5.5 - seed * 3.0, y * 6.0 - t * 3.9));
    float x = p.x + (n1 - 0.5) * 0.55 * y;
    float w = mix(0.66, 0.02, pow(y, 0.85));
    float body = 1.0 - smoothstep(w * 0.35, w, abs(x));
    float d = body * (1.08 - y) + (n1 * 0.62 + n2 * 0.38 - 0.5) * (0.28 + 0.6 * y) - smoothstep(0.0, 0.07, 0.07 - y) * 0.6;
    a = smoothstep(0.1, 0.16, d);
    col *= mix(vec3(1.0, 0.24, 0.03), vec3(1.0, 0.56, 0.1), smoothstep(0.26, 0.3, d));
    col = mix(col, vCol.rgb * vec3(1.0, 0.86, 0.42), smoothstep(0.46, 0.52, d));
    col = mix(col, vCol.rgb * vec3(1.15, 1.05, 0.8), smoothstep(0.7, 0.78, d));
  }
  else if (type == 2) { a = pow(max(0.0, 1.0 - r), 2.4); }
  gl_FragColor = vec4(col * a * vCol.a, 1.0);
}`;
const FRAG_ALPHA = `
varying vec2 vUv; varying vec4 vCol; varying vec4 vMisc; uniform float uTime;
${NOISE}
void main(){
  float seed = vMisc.y, age = vMisc.z; vec2 p = vUv; float r = length(p);
  float n = noise(p * 1.7 + seed * 9.0 + vec2(0.0, -age * 0.6)) * 0.65 + noise(p * 3.9 + seed * 5.0) * 0.35;
  float a = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.9);
  a = floor(a * 4.0 + 0.5) / 4.0;
  gl_FragColor = vec4(vCol.rgb * (0.7 + 0.5 * n), a * vCol.a);
}`;

// ====================== batch สไปรต์ instanced ======================
const SIZES = Object.freeze({ iPos: 3, iSize: 4, iCol: 4, iMisc: 4 });

function makeGeometry(cap) {
  const g = new InstancedBufferGeometry(), at = {};
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [k, n] of Object.entries(SIZES)) {
    at[k] = new InstancedBufferAttribute(new Float32Array(cap * n), n);
    at[k].setUsage(DynamicDrawUsage);
    g.setAttribute(k, at[k]);
  }
  g.instanceCount = 0;
  return { g, at };
}

/** batch : push(x,y,z (ท้องถิ่น เมตรต้นฉบับ), w, h, rot, anchor, r, g, b, a, type, seed, age) · วางที่ origin และคูณ scale ตอนเก็บ */
function makeBatch(cap, lit, uniforms, frame) {
  const { g, at } = makeGeometry(cap);
  const mat = new ShaderMaterial({
    vertexShader: VERT, fragmentShader: lit ? FRAG_ALPHA : FRAG_ADD, uniforms, defines: lit ? { LIT: 1 } : {},
    transparent: true, depthWrite: false, depthTest: true, blending: lit ? NormalBlending : AdditiveBlending,
  });
  const mesh = new Mesh(g, mat);
  mesh.frustumCulled = false; mesh.renderOrder = lit ? 3 : 4;
  const b = { n: 0, mesh, begin() { b.n = 0; }, end() { g.instanceCount = b.n; for (const k in at) at[k].needsUpdate = true; } };
  b.push = (x, y, z, w, h, rot, anchor, r, gg, bb, a, type, seed, age) => {
    if (b.n >= cap) return;
    const i = b.n++, k = frame.scale, o = frame.origin;
    at.iPos.array.set([o.x + x * k, o.y + y * k, o.z + z * k], i * 3);
    at.iSize.array.set([w * k, h * k, rot, anchor], i * 4);
    at.iCol.array.set([r, gg, bb, a], i * 4);
    at.iMisc.array.set([type, seed, age, 0], i * 4);
  };
  return b;
}

// ====================== ระบบเปลว/ประกาย/ควัน ======================
function createFx(scene, origin, rng) {
  const rr = (a, b) => a + (b - a) * rng(), frame = { scale: FIRE.scale, origin };
  const uni = {
    uTime: { value: 0 }, uLightPos: { value: new Vector3() }, uLightCol: { value: new Vector3() }, uAmb: { value: new Vector3(0.3, 0.36, 0.55) },
    uSoft: { value: FX.light.soft }, uInvScale2: { value: 1 / (FIRE.scale * FIRE.scale) },
  };
  const add = makeBatch(FX.cap.add, false, { uTime: uni.uTime }, frame), smk = makeBatch(FX.cap.alpha, true, uni, frame);
  scene.add(add.mesh, smk.mesh);
  const flame = { x: 0, y: FIRE.y, z: 0, size: FIRE.size, seed: rng() * 10, acc: rng(), sacc: 0, on: 1 }, parts = [], smokes = [];
  return { rr, rng, uni, add, smk, flame, parts, smokes, t: 0 };
}

function addEmber(S, f, s) {
  if (S.parts.length > FX.cap.parts) return;
  const e = FX.ember, rr = S.rr, life = rr(...e.life);
  S.parts.push({
    x: f.x + rr(-e.spread, e.spread) * s, y: f.y + s * rr(...e.yRange), z: f.z + rr(-e.spread, e.spread) * s,
    vx: rr(...e.vel), vy: rr(...e.up) * (0.7 + s * e.upSize), vz: rr(...e.vel), life, max: life, size: rr(...e.size),
    r: FIRE.color[0] * rr(...e.colR) / 2, g: FIRE.color[1] * rr(...e.colG) / 2, b: FIRE.color[2] * e.colB / 2, seed: S.rng() * 100,
  });
}

function addSmoke(S, f, s) {
  if (S.smokes.length > FX.cap.smokes) return;
  const m = FX.smoke, rr = S.rr, life = rr(...m.life);
  S.smokes.push({
    x: f.x + rr(-m.spread, m.spread) * s, y: f.y + s * m.startY, z: f.z + rr(-m.spread, m.spread) * s,
    vx: rr(...m.vel), vy: rr(...m.up), vz: rr(...m.vel), life, max: life, size: s * m.size, grow: s * m.grow, seed: S.rng() * 100,
  });
}

function drawFlame(S, f, dt, t) {
  const F = FX.flame, on = f.on, s = f.size * (0.9 + 0.1 * on), fl = F.flicker.base + F.flicker.amp * n1(t * F.flicker.rate + f.seed * 3, f.seed);
  const c = FIRE.color, glowK = S.look.glow;
  for (let k = 0; k < FIRE.layers; k++) {
    const kk = k / FIRE.layers, w = s * (1 - kk * F.layerNarrow) * (0.92 + 0.08 * fl), h = s * (F.heightRatio - kk * F.layerTall) * (0.75 + 0.25 * on);
    const dx = k ? Math.sin(f.seed * 9 + k * 2.1) * s * F.layerShift : 0, dz = k ? Math.cos(f.seed * 5 + k * 1.7) * s * F.layerShift : 0;
    S.add.push(f.x + dx, f.y - s * F.baseDrop, f.z + dz, w, h, 0, 1, c[0] * F.bright, c[1] * F.bright, c[2] * F.bright, on, 1, f.seed + k * 3.7, 0);
  }
  S.add.push(f.x, f.y + s * 0.5, f.z, s * F.glowSize, s * F.glowSize, 0, 0, c[0] * F.glowCol[0], c[1] * F.glowCol[1], c[2] * F.glowCol[2], F.glowAlpha * FIRE.glow * glowK * on * fl, 2, 0, 0);
  f.acc += dt * (FX.ember.rate[0] + FX.ember.rate[1] * s) * FIRE.embers * on;
  while (f.acc >= 1) { f.acc -= 1; addEmber(S, f, s); }
  f.sacc += dt * FIRE.smoke * on;
  while (f.sacc >= 1) { f.sacc -= 1; addSmoke(S, f, s); }
}

function stepEmbers(S, dt, t) {
  const e = FX.ember, parts = S.parts;
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt;
    if (p.life <= 0) { swapRemove(parts, i); continue; }
    p.vy += e.rise * dt;
    const dr = Math.exp(-e.drag * dt);
    p.vx *= dr; p.vy *= dr; p.vz *= dr;
    p.vx += n1(t * 1.7 + p.seed, p.seed) * dt * e.wobPower; p.vz += n1(t * 1.3 + p.seed * 2, p.seed + 3) * dt * e.wobPower;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    const k = p.life / p.max, fade = Math.min(1, k * 2.5) * (0.7 + 0.3 * Math.sin(t * 30 + p.seed));
    S.add.push(p.x, p.y, p.z, p.size, p.size, 0, 0, p.r, p.g * (0.35 + 0.65 * k), p.b * k, fade, 0, 0, 0);
  }
}

function stepSmokes(S, dt) {
  const m = FX.smoke, smokes = S.smokes;
  for (let i = smokes.length - 1; i >= 0; i--) {
    const p = smokes[i];
    p.life -= dt;
    if (p.life <= 0) { swapRemove(smokes, i); continue; }
    const dr = Math.exp(-m.drag * dt);
    p.vx *= dr; p.vy = p.vy * dr + m.rise * dt; p.vz *= dr;
    p.x += (p.vx + m.wind[0]) * dt; p.y += p.vy * dt; p.z += (p.vz + m.wind[1]) * dt;
    const k = 1 - p.life / p.max, sz = p.size + p.grow * (1 - Math.exp(-k * 3));
    S.smk.push(p.x, p.y, p.z, sz, sz, p.seed, 0, m.col[0], m.col[1], m.col[2], m.alpha * Math.min(1, k * 8) * (1 - k) * (1 - k * 0.3), 0, p.seed, k);
  }
}

/** เดินระบบ dt วินาที · look = ผล view.getLook() (glow/smoke) · level = ความแรงแสงไฟ (ย้อมควัน) */
function stepFx(S, dt, look, level) {
  S.t += dt;
  S.look = look;
  S.uni.uTime.value = S.t;
  S.uni.uAmb.value.fromArray(look.smoke);
  S.uni.uLightCol.value.set(level * 1.0, level * 0.54, level * 0.23).multiplyScalar(FIRE.smokeLit);
  S.add.begin(); S.smk.begin();
  drawFlame(S, S.flame, dt, S.t);
  stepEmbers(S, dt, S.t);
  stepSmokes(S, dt);
  S.add.end(); S.smk.end();
}

// ====================== วงหิน + ฟืน ======================
/** รวม geometry หลายชิ้น (matrix + สี) เป็นก้อนเดียว สีต่อจุด · ใช้กับ propMat (vertexColors) */
function mergeColored(list) {
  const pos = [], col = [], v = new Vector3();
  for (const { geo, m, color } of list) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, c = new Color(color);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new Float32BufferAttribute(col, 3));
  out.computeVertexNormals();
  return out;
}

function ringParts(k) {
  const R = FIRE.ring, parts = [], q = new Quaternion(), e = new Euler(), one = new Vector3();
  for (let i = 0; i < R.n; i++) {
    const a = (i / R.n) * Math.PI * 2, sz = R.size * k * (0.9 + 0.2 * Math.sin(i * 12.9));
    const m = new Matrix4().compose(new Vector3(Math.cos(a) * R.r * k, sz * 0.55, Math.sin(a) * R.r * k), q.setFromEuler(e.set(i * 0.7, i * 1.9, i * 0.4)), one.set(1.15, 0.8, 1));
    parts.push({ geo: new DodecahedronGeometry(sz, 0), m, color: R.color });
  }
  return parts;
}

function logParts(k) {
  const L = FIRE.logs, parts = [], q = new Quaternion(), e = new Euler(), one = new Vector3(1, 1, 1);
  for (let i = 0; i < L.n; i++) {
    const a = (i / L.n) * Math.PI * 2 + 0.4, len = L.len * k;
    const m = new Matrix4().compose(new Vector3(Math.cos(a) * len * 0.28, len * 0.22, Math.sin(a) * len * 0.28), q.setFromEuler(e.set(0, -a, 1.0)), one);
    parts.push({ geo: new CylinderGeometry(L.r * k, L.r * k, len, 5), m, color: L.color });
  }
  return parts;
}

// ====================== กองไฟ ======================
/** สร้างกองไฟที่ spot ลง scene : คืน { update(dt, look), prewarm(look), light, spot } · view = ผลจาก createTerrain3d */
export function createCampfire(view, spot) {
  const rng = makeRng(FIRE.seed), origin = new Vector3(spot.x, spot.y, spot.z), scene = view.scene, k = FIRE.scale;
  const base = new Mesh(mergeColored([...ringParts(k), ...logParts(k)]), view.propMat);
  base.position.copy(origin);
  base.castShadow = base.receiveShadow = true;
  const L = view.fireLight, light = new PointLight(L.color, 0, L.dist, L.decay);
  light.position.set(spot.x, spot.y + FIRE.lightY, spot.z);
  scene.add(base, light);
  const S = createFx(scene, origin, rng);
  S.look = view.getLook();
  const lightAt = (look, t) => look.fire * (L.flicker[0] + L.flicker[1] * n1(t * L.flicker[2], LIGHT_FLICKER_SALT[0]) + L.flicker[3] * n1(t * L.flicker[4], LIGHT_FLICKER_SALT[1]));
  function update(dt, look) {
    const level = lightAt(look, S.t + dt);
    light.intensity = level * L.intensity;
    S.uni.uLightPos.value.copy(light.position);
    stepFx(S, dt, look, level);
  }
  function prewarm(look) { for (let t = 0; t < FIRE.prewarm; t += FIRE.prewarmStep) update(FIRE.prewarmStep, look); }
  return { update, prewarm, light, spot, counts: () => ({ parts: S.parts.length, smokes: S.smokes.length }) };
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

/** createWorkGear(scene, models, mat, env) → { tools, apply(rec, a, task, t, snap), draw(now) } · env = { unit, ground(snap, x, z), fx } (fx = createWorkFx ใน world3d.js)
 *  rec = ตัวเก็บของคนหนึ่งคน (rig, gear, world, fired, shot, cur, poseT0) จาก createActors · a.age/castAge/nibOff = อายุท่า/เวลาเหวี่ยง/เฟสปลาตอด */
export function createWorkGear(scene, models, mat, env) {
  const fx = env.fx, kit = { scene, mat, env, fx, chars: models.chars, animals: models.animals, res: models.res || {}, geo: new Map() }, axe = axeModel(models.chars);
  return {
    tools: axe ? { tool_axe: axe } : {},
    apply(rec, a, task, t, snap) {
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
