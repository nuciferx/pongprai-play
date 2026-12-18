// rig3d.js — ข้อต่อของโมเดลกล่อง (OBJ ของเจ้าของเกม แยกชิ้นตาม `o`) สำหรับหน้าทดสอบท่า 3D
// ไม่มีกระดูก : แต่ละข้อเป็น Group ที่จุดหมุน (หัวไหล่ สะโพก คอ) แล้ววางชิ้นที่ขยับตามข้อนั้นไว้ข้างใน
// ของถือ (ธนู เบ็ด ลูกศร ปลา) เป็น Group แยกที่จับตำแหน่งมือทุกเฟรม (ไม่ซ้อนในแขน เพราะต้องหันเองตามท่า)
import { AdditiveBlending, BoxGeometry, BufferGeometry, CircleGeometry, Color, Euler, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Vector3 } from '../../vendor/three.module.js';

export const MODEL_SCALE = 0.44;
const AXES = ['x', 'y', 'z'];

/** ชิ้นเดียวเป็น geometry : เลื่อนจุด origin ไปที่ at (พิกัดโมเดล) */
function partGeometry(part, at) {
  const pos = new Float32Array(part.pos.length);
  for (let i = 0; i < pos.length; i++) pos[i] = part.pos[i] - at[i % 3];
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(part.col, 3));
  g.computeVertexNormals();
  return g;
}

/** ขอบเขตของชิ้น [minX,minY,minZ,maxX,maxY,maxZ] */
export function boundsOf(part) {
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < part.pos.length; i++) {
    const a = i % 3;
    b[a] = Math.min(b[a], part.pos[i]);
    b[a + 3] = Math.max(b[a + 3], part.pos[i]);
  }
  return b;
}

const centerOf = (b) => [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2];

function makeMesh(model, name, at, mat) {
  const mesh = new Mesh(partGeometry(model.parts[name], at), mat);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = name;
  return mesh;
}

/**
 * สร้าง rig : spec.joints = { ชื่อ: { parent?, pivot:[x,y,z], parts:[ชิ้น] } } (เรียงพ่อก่อนลูก)
 * spec.items = { ชื่อ: { part, grip: 'center' | [x,y,z] } } · คืน { root, joints, items, pose(p), point(joint, local) }
 */
export function buildRig(model, spec, mat, scale = MODEL_SCALE) {
  const root = new Group(), body = new Group(), joints = {}, items = {};
  body.scale.setScalar(scale);
  root.add(body);
  for (const [name, j] of Object.entries(spec.joints)) {
    const g = new Group(), parent = j.parent ? spec.joints[j.parent].pivot : [0, 0, 0];
    g.position.set(j.pivot[0] - parent[0], j.pivot[1] - parent[1], j.pivot[2] - parent[2]);
    for (const part of j.parts) if (model.parts[part]) g.add(makeMesh(model, part, j.pivot, mat));
    (j.parent ? joints[j.parent] : body).add(g);
    joints[name] = g;
  }
  for (const [name, it] of Object.entries(spec.items || {})) {
    const part = model.parts[it.part];
    if (!part) continue;
    const grip = it.grip === 'center' ? centerOf(boundsOf(part)) : it.grip, g = new Group();
    g.add(makeMesh(model, it.part, grip, mat));
    body.add(g);
    items[name] = g;
  }
  return { root, body, joints, items, lift: spec.lift || 0, pose: (p) => applyPose(joints, body, p, spec.sink), point: (j, local) => pointIn(body, joints[j], local) };
}

/** ท่า : { ข้อ: [rx, ry, rz] } · _y = ยกลำตัวทั้งตัวขึ้นลง (หน่วยโมเดล) · _tilt = เอนทั้งตัว [rx, ry, rz] (นอนราบ) */
function applyPose(joints, body, p, sink = 1) {
  for (const [name, g] of Object.entries(joints)) {
    const r = p[name] || ZERO3;
    g.rotation.set(r[0], r[1], r[2]);
  }
  body.position.y = (p._y || 0) * (p._y < 0 ? sink : 1) * body.scale.y;   // ขายาวกว่าปกติต้องย่อลึกกว่า ก้นจึงถึงพื้น
  body.rotation.set(...(p._tilt || ZERO3));
}

const ZERO3 = Object.freeze([0, 0, 0]);

/** จุด local ของข้อ → พิกัดใน body (หน่วยโมเดล) · ใช้วางของถือตามมือ */
function pointIn(body, joint, local) {
  body.updateMatrixWorld(true);
  const v = joint.localToWorld(new Vector3(...local));
  return body.worldToLocal(v);
}

/** ผสมท่า a→b ที่ t (0..1) */
export function mixPose(a, b, t) {
  const out = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (k === '_y') { out._y = lerp(a._y || 0, b._y || 0, t); continue; }
    const ra = a[k] || ZERO3, rb = b[k] || ZERO3;
    out[k] = AXES.map((_, i) => lerp(ra[i], rb[i], t));
  }
  return out;
}

/** บวกท่า (ส่วนขยับซ้อน เช่น แกว่งแขนตอนเดิน) */
export function addPose(a, b) {
  const out = { ...a };
  for (const [k, r] of Object.entries(b)) out[k] = k === '_y' ? (a._y || 0) + r : AXES.map((_, i) => (a[k] || ZERO3)[i] + r[i]);
  return out;
}

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp01 = (t) => Math.min(1, Math.max(0, t));
export const ease = (t) => { const c = clamp01(t); return c * c * (3 - 2 * c); };
/** ช่วงเวลา : 0 ก่อน a · 1 หลัง b · ไล่ smooth ระหว่างนั้น */
export const span = (t, a, b) => ease((t - a) / (b - a));

/** ตัวสุ่มที่ทวนซ้ำได้ (ใช้เลือก โดน/พลาด และจังหวะปลากระโดด) */
export function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** ท่าเดิน : แกว่งขา/แขนสลับตาม phase (เรเดียน) · amp = ความกว้างก้าว */
export function walkSwing(phase, amp, legs = ['legL', 'legR'], arms = ['armL', 'armR']) {
  const s = Math.sin(phase) * amp, out = { _y: Math.abs(Math.cos(phase)) * amp * 0.05 };
  out[legs[0]] = [s, 0, 0]; out[legs[1]] = [-s, 0, 0];
  if (arms) { out[arms[0]] = [-s * 0.8, 0, 0]; out[arms[1]] = [s * 0.8, 0, 0]; }
  return out;
}

/** วาง root ที่ (x,z) บนพื้นจริง หันหน้า yaw */
export function placeOn(rig, ground, x, z, yaw) {
  rig.root.position.set(x, ground(x, z), z);
  rig.root.rotation.y = yaw;
}

/** ทิศหันหน้าจาก a ไป b (โมเดลหันหน้า +z) */
export const yawTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);

/* ---------- ข้อต่ออัตโนมัติจากขอบเขตชิ้น (โมเดลชุด 3 ตั้งชื่อชิ้นตรงกันทุกตัว) ---------- */
/** ของประจำมือซ้ายในโมเดล (โล่ยาม คีมช่าง) และหอกในมือขวาของโจร : ติดกับแขน ไม่ใช่ลำตัว */
const OFF_HAND = Object.freeze(['shield', 'tongs']);
const HUMAN_HEAD = ['head', 'hair', 'hood', 'mask_paint', 'hat', 'helmet', 'conical_hat'];
const QUAD_HEAD = ['head', 'horns', 'antlers', 'tusks'];
const QUAD_LEGS = Object.freeze({ legFL: 'leg_fl', legFR: 'leg_fr', legBL: 'leg_bl', legBR: 'leg_br' });

/** สัดส่วนที่ท่าทุกท่าตั้งไว้ (โมเดลผู้ชายพื้นฐาน) : ความยาวขา ความสูงไหล่ · โมเดลที่สูงกว่านี้ย่อลึกขึ้น (sink) และถือของสูงขึ้น (lift) */
const STOCK_BODY = Object.freeze({ leg: 0.28, arm: 0.6 });

/** คนแบบกล่อง : ขา หมุนที่ปลายบน · แขน หมุนที่ไหล่ · หัว หมุนที่คอ · ชิ้นเกิน (hand.R/hand.L/ที่เหลือ) ติดแขนขวา/ซ้าย/ลำตัว */
export function humanSpec(model, hand = {}) {
  const B = (n) => boundsOf(model.parts[n]), legTop = B('leg_l')[4], headY = B('head')[1];
  const arm = (n) => { const b = B(n); return [(b[0] + b[3]) / 2, b[4] - 0.03, (b[2] + b[5]) / 2]; };
  const has = (n) => !!model.parts[n], extra = Object.keys(model.parts).filter((n) => !['leg_l', 'leg_r', 'torso', 'arm_l', 'arm_r', ...HUMAN_HEAD].includes(n));
  const toArm = (side) => extra.filter((n) => (hand[side] || []).includes(n) || (side === 'L' && OFF_HAND.includes(n)));
  return { sink: Math.max(1, legTop / STOCK_BODY.leg), lift: Math.max(0, arm('arm_r')[1] - STOCK_BODY.arm), joints: {
    legL: { pivot: [(B('leg_l')[0] + B('leg_l')[3]) / 2, legTop, 0], parts: ['leg_l'] },
    legR: { pivot: [(B('leg_r')[0] + B('leg_r')[3]) / 2, legTop, 0], parts: ['leg_r'] },
    torso: { pivot: [0, legTop, 0], parts: ['torso', ...extra.filter((n) => !toArm('L').includes(n) && !toArm('R').includes(n))] },
    head: { parent: 'torso', pivot: [0, headY, 0], parts: HUMAN_HEAD.filter(has) },
    armL: { parent: 'torso', pivot: arm('arm_l'), parts: ['arm_l', ...toArm('L')] },
    armR: { parent: 'torso', pivot: arm('arm_r'), parts: ['arm_r', ...toArm('R')] },
  } };
}

/** สัตว์สี่ขา : ลำตัวหมุนกลางตัว · ขาหมุนที่ปลายบน · คอ (ถ้ามี) หมุนที่โคนคอ หัวต่อจากคอ · หาง หมุนที่โคนหาง */
export function quadSpec(model) {
  const B = (n) => boundsOf(model.parts[n]), body = B('body'), c = centerOf(body), j = { body: { pivot: c, parts: ['body'] } };
  for (const [name, part] of Object.entries(QUAD_LEGS)) { const b = B(part); j[name] = { parent: 'body', pivot: [(b[0] + b[3]) / 2, b[4], (b[2] + b[5]) / 2], parts: [part] }; }
  const neck = model.parts.neck ? B('neck') : null, head = B('head');
  if (neck) j.neck = { parent: 'body', pivot: [0, neck[1] + 0.03, neck[2] + 0.03], parts: ['neck'] };
  j.head = { parent: neck ? 'neck' : 'body', pivot: [0, (head[1] + head[4]) / 2, head[2] + 0.02], parts: QUAD_HEAD.filter((n) => model.parts[n]) };
  if (model.parts.tail) { const t = B('tail'); j.tail = { parent: 'body', pivot: [0, t[4] - 0.03, t[5]], parts: ['tail'] }; }
  return { joints: j };
}

/** เครื่องมือ (tools.json : จุดจับที่ origin ชี้ +Y) เป็น Group ใน body ของ rig */
export function toolGroup(rig, tool, mat, glowMat = null) {
  const g = new Group();
  for (const name of Object.keys(tool.parts)) g.add(makeMesh(tool, name, [0, 0, 0], glowMat && GLOW_RE.test(name) ? glowMat : mat));
  rig.body.add(g);
  return g;
}

