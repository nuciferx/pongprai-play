// cookingRules.js — กติกาย่างอาหารปุ่มเดียว : กดค้างจุดไฟ → เสียงฉ่า ปล่อยเพื่อพลิก → สุก → กินหรือเก็บ · ตรรกะล้วน ไม่รู้จัก DOM/Three
// พลาดจังหวะก็ได้อาหารเท่าเดิม (แค่สุกช้ากว่า) · ของถูกหักตอนสุกครั้งเดียว เดินหนีกลางคันจึงไม่เสียอะไร
// C = createCooking(g, box, at, kit?) · kit = ชุดของกองไฟแบบอื่น (ไม่ใส่ = กองไฟประจำทุ่ง CAMP) · box = ที่เก็บในเซฟ (g.sites.<id>) ใช้ box.cooked = เคยย่างสำเร็จแล้ว · at = { x, z } กองไฟ
import { add, gain, has, say } from './bag.js';
import { COOK, COOKED, COOK_TEXT as T, FUEL, RECIPES } from './configCooking.js';
import { eat } from './vitals.js';

const EPS = 1e-6;

export const fuelOf = (g) => FUEL.find((f) => has(g, f.id) >= f.n) ?? null;
/** ของของสูตร → [{ id, n (ใช้), have, miss }] ไม่รวมเชื้อไฟ */
export const partsOf = (g, r) => Object.entries(r.use).map(([id, n]) => ({ id, n, have: has(g, id), miss: has(g, id) < n }));
export const canCook = (g, r, fuel = fuelOf) => !!fuel(g) && partsOf(g, r).every((p) => !p.miss);

/** recipes = สูตรเรียงตามที่เลือกให้ก่อน · fuel(g) → { id, n } เชื้อที่ใช้ (n = 0 ไม่หัก) | null = ย่างไม่ได้ · tag = คำนำหน้าเหตุการณ์ · text = ข้อความ
 *  serve : true = ครบเวลาแล้วรอผู้เรียกสั่ง finish() (ช่วง serve · ใช้เมื่องานมีนาทีเกมต้องเดินก่อนได้ของ) */
const CAMP = Object.freeze({ recipes: RECIPES, fuel: fuelOf, tag: 'cook', text: T, serve: false });
export function createCooking(g, box, at, kit = CAMP) {
  const { recipes, fuel: fuelNow, tag, text: T } = kit, recipe = (id) => recipes.find((r) => r.id === id), can = (r) => canCook(g, r, fuelNow);
  const st = { mode: 'idle', id: null, t: 0, turned: false }, queue = [];
  let chosen = null, held = false, end = COOK.done;

  const near = (p) => Math.hypot(p.x - at.x, p.z - at.z) <= COOK.reach;
  const toIdle = () => { Object.assign(st, { mode: 'idle', id: null, t: 0, turned: false }); };
  /** สูตรที่จะย่าง : ที่เลือกไว้ถ้ายังทำได้ · ไม่งั้นอย่างแรกที่ของครบ */
  const current = () => [recipe(chosen), ...recipes].find((r) => r && can(r)) ?? null;
  const flipping = () => st.mode === 'cook' && !st.turned && held && st.t >= COOK.sizzle && st.t <= COOK.late;

  function finish() {
    const r = recipe(st.id), fuel = fuelNow(g);
    if (!r || !can(r)) return toIdle();
    for (const [id, n] of Object.entries(r.use)) add(g, id, -n);
    if (fuel.n) add(g, fuel.id, -fuel.n);
    add(g, r.out[0], r.out[1]);
    box.cooked = 1; st.mode = 'ready';
    queue.push({ type: `${tag}-done`, perfect: st.turned }, gain(r.out[0], r.out[1]), ...(st.turned ? [say(T.perfect)] : []));
  }
  /** กดลง · ว่าง = เริ่มย่าง (ของไม่ครบ = เปิดเมนู) · สุกแล้ว = กิน */
  function down() {
    if (held) return;
    held = true;
    if (st.mode === 'ready') { queue.push(...eat(g, st.id)); return toIdle(); }
    if (st.mode !== 'idle') return;
    const r = current();
    if (!r) { queue.push({ type: `${tag}-menu` }); return; }
    Object.assign(st, { mode: 'cook', id: r.id, t: 0, turned: false }); end = COOK.done;
  }
  /** ปล่อย · ok = false เมื่อปุ่มหลุดมือ (ไม่นับเป็นพลิก) */
  function up(ok = true) {
    if (st.mode === 'cook') {
      if (st.t < COOK.place) toIdle();
      else if (ok && flipping()) { st.turned = true; end = st.t + COOK.flip; queue.push({ type: `${tag}-flip` }); }
    }
    held = false;
  }
  function label() {
    if (st.mode === 'serve') return [T.finish, null];
    if (st.t < COOK.place) return [T.light, T.hintHold];
    if (flipping()) return [T.flip, T.hintFlip];
    return st.turned || st.t > COOK.late || !held ? [T.finish, null] : [T.wait, T.hintHold];
  }
  function offer(p) {
    if (g.ride || !near(p)) return null;
    const mk = (text, more) => ({ kind: 'cook', anim: null, label: text, at, ...more });
    if (st.mode === 'cook' || st.mode === 'serve') { const [text, hint] = label(); return mk(text, { hint, ok: held && !st.turned }); }
    if (st.mode === 'ready') return mk(T.eat + COOKED[st.id].name, { hint: COOKED[st.id].meal?.text ?? null, alt: { kind: 'cookMore', label: T.again, anim: null } });
    const r = current();
    return r ? mk(T.start[r.id], { hint: box.cooked ? null : T.hintStart, alt: { kind: 'cookMenu', label: T.pick, anim: null } }) : mk(T.open);
  }
  /** เดินหนี ขี่ หรือออกห่าง = เก็บของคืน */
  function leaving(p, ctx) {
    if (st.mode === 'idle') return;
    const cook = st.mode === 'cook';
    if (near(p) && !ctx.ride && !(cook && ctx.moving)) return;
    if (cook) queue.push(say(T.leave));
    toIdle();
  }
  /** ทุกเฟรม · ctx = { moving, ride } → เหตุการณ์ cook-fire cook-sizzle cook-flip cook-done cook-menu gain say */
  function step(p, dt, ctx = {}) {
    leaving(p, ctx);
    if (st.mode === 'cook') {
      const was = st.t; st.t += dt;
      if (was < COOK.place && st.t >= COOK.place) queue.push({ type: `${tag}-fire` });
      if (was < COOK.sizzle && st.t >= COOK.sizzle) queue.push({ type: `${tag}-sizzle` });
      if (st.t >= end - EPS) { if (kit.serve) st.mode = 'serve'; else finish(); }
    }
    return queue.splice(0);
  }
  return {
    state: st, offer, down, up, step, near,
    choose(id) { chosen = id; if (st.mode === 'ready') toIdle(); },
    again() { if (st.mode === 'ready') toIdle(); },
    /** เลิกย่าง ของอยู่ครบ */
    drop() { held = false; toIdle(); },
    /** kit.serve : ครบเวลาแล้วได้ของตอนนี้ → เหตุการณ์ */
    finish() { if (st.mode === 'serve') finish(); return queue.splice(0); },
    /** สุกแค่ไหน 0–1 (สีอาหาร) */
    heat: () => (st.mode === 'ready' || st.mode === 'serve' ? 1 : st.mode === 'cook' ? Math.min(1, Math.max(0, st.t - COOK.place) / (end - COOK.place)) : 0),
  };
}
