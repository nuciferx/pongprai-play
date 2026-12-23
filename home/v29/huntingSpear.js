// huntingSpear.js — กติกาหอกหนึ่งเล่ม : เลือกเป้า ง้าง (36 tick) บิน (21 tick) โดน/พลาด ห่อและหอกบนพื้น · ตรรกะล้วน ไม่สุ่ม ไม่รู้จักภาพ
// สถานะที่เซฟอยู่ใน v.spear (ready | flight | ground) · การง้างอยู่ในหน่วยความจำเท่านั้น (เซฟแล้วกลับเป็น ready)
// คู่ drop↔หอก : drop.spear !== false = หอกปักคาซาก (v.spear ground ผูก dropId) · drop.spear === false = ขวาน/เคียวล้ม หอกยังอยู่กับตัว (v.spear ready) · ไม่มี drop = หอก ready หรือ flight
// env = { g, S, v (s.huntV2), hero(): {x,z}, animal(id), animals(): [], itemsOf(a), hitOf(a)? (ระยะโดนของชนิด ไม่ใส่ = SPEAR.hit), take(a, day), noise(L) }
// โดน = ซากล้มตรงที่ตัวสัตว์อยู่ตอนโดน (v.drop มี kind yaw) หอกปักที่ซาก · พลาด = หอกปักที่จุดตก
import { SPEAR, WATER } from './configHuntPlay.js';
import { groundedAnimal } from './huntingBrain.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const mix = (a, b, k) => a + (b - a) * k;

/** คู่ drop↔หอกถูกต้องไหม (ใช้ตอนเก็บและตอนอ่านเซฟ) */
export const paired = (d, s) => (d.spear === false ? s.state === 'ready' : s.state === 'ground' && s.dropId === d.id);

export const newSpear = () => ({ state: 'ready', start: null, L: null, id: null, ticks: 0, day: 0, dropId: null });

/** ความสูงเส้นโค้ง u ∈ [0,1] : มือ → ปลายทาง บวกยกกลาง 4u(1−u)×arc */
export const arcY = (y0, y1, u) => mix(y0, y1, u) + 4 * u * (1 - u) * SPEAR.arc;

/** แนวจากคนถึงจุด to ผ่านได้ไหม : ไม่ข้ามน้ำเปิด ไม่ชนลำต้น ไม่ติดสันเนิน (ตรวจทุก ≤0.125) */
export function lineClear(S, from, to) {
  const d = dist(from, to), n = Math.max(1, Math.ceil(d / SPEAR.sample)), y0 = S.footY(from.x, from.z) + SPEAR.hand, y1 = S.footY(to.x, to.z);
  for (let i = 1; i <= n; i++) {
    const u = i / n, p = { x: mix(from.x, to.x, u), z: mix(from.z, to.z, u) };
    if (S.streamOf(p) < WATER && !S.onBridge(p.x, p.z)) return false;
    if (S.trees.some((t) => dist(p, t) < t.r)) return false;
    if ((1 - u) * d >= SPEAR.ridgeTail && S.footY(p.x, p.z) > arcY(y0, y1, u) + SPEAR.ridgePad) return false;
  }
  return true;
}
/** เป้าได้ไหม : อยู่บนพื้น ไม่ซ่อน ระยะ ≤4.5 และแนวโล่ง */
export const eligible = (S, a, hero) => !!a && groundedAnimal(a) && dist(a, hero) <= SPEAR.reach + 1e-9 && lineClear(S, hero, a);

/** เลือกเป้า : ตัวที่แตะเลือกก่อนถ้ายังใช้ได้ · ไม่มี = ใกล้กลางจอที่สุด (เสมอใช้ d แล้ว id) · screen ไม่ส่ง = ถือว่าทุกตัวอยู่บนจอ */
export function pickTarget(S, animals, hero, chosen, screen) {
  const chosenA = chosen == null ? null : animals.find((a) => a.id === chosen);
  if (chosenA && eligible(S, chosenA, hero)) return chosenA.id;
  const list = animals.filter((a) => eligible(S, a, hero)).map((a) => ({ id: a.id, d: dist(a, hero), px: screen ? screen.find((s) => s.id === a.id)?.px : 0 })).filter((c) => c.px !== undefined);
  list.sort((p, q) => p.px - q.px || p.d - q.d || (p.id < q.id ? -1 : 1));
  return list[0]?.id ?? null;
}

/** ระยะโดนของตัว id (ชนิดกำหนดเอง ไม่ใส่ = SPEAR.hit) */
const hitFor = (env, id) => { const a = id == null ? null : env.animal(id); return a && env.hitOf ? env.hitOf(a) : SPEAR.hit; };