const _q = new Quaternion(), _qb = new Quaternion(), _e = new Euler(), _tip = new Vector3();
/** วางเครื่องมือที่มือ : หมุนตามแขน (joint) แล้วหมุนเพิ่ม base [rx,ry,rz] ในกรอบของแขน */
export function holdTool(rig, g, joint, local, base) {
  g.position.copy(rig.point(joint, local));
  rig.joints[joint].getWorldQuaternion(_q);
  rig.body.getWorldQuaternion(_qb);
  g.quaternion.copy(_qb.invert().multiply(_q)).multiply(new Quaternion().setFromEuler(_e.set(...base)));
}

/* ====================================================================================
 * คนและสัตว์จาก snapshot (R2) : rig หนึ่งตัวต่อ id · สร้างเมื่อโผล่ ลบเมื่อหาย
 * ไม่รู้จัก sim : ตำแหน่ง/ความสูงพื้น/ตัวสุ่มคงที่รับจากข้างนอกผ่าน env { unit, hash, ground }
 * ==================================================================================== */
export const ACTOR_MODEL_URLS = Object.freeze({
  chars: new URL('../../assets/models/chars.json', import.meta.url), animals: new URL('../../assets/models/animals.json', import.meta.url),
  tools: new URL('../../assets/models/tools.json', import.meta.url), res: new URL('../../assets/models/items.json', import.meta.url),
  folk: new URL('../../assets/models/folk.json', import.meta.url),
});

/** ชิ้นที่เขียนเป็น { same: 'โมเดล/ชิ้น' } (objToJson.mjs) → ชี้ไปชิ้นจริง */
function unshare(models) {
  for (const m of Object.values(models)) for (const [n, p] of Object.entries(m.parts)) if (p.same) { const [from, part] = p.same.split('/'); m.parts[n] = models[from].parts[part]; }
  return models;
}

/** โหลดโมเดลคน/สัตว์/เครื่องมือ → { chars, animals, tools, res } (แต่ละอันคือ { ชื่อโมเดล: { parts } }) */
export async function loadActorModels() {
  const keys = Object.keys(ACTOR_MODEL_URLS), got = await Promise.all(keys.map((k) => fetch(ACTOR_MODEL_URLS[k]).then((r) => r.json()).then(unshare)));
  return Object.fromEntries(keys.map((k, i) => [k, got[i]]));
}

const HALF_PI = Math.PI / 2, TWO_PI = Math.PI * 2;
/** จุดจับในกรอบแขน (หน่วยโมเดลคน) : มือ · ของถือของงานป่า/น้ำ (buildings3d.js) ใช้จุดเดียวกัน */
export const HAND = Object.freeze([0, -0.3, 0.02]);
/** spread = เกลี่ยคนในช่อง (หน่วย plan เท่า 2D FOLK.spread) · walk* = จังหวะและก้าวเดิน · turnRate = ความเร็วหันหน้า · torchFire = ค่า look.fire ที่ถือว่ามืดพอจุดคบ */
const ACTOR = Object.freeze({
  spread: 0.3, walkRate: 8, walkAmp: 0.45, quadRate: 9, quadAmp: 0.4, turnRate: 10, climbRate: 9, wadeSink: 0.24, maxDt: 0.1, torchFire: 0.5, moveEps: 1e-4, aimEps: 0.05,
  hand: HAND, fleeRate: 1.7, fleeAmp: 1.35, grazeNeck: 0.75, grazeHead: 0.25, siteRing: 0.75, ringSalt: 5, carrySize: 0.24, carryDefault: '#9A8F80', carryAt: [0, 0.42, 0.3],
});
const KIND = Object.freeze({ child: 'base_03_child', elder: 'base_04_elder', man: 'base_01_man', woman: 'base_02_woman' });
/** ชนิดใน snapshot.animals → โมเดล (คนป่า/โจรใช้ rig คน + ของในมือขวาเป็นชิ้นของโมเดล) · livestock/pack_animal/deer ยังไม่อยู่ใน snapshot.animals (อยู่ในคอก/ฝูง) แต่เตรียมไว้ */
const CREATURE_MODEL = Object.freeze({
  wolf: { name: 'animal_05_wolf', quad: true }, boar: { name: 'animal_06_boar', quad: true }, deer: { name: 'animal_01_deer', quad: true },
  livestock: { name: 'animal_04_pig', quad: true }, pack_animal: { name: 'animal_08_ox', quad: true },
  tribe: { name: 'outsider_01_tribe', hand: { R: ['spear'] } }, bandit: { name: 'outsider_02_bandit', hand: { R: ['club'] } },
});
/** เครื่องมือถือตามอาชีพ / ตามงานที่กำลังทำ (งานชนะอาชีพ) · ท่าจับ = หมุนเพิ่มในกรอบแขนขวา */
const TOOL_OF_ROLE = Object.freeze({ builder: 'tool_hammer', farmer: 'tool_hoe', warrior: 'tool_spear', woodcutter: 'tool_axe' });
/** null = มือเปล่า (ตกกล้า หว่าน ถอนกล้า ปักดำ ใช้มือ) · เคียว tool_sickle ปั้นจาก tools/art/farmTools.mjs */
const TOOL_OF_TASK = Object.freeze({
  build: 'tool_hammer', clear: 'tool_hoe', fell_chop: 'tool_axe', fell_fall: 'tool_axe', fell_limb: 'tool_axe', fell_buck: 'tool_axe', plant: 'tool_hoe', prospect: 'tool_hammer',
  farm_sow: 'tool_seed_basket', farm_plough: 'tool_wheel_plough', farm_tend: 'tool_hoe', farm_dig: 'tool_hoe', farm_lift: null, farm_pick: null, farm_seedbed: null, farm_puddle: 'tool_hoe', farm_pull: null, farm_plant: null, farm_harvest: 'tool_sickle',
  tree_dig: 'tool_shovel', tree_plant: null, tree_cover: null, tree_water: 'tool_watering_can', tree_pick: null, tree_prune: 'tool_pruner',   // สวนส้ม
  garden_sow: null, garden_tend: null, garden_harvest: null,   // แปลงผักข้างบ้าน : มือเปล่า
});
/** ทีมสำรวจซาก (a.trip) : ถือชะแลงตลอดทางและตอนค้น · ติดตั้งของใช้ค้อนตามงาน */
const TOOL_TRIP = 'tool_crowbar', TRIP_OUTFIT = 'scavenger';
/** โลกหลังล่ม (snap.pathB) : ชุดตามแผ่นต้นแบบ (tools/art/heroFolk.mjs) แทนชุดอาชีพเดิม · ฤดูหนาวคนที่มีชุดกันหนาวสวมทับชุดอาชีพ · tool = เครื่องมือประจำตัวที่ต่างจากเดิม */
const RUIN = Object.freeze({ town: 3, children: 2, alias: Object.freeze({ carrier: 'hauler' }), coat: 'ruin_coat', bandit: Object.freeze({ name: 'folk_ruin_bandit_m', hand: { R: ['spear'] } }), tool: Object.freeze({ smith: 'tool_sledge', warrior: 'tool_pike' }) });
const TOOL_TORCH = 'tool_torch', ROLE_GUARD = 'warrior';
/** แสงคบเพลิง : เปลวแบบกองไฟ (env.flame · โคนเปลวที่ tip ของโมเดลคบ กว้าง flame หน่วยโลก) + วงแสงบนพื้นรอบตัวแบบบวกสี (ไม่ใช้ PointLight ต่อคน) · radius หน่วยโมเดลคน · pulse = [ฐาน, แกว่ง, ความถี่] */
const TORCH_GLOW = Object.freeze({ color: '#FF9A40', radius: 1.1, segs: 20, alpha: 0.4, lift: 0.04, pulse: [0.85, 0.15, 9], tip: [0, 0.36, 0], flame: 0.17 });
const TOOL_GRIP = Object.freeze({ tool_hammer: [HALF_PI, 0, 0], tool_hoe: [HALF_PI, 0, 0], tool_axe: [HALF_PI, 0, 0], tool_spear: [0.15, 0, 0], tool_torch: [1.1, 0, 0], tool_sickle: [HALF_PI, 0, 0], tool_shovel: [HALF_PI + 0.35, 0, 0], tool_pruner: [0.5, 0, 0], tool_watering_can: [1.15, 0, 0], tool_crowbar: [1.2, 0, 0], tool_sledge: [HALF_PI, 0, 0], tool_pike: [0.1, 0, 0] });
/** ของที่ไม่แกว่งตามแขน (จุดวางในกรอบตัวคน) : ไถล้อเข็นอยู่บนพื้นข้างหน้า · ตะกร้าเมล็ดที่เอวซ้าย */
const TOOL_ON_BODY = Object.freeze({ tool_wheel_plough: [0, 0, 0], tool_seed_basket: [0.24, 0.5, 0.06] });
/** เม็ดดิน/เมล็ด (หน่วยโมเดลคน) : at = จุดออก · spread/reach/up = ไปข้าง/หน้า/สูง · from = เริ่มร่วงที่ส่วนไหนของรอบ · lag = เหลื่อมรายเม็ด · sides = แยกสองข้าง */
const GRAINS = Object.freeze({
  farm_plough: Object.freeze({ at: [0, 0.05, 0.5], spread: 0.3, reach: -0.12, up: 0.2, from: 0, period: 0.7, lag: 0.13, sides: true, size: 0.055, color: ['#4A3020', '#6B4930', '#80603C'] }),
  farm_sow: Object.freeze({ at: [-0.1, 0.5, 0.2], spread: 0.34, reach: 0.62, up: 0.14, from: 0.5, period: 1.6, lag: 0.004, sides: false, size: 0.034, color: ['#F2DFA0', '#E3C078', '#FFF0C2'] }),
  tree_dig: Object.freeze({ at: [0.1, 0.1, 0.42], spread: 0.22, reach: -0.1, up: 0.26, from: 0.55, period: 1.5, lag: 0.02, sides: false, size: 0.055, color: ['#4A3020', '#6B4930', '#80603C'] }),
  tree_water: Object.freeze({ at: [-0.16, 0.42, 0.5], spread: 0.1, reach: 0.18, up: 0.02, from: 0, period: 0.5, lag: 0.08, sides: false, size: 0.03, color: ['#9ED8F0', '#6FB8DC', '#D6F2FF'] }),
});
const GRAIN_N = 12, grainGeo = new BoxGeometry(1, 1, 1), grainMat = new MeshStandardMaterial({ roughness: 1, flatShading: true }), _gm = new Matrix4(), _gs = new Vector3(), _gc = new Color();
/** งาน work:<task> → ชื่อท่า (ใน WORK_ANIM) · งานที่ไม่อยู่ในตารางยืนเฉย ๆ */
const WORK_OF_TASK = Object.freeze({
  build: 'hammer', clear: 'chop', gather: 'gather', craft: 'craft', tend: 'sprinkle', operate: 'stir',
  farm_sow: 'cast', farm_tend: 'hoe', farm_plough: 'plough', farm_dig: 'chop', farm_lift: 'pull', farm_pick: 'pick', farm_seedbed: 'sprinkle', farm_puddle: 'chop', farm_pull: 'pull', farm_plant: 'transplant', farm_harvest: 'reap',
  tree_dig: 'shovel', tree_plant: 'transplant', tree_cover: 'gather', tree_water: 'pour', tree_pick: 'reach', tree_prune: 'snip',   // สวนส้ม
  garden_sow: 'sprinkle', garden_tend: 'pull', garden_harvest: 'gather',   // แปลงผักข้างบ้าน : หยอดเมล็ด · ก้มถอนหญ้า · เก็บผัก
});
export const POSE = Object.freeze({ walk: 'walk', sit: 'sit', sleep: 'sleep', fight: 'fight', flee: 'flee', graze: 'graze', workPrefix: 'work:' });
const SQRT3 = Math.sqrt(3);
/** แขนขวาของผู้สูงอายุที่ถือไม้เท้า : ยื่นไปข้างหน้าจับไม้เท้า (ไม้เท้าติดกับลำตัว ไม่แกว่งตามแขน) */
const CANE_ARM = Object.freeze([-0.62, 0, -0.04]);
/** ชิ้น gear ในโมเดลชุดอาชีพ (folk.json) = ของประจำอาชีพที่สะพายหลัง (ธนูกับกระบอกลูกศร คันเบ็ด ขวาน) · ซ่อนเมื่อของชนิดเดียวกันอยู่ในมือ */
const BACK_GEAR = 'gear', WORN = Object.freeze(['quiver', 'pack']);   // WORN = กระบอกลูกธนู ตะกร้า : สะพายอยู่แม้ถือเครื่องมือ
/** สีกล่องของที่แบก (ตัวสำรองเมื่อไม่มีโมเดล/ยังโหลดไม่เสร็จ) ตามชนิดทรัพยากร · ชนิดอื่นใช้ carryDefault */
const CARRY_COLOR = Object.freeze({
  wood: '#8A6238', clay: '#B5744A', stone: '#8E949B', food: '#C9A43E', herb: '#5E9A4A', pottery: '#C26A3A', hide: '#7A5A44', salt: '#E8E4D8',
  copper_ore: '#B87333', tin_ore: '#A9B0B8', bronze: '#C79A3C', spear_wood: '#6E4F31', spear_brz: '#C79A3C',
  meat: '#B04A3A', fish: '#8FA8B8', smoked: '#7A4A30', sapling: '#5E9A4A', rice: '#E3D28A',
  clothes: '#6E7F91', tools: '#8D97A0', scrap: '#8A7F78', seed: '#7FD06A', pump: '#3F8F8A', dryer: '#C08A4A', citrus: '#F08A24',
});
/** ท่าแขนของกล่องสำรอง : ยื่นสองแขนไปข้างหน้า */
const BOX_HOLD = Object.freeze({ parent: 'body', arms: Object.freeze({ armL: [-1.15, 0, 0.12], armR: [-1.15, 0, -0.12] }) });
const HOLD = Object.freeze({ big: 'big', shoulder: 'shoulder', chest: 'chest', head: 'head', hand: 'hand', grip: 'grip', cradle: 'cradle' });
const carryOf = (id, hold) => Object.freeze(['item_' + id + '_carry', hold]);
/** ทรัพยากรของ sim → [ชื่อโมเดล (items.json ปั้นจาก tools/art/itemModels.mjs · tools.json), ท่าถือ] · ไม่อยู่ในตารางหรือโมเดลไม่มี = กล่องสี */
const CARRY_MODEL = Object.freeze({
  wood: carryOf('wood', HOLD.shoulder), meat: carryOf('meat', HOLD.shoulder),
  stone: carryOf('stone', HOLD.chest), clay: carryOf('clay', HOLD.chest), copper_ore: carryOf('copper', HOLD.chest), tin_ore: carryOf('tin', HOLD.chest),
  food: carryOf('food', HOLD.chest), hide: carryOf('hide', HOLD.chest), smoked: carryOf('smoked', HOLD.chest), bronze: carryOf('bronze', HOLD.chest),
  sapling: carryOf('sapling', HOLD.chest), charcoal: carryOf('charcoal', HOLD.chest), leather: carryOf('leather', HOLD.chest), pottery: carryOf('pottery', HOLD.chest), salt: carryOf('salt', HOLD.chest),
  rice: carryOf('rice', HOLD.head),
  clothes: carryOf('clothes', HOLD.chest), scrap: carryOf('tin', HOLD.chest),
  seed: ['bldg_71_item_seed', HOLD.cradle], pump: ['bldg_69_item_pump', HOLD.big], dryer: ['bldg_70_item_dryer', HOLD.big], citrus: ['bldg_73_item_citrus', HOLD.big],   // ของมีค่าจากซาก (ต้นแบบเมือง)
  fish: carryOf('fish', HOLD.hand), herb: carryOf('herb', HOLD.hand),
  tools: ['tool_hammer', HOLD.grip], spear_wood: ['tool_spear', HOLD.grip], spear_brz: ['tool_spear', HOLD.grip],
});
/**
 * ท่าถือ (ที่เดียว) : parent = ข้อที่ของติดไป (body = ตามลำตัว · armR = แกว่งตามแขน) · at/rot = ตำแหน่ง/หมุนใน parent (หน่วยโมเดลคน) · arms = ท่าแขนที่ทับท่าเดิน
 * บ่า = พาดบ่าขวา แขนขวายกจับ · อก = อุ้มสองมือหน้าท้อง (แขนงอเข้า) · หัว = สวมบนหัว สองมือพยุง · มือ = ห้อยข้างตัวจากมือขวา · grip = หอกตั้งในมือขวา
 */
