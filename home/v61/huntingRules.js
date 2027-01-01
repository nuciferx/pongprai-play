// huntingRules.js — กติกาทุ่งรอยเท้า : ของป่าหมุนเวียนรายวัน · สัตว์ R1–R3 P0–P2 D0–D2 (สมอง+ฝูง) · หอกหนึ่งเล่ม · ซากสัตว์ · บทสอนรอบแรก · ไม่รู้จัก DOM และ Three
// เซฟ g.sites.hunting = { got[i], pickedDay[i], met, seen, huntV2 } (รูป huntV2 ดู huntingSave.js) · บ่วงเดิม s.snares ถูกย้ายเข้า huntV2 ตอนเปิดครั้งแรก
// R = createRules(g, S, heroAt) เรียกหลัง enterSite → { herd, carcasses, carcass, spear, drop, things, offers, act, step, goal, target, choose, down, up, cancel, covered, threatened, offerThrow, offerMelee, offerAir, melee, weapon, setWeapon, tutorial, state }
// herd[i] = { id, kind, x, z, yaw, state, act (ท่ากินตามจุด : graze peek walk drink scratch root rest sniff … ), clip, speed, lift, visible, threat 0..1, aim } (threat = ความคืบหน้าของขู่ · aim = { x, z, yaw, len } | null แนวพุ่ง) · carcasses = [{ id, kind, x, z, yaw, fresh }] ซากทุกตัวที่ภาพวาด (fresh = ล้มในรอบเล่นนี้ ให้เล่น die ตั้งแต่ต้น) · carcass = ซากที่ใกล้คนที่สุด | null (ชั่วคราว) · drop = ชิ้น (ซาก/หอก) ที่ใกล้คนที่สุด | null · things.kind = carcass | spear
// S ที่ใช้ : clearings[{id,c,paths,hides}] streamOf onBridge trees height footY standAt start finds field?.cellAt(p) → { cover, heightU } | null
import { add, gain, say } from './bag.js';
import { ANIMALS, HUNT_TEXT, SPEAR } from './configHuntPlay.js';
import { STATE, clipOf } from './huntingBrain.js';
import { actOf } from './huntingRoam.js';
import { carcassesOf, dropById, dropKind, nearestDrop } from './huntingDrops.js';
import { heldId } from './ch1/huntRules.js';
import { airOffer, meleeHit, meleeOffer, setWeapon, throwerOf, weaponOf } from './huntingMelee.js';
import { canCut, fieldOffer, wayOf, yieldOf } from './ch1/butcherRules.js';
import { BUTCHER_ACT, BUTCHER_TEXT } from './ch1/configButcher.js';
import { THROW_ID, THROW_PREY, THROW_TEXT } from './ch1/configThrow.js';
import { pickTarget } from './huntingSpear.js';
import { huntedNear, threatNear, viewOf } from './huntingThreat.js';
import { stage } from './huntingPreyStage.js';
import { tutorial } from './huntingTutor.js';
import { advance, animalsOf, coveredAt, openWorld, scare, targetsOf } from './huntingWorld.js';
import { siteAct } from './siteRules.js';
import { dayOf } from './ch1/mode.js';
import { foeApi } from './ch1/fightRules.js';

/* ---------- ของป่า (เซฟรายจุด) ---------- */
/** ก่อน enterSite : ปรับความยาว got ให้เท่าจำนวนจุดปัจจุบันโดยรักษาจุดเก่า · มี s แต่ got เสีย = เติมครบ (enterSite ล้างทั้งอาร์เรย์เมื่อความยาวไม่ตรง) */
export function keepFinds(g, S) {
  const s = g.sites?.[S.id];
  if (!s || typeof s !== 'object') return;
  const got = Array.isArray(s.got) ? s.got : [];
  s.got = S.finds.map((_, i) => (got[i] === 0 ? 0 : 1));
}
/** เติมส่วนที่เซฟเก่าไม่มี : วันเก็บของจุดที่เก็บแล้ว (วันเสีย = วันนี้) */
export function fillHunting(g, S) {
  const s = g.sites[S.id], days = Array.isArray(s.pickedDay) ? s.pickedDay : [];
  s.pickedDay = S.finds.map((_, i) => (s.got[i] ? null : Number.isFinite(days[i]) ? days[i] : dayOf(g)));
  return s;
}
/** ของที่ครบคืนกลับมาจุดละหนึ่ง (ข้ามหลายวันก็ได้ชุดเดียว) · คืนจำนวนจุดที่กลับมา */
export function renewFinds(s, finds, day) {
  let n = 0;
  finds.forEach((f, i) => {
    if (s.got[i] || !f.nights || day - s.pickedDay[i] < f.nights) return;
    s.got[i] = 1; s.pickedDay[i] = null; n++;
  });
  return n;
}
function pickFind(g, S, s, o) {
  if (!s.got[o.i]) return [];
  const events = siteAct(g, S, o);
  if (!s.got[o.i]) s.pickedDay[o.i] = dayOf(g);
  return events;
}

