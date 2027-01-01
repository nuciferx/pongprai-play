// huntingWorld.js — สถานะโลกของกติกาทุ่งรอยเท้า : เปิดเซฟ (รุ่น 2 หรือย้ายบ่วงเดิม) · วันใหม่ · วิ่งทีละ tick 1/60 · ตรรกะล้วน ไม่รู้จัก DOM และ Three
// w = { g, S, s, v (= s.huntV2), specs, byId, take (= takeAnimal ให้ huntingPreyFight), hx (หน่วยความจำของการล่า · huntingPreyFight.js), hero, ctx, acc, pending:Set(id), news, latch, fresh:Set(id ซากที่ล้มในรอบเล่นนี้), queue:[], tut:{k}, chosen, spear, stone (มือปาหินของบทที่ 1 · ch1/throwRules.js), pk (คิวฝูงหมาป่า), hurtCd (tick กันโดนซ้ำ), openT (tick ตั้งแต่เปิด/ขึ้นวัน) } · huntingRules.js ห่อเป็น R ให้ siteMain.js
import { add, gain, say } from './bag.js';
import { ANIMALS, HUNT_TEXT, ROSTER, SIM, SPEAR } from './configHuntPlay.js';
import { HUNT7 as H } from './configHunt7.js';
import { PRED } from './configPredators.js';
import { targetable } from './huntingAim.js';
import { STATE, newAnimal, takeAnimal, tickAnimal } from './huntingBrain.js';
import { alarm, assignGuards, newNews, spread } from './huntingFlock.js';
import { lossPack, packTick, resetPacks, woundPack } from './huntingPack.js';
import { carcassItems, heldId, roams } from './ch1/huntRules.js';
import { createThrow, openThrown } from './ch1/throwRules.js';
import { WEAPONS } from './configWeapons.js';
import { BOW } from './guns/configGuns.js';
import { createGuns, openShafts } from './guns/gunRules.js';
import { warmRoutes } from './huntingPreyMove.js';
import { preyTick } from './huntingPrey.js';
import { leaders } from './huntingRoam.js';
import { freshHunt, freshV2, migrateSnares, readV2 } from './huntingSave.js';
import { createSpear } from './huntingSpear.js';
import { applyHit, tk } from './huntingThreat.js';
import { advanceTutorial, warnTips } from './huntingTutor.js';
import { dayOf } from './ch1/mode.js';
import { fights, hurtBody, isDead } from './ch1/woundRules.js';
import { FOE, FOE_ID } from './ch1/configFoe.js';
import { openFoe, settleFoe, tickBrace } from './ch1/fightRules.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** g ใส่มา = เฉพาะตัวที่ปล่อยลงทุ่งตอนนี้ (ก่อนมีบ้านไม่มีสัตว์ร้าย) */
export const specsOf = (S, g) => ROSTER.map((r) => ({ ...r, def: { ...ANIMALS[r.kind], kind: r.kind }, clear: S.clearings.find((c) => c.id === r.clearing) })).filter((sp) => sp.clear && (!g || roams(g, sp.def)));
export const coveredAt = (S, p) => S.field?.cellAt(p)?.cover === true;
export const animalsOf = (w) => w.specs.map((sp) => w.v.animals[sp.id]);
/** ทุกตัวที่อาวุธโดนได้ : สัตว์ + คนเฝ้าลัง (เปิดเฉพาะระบบบาดแผล · ch1/foeRules.js) */
export const targetsOf = (w) => (w.foe?.alive() ? [...animalsOf(w), w.foe.body] : animalsOf(w));
/** รอบสอนของ R1 : กินทั้งวันจนเก็บซากแรก · ไม่เดินสลับจนพุ่งครั้งแรก */
const setTeach = (w, sp) => { sp.always = !!sp.teach && !w.v.taught; sp.still = sp.always && !w.v.firstThrow; };

/** บริบทหนึ่ง tick : ท่าทางผู้เล่นจาก ctx { moving, running, ride } (ย่อ = ยืนในพงสูงและไม่วิ่ง) */
export function mkT(w, ctx) {
  const covered = coveredAt(w.S, w.hero), running = !!ctx.running && !!ctx.moving;
  return { w, S: w.S, min: w.g.min, day: dayOf(w.g), hero: w.hero, covered, crouch: (covered || !!ctx.low) && !running, moving: !!ctx.moving, running, ride: !!ctx.ride, noise: new Set(), all: animalsOf(w).filter(Boolean), hurtOk: w.hurtCd <= 0, sinceOpen: w.openT, pack: {} };
}