const HOLD_POSE = Object.freeze({
  shoulder: { parent: 'body', at: [0.27, 0.62, 0], rot: [0, 0, 0], arms: { armR: [-1.9, 0, -0.1] } },
  big: { parent: 'body', at: [0, 1.0, 0.02], rot: [0, 0, 0], scale: 0.36, arms: { armL: [-2.7, 0, 0.15], armR: [-2.7, 0, -0.15] } },
  chest: { parent: 'body', at: [0, 0.34, 0.3], rot: [0, 0, 0], arms: { armL: [-1.1, 0, 0.4], armR: [-1.1, 0, -0.4] } },
  cradle: { parent: 'body', at: [0, 0.35, 0.34], rot: [0, 0, 0], scale: 0.23, arms: { armL: [-1.1, 0, 0.4], armR: [-1.1, 0, -0.4] } },   // เมล็ดปริศนา : อุ้มสองมือ
  head: { parent: 'body', at: [0, 1.02, 0], rot: [0, 0, 0], arms: { armL: [-2.7, 0, 0.15], armR: [-2.7, 0, -0.15] } },
  hand: { parent: 'armR', at: [0.1, -0.4, 0.04], rot: [0, 0, 0], arms: null },
  grip: { parent: 'armR', at: [0.05, -0.32, 0.05], rot: [0.1, 0, 0], arms: null },
});

// ====================== ท่างานป่าและน้ำ (ต้นแบบ tools/huntHunter.js · huntFisher.js · forestScene.js) ======================
/** เวลาเป็นวินาทีนับจากเข้าท่า (age) · นายพราน : nock = พาดลูกศร draw = ง้าง release = ปล่อย lower = ลดธนู fly = ลูกศรบิน stay = ลูกศรที่พลาดปักค้าง kneel = ย่อชำแหละ
 *  คนตกปลา : back/snap = ง้าง/สะบัดคัน fly = ทุ่นบิน nibble = คาบเวลาปลาตอด (nibbleAt = ช่วงในคาบ) strike reel lift swing = ท่าดึง lost* = ท่าปลาหลุด
 *  ฟัน/ปลูก : swing = คาบเหวี่ยง hitAt = ช่วงที่ง้างสุด (ท้ายช่วงฟันลงเร็ว) hitFrac = ส่วนของคาบที่ถือว่าฟันถึงเป้า */
export const HUNT_T = Object.freeze({ nock: [0, 0.4], draw: [0.4, 1.4], release: 0.12, lower: [0.5, 1.4], fly: 0.35, stay: 4, kneel: 0.5 });
export const FISH_T = Object.freeze({ back: [0, 0.35], snap: [0.35, 0.5], ready: [0.5, 1.2], fly: [0.5, 1.1], nibble: 3.1, nibbleAt: [0.85, 0.95], strike: [0, 0.15], reel: [0.15, 0.4], lift: [0, 0.5], swing: [0.5, 1], lostFrom: 0.6, lostTo: 1.3, escape: 0.6 });
export const CHOP_T = Object.freeze({ swing: 0.8, hitAt: 0.6, drop: 0.2, hitFrac: 0.95, limb: 0.6, tap: 0.7 });
export const PLANT_T = Object.freeze({ cycle: 4.4, dig: 2.4, kneel: 3.4 });
/** งานนาดำ (วินาที) : pull = คาบถอนกล้า · plant = คาบปักหนึ่งกอ · step = ถอยเท้าทุกกี่กอ · reap = คาบเกี่ยวหนึ่งกำ */
const FARM_T = Object.freeze({ push: 5, cast: 1.6, pull: 2.2, plant: 0.9, step: 3, reap: 1.3 });
/** ท่าก้มลึกในนา (หลังเกือบขนานพื้น ขาแยกงอเข่าเล็กน้อย) */
const FARM_BEND = Object.freeze({ _y: -0.06, torso: [1.15, 0, 0], head: [-0.45, 0, 0], legL: [-0.35, 0, 0.12], legR: [-0.35, 0, -0.12] });
const HT = HUNT_T, FT = FISH_T;

const HP = Object.freeze({
  stand: { torso: [0.04, 0, 0], armL: [0, 0, 0.06], armR: [0, 0, -0.06] },
  stalk: { _y: -0.06, torso: [0.45, 0, 0], head: [-0.35, 0, 0], legL: [-0.3, 0, 0], legR: [-0.3, 0, 0], armL: [-0.55, 0, 0], armR: [-0.35, 0, 0] },
  nock: { torso: [0.02, 0, 0], head: [0, -1.1, 0], armL: [0, 0, -1.5], armR: [-0.9, 0, -0.6] },
  aim: { torso: [0, 0, 0], head: [0.05, -1.3, 0], armL: [0, 0, -1.57], armR: [0, 0, -1.52] },
  release: { torso: [-0.03, 0, 0], head: [0.05, -1.3, 0], armL: [0, 0, -1.5], armR: [0.15, 0, -0.85] },
  kneel: { _y: -0.13, torso: [0.7, 0, 0], head: [-0.3, 0, 0], legL: [-1.3, 0, 0], legR: [0.9, 0, 0], armL: [-1.0, 0, 0], armR: [-1.05, 0, 0] },
});
/** ท่าคนตกปลา + มุมเงยของคัน rod (เรเดียนจากแนวนอน · เกิน π/2 = ง้างไปข้างหลัง) */
const FP = Object.freeze({
  ready: { p: { torso: [0.08, 0, 0], head: [0.25, 0, 0], armR: [-0.95, 0, 0], armL: [-0.45, 0, 0.25] }, rod: 0.5 },
  back: { p: { torso: [-0.12, 0, 0], head: [0.05, 0, 0], armR: [-2.7, 0, 0], armL: [-0.2, 0, 0.2] }, rod: 2.1 },
  snap: { p: { torso: [0.18, 0, 0], head: [0.3, 0, 0], armR: [-1.15, 0, 0], armL: [-0.5, 0, 0.25] }, rod: 0.3 },
  strike: { p: { torso: [-0.1, 0, 0], head: [0.2, 0, 0], armR: [-1.75, 0, 0], armL: [-1.6, 0, -0.35] }, rod: 1.3 },
  reel: { p: { _y: -0.03, torso: [-0.06, 0, 0], head: [0.3, 0, 0], armR: [-1.45, 0, 0], armL: [-1.3, 0, -0.3] }, rod: 1.05 },
  lift: { p: { torso: [-0.12, 0, 0], head: [0.05, 0, 0], armR: [-2.0, 0, 0], armL: [-0.6, 0, 0.2] }, rod: 1.55 },
  hold: { p: { torso: [0.05, 0, 0], head: [0.5, 0.35, 0], armR: [-0.95, 0, 0], armL: [-1.25, 0.3, 0.2] }, rod: 0.9 },
});
const mixP = (a, b, k) => ({ p: mixPose(a.p, b.p, k), rod: lerp(a.rod, b.rod, k) });
const castFrame = (age) => (age < FT.back[1] ? mixP(FP.ready, FP.back, span(age, ...FT.back)) : age < FT.snap[1] ? mixP(FP.back, FP.snap, span(age, ...FT.snap)) : mixP(FP.snap, FP.ready, span(age, ...FT.ready)));
/** ปลาตอดทุ่น 0..1 : ช่วง nibbleAt ของทุกคาบ nibble (off = เยื้องเฟสต่อคน) */
export function nibble(age, off) {
  const ph = (((age + off) / FT.nibble) % 1 + 1) % 1, [a, b] = FT.nibbleAt;
  return ph > a && ph < b ? Math.sin(((ph - a) / (b - a)) * Math.PI) : 0;
}
/** ท่า + มุมคันของงาน fish_* ที่อายุ age (castAge = อายุนับจากเหวี่ยง · Infinity = เหวี่ยงไปนานแล้ว) */
export function fishFrame(task, age, castAge, off = 0) {
  const jig = Math.sin(age * 9) * 0.12 + Math.sin(age * 23) * 0.04;
  if (task === 'fish_cast') return castFrame(age);
  if (task === 'fish_wait') return mixP(castFrame(castAge), FP.strike, nibble(age, off) * 0.08);
  if (task === 'fish_pull') { const r = mixP(mixP(FP.ready, FP.strike, span(age, ...FT.strike)), FP.reel, span(age, ...FT.reel)); return { p: r.p, rod: r.rod + jig }; }
  if (task === 'fish_got') return age < FT.lift[1] ? mixP(FP.reel, FP.lift, span(age, ...FT.lift)) : mixP(FP.lift, FP.hold, span(age, ...FT.swing));
  return mixP(FP.reel, FP.ready, span(age, FT.lostFrom, FT.lostTo));
}