/** สถานะให้ภาพ (R.spear) : { state, draw, id, at, dir, land, hit } · hit = รัศมีวงนำเป้าตามชนิดของเป้า */
function spearView(env, draw, hero) {
  const { S, v, animal } = env, s = v.spear, hand = { x: hero.x, y: S.footY(hero.x, hero.z) + SPEAR.hand, z: hero.z };
  if (s.state === 'flight') return { ...flightView(S, s), hit: hitFor(env, s.id) };
  if (s.state === 'ground') return { state: 'ground', draw: 0, id: v.drop?.animalId ?? null, at: { x: v.drop.x, y: S.footY(v.drop.x, v.drop.z), z: v.drop.z }, dir: { x: 0, y: -0.4, z: 1 }, land: { x: v.drop.x, z: v.drop.z }, hit: SPEAR.hit };
  const a = draw && animal(draw.id);
  return { state: draw ? 'draw' : 'ready', draw: draw ? Math.min(1, draw.ticks / SPEAR.draw) : 0, id: draw?.id ?? null, at: hand, dir: { x: 0, y: 0, z: 1 }, land: a ? { x: a.x, z: a.z } : null, hit: hitFor(env, draw?.id) };
}
function flightView(S, s) {
  const u = s.ticks / SPEAR.flight, y1 = S.footY(s.L.x, s.L.z), at = { x: mix(s.start.x, s.L.x, u), y: arcY(s.start.y, y1, u), z: mix(s.start.z, s.L.z, u) };
  const dx = s.L.x - s.start.x, dz = s.L.z - s.start.z, dy = y1 - s.start.y + 4 * (1 - 2 * u) * SPEAR.arc, len = Math.hypot(dx, dy, dz) || 1;
  return { state: 'flight', draw: 1, id: s.id, at, dir: { x: dx / len, y: dy / len, z: dz / len }, land: { x: s.L.x, z: s.L.z } };
}

/** ตีโดนในระยะประชิด : ซากล้มตรงที่ตัวอยู่ · spearStays = แทงด้วยหอก หอกปักคาซากเหมือนพุ่งโดน · ขวาน/เคียว = หอกยังอยู่กับตัว (spear:false) · เสียงทำให้ตัวใน 4.5 หนีรอบถัดไป */
function strikeAt(env, a, spearStays) {
  const { g, v } = env, id = `${g.day}:${++v.seq}`;
  v.drop = { id, day: g.day, x: a.x, z: a.z, animalId: a.id, kind: a.kind, yaw: a.yaw, items: { ...env.itemsOf(a) }, spear: spearStays };
  env.take(a, g.day);
  v.spear = spearStays ? { ...newSpear(), state: 'ground', dropId: id } : newSpear();
  env.noise(a, a.id);
}

export function createSpear(env) {
  const { g, S, v } = env; let draw = null;
  const sp = () => v.spear, ok = (id) => eligible(S, env.animal(id), env.hero());

  /** กดง้างด้วยเป้า id · true = รับ (ต้องว่างมือ ไม่ได้ขี่ และเป้าใช้ได้) */
  function down(id) {
    if (sp().state !== 'ready' || v.drop || draw || g.ride || id == null || !ok(id)) return false;
    draw = { id, ticks: 0 };
    return true;
  }
  const cancel = () => { draw = null; };
  /** ปล่อย : ครบ 36 tick และเป้ายังใช้ได้ = พุ่ง · ไม่ครบ = คืน ready เงียบ ๆ · เรียกซ้ำไม่ได้ผลซ้ำ */
  function up(hero) {
    const d = draw; draw = null;
    if (!d || d.ticks < SPEAR.draw || g.ride || !ok(d.id)) return [];
    const a = env.animal(d.id);
    v.spear = { ...newSpear(), state: 'flight', id: d.id, day: g.day, L: { x: a.x, z: a.z }, start: { x: hero.x, y: S.footY(hero.x, hero.z) + SPEAR.hand, z: hero.z } };
    v.firstThrow = true;
    return [{ type: 'throw' }];
  }
  /** ตกถึงพื้น : โดนเมื่อตัวเดิมยังแตะพื้น (ไม่ได้บิน) และห่างจุดตก ≤ระยะโดนของชนิด (0.45 ถ้าไม่กำหนด) · เสียงทำให้ตัวอื่นใน 4.5 หนีรอบถัดไป */
  function land(s) {
    const a = env.animal(s.id), reach = a && env.hitOf ? env.hitOf(a) : SPEAR.hit, hit = !!a && groundedAnimal(a) && dist(a, s.L) <= reach + 1e-9, id = `${s.day}:${++v.seq}`, at = hit ? a : s.L;
    v.drop = { id, day: s.day, x: at.x, z: at.z, animalId: hit ? s.id : null, kind: hit ? a.kind : null, yaw: hit ? a.yaw : 0, items: hit ? { ...env.itemsOf(a) } : {}, spear: true };
    if (hit) env.take(a, s.day);
    v.spear = { ...newSpear(), state: 'ground', dropId: id };
    env.noise(s.L, hit ? s.id : null);
    return [{ type: 'spear-land', x: at.x, z: at.z, hit }, { type: 'things' }];
  }
  /** หลังสมองสัตว์ทุก tick */
  function tick() {
    if (draw) { if (g.ride || !ok(draw.id)) draw = null; else if (draw.ticks < SPEAR.draw) draw.ticks++; }
    const s = sp();
    if (s.state !== 'flight') return [];
    s.ticks++;
    return s.ticks >= SPEAR.flight ? land(s) : [];
  }
  /** เก็บซาก/หอก : ตรวจ id ระยะ และคู่ drop↔spear ซ้ำ แล้วคืนหอก · → drop ที่ได้ | null */
  function claim(id, hero) {
    const d = v.drop;
    if (!d || d.id !== id || !paired(d, sp()) || g.ride || dist(hero, d) > SPEAR.pick + 1e-9) return null;
    v.drop = null; v.spear = newSpear();
    return d;
  }
  return { down, up, cancel, tick, claim, strike: (a, spearStays) => strikeAt(env, a, spearStays), view: (hero) => spearView(env, draw, hero), drawing: () => draw };
}