/** อาวุธโดนสัตว์ a ด้วยแรง power : ล้ม/ชะงัก (huntingThreat) + ความกล้าฝูงหมาป่า (แตกเมื่อล้มหนึ่งตัวหรือโดนรวมสองครั้ง) → { killed, ev } */
function hitAnimal(w, a, power, weapon, how) {
  if (a.id === FOE_ID) return w.foe.struck({ life: power * (FOE.shot[weapon] ?? FOE.shot.spear), level: 2, secs: 0.8, shot: weapon !== 'spear' });
  const sp = w.byId.get(a.id), res = applyHit(a, sp, power, weapon, how);
  if (sp.flock && sp.def.threat === 'wolf') res.ev.push(...(res.killed ? lossPack(w, sp) : woundPack(w, sp)));
  return res;
}
/** โดนคน : กันซ้ำ 1.5 วิ · บนม้าไม่เสียแรง ม้าตกใจแทน · ไม่งั้นหัก g.vit.energy (ไม่ต่ำกว่า 0) · โดนตอนแรงเหลือ 0 = ล้ม (เหตุการณ์ down ให้ภาพพาไปตื่นที่บ้าน) */
function settleHurt(w, e) {
  w.hurtCd = tk(PRED.immune);
  if (isDead(w.g)) return [];
  if (w.g.ride) { e.loss = 0; return [{ type: 'spook', id: e.id }]; }
  const was = w.g.vit.energy;
  w.g.vit.energy = Math.max(0, was - e.loss);
  if (fights(w.g)) { const r = hurtBody(w.g, w.byId.get(e.id)?.def.kind); w.hurtCd = tk(r.immune); return [{ type: 'wound', id: e.id, level: r.level }]; }   // เปิดระบบบาดแผล : ล้มเพราะแผล ไม่ใช่เพราะแรงหมด
  return was <= 0 ? [{ type: 'down' }] : [];
}

/** เสียงที่ L ดังไกล radius : ตัวที่อยู่ในระยะหนีรอบถัดไป */
export function scare(w, L, except, radius = SPEAR.noise) { for (const a of animalsOf(w)) if (a.id !== except && a.state !== STATE.taken && dist(a, L) <= radius + 1e-9) w.pending.add(a.id); w.foe?.hear(L, radius); }
/** ย้ายบ่วงเดิม : เนื้อเข้ากระเป๋าครั้งเดียว ตัวที่ถูกใช้ถูกล่าในวันนี้ · แจ้งยอดรวมที่ step แรก */
function migrateRewards(w, m) {
  for (const id of m.taken) takeAnimal(w.v.animals[id], dayOf(w.g));
  if (!m.meat) return;
  add(w.g, 'meat', m.meat);
  w.queue.push(gain('meat', m.meat), say(HUNT_TEXT.snareMeat(m.meat)));
}
/** เปิดเซฟ : รุ่น 2 ถ้ามี · ไม่มี = ชุดใหม่ + ย้ายบ่วงเดิม (s.snares) */
export function openWorld(g, S, heroAt, s) {
  const specs = specsOf(S, g), byId = new Map(specs.map((sp) => [sp.id, sp]));
  const w = { g, S, s, specs, byId, hero: { x: heroAt.x, z: heroAt.z }, ctx: {}, acc: 0, pending: new Set(), news: newNews(), latch: new Set(), fresh: new Set(), queue: [], tut: { k: 0 }, chosen: null, v: null, spear: null, stone: null, guns: null, pk: {}, hurtCd: 0, openT: 0, take: takeAnimal, hx: null, foe: null, brace: null };
  let v = readV2(s.huntV2, g, S, specs), migrated = null;
  if (!v) { v = freshV2(g); migrated = migrateSnares(g, s, specs); delete s.snares; }
  w.v = s.huntV2 = v;
  for (const sp of specs) if (sp.def.threat === 'wolf') { warmRoutes(S, sp.def.radius); break; }
  const T0 = mkT(w, {});
  for (const sp of specs) { setTeach(w, sp); v.animals[sp.id] ??= newAnimal(sp, T0); }
  const defOf = (a) => a.def ?? byId.get(a.id).def;
  w.spear = createSpear({
    g, S, v, hero: () => w.hero, animal: (id) => (id === FOE_ID ? w.foe?.body : v.animals[id]), animals: () => targetsOf(w), itemsOf: (a) => carcassItems(g, byId.get(a.id).def), hitOf: (a) => defOf(a).hit ?? SPEAR.hit, hit: (a, power, weapon, how) => hitAnimal(w, a, power, weapon, how),
    take(a, day) { takeAnimal(a, day); w.fresh.add(v.drops[v.drops.length - 1]?.id); alarm(w, a.id); },
    noise: (L, except) => scare(w, L, except),
  });
  openThrown(s, S);
  w.stone = createThrow({
    g, S, box: s, hero: () => w.hero, moving: () => !!w.ctx.moving, animal: (id) => v.animals[id], animals: () => animalsOf(w), strike: (a) => w.spear.strike(a, WEAPONS.stone),
    noise: (L, except) => scare(w, L, except), thrown() { v.firstThrow = true; },
  });
  openShafts(s);
  w.guns = createGuns({
    g, S, box: s, held: () => heldId(g, v.weapon), hero: () => w.hero, moving: () => !!w.ctx.moving, animals: () => targetsOf(w), defOf, strike: (a, wp) => w.spear.strike(a, wp),
    noise: (L, radius, except) => scare(w, L, except, radius), shot() { v.firstThrow = true; },
  });
  w.foe = openFoe(w);
  if (migrated) migrateRewards(w, migrated);
  if (v.day !== dayOf(g)) newDay(w, w.queue);
  return w;
}