/** จังหวะเหวี่ยง 0..1 (1 = ง้างสุด) : ง้างช้า ฟันลงเร็ว · ฟันถึงเป้าที่ hitFrac ของคาบ */
export const swingUp = (age, period = CHOP_T.swing) => { const c = (age % period) / period, k = CHOP_T.hitAt / CHOP_T.swing; return c < k ? ease(c / k) : 1 - ease((c - k) / CHOP_T.drop); };
const bothUp = (u, lo, hi) => ({ armR: [lerp(lo, hi, u), 0, 0.2], armL: [lerp(lo - 0.05, hi + 0.1, u), 0, 0.45] });
const crouch = { _y: -0.13, legL: [-1.3, 0, 0], legR: [0.9, 0, 0] };
const BEND = { _y: -0.04, torso: [0.95, 0, 0], head: [-0.15, 0, 0], legL: [-0.35, 0, 0], legR: [-0.15, 0, 0], armL: [-1.35, 0, 0.1], armR: [-1.35, 0, -0.1] };
const releaseAnim = (t, age) => (age < HT.lower[0] ? mixPose(HP.aim, HP.release, span(age, 0, HT.release)) : mixPose(HP.release, HP.stand, span(age, ...HT.lower)));
/** ท่าตามเวลาของงานที่ต้นแบบมีท่า (ไม่อยู่ในนี้ = null) · t = เวลาเดินต่อเนื่อง age = อายุท่านี้ */
const EXT_ANIM = Object.freeze({
  hunt_track: (t) => ({ _y: -0.04, torso: [0.55, 0, 0], head: [0.15 + Math.sin(t * 1.1) * 0.1, Math.sin(t * 0.7) * 0.5, 0], legL: [-0.3 + Math.sin(t * 2.2) * 0.18, 0, 0], legR: [-0.3 - Math.sin(t * 2.2) * 0.18, 0, 0], armL: [-0.5, 0, 0.1], armR: [-0.4, 0, -0.1] }),
  hunt_sneak: (t) => addPose(HP.stalk, { legL: [Math.sin(t * 1.6) * 0.12, 0, 0], legR: [-Math.sin(t * 1.6) * 0.12, 0, 0] }),
  hunt_draw: (t, age) => (age < HT.nock[1] ? mixPose(HP.stalk, HP.nock, span(age, ...HT.nock)) : age < HT.draw[1] ? mixPose(HP.nock, HP.aim, span(age, ...HT.draw)) : addPose(HP.aim, { armL: [Math.sin(age * 47) * 0.012, 0, 0] })),
  hunt_hit: releaseAnim,
  hunt_miss: releaseAnim,
  hunt_dress: (t, age) => addPose(mixPose(HP.stand, HP.kneel, span(age, 0, HT.kneel)), { armR: [Math.sin(t * 7) * 0.25, 0, 0] }),
  fell_chop: (t, age) => { const u = swingUp(age); return { torso: [lerp(0.4, -0.1, u), lerp(0.25, -0.2, u), 0], head: [0.25, 0, 0], ...bothUp(u, -0.7, -2.6), legL: [-0.25, 0, 0], legR: [0.2, 0, 0] }; },
  fell_fall: (t, age) => addPose(HP.stand, { head: [-0.15 * span(age, 0, 1), 0, 0], armR: [-0.3, 0, 0], legL: [0.12, 0, 0] }),
  fell_limb: (t, age) => { const u = swingUp(age, CHOP_T.limb); return { torso: [0.85, 0, 0], head: [0.1, 0, 0], ...bothUp(u, -1.0, -1.8), legL: [-0.3, 0, 0], legR: [0.25, 0, 0] }; },
  fell_buck: (t) => ({ ...crouch, torso: [0.7, 0, 0], head: [0.2, 0, 0], armR: [-1.3 + Math.sin(t * 9) * 0.35, 0, 0], armL: [-1.0, 0, 0.1] }),
  plant: (t, age) => {
    const c = age % PLANT_T.cycle, u = swingUp(c);
    if (c < PLANT_T.dig) return { torso: [lerp(0.45, 0, u), 0, 0], head: [0.25, 0, 0], armR: [lerp(-0.6, -2.4, u), 0, -0.15], armL: [lerp(-0.7, -2.3, u), 0, 0.35], legL: [-0.25, 0, 0], legR: [0.2, 0, 0] };
    return mixPose(HP.stand, BEND, c < PLANT_T.kneel ? span(c, PLANT_T.dig, PLANT_T.dig + 0.3) : 0.8 + 0.2 * Math.sin(t * 14));
  },
  prospect: (t) => ({ ...crouch, torso: [0.75, 0, 0], head: [0.3, 0, 0], armR: [lerp(-1.0, -2.0, swingUp(t, CHOP_T.tap)), 0, -0.1], armL: [-1.1, 0, 0.15] }),
});
/** ท่าของงานป่า/น้ำ (null = ไม่ใช่งานนี้ ใช้ท่าทั่วไป) */
export function workPose(task, t, age, castAge = Infinity, off = 0) {
  if (task.startsWith('fish_')) return fishFrame(task, age, castAge, off).p;
  const f = EXT_ANIM[task];
  return f ? f(t, age) : null;
}

