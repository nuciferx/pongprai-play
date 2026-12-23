// huntingWorld.js — สถานะโลกของกติกาทุ่งรอยเท้า : เปิดเซฟ (รุ่น 2 หรือย้ายบ่วงเดิม) · วันใหม่ · วิ่งทีละ tick 1/60 · ตรรกะล้วน ไม่รู้จัก DOM และ Three
// w = { g, S, s, v (= s.huntV2), specs, byId, hero, ctx, acc, pending:Set(id), news, latch, fresh, queue:[], tut:{k}, chosen, spear } · huntingRules.js ห่อเป็น R ให้ siteMain.js
import { add, gain, say } from './bag.js';
import { ANIMALS, HUNT_TEXT, ROSTER, SIM, SPEAR } from './configHuntPlay.js';
import { STATE, groundedAnimal, newAnimal, takeAnimal, tickAnimal } from './huntingBrain.js';
import { alarm, assignGuards, newNews, spread } from './huntingFlock.js';
import { freshV2, migrateSnares, readV2 } from './huntingSave.js';
import { createSpear } from './huntingSpear.js';
import { advanceTutorial } from './huntingTutor.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export const specsOf = (S) => ROSTER.map((r) => ({ ...r, def: { ...ANIMALS[r.kind], kind: r.kind }, clear: S.clearings.find((c) => c.id === r.clearing) })).filter((sp) => sp.clear);
export const coveredAt = (S, p) => S.field?.cellAt(p)?.cover === true;
export const animalsOf = (w) => w.specs.map((sp) => w.v.animals[sp.id]);
/** รอบสอนของ R1 : กินทั้งวันจนเก็บซากแรก · ไม่เดินสลับจนพุ่งครั้งแรก */
const setTeach = (w, sp) => { sp.always = !!sp.teach && !w.v.taught; sp.still = sp.always && !w.v.firstThrow; };

/** บริบทหนึ่ง tick : ท่าทางผู้เล่นจาก ctx { moving, running, ride } (ย่อ = ยืนในพงสูงและไม่วิ่ง) */
export function mkT(w, ctx) {
  const covered = coveredAt(w.S, w.hero), running = !!ctx.running && !!ctx.moving;
  return { S: w.S, min: w.g.min, day: w.g.day, hero: w.hero, covered, crouch: covered && !running, moving: !!ctx.moving, running, ride: !!ctx.ride, noise: new Set() };
}

/** ย้ายบ่วงเดิม : เนื้อเข้ากระเป๋าครั้งเดียว ตัวที่ถูกใช้ถูกล่าในวันนี้ · แจ้งยอดรวมที่ step แรก */
function migrateRewards(w, m) {
  for (const id of m.taken) takeAnimal(w.v.animals[id], w.g.day);
  if (!m.meat) return;
  add(w.g, 'meat', m.meat);
  w.queue.push(gain('meat', m.meat), say(HUNT_TEXT.snareMeat(m.meat)));
}
/** เปิดเซฟ : รุ่น 2 ถ้ามี · ไม่มี = ชุดใหม่ + ย้ายบ่วงเดิม (s.snares) */
export function openWorld(g, S, heroAt, s) {
  const specs = specsOf(S), byId = new Map(specs.map((sp) => [sp.id, sp]));
  const w = { g, S, s, specs, byId, hero: { x: heroAt.x, z: heroAt.z }, ctx: {}, acc: 0, pending: new Set(), news: newNews(), latch: new Set(), fresh: null, queue: [], tut: { k: 0 }, chosen: null, v: null, spear: null };
  let v = readV2(s.huntV2, g, S, specs), migrated = null;
  if (!v) { v = freshV2(g); migrated = migrateSnares(g, s, specs); delete s.snares; }
  w.v = s.huntV2 = v;
  const T0 = mkT(w, {});
  for (const sp of specs) { setTeach(w, sp); v.animals[sp.id] ??= newAnimal(sp, T0); }
  w.spear = createSpear({
    g, S, v, hero: () => w.hero, animal: (id) => v.animals[id], animals: () => animalsOf(w), itemsOf: (a) => byId.get(a.id).def.items, hitOf: (a) => byId.get(a.id).def.hit ?? SPEAR.hit, take(a, day) { takeAnimal(a, day); w.fresh = v.drop?.id ?? null; alarm(w, a.id); },
    noise(L, except) { for (const a of animalsOf(w)) if (a.id !== except && a.state !== STATE.taken && dist(a, L) <= SPEAR.noise + 1e-9) w.pending.add(a.id); },
  });
  if (migrated) migrateRewards(w, migrated);
  if (v.day !== g.day) newDay(w, w.queue);
  return w;
}

/** เปลี่ยนวัน : หอกที่บินค้างตกด้วยสถานะวันเดิมก่อน แล้วเริ่มตารางวันใหม่หนึ่งชุด (ข้ามหลายวันไม่สะสม) · ซากและหอกเก่าคงบนพื้น */
function newDay(w, ev) {
  const { v, g } = w;
  for (let k = 0; v.spear.state === 'flight' && k <= SPEAR.flight; k++) ev.push(...w.spear.tick());
  w.pending.clear(); w.news = newNews(); w.latch.clear(); v.day = g.day;
  const T = mkT(w, w.ctx);
  for (const sp of w.specs) v.animals[sp.id] = newAnimal(sp, T);
  ev.push({ type: 'dawn' });
}
function tick(w, T, ev) {
  T.noise = new Set(w.pending); w.pending.clear();
  T.flock = w.news.flee; T.alert = w.news.alert; w.news = newNews();
  assignGuards(w);
  const mine = [];
  for (const sp of w.specs) { setTeach(w, sp); mine.push(...tickAnimal(w.v.animals[sp.id], sp, T)); }
  ev.push(...mine, ...w.spear.tick());
  spread(w, mine);
}
/** หลุดจอ ซ่อน หรือถูกล่า = เลิกจำเป้าที่แตะ */
function keepChoice(w, screen) {
  const a = w.chosen == null ? null : w.v.animals[w.chosen];
  if (w.chosen != null && (!a || !groundedAnimal(a) || (screen && !screen.some((p) => p.id === w.chosen)))) w.chosen = null;
}
/** ทุกเฟรม : เก็บเศษ dt เป็น tick 1/60 (ทุก FPS ได้ผลเท่ากัน) → เหตุการณ์ของสมองและหอก */
export function advance(w, at, dt, ctx) {
  w.hero = { x: at.x, z: at.z }; w.ctx = ctx;
  const ev = w.queue.splice(0);
  if (w.v.day !== w.g.day) newDay(w, ev);
  keepChoice(w, ctx.screen); advanceTutorial(w);
  w.acc += dt * SIM.rate;
  const n = Math.floor(w.acc + SIM.eps); w.acc = Math.max(0, w.acc - n);
  const T = mkT(w, ctx);
  for (let k = 0; k < Math.min(n, SIM.maxTicks); k++) tick(w, T, ev);
  return ev;
}