/** ซากที่สัตว์ล้มของวันก่อน หายเมื่อขึ้นวันใหม่ (ซากของผู้เล่นคงอยู่) */
const dropOldNatural = (w) => { w.v.drops = w.v.drops.filter((d) => !d.by || dayOf(w.g) - d.day <= H.keepDays); };

/** เปลี่ยนวัน : หอกที่บินค้างตกด้วยสถานะวันเดิมก่อน แล้วเริ่มตารางวันใหม่หนึ่งชุด (ข้ามหลายวันไม่สะสม) · ซากและหอกเก่าคงบนพื้น */
function newDay(w, ev) {
  const { v, g } = w;
  for (let k = 0; v.spear.state === 'flight' && k <= SPEAR.flight; k++) ev.push(...w.spear.tick());
  for (let k = 0; w.stone.flying() && k <= SPEAR.flight; k++) ev.push(...w.stone.tick());
  w.pending.clear(); w.news = newNews(); w.latch.clear(); v.day = dayOf(g); w.openT = 0; resetPacks(w);
  w.hx = null; v.hunt = freshHunt(dayOf(g));
  for (const sp of w.specs) sp.loan = null;
  dropOldNatural(w);
  const T = mkT(w, w.ctx);
  for (const sp of w.specs) v.animals[sp.id] = newAnimal(sp, T);
  ev.push({ type: 'dawn' });
}
function tick(w, T, ev) {
  T.astar = 0;
  T.noise = new Set(w.pending); w.pending.clear();
  T.flock = w.news.flee; T.alert = w.news.alert; w.news = newNews();
  assignGuards(w); packTick(w, T); T.lead = leaders(w);
  const mine = preyTick(w, T);
  for (const sp of w.specs) { setTeach(w, sp); mine.push(...tickAnimal(w.v.animals[sp.id], sp, T)); }
  const shots = w.guns.tick(), hurt = mine.find((e) => e.type === 'hurt'), him = w.foe ? w.foe.tick({ ...T, work: w.ctx.work }) : []; tickBrace(w);
  if (w.hurtCd > 0) w.hurtCd--;
  w.openT++;
  ev.push(...mine, ...(hurt ? settleHurt(w, hurt) : []), ...settleFoe(w, him), ...w.spear.tick(), ...w.stone.tick(), ...shots);
  if (shots.some((e) => e.type === 'gun-dry' && e.id !== BOW)) w.foe?.dry();
  spread(w, mine);
}
/** หลุดจอ ซ่อน หรือถูกล่า = เลิกจำเป้าที่แตะ */
function keepChoice(w, screen) {
  const a = w.chosen == null ? null : w.v.animals[w.chosen];
  if (w.chosen != null && (!a || !targetable(a, w.hero) || (screen && !screen.some((p) => p.id === w.chosen)))) w.chosen = null;
}
/** ทุกเฟรม : เก็บเศษ dt เป็น tick 1/60 (ทุก FPS ได้ผลเท่ากัน) → เหตุการณ์ของสมองและหอก */
export function advance(w, at, dt, ctx) {
  w.hero = { x: at.x, z: at.z }; w.ctx = ctx;
  const ev = w.queue.splice(0);
  if (w.v.day !== dayOf(w.g)) newDay(w, ev);
  keepChoice(w, ctx.screen); advanceTutorial(w);
  w.acc += dt * SIM.rate;
  const n = Math.floor(w.acc + SIM.eps); w.acc = Math.max(0, w.acc - n);
  const T = mkT(w, ctx);
  for (let k = 0; k < Math.min(n, SIM.maxTicks); k++) { T.hurtOk = w.hurtCd <= 0; T.sinceOpen = w.openT; tick(w, T, ev); }
  ev.push(...warnTips(w, ev));
  return ev;
}