const STAND = (t) => ({ torso: [Math.sin(t * 1.5) * 0.02, 0, 0] });
/** นอนหงายราบกับพื้น : หัวชี้ไปทาง -z ของตัว (ตรงข้ามทิศที่หันหน้า) */
const SLEEP_POSE = Object.freeze({ _tilt: [-Math.PI / 2, 0, 0], _y: 0.14, armL: [0, 0, 0.12], armR: [0, 0, -0.12] });
const sitPose = () => ({ _y: -0.14, torso: [0.1, 0, 0], legL: [-1.35, 0, 0], legR: [-1.35, 0, 0], armL: [-0.4, 0, 0.1], armR: [-0.4, 0, -0.1] });
/** ท่าทำงานวนตามเวลา t (วินาที) · ไร้สถานะ */
const WORK_ANIM = Object.freeze({
  hammer(t) {
    const c = (t % 0.9) / 0.9, up = c < 0.65 ? ease(c / 0.65) : 1 - ease((c - 0.65) / 0.12);
    return { torso: [lerp(0.35, -0.08, up), 0, 0], head: [0.3, 0, 0], armR: [lerp(-0.55, -2.5, up), 0, 0], armL: [-0.5, 0, 0.2], legL: [-0.2, 0, 0], legR: [0.15, 0, 0] };
  },
  chop(t) {
    const c = (t % 1.1) / 1.1, up = c < 0.6 ? ease(c / 0.6) : 1 - ease((c - 0.6) / 0.15), a = lerp(-0.4, -2.3, up);
    return { torso: [lerp(0.5, -0.1, up), 0, 0], head: [0.25, 0, 0], armR: [a, 0, 0], armL: [a, 0, 0.2], legL: [-0.25, 0, 0], legR: [0.2, 0, 0] };
  },
  gather(t) {
    const s = Math.sin(t * 2.2);
    return { torso: [0.75 + 0.1 * s, 0, 0], head: [0.2, 0, 0], armL: [-1.2 + 0.3 * s, 0, 0.1], armR: [-1.2 - 0.3 * s, 0, -0.1], legL: [-0.3, 0, 0], legR: [0.25, 0, 0] };
  },
  craft(t) {
    const a = t * 5;
    return { _y: -0.12, torso: [0.45, 0, 0], head: [0.4, 0, 0], legL: [-1.3, 0, 0], legR: [-1.3, 0, 0], armL: [-0.95 + Math.sin(a) * 0.12, 0, 0.3], armR: [-0.95 - Math.sin(a) * 0.12, 0, -0.3] };
  },
  sprinkle(t) {
    const pinch = Math.sin(((t % 2) / 2) * TWO_PI);
    return { torso: [0.1, 0, 0], head: [0.3, 0, 0], armL: [-0.9, 0, 0.15], armR: [-0.9 - pinch * 0.45, 0, -0.25 + Math.max(0, pinch) * 0.2] };
  },
  /** เข็นไถล้อ : โน้มตัวดันคันไถ ก้าวขาหนักสลับกัน แขนยันคันจับ */
  plough(t) {
    const s = Math.sin(t * FARM_T.push), heave = Math.abs(Math.cos(t * FARM_T.push)) * 0.05;
    return { _y: -0.04, torso: [0.34 + heave, 0, 0], head: [-0.18, 0, 0], legL: [s * 0.55 - 0.1, 0, 0], legR: [-s * 0.55 - 0.1, 0, 0], armL: [-1.0 - heave, 0, 0], armR: [-1.0 - heave, 0, 0] };
  },
  /** หว่าน : เดินช้า ๆ มือล้วงตะกร้าข้างเอว แล้วเหวี่ยงกวาดออกข้างหน้าเป็นวง */
  cast(t) {
    const c = (t % FARM_T.cast) / FARM_T.cast, s = Math.sin(t * 3.2) * 0.22, dip = c < 0.4 ? ease(c / 0.4) : 1 - ease((c - 0.4) / 0.25), fling = c > 0.4 ? ease((c - 0.4) / 0.3) * (1 - ease((c - 0.75) / 0.25)) : 0;
    return { torso: [0.08 + dip * 0.12, dip * 0.35 - fling * 0.5, 0], head: [0.28, fling * 0.2, 0], legL: [s, 0, 0], legR: [-s, 0, 0], armL: [-0.45, 0, 0.35], armR: [-0.75 - fling * 0.75, 0, 0.75 * dip - fling * 0.9] };
  },
  /** พรวนดิน : ดึงจอบเข้าหาตัวสั้น ๆ */
  hoe(t) {
    const k = 0.5 + 0.5 * Math.sin(t * 3.4);
    return { torso: [0.32 + k * 0.12, 0, 0], head: [0.12, 0, 0], legL: [-0.25, 0, 0], legR: [0.2, 0, 0], armL: [-0.95 + k * 0.4, 0, 0.1], armR: [-1.15 + k * 0.4, 0, -0.1] };
  },
  /** เด็ดฝัก : ยืนเอื้อมสองมือสลับที่เถาบนค้าง */
  pick(t) {
    const a = Math.sin(t * 3), b = Math.sin(t * 3 + Math.PI);
    return { torso: [0.12, a * 0.08, 0], head: [0.1, 0, 0], armL: [-1.35 + Math.max(0, a) * 0.6, 0, 0.1], armR: [-1.35 + Math.max(0, b) * 0.6, 0, -0.1] };
  },
  /** ขุดหลุม : กดพลั่วลงดิน งัดขึ้น แล้วบิดตัวเทดินข้างหลุม */
  shovel(t) {
    const c = (t % 1.5) / 1.5, push = c < 0.35 ? ease(c / 0.35) : 1 - ease((c - 0.35) / 0.2), toss = c > 0.55 ? Math.sin(((c - 0.55) / 0.45) * Math.PI) : 0;
    return { torso: [0.3 + push * 0.3 - toss * 0.2, toss * 0.6, 0], head: [0.2, 0, 0], legL: [-0.3 - push * 0.25, 0, 0], legR: [0.25, 0, 0], armL: [-0.9 + push * 0.25 - toss * 0.5, 0, 0.15], armR: [-0.75 + push * 0.3 - toss * 0.6, 0, -0.15] };
  },
  /** รดน้ำ : ก้มนิด เอียงบัวส่ายช้า ๆ รอบโคน */
  pour(t) {
    const s = Math.sin(t * 1.6);
    return { torso: [0.22, s * 0.16, 0], head: [0.28, 0, 0], legL: [-0.15, 0, 0], legR: [0.15, 0, 0], armL: [-0.5, 0, 0.1], armR: [-1.05 + s * 0.06, 0, -0.08] };
  },
  /** เก็บส้ม : เอื้อมสองมือขึ้นบนพุ่มสลับกัน แล้วก้มวางลงลัง */
  reach(t) {
    const c = (t % 2.6) / 2.6, low = c > 0.72 ? Math.sin(((c - 0.72) / 0.28) * Math.PI) : 0, a = Math.sin(t * 4.2);
    return { torso: [0.05 + low * 0.55, low * 0.5, 0], head: [-0.25 + low * 0.5, 0, 0], armL: [-2.3 - a * 0.25 + low * 1.3, 0, 0.15], armR: [-2.3 + a * 0.25 + low * 1.3, 0, -0.15] };
  },
  /** ตัดกิ่ง : ยกกรรไกรสองมือ หนีบเป็นจังหวะ */
  snip(t) {
    const c = (t % 1.2) / 1.2, k = c < 0.3 ? Math.sin((c / 0.3) * Math.PI) : 0, sway = Math.sin(t * 0.9);
    return { torso: [0, sway * 0.2, 0], head: [-0.2, 0, 0], armL: [-1.75, 0, 0.3 - k * 0.3], armR: [-1.75, 0, -0.3 + k * 0.3], legL: [-0.12, 0, 0], legR: [0.12, 0, 0] };
  },
  stir(t) {
    const s = Math.sin(t * 4);
    return { torso: [0.3, 0, 0], head: [0.2, 0, 0], armL: [-1.0 + s * 0.3, 0, 0.1], armR: [-1.0 - s * 0.3, 0, -0.1] };
  },
  /** ถอนกล้า : ก้มลึก สองมือสลับดึงกล้าขึ้น แล้วฟาดโคนกล้าเบา ๆ ให้ดินหลุดทุกคาบ */
  pull(t) {
    const c = (t % FARM_T.pull) / FARM_T.pull, up = c < 0.7 ? Math.max(0, Math.sin((c / 0.7) * TWO_PI * 2)) : 0, tap = c >= 0.7 ? Math.sin(((c - 0.7) / 0.3) * TWO_PI * 2) : 0;
    return { ...FARM_BEND, armL: [-1.45 + up * 0.35 + tap * 0.25, 0, 0.12], armR: [-1.45 + (c < 0.7 ? Math.max(0, -Math.sin((c / 0.7) * TWO_PI * 2)) * 0.35 : tap * 0.25), 0, -0.12] };
  },
  /** ปักดำ : ก้มลึก มือซ้ายถือกำกล้าใกล้เข่า มือขวาแยกกล้าแล้วจิ้มลงโคลน · ทุก step คาบถอยเท้าทีละข้าง */
  transplant(t) {
    const c = (t % FARM_T.plant) / FARM_T.plant, poke = c < 0.45 ? ease(c / 0.45) : 1 - ease((c - 0.45) / 0.55);
    const k = Math.floor(t / FARM_T.plant) % FARM_T.step, foot = k === 0 ? Math.sin(c * Math.PI) * 0.35 : 0, side = Math.floor(t / (FARM_T.plant * FARM_T.step)) & 1;
    return { ...FARM_BEND, armL: [-1.25, 0, 0.3], armR: [-1.15 - poke * 0.55, 0, -0.1 + poke * 0.12], legL: [-0.35 + (side ? foot : 0), 0, 0.12], legR: [-0.35 + (side ? 0 : foot), 0, -0.12] };
  },
  /** เกี่ยวข้าว : ก้ม มือซ้ายรวบกอข้าว มือขวากวาดเคียวเข้าหาตัวแล้วยกกำข้าววางข้าง */
  reap(t) {
    const c = (t % FARM_T.reap) / FARM_T.reap, cut = c < 0.35 ? ease(c / 0.35) : c < 0.6 ? 1 : 1 - ease((c - 0.6) / 0.4), lift = c >= 0.6 && c < 0.85 ? Math.sin(((c - 0.6) / 0.25) * Math.PI) : 0;
    return { _y: -0.05, torso: [0.85 - lift * 0.3, 0, 0], head: [-0.05, 0, 0], legL: [-0.4, 0, 0.1], legR: [0.05, 0, -0.1], armL: [-1.5 + cut * 0.25 + lift * 0.5, 0, 0.1], armR: [-1.6 + cut * 0.55, lerp(-0.4, 0.5, cut), -0.25] };
  },
});
const fightPose = (t) => ({ torso: [0.25, 0, 0], armR: [-1.6 + Math.sin(t * 14) * 0.9, 0, 0], armL: [-0.5, 0, 0.2], legL: [-0.3, 0, 0], legR: [0.25, 0, 0] });
/** ท่าเดินสัตว์สี่ขา : ขาไขว้ทแยง */
const quadWalk = (ph, amp) => { const s = Math.sin(ph) * amp; return { legFL: [s, 0, 0], legBR: [s, 0, 0], legFR: [-s, 0, 0], legBL: [-s, 0, 0] }; };

const wrapAngle = (a) => a - TWO_PI * Math.round(a / TWO_PI);
const taskOf = (pose) => (pose.startsWith(POSE.workPrefix) ? pose.slice(POSE.workPrefix.length) : null);

/** ท่าของคน ณ เวลา t : พื้นฐานตามสถานะ แล้วซ้อนแขนตามท่าถือของที่แบก (hold = HOLD_POSE หรือ null) */
function humanPose(a, t, hold) {
  const task = taskOf(a.pose), work = task && WORK_OF_TASK[task];
  let p;
  if (a.pose === POSE.walk) p = walkSwing(a.phase * ACTOR.walkRate, ACTOR.walkAmp);
  else if (a.pose === POSE.sit) p = sitPose();
  else if (a.pose === POSE.sleep) p = SLEEP_POSE;
  else if (a.pose === POSE.fight) p = fightPose(t);
  else p = (task && workPose(task, t, a.age, a.castAge, a.nibOff)) || (work ? WORK_ANIM[work](t) : STAND(t));
  if (hold) p = { ...p, ...(hold.arms || {}) };
  return p;
}

/** ท่าสัตว์สี่ขา : หนี = วิ่งเร็วขาไขว้ถี่ · กินหญ้า = ก้มคอ · อื่น ๆ ยืนนิ่งเอียงหัวเล็กน้อย */
function quadPose(a, t) {
  if (a.pose === POSE.flee) return { ...quadWalk(a.phase * ACTOR.quadRate * ACTOR.fleeRate, ACTOR.quadAmp * ACTOR.fleeAmp), neck: [-0.25, 0, 0], tail: [-0.6, 0, 0] };
  if (a.pose === POSE.walk || a.pose === POSE.fight) return quadWalk(a.phase * ACTOR.quadRate, ACTOR.quadAmp);
  if (a.pose === POSE.graze) return { neck: [ACTOR.grazeNeck + Math.sin(t * 0.8) * 0.06, 0, 0], head: [ACTOR.grazeHead, 0, 0], tail: [0, 0, Math.sin(t * 2) * 0.2] };
  return { head: [Math.sin(t * 1.3) * 0.08, 0, 0], tail: [0, 0, Math.sin(t * 2) * 0.2] };
}

/** กวางจาก snapshot.wildlife.deer : หนีแต่ยืนอยู่กับที่ (at = to) = ยืนนิ่ง · เดินแต่ไม่ได้ย้ายช่อง = กินหญ้า */
const deerActor = (d) => ({ ...d, type: 'deer', pose: d.pose === POSE.flee && d.at === d.to ? 'stand' : d.pose });

/** ปลากระโดด (ไม่มี state ของ sim) : ปลาหนึ่งจุด = 1..3 ตัว · ตัวละรอบเวลา period ตามจำนวนปลา (level) · กระโดดช่วงต้นรอบเป็นโค้งพาราโบลาสั้น ๆ · เวลาเริ่มและทิศสุ่มด้วย hash ของ id */
const FISH_JUMP = Object.freeze({ model: 'animal_02_fish', maxPerSpot: 3, period: [9, 3.5], dur: 0.8, height: 0.5, reach: 0.55, scatter: 0.4, scale: 2.2, waveAmp: 0.6, seedSalt: 20, saltStep: 997, slotMul: 8 });