/* ---------- ซากกับหอกบนพื้น ---------- */
const carcassLabel = (d) => HUNT_TEXT.pick(ANIMALS[d.kind]?.label ?? '');
const pickOffer = (w, kind) => (gg, i) => {
  const d = dropById(w.v, i);
  if (!d || dropKind(d) !== kind) return null;
  const pick = { label: kind === 'carcass' ? carcassLabel(d) : HUNT_TEXT.pickSpear, anim: 'gather', ms: SPEAR.gather, id: i, ...(gg.ride ? { stop: HUNT_TEXT.dismount } : {}) };
  return kind === 'carcass' ? fieldOffer(gg, d.kind, { ...pick, kind, i, at: { x: d.x, z: d.z } }) : pick;
};
/** หยิบชิ้นออกจากทุ่งครั้งเดียว · เก็บซากที่เราล่าเองจบบทสอน (ซากที่สัตว์ล้มไม่นับ) · หยิบไม่ได้แล้ว = null */
function take(w, o) {
  const d = w.spear.claim(o.i, w.hero);
  if (d?.animalId && !d.by) w.v.taught = true;
  return d;
}
/** ชำแหละจบ (บทที่ 1) : ซากออกจากทุ่งแล้วได้ของตามวิธีแทนทั้งตัว */
function butcher(w, o) {
  if (!canCut(w.g)) return [say(BUTCHER_TEXT.needKnife)];
  return take(w, o) ? [{ type: 'collect' }, ...yieldOf(w.g, wayOf(o.way)), { type: 'things' }] : [say(BUTCHER_TEXT.gone)];
}
/** เก็บซาก/หอก : ตรวจ id ระยะ และคู่ drop↔spear ในธุรกรรมเดียว แล้วเพิ่มของก่อนปล่อยเหตุการณ์ gain (ซากหายไปพร้อมกับ v.drop) */
function collect(w, o) {
  const d = take(w, o);
  if (!d) return [];
  const list = Object.entries(d.items);
  for (const [id, n] of list) add(w.g, id, n);
  return [{ type: 'collect' }, ...list.map(([id, n]) => gain(id, n)), { type: 'things' }];
}
function syncThings(w, things) {
  things.length = 0;
  for (const d of w.v.drops) things.push({ kind: dropKind(d), i: d.id, x: d.x, z: d.z, r: 0 });
}
function syncHerd(w, herd) {
  herd.forEach((h, i) => {
    const a = w.v.animals[w.specs[i].id];
    Object.assign(h, { x: a.x, z: a.z, yaw: a.yaw, state: a.state, act: actOf(a), clip: clipOf(a, w.specs[i].def), speed: a.speed ?? 0, lift: a.lift ?? 0, visible: a.state !== STATE.taken }, viewOf(a, w.specs[i].def));
  });
}
/** ปุ่มพุ่งหอก : ถือหอก ready+มีเป้า (มีซากค้างก็พุ่งได้) = "พุ่งหอก" · กำลังง้าง = "ง้าง…" แล้ว "ปล่อยเพื่อพุ่ง" · อื่น ๆ = null */
function throwOffer(w, R) {
  if (w.g.ride) return null;
  const arm = throwerOf(w), d = arm.drawing(), text = arm === w.stone ? THROW_TEXT : HUNT_TEXT;
  if (d) return { kind: 'throw', throw: true, anim: null, id: d.id, held: true, label: d.ticks >= SPEAR.draw ? text.release : HUNT_TEXT.drawing };
  const id = arm.view(w.hero).state === 'ready' && weaponOf(w)?.thrown ? R.target() : null;
  return id ? { kind: 'throw', throw: true, anim: null, id, label: throwLabel(w) } : null;
}
const throwLabel = (w) => (weaponOf(w)?.id === THROW_ID ? THROW_TEXT.act : HUNT_TEXT.throwBtn);
/** ตัวที่เป็นเป้าของอาวุธในมือได้ (หินใช้กับกระต่ายเท่านั้น) */
const quarry = (w) => (weaponOf(w)?.id === THROW_ID ? animalsOf(w).filter((a) => a.kind === THROW_PREY) : w.foe?.hostile() ? targetsOf(w) : animalsOf(w));

/** hero = จุดยืนตอนเปิดแผนที่ { x, z } · events ของ step : throw spear-land flee alert collect things dawn refresh gain say */
export function createRules(g, S, heroAt) {
  const s = fillHunting(g, S); renewFinds(s, S.finds, dayOf(g));
  const w = openWorld(g, S, heroAt, s), { v, specs } = w, herd = specs.map((sp) => ({ id: sp.id, kind: sp.kind })), things = [];
  S.startle = (at) => scare(w, at, null);   // เสียงดังที่ at : สัตว์ใกล้ ๆ หนี (ฟันหญ้า ch1/mowRules.js)
  const sync = () => { syncHerd(w, herd); syncThings(w, things); };
  const DO = { carcass: (gg, SS, o) => collect(w, o), spear: (gg, SS, o) => collect(w, o), [BUTCHER_ACT.field]: (gg, SS, o) => butcher(w, o), find: (gg, SS, o) => pickFind(gg, SS, s, o) };
  function act(gg, SS, o) {
    if (o.stop) return siteAct(gg, SS, o);
    const out = (DO[o.kind] ?? siteAct)(gg, SS, o);
    syncThings(w, things);
    return out;
  }
  sync();
  const R = {
    herd, things, act, state: v, specs, world: w,   // world = สถานะโลกของกติกา (เทส/จัดฉาก : w.hx = เซสชันล่าในหน่วยความจำ)
    offers: { carcass: pickOffer(w, 'carcass'), spear: pickOffer(w, 'spear') },
    get spear() { return w.spear.view(w.hero); },
    /** มือที่พุ่ง/ปาอยู่ : หอก หรือหินของบทที่ 1 (หน้าตาเดียวกับ R.spear + spread วงที่หินอาจตก) */
    get arm() { return throwerOf(w).view(w.hero); },
    get stone() { return w.stone.view(w.hero); },
    get throwLabel() { return throwLabel(w); },
    get drop() { return nearestDrop(v.drops, w.hero); },
    get carcasses() { return carcassesOf(v, w.fresh); },
    get carcass() { const d = nearestDrop(v.drops.filter((x) => x.animalId), w.hero); return d ? carcassesOf({ drops: [d] }, w.fresh)[0] : null; },
    /** มีตัวที่กำลังขู่/พุ่งใกล้ at (PRED.near) : ปุ่มอาวุธชนะปุ่มเก็บของ */
    threatened: (at) => threatNear(animalsOf(w), at),
    /** กำลังถูกล่า (ล้อม/ไล่/ขู่/พุ่งในระยะ 8) */
    hunted: (at) => huntedNear(animalsOf(w), at) || !!R.foe?.hot(at),
    foe: foeApi(w),   // คนเฝ้าลัง (ch1/fightRules.js) | null
    /** จัดฉากให้เห็นขั้น 2 (เครื่องมือผู้พัฒนา) : 'howl' | 'deer' | 'boar' | 'eat' · ใส่ hero = ย้ายไปจุดดู */
    stage: (name, hero) => stage(w, name, hero),
    covered: (p) => coveredAt(S, p),
    tutorial: () => tutorial(w),
    /** ลูกศรชี้ : บทสอน → ซาก/หอกของเราบนพื้น (ไม่ชี้ซากที่สัตว์ล้ม) → null (ให้ siteGoalAt ชี้ของป่า) */
    goal: () => tutorial(w)?.at ?? nearestDrop(v.drops.filter((d) => !d.by), w.hero),
    target: () => pickTarget(S, quarry(w), w.hero, w.chosen, w.ctx.screen),
    choose: (id) => { w.chosen = id ?? null; },
    /** กดง้าง · free = 'aim' (เล็งเอง) | true (ไม่มีเป้าก็พุ่งไปข้างหน้า) | ไม่ใส่ = ต้องมีเป้า */
    down: (free) => throwerOf(w).down(R.target(), free),
    /** ตั้งจุดเล็งดิบระหว่างง้าง (ดู huntingSpear.js aim) */
    aim: (p, mode, cancel) => throwerOf(w).aim(p, mode, cancel),
    up(at) { w.hero = { x: at.x, z: at.z }; const ev = throwerOf(w).up(w.hero); syncThings(w, things); return ev; },
    cancel: () => throwerOf(w).cancel(),
    offerThrow: () => throwOffer(w, R),
    /** อาวุธที่ถืออยู่ (เซฟ · มือเปล่า = null) · เลือกใหม่ได้เมื่อไม่ได้ง้างและหอกไม่ได้บิน */
    get weapon() { return weaponOf(w)?.id ?? null; },
    guns: w.guns,   // อาวุธยิง (guns/gunRules.js)
    get held() { return heldId(g, w.v.weapon); },   // ของในมือรวมมีด
    setWeapon: (id) => setWeapon(w, id),
    /** ปุ่มตีประชิดเมื่อมีเป้าในระยะ · ฟันลม (ขวาน เคียว) · ถึงจังหวะ hit ของท่า : ตัดสินโดน → เหตุการณ์ melee (+things) */
    offerMelee: () => meleeOffer(w),
    offerAir: () => airOffer(w),
    melee(at, yaw, targetId) { w.hero = { x: at.x, z: at.z }; const ev = meleeHit(w, at, yaw, targetId); syncThings(w, things); return ev; },
    /** ทุกเฟรม · ctx = { moving, running, ride, screen:[{id,px}], camYaw } */
    step(_g, _S, at, dt, ctx = {}) {
      const ev = advance(w, at, dt, ctx);
      const dawn = ev.findIndex((e) => e.type === 'dawn');
      if (dawn >= 0) ev.splice(dawn, 1, ...(renewFinds(s, S.finds, dayOf(g)) ? [{ type: 'refresh' }] : []));
      sync();
      return ev;
    },
  };
  Object.defineProperties(herd, { carcass: { get: () => R.carcass }, carcasses: { get: () => R.carcasses } });   // ภาพสัตว์อ่านซากจาก herd.carcass ได้โดยไม่ต้องเพิ่มพารามิเตอร์
  return R;
}