/** createFishJumpers(scene, animalModels, mat, env) → { update(snap, time), count() } */
function createFishJumpers(scene, animalModels, mat, env) {
  const F = FISH_JUMP, model = animalModels[F.model], spots = new Map();
  const spec = { joints: {
    body: { pivot: [0, 0.1, 0], parts: ['body'] }, tail: { parent: 'body', pivot: [0, 0.07, -0.05], parts: ['tail'] },
  } };

  function makeFish() {
    const rig = buildRig(model, spec, mat, MODEL_SCALE * F.scale);
    rig.root.rotation.order = 'YXZ';
    rig.root.visible = false;
    scene.add(rig.root);
    return rig;
  }

  /** ปลาหนึ่งตัว ณ เวลา time : ซ่อนเมื่อไม่ใช่ช่วงกระโดด */
  function drawOne(rig, f, snap, slot, time) {
    const tile = snap.map.tiles[f.tile], level = f.level;
    const period = lerp(F.period[0], F.period[1], clamp01(level)) * (0.85 + 0.3 * env.hash(f.id * F.slotMul + slot, 1)), local = time + env.hash(f.id * F.slotMul + slot, 2) * period;
    const cycle = Math.floor(local / period), k = (local - cycle * period) / F.dur, key = f.id * F.slotMul + slot, salt = F.seedSalt + (cycle % F.saltStep);
    rig.root.visible = k >= 0 && k <= 1;
    if (!rig.root.visible) return;
    const ang = env.hash(key, salt) * TWO_PI, dist = env.hash(key, salt + 1) * F.scatter, dir = env.hash(key, salt + 2) * TWO_PI;
    const x = tile.px * env.unit + Math.sin(ang) * dist * env.unit + Math.sin(dir) * F.reach * (k - 0.5), z = tile.py * env.unit + Math.cos(ang) * dist * env.unit + Math.cos(dir) * F.reach * (k - 0.5);
    rig.root.position.set(x, env.ground(snap, x, z) + F.height * 4 * k * (1 - k), z);
    rig.root.rotation.set(-Math.atan2(F.height * 4 * (1 - 2 * k), F.reach), dir, 0);
    rig.pose({ tail: [0, Math.sin(time * 30) * F.waveAmp, 0] });
  }

  function update(snap, time) {
    const live = new Set();
    for (const f of snap.wildlife.fish) {
      const n = Math.max(1, Math.min(F.maxPerSpot, 1 + Math.floor(f.level * F.maxPerSpot)));
      let rec = spots.get(f.id);
      if (!rec) { rec = []; spots.set(f.id, rec); }
      while (rec.length < n) rec.push(makeFish());
      rec.forEach((rig, slot) => (slot < n ? drawOne(rig, f, snap, slot, time) : (rig.root.visible = false)));
      live.add(f.id);
    }
    for (const [id, rec] of spots) if (!live.has(id)) { for (const r of rec) { scene.remove(r.root); r.root.traverse((o) => o.geometry && o.geometry.dispose()); } spots.delete(id); }
  }
  return { update, count: () => [...spots.values()].reduce((n, r) => n + r.length, 0) };
}

/** สัตว์ในคอก (sim มีแค่จำนวน site.herd ของคอกที่เสร็จ) : ตัวละโมเดลสลับตาม models · เดินไปจุดสุ่มในวงรัศมี roam (หน่วยโลกจากกลางช่อง) แล้วกินหญ้าหรือยืน · จังหวะทั้งหมดคำนวณจากเวลา (ไม่มี state)
 *  period = ความยาวหนึ่งรอบ [ต่ำ, สูง] วินาที · walk = ส่วนของรอบที่เดิน · graze = โอกาสกินหญ้า (ที่เหลือยืน) · scale = ขนาดเทียบสัตว์ป่า · salt = เกลือ hash */
const PEN_HERD = Object.freeze({ type: 'pen', models: ['animal_04_pig', 'animal_07_goat'], center: [0.22, 0.18], roam: 0.32, period: [5, 9], walk: 0.3, graze: 0.6, scale: 0.85, salt: 40, slotMul: 8 });

/** จุดที่ i ของสัตว์ key ในคอก (หน่วยโลกเทียบกลางช่อง) : กระจายทั่ววงด้วย sqrt */
function penPoint(env, key, i) {
  const a = env.hash(key, PEN_HERD.salt + (i % 997) * 2) * TWO_PI, r = Math.sqrt(env.hash(key, PEN_HERD.salt + (i % 997) * 2 + 1)) * PEN_HERD.roam;
  return [PEN_HERD.center[0] + Math.sin(a) * r, PEN_HERD.center[1] + Math.cos(a) * r];
}

/** ท่าของสัตว์ key ณ เวลา time : { x, z (เทียบกลาง), yaw, pose } · ช่วงเดินไล่จากจุดรอบก่อนไปจุดรอบนี้ */
function penMotion(env, key, time) {
  const P = PEN_HERD, period = lerp(P.period[0], P.period[1], env.hash(key, P.salt - 1)), local = time + env.hash(key, P.salt - 2) * period;
  const i = Math.floor(local / period), k = local / period - i, a = penPoint(env, key, i - 1), b = penPoint(env, key, i);
  const w = clamp01(k / P.walk), yaw = Math.atan2(b[0] - a[0], b[1] - a[1]), e = ease(w);
  const pose = w < 1 ? POSE.walk : env.hash(key, P.salt + 3 + (i % 997)) < P.graze ? POSE.graze : 'stand';
  return { x: lerp(a[0], b[0], e), z: lerp(a[1], b[1], e), yaw, pose };
}

/** createPenHerd(scene, animalModels, mat, env) → { update(snap, time), count() } : ฝูงต่อคอก (id คอก) สร้าง/ลดตัวตาม site.herd */
function createPenHerd(scene, animalModels, mat, env) {
  const P = PEN_HERD, pens = new Map();

  function makeAnimal(slot) {
    const model = animalModels[P.models[slot % P.models.length]], rig = buildRig(model, quadSpec(model), mat, MODEL_SCALE * P.scale);
    scene.add(rig.root);
    return rig;
  }

  function drawOne(rig, site, slot, snap, time) {
    const key = site.id * P.slotMul + slot, tile = snap.map.tiles[site.tile], m = penMotion(env, key, time);
    const x = tile.px * env.unit + m.x, z = tile.py * env.unit + m.z;
    rig.root.position.set(x, env.ground(snap, x, z), z);
    rig.root.rotation.y = m.yaw;
    rig.pose(quadPose({ pose: m.pose, phase: time }, time + env.hash(key, P.salt - 3) * 10));
  }

  function drop(rig) { scene.remove(rig.root); rig.root.traverse((o) => o.geometry && o.geometry.dispose()); }

  function update(snap, time) {
    const live = new Set();
    for (const s of snap.sites) {
      if (s.type !== P.type || !(s.herd > 0)) continue;
      const rec = pens.get(s.id) || [];
      pens.set(s.id, rec);
      while (rec.length < s.herd) rec.push(makeAnimal(rec.length));
      while (rec.length > s.herd) drop(rec.pop());
      rec.forEach((rig, slot) => drawOne(rig, s, slot, snap, time));
      live.add(s.id);
    }
    for (const [id, rec] of pens) if (!live.has(id)) { rec.forEach(drop); pens.delete(id); }
  }
  return { update, count: () => [...pens.values()].reduce((n, r) => n + r.length, 0) };
}

/** ที่ยืนของช่างรอบอาคาร : จุดบนวงรัศมี siteRing × รัศมีช่อง กระจายด้วย hash ของ id · face = ทิศหันเข้าหากลางช่อง */
function ringSpot(tile, id, env) {
  const a = env.hash(id, ACTOR.ringSalt) * TWO_PI, r = ACTOR.siteRing * (env.unit / SQRT3), sx = Math.sin(a), sz = Math.cos(a);
  return { x: tile.px * env.unit + sx * r, z: tile.py * env.unit + sz * r, face: Math.atan2(-sx, -sz) };
}

let carryGeo = null;
const carryMats = new Map();
/** กล่องสีของที่แบก (ตัวสำรอง) : geometry ใช้ร่วมกันทุกตัว · วัสดุต่อสีเดียว (ไม่ dispose ตอนลบคน) · ตำแหน่งตามมือสองข้างหน้าตัว */
function carryBox(res) {
  carryGeo = carryGeo || new BoxGeometry(ACTOR.carrySize, ACTOR.carrySize, ACTOR.carrySize);
  const hex = CARRY_COLOR[res] || ACTOR.carryDefault;
  if (!carryMats.has(hex)) carryMats.set(hex, new MeshStandardMaterial({ color: hex, flatShading: true, roughness: 0.9 }));
  const m = new Mesh(carryGeo, carryMats.get(hex));
  m.castShadow = m.receiveShadow = true;
  m.position.set(...ACTOR.carryAt);
  m.userData.shared = true;
  return m;
}

/** ของที่แบกเป็นโมเดล (geometry รวมชิ้นแชร์ทุกคน) : คืน { obj, hold } · ไม่มีในตารางหรือโมเดลยังไม่โหลด = null */
function carryModel(res, models, mat) {
  const spec = CARRY_MODEL[res], model = spec && models[spec[0]];
  if (!model) return null;
  const hold = HOLD_POSE[spec[1]], obj = buildStaticModel(model, mat, { scale: hold.scale || 1 });
  obj.userData.shared = true;
  obj.position.set(...hold.at);
  obj.rotation.set(...hold.rot);
  return { obj, hold };
}

/** โมเดลของคนในหมู่บ้าน : วัย + เพศจริงของคน */
const isWoman = (a) => a.sex === 'f';
const baseModelOf = (a) => (a.kind === 'child' ? KIND.child : a.kind === 'elder' ? KIND.elder : isWoman(a) ? KIND.woman : KIND.man);
/** ชุดตามอาชีพ (folk.json ปั้นจาก tools/art/folkModels.mjs) : folk_<อาชีพ>_<m ชาย | f หญิง | e ผู้สูงอายุ> · เด็ก คนว่างงาน และอาชีพที่ไม่มีชุด ใช้โมเดลพื้นฐาน */
const FOLK_SEX = Object.freeze({ elder: 'e', woman: 'f', man: 'm' });
const folkSexOf = (a) => (a.kind === 'elder' ? FOLK_SEX.elder : isWoman(a) ? FOLK_SEX.woman : FOLK_SEX.man);
/** ออกสำรวจ = ชุดคนเก็บซาก (tools/art/heroModels.mjs) กลับถึงเมืองแล้วจึงกลับไปใส่ชุดตามอาชีพ */
const outfitOf = (a) => (a.trip ? TRIP_OUTFIT : a.coat && a.kind === 'adult' ? RUIN.coat : a.role);
/** ชื่อโมเดลของคนในโลกหลังล่ม : เด็กและคนไม่มีอาชีพมีหลายชุด เลือกจาก look (คนเดิมได้ชุดเดิมตลอด) · ผู้สูงอายุมี em / ef */
function ruinModelOf(a) {
  const sex = folkSexOf({ ...a, kind: 'adult' });
  if (a.kind === 'child') return `folk_ruin_child${a.look % RUIN.children}_${sex}`;
  if (a.kind === 'elder') return `folk_ruin_${a.role === 'healer' ? 'healer' : 'elder'}_e${sex}`;
  return a.role ? `folk_ruin_${RUIN.alias[a.role] || a.role}_${sex}` : `folk_ruin_town${a.look % RUIN.town}_${sex}`;
}
const folkModelOf = (a) => (outfitOf(a) && a.kind !== 'child' ? 'folk_' + outfitOf(a) + '_' + folkSexOf(a) : null);
const villagerModelOf = (a, M) => { const folk = a.pathB && !a.trip && !a.coat ? ruinModelOf(a) : folkModelOf(a); return { name: folk && M[folk] ? folk : baseModelOf(a) }; };

/** ตัวเรียกใช้ : createActors(scene, models, mat, env) → { update(snap, alpha, time, look), count() } · env = { unit, hash(id, salt), ground(snap, x, z) → y } */
/** วงแสงพื้นของคบ : จาน สีคบเพลิงที่กลาง จางเป็น 0 ที่ขอบ (สีคูณ alpha ไว้ในสีเลยเพราะผสมแบบบวก) */
function torchDisc() {
  const g = new CircleGeometry(TORCH_GLOW.radius, TORCH_GLOW.segs), pos = g.getAttribute('position'), c = new Vector3(), col = [];
  const { r, g: gg, b } = new Color(TORCH_GLOW.color);
  for (let i = 0; i < pos.count; i++) {
    c.fromBufferAttribute(pos, i);
    const k = TORCH_GLOW.alpha * Math.max(0, 1 - c.length() / TORCH_GLOW.radius) ** 2;
    col.push(r * k, gg * k, b * k);
  }
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  return g;
}

/** ตัวช่วยงานป่า/น้ำที่ฉากส่งมาใน env.gear (createWorkGear ใน buildings3d.js) · ไม่มี = ไม่วาดของถือ/เอฟเฟกต์ของงานเหล่านี้ */
const NO_GEAR = Object.freeze({ tools: Object.freeze({}), apply() {}, draw() {} });
/** ท่ายืนกับที่ขณะทำงานที่ต้องหันหน้าเข้าเป้า (aim) : ค่า = มุมหันเพิ่ม (ท่ายิงธนูยืนข้าง) */
const AIM_FACE = Object.freeze({ hunt_track: 0, hunt_sneak: 0, hunt_draw: HALF_PI, hunt_hit: HALF_PI, hunt_miss: HALF_PI, fish_cast: 0, fish_wait: 0, fish_pull: 0, fish_got: 0, fish_lost: 0 });
/** คนตัดไม้ยืนห่างโคนต้น stand (ต้นยืน · ยืนฝั่งตรงข้ามทิศล้ม) · ต้นนอน : ยืนห่างโคน along ตามลำต้น และ side ข้างลำต้น */
const FELL = Object.freeze({ stand: 0.42, along: 0.55, side: 0.28 });

/** ต้นที่คนตัดไม้ทำอยู่ : ต้นยืน (ฟัน/ล้ม) = ต้นสุดท้ายของช่อง · ต้นนอน (ลิดกิ่ง/ตัดท่อน) = ต้นล้มที่ใช้ดัชนีต่อจากต้นยืน · คืนที่ยืน ทิศหน้า และต้นไม้ (null = ไม่มีข้อมูล) */
function fellSpot(a, task, snap, env, forestAt) {
  const n = snap.trees[a.at], f = forestAt(a.at), standing = task === 'fell_chop' || task === 'fell_fall';
  const tr = env.treeAt ? env.treeAt(a.at, standing ? n - 1 : n + Math.max(0, (f ? f.fallen : 1) - 1)) : null;
  if (!tr || (standing && n < 1)) return null;
  const sx = Math.sin(tr.fall), cz = Math.cos(tr.fall);
  if (standing) return { x: tr.x - sx * FELL.stand, z: tr.z - cz * FELL.stand, face: tr.fall, tree: tr };
  return { x: tr.x + sx * FELL.along + cz * FELL.side, z: tr.z + cz * FELL.along - sx * FELL.side, face: Math.atan2(-cz, sx), tree: tr };
}

/** ที่ยืนและทิศหน้าของงานป่า/น้ำ (x, z = ที่ยืนปกติ) : null = ใช้ที่ยืนปกติ */
function workSpot(a, snap, env, x, z, forestAt) {
  const task = taskOf(a.pose);
  if (!task) return null;
  if (task.startsWith('fell_')) return fellSpot(a, task, snap, env, forestAt);
  if (a.aim == null || AIM_FACE[task] === undefined) return null;
  const T = snap.map.tiles[a.aim], ax = T.px * env.unit, az = T.py * env.unit;
  return Math.hypot(ax - x, az - z) > ACTOR.aimEps ? { face: Math.atan2(ax - x, az - z) + AIM_FACE[task] } : null;
}

/** อายุท่า : เริ่มนับใหม่เมื่อท่าเปลี่ยน · fishT0 = เวลาเหวี่ยงเบ็ดล่าสุด (null = ไม่ได้ตกปลา · -Infinity = เหวี่ยงไปก่อนที่เราจะเห็น) */
function trackPose(rec, a, t) {
  if (rec.poseKey === a.pose) return;
  rec.poseKey = a.pose;
  rec.poseT0 = t;
  rec.fired.clear();
  const task = taskOf(a.pose) || '';
  if (task === 'fish_cast') rec.fishT0 = t;
  else if (!task.startsWith('fish_')) rec.fishT0 = null;
  else if (rec.fishT0 === null) rec.fishT0 = -Infinity;
}

export function createActors(scene, models, mat, env) {
  const st = { people: new Map(), animals: new Map(), deer: new Map(), siteTiles: new Set(), tick: -1, last: null, forest: new Map(), forestTick: -1, felling: [] }, fish = createFishJumpers(scene, models.animals, mat, env), herd = createPenHerd(scene, models.animals, mat, env);
  const gear = env.gear || NO_GEAR, tools = { ...models.tools, ...gear.tools };
  const M = { ...models.chars, ...models.folk, ...models.animals }, carryModels = { ...models.res, ...models.tools };
  const glow = { flame: new MeshBasicMaterial({ vertexColors: true, toneMapped: false }), disc: torchDisc(), pool: new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false }) };

  function makeRig(spec) {
    const model = M[spec.name], rig = buildRig(model, spec.quad ? quadSpec(model) : humanSpec(model, spec.hand), mat);
    scene.add(rig.root);
    return rig;
  }

  function disposeRec(rec) {
    for (const root of [rec.rig.root, rec.world]) {
      if (!root) continue;
      scene.remove(root);
      root.traverse((o) => { if (o.geometry && !o.userData.shared) o.geometry.dispose(); });
    }
  }

  function newRec(spec) {
    const rig = makeRig(spec), backGear = rig.joints.torso ? rig.joints.torso.children.filter((c) => c.name === BACK_GEAR || WORN.includes(c.name)) : [], offHand = rig.joints.armL ? rig.joints.armL.children.filter((c) => OFF_HAND.includes(c.name)) : [];
    return { name: spec.name, rig, backGear, offHand, spec, phase: 0, yaw: 0, tools: {}, tool: null, box: null, boxRes: null, x: 0, z: 0, prev: null, cur: null, tick: -1, gear: {}, world: null, fired: new Set(), poseKey: null, poseT0: 0, fishT0: null, shot: null };
  }

  /** ป่าของช่อง (snap.forest) : ทำดัชนีใหม่เมื่อ tick เปลี่ยน */
  function forestAt(tile) {
    if (st.forestTick !== st.snapTick) { st.forestTick = st.snapTick; st.forest = new Map((st.snap.forest || []).map((f) => [f.tile, f])); }
    return st.forest.get(tile);
  }

  /** ลุยน้ำ : ตัวจมลงจากผิวน้ำ (บนสะพานพื้นอยู่สูงกว่าน้ำ ไม่จม) */
  const wadeY = (tile, y) => (tile.type === 'stream' && y < 0 ? y - ACTOR.wadeSink : y);
  /** ตำแหน่งเป้าของ tick นี้ (โลก) : ช่องกับช่องปลายทางเกลี่ยด้วย t + เกลี่ยกระจายต่อ id */
  function target(snap, a) {
    const A = snap.map.tiles[a.at], B = snap.map.tiles[a.to], u = env.unit, sp = ACTOR.spread, task = taskOf(a.pose);
    if (a.manual) return { steer: true, x: a.manual.x, z: a.manual.z, y: wadeY(A, env.ground(snap, a.manual.x, a.manual.z)), face: a.manual.face ?? undefined };   // ผู้เล่นบังคับ : ใช้ตำแหน่งจริงทันที
    const bed = a.pose === POSE.sleep && env.sleepSpot ? env.sleepSpot(snap, a) : null;   // หลับกลางแจ้ง : ที่นอนรอบไฟ (world3d)
    if (bed) return { x: bed.x, z: bed.z, y: env.ground(snap, bed.x, bed.z), face: bed.face };
    const fs = a.at === a.to && task && env.fieldSpot ? env.fieldSpot(snap, a.at, task, a.id) : null;
    if (fs) return { x: fs.x, z: fs.z, y: env.ground(snap, fs.x, fs.z) + (fs.lift || 0), face: fs.face };
    if (a.at === a.to && task && st.siteTiles.has(a.at)) {
      const r = ringSpot(A, a.id, env);
      return { x: r.x, z: r.z, y: env.ground(snap, r.x, r.z), face: r.face };
    }
    const x = (A.px + (B.px - A.px) * a.t + (env.hash(a.id, 1) - 0.5) * sp) * u, z = (A.py + (B.py - A.py) * a.t + (env.hash(a.id, 2) - 0.5) * sp) * u;
    const w = a.at === a.to ? workSpot(a, snap, env, x, z, forestAt) : null, wx = w && w.x !== undefined ? w.x : x, wz = w && w.z !== undefined ? w.z : z;
    return { ...w, x: wx, z: wz, y: env.ground(snap, wx, wz) };
  }

  function track(rec, a, snap, dt, moving) {
    const cur = target(snap, a);
    if (!rec.cur || a.manual) { rec.prev = cur; rec.cur = cur; rec.tick = snap.tick; }
    if (rec.tick !== snap.tick) {
      rec.prev = rec.cur; rec.cur = cur; rec.tick = snap.tick;
      const dx = cur.x - rec.prev.x, dz = cur.z - rec.prev.z;
      if (Math.abs(dx) + Math.abs(dz) > ACTOR.moveEps) rec.want = Math.atan2(dx, dz);
    } else rec.cur = cur;
    if (rec.cur.face !== undefined) rec.want = rec.cur.face;
    if (moving) rec.phase += dt;
  }

  function place(rec, alpha, dt) {
    const p = rec.prev, c = rec.cur, root = rec.rig.root;
    const y0 = root.position.y;
    root.position.set(lerp(p.x, c.x, alpha), lerp(p.y, c.y, alpha), lerp(p.z, c.z, alpha));
    if (c.steer && Math.abs(c.y - y0) < 3) root.position.y = y0 + (c.y - y0) * Math.min(1, dt * ACTOR.climbRate);   // ปีนขั้นของพื้นแบบค่อย ๆ ยกตัว
    if (rec.want !== undefined) rec.yaw += wrapAngle(rec.want - rec.yaw) * Math.min(1, dt * ACTOR.turnRate);
    root.rotation.y = rec.yaw;
  }

  /** คบเพลิง : คนที่ sim บอกว่าจุดคบ (a.torch · เดินตอนมืดนอกรัศมีไฟ) และยามตอนกลางคืน (เวรยามไม่มี pose work ใน snapshot จึงดูจากอาชีพ) */
  function toolNameOf(a, night) {
    const task = taskOf(a.pose);
    if (a.torch || (night && a.role === ROLE_GUARD)) return TOOL_TORCH;
    if (task && task in TOOL_OF_TASK) return TOOL_OF_TASK[task];
    if (!a.trip) return (a.pathB && a.pose !== POSE.sleep && RUIN.tool[a.role]) || TOOL_OF_ROLE[a.role] || null;
    return a.pose === POSE.sleep ? null : TOOL_TRIP;
  }

  /** ดินแตกสองข้างผาลไถ / เมล็ดที่เหวี่ยงจากมือ : เม็ดเล็กในกรอบของตัวคน วนตามเวลา */
  function grainsFor(rec, task, t) {
    const G = GRAINS[task];
    if (!G) { if (rec.grains) rec.grains.visible = false; return; }
    if (!rec.grains) { rec.grains = new InstancedMesh(grainGeo, grainMat, GRAIN_N); rec.grains.userData.shared = true; rec.grains.frustumCulled = false; rec.rig.root.add(rec.grains); }
    rec.grains.visible = true;
    for (let i = 0; i < GRAIN_N; i++) {
      const c = ((t / G.period + i * G.lag) % 1 + 1) % 1, k = clamp01((c - G.from) / (1 - G.from)), side = G.sides ? (i & 1 ? 1 : -1) : (i / (GRAIN_N - 1)) * 2 - 1, far = 0.6 + 0.4 * env.hash(i, 7);
      _tip.set(G.at[0] + side * G.spread * k * far, Math.max(0.02, G.at[1] + G.up * 4 * k * (1 - k) * far - G.at[1] * k * k), G.at[2] + G.reach * k * far);
      _gm.makeScale(1, 1, 1).scale(_gs.setScalar(c < G.from || k >= 1 ? 0 : G.size * (0.7 + 0.6 * env.hash(i, 8)))).setPosition(_tip);
      rec.grains.setMatrixAt(i, _gm);
      rec.grains.setColorAt(i, _gc.set(G.color[i % G.color.length]));
    }
    rec.grains.instanceMatrix.needsUpdate = rec.grains.instanceColor.needsUpdate = true;
  }

  /** เครื่องมือถือมือขวา : สร้างตอนต้องใช้ครั้งแรก · ซ่อนตัวอื่น · ไม่ถือเมื่อแบกของ */
  function holdFor(rec, name, models3) {
    for (const [n, g] of Object.entries(rec.tools)) g.visible = n === name;
    if (!name || !models3[name]) return;
    if (!rec.tools[name]) rec.tools[name] = toolGroup(rec.rig, models3[name], mat, glow.flame);
    if (TOOL_ON_BODY[name]) rec.tools[name].position.set(...TOOL_ON_BODY[name]);
    else holdTool(rec.rig, rec.tools[name], 'armR', ACTOR.hand, TOOL_GRIP[name]);
  }

  /** ของที่แบก : โมเดลตามตาราง (ติดกับลำตัวหรือแขนขวา) · ไม่มีโมเดล = กล่องสี · คืนท่าถือที่ใช้ (null = ท่ากล่อง) */
  function setBox(rec, carry) {
    const res = carry ? carry.res : null;
    if (rec.boxRes !== res) {
      if (rec.box) rec.box.removeFromParent();
      const m = res ? carryModel(res, carryModels, mat) : null;
      rec.box = m ? m.obj : res ? carryBox(res) : null;
      rec.hold = m ? m.hold : res ? BOX_HOLD : null;
      if (rec.box && rec.hold.parent === 'body') rec.box.position.y += rec.rig.lift;
      if (rec.box) (rec.hold.parent === 'body' ? rec.rig.body : rec.rig.joints[rec.hold.parent]).add(rec.box);
      rec.boxRes = res;
    }
    return rec.hold;
  }

  /** วงแสงบนพื้นของคนถือคบ : สร้างครั้งแรกที่จุด · ซ่อนเมื่อไม่ถือ */
  function torchGlow(rec, on, t) {
    if (!on) { if (rec.glow) rec.glow.visible = false; return; }
    if (!rec.glow) { rec.glow = new Mesh(glow.disc, glow.pool); rec.glow.userData.shared = true; rec.glow.rotation.x = -Math.PI / 2; rec.glow.position.y = TORCH_GLOW.lift; rec.rig.root.add(rec.glow); }
    const [b, a, hz] = TORCH_GLOW.pulse;
    rec.glow.visible = true;
    rec.glow.scale.setScalar(b + a * Math.sin((t + rec.offset) * hz));
  }

  /** ล้มต้นไม้ที่ช่องของคน (fell_fall) แจ้งฉาก · ต้นนอนเริ่มลิดกิ่งแล้ว (fell_limb/buck) จดไว้ไม่ให้วาดกิ่งใบ */
  function fellEvents(rec, a, task) {
    if (task === 'fell_fall') st.felling.push({ tile: a.at, age: a.age });
    else if ((task === 'fell_limb' || task === 'fell_buck') && !rec.fired.has('limb')) { rec.fired.add('limb'); if (env.markLimbed) env.markLimbed(a.at); }
  }

  function drawHuman(rec, a0, t, night, snap) {
    const task = taskOf(a0.pose), hold = setBox(rec, a0.carry);
    const a = { ...a0, age: t - rec.poseT0, castAge: rec.fishT0 === null ? Infinity : t - rec.fishT0, nibOff: rec.offset, cane: a0.kind === 'elder' && !a0.carry && !task && a0.pose !== POSE.sit && a0.pose !== POSE.sleep };
    let pose = humanPose(a, t + rec.offset, hold);
    const name = a.carry ? null : toolNameOf(a, night);
    if (name === TOOL_TORCH) pose = { ...pose, armR: [-1.1, 0, 0] };
    if (a.cane) pose = { ...pose, armR: CANE_ARM };
    rec.rig.pose(pose);
    holdFor(rec, name, tools);
    torchGlow(rec, name === TOOL_TORCH, t);
    grainsFor(rec, task, t + rec.offset);
    fellEvents(rec, a, task);
    rec.rig.root.updateMatrixWorld(true);
    if (name === TOOL_TORCH && env.flame && rec.tools[name]) { rec.tools[name].localToWorld(_tip.set(...TORCH_GLOW.tip)); env.flame('torch' + a.id, _tip.x, _tip.y, _tip.z, TORCH_GLOW.flame); }
    const inHand = gear.apply(rec, a, task, t, snap) || name === 'tool_axe';
    for (const g of rec.offHand) g.visible = !a.carry && a.pose !== POSE.sleep;
    for (const g of rec.backGear) g.visible = (!inHand || WORN.includes(g.name)) && a.pose !== POSE.sleep;   // นอน = วางของที่สะพาย
  }

  /** ซิงก์ชุดหนึ่ง (people | animals) : สร้างตัวใหม่ · เปลี่ยนโมเดลเมื่อวัยเปลี่ยน · ลบตัวที่หาย */
  function sync(store, list, snap, alpha, dt, t, creature, night) {
    const live = new Set();
    for (const a0 of list) {
      const steer = !creature && snap.pioneer?.manual && a0.id === snap.pioneer.id ? { manual: snap.pioneer.manual, pose: snap.pioneer.manual.moving ? POSE.walk : 'stand', inside: false } : null;
      const a = snap.pathB ? { ...a0, pathB: true, ...steer } : a0, spec = !creature ? villagerModelOf(a, M) : a.pathB && a.type === 'bandit' ? RUIN.bandit : CREATURE_MODEL[a.type];
      if (!spec) continue;
      let rec = store.get(a.id);
      if (rec && rec.name !== spec.name) { disposeRec(rec); store.delete(a.id); rec = null; }
      if (!rec) { rec = newRec(spec); rec.offset = env.hash(a.id, 3) * 10; rec.yaw = env.hash(a.id, 4) * TWO_PI; store.set(a.id, rec); }
      live.add(a.id);
      if (!creature) trackPose(rec, a, t);
      track(rec, a, snap, dt, a.pose === POSE.walk || a.pose === POSE.fight || a.pose === POSE.flee || taskOf(a.pose) in WORK_OF_TASK);
      place(rec, alpha, dt);
      const hidden = a.inside || !!(env.inTent && env.inTent(a));   // ในบ้าน หรือนอนในเต็นท์ของแคมป์ (world3d)
      rec.rig.root.visible = !hidden;
      if (hidden) continue;
      if (spec.quad) rec.rig.pose(quadPose({ pose: a.pose, phase: rec.phase }, t + rec.offset)); else drawHuman(rec, { ...a, phase: rec.phase }, t, night, snap);
    }
    for (const [id, rec] of store) if (!live.has(id)) { disposeRec(rec); store.delete(id); }
  }

  return {
    update(snap, alpha, time, look) {
      const dt = st.last === null ? 0 : Math.min(ACTOR.maxDt, time - st.last);
      st.last = time;
      st.siteTiles = new Set(snap.sites.map((s) => s.tile));
      st.snap = snap;
      st.snapTick = snap.tick;
      st.felling = [];
      const night = !!look && look.fire > ACTOR.torchFire;
      sync(st.people, snap.people, snap, alpha, dt, time, false, night);
      sync(st.animals, snap.animals, snap, alpha, dt, time, true, night);
      sync(st.deer, snap.wildlife.deer.map(deerActor), snap, alpha, dt, time, true, night);
      fish.update(snap, time);
      herd.update(snap, time);
      if (env.setFelling) env.setFelling(st.felling);
      gear.draw(time);
    },
    count: () => st.people.size + st.animals.size + st.deer.size + fish.count() + herd.count(),
  };
}

// ====================== โมเดลนิ่งรวมชิ้น (เจ้าของงานเพิ่ม db5a5c9 · ย้ายมาจาก tools/rig3d.js ตอน merge) ======================
const GLOW_RE = /fire|glow|flame|ember|coal/i;
const UP_AXIS = new Vector3(0, 1, 0);
const staticGeoCache = new WeakMap();

function mergeModelGeometry(model, scale = MODEL_SCALE, splitGlow = false) {
  let byKey = staticGeoCache.get(model);
  if (!byKey) { byKey = new Map(); staticGeoCache.set(model, byKey); }
  const key = `${scale}:${splitGlow ? 1 : 0}`;
  if (byKey.has(key)) return byKey.get(key);

  const solidPos = [], solidCol = [];
  const glowPos = [], glowCol = [];
  for (const [name, part] of Object.entries(model.parts)) {
    const isGlow = splitGlow && GLOW_RE.test(name);
    const dstPos = isGlow ? glowPos : solidPos;
    const dstCol = isGlow ? glowCol : solidCol;
    for (let i = 0; i < part.pos.length; i++) dstPos.push(part.pos[i] * scale);
    for (let i = 0; i < part.col.length; i++) dstCol.push(part.col[i]);
  }

  const makeGeo = (pos, col) => {
    if (!pos.length) return null;
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  };

  const entry = { solid: makeGeo(solidPos, solidCol), glow: makeGeo(glowPos, glowCol) };
  byKey.set(key, entry);
  return entry;
}

export function buildStaticModel(model, mat, { scale = MODEL_SCALE, glowMat = null } = {}) {
  const { solid, glow } = mergeModelGeometry(model, scale, Boolean(glowMat));
  if (!glow || !glowMat) {
    const mesh = new Mesh(solid, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  const group = new Group();
  const body = new Mesh(solid, mat);
  body.castShadow = body.receiveShadow = true;
  group.add(body);
  group.add(new Mesh(glow, glowMat));
  return group;
}

export function buildStaticInstanced(model, mat, placements, { scale = MODEL_SCALE, glowMat = null } = {}) {
  const { solid, glow } = mergeModelGeometry(model, scale, Boolean(glowMat));
  const count = placements.length;
  const dummy = new Matrix4();
  const q = new Quaternion();
  const pos = new Vector3();
  const scl = new Vector3(1, 1, 1);

  const makeInst = (geo, material, shadow) => {
    const inst = new InstancedMesh(geo, material, count);
    inst.castShadow = inst.receiveShadow = shadow;
    for (let i = 0; i < count; i++) {
      const p = placements[i];
      pos.set(p.x || 0, p.y || 0, p.z || 0);
      q.setFromAxisAngle(UP_AXIS, p.yaw || 0);
      const s = p.scale ?? 1;
      scl.set(s, s, s);
      dummy.compose(pos, q, scl);
      inst.setMatrixAt(i, dummy);
    }
    inst.instanceMatrix.needsUpdate = true;
    return inst;
  };

  if (!glow || !glowMat) return makeInst(solid, mat, true);
  const group = new Group();
  group.add(makeInst(solid, mat, true));
  group.add(makeInst(glow, glowMat, false));
  return group;
}
