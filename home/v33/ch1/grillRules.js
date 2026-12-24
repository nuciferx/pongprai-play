// grillRules.js — ย่างที่กองไฟที่ก่อเอง (ทุกแผนที่ที่วางกองไฟได้) : ใช้จังหวะกดค้างกับพลิกของ cookingRules.js กับตำแหน่งกองจริง · ตรรกะล้วน
// ลำดับ : down → (ฉ่า) up = พลิก → สุก = serving() → ผู้เรียกทำงาน serveOffer() ผ่านทางปกติ (เดิน offer.min ก่อน แล้ว acts ให้ของ) → กินหรือย่างต่อ
// ไฟดับหรือเดินหนีก่อนได้ของ = ของอยู่ครบ · สถานะการย่างไม่อยู่ในเซฟ (ปิดเกมกลางคันจึงไม่เสียอะไร)
import { has, say } from '../bag.js';
import { COOK } from '../configCooking.js';
import { cookRow } from '../cookingMenu.js';
import { createCooking, partsOf } from '../cookingRules.js';
import { FIRE_PANEL } from './configFire.js';
import { FREE_FUEL, GRILL, GRILL_ACT, GRILL_RECIPES, GRILL_TAG, GRILL_TEXT as T } from './configGrill.js';
import { fireLeft, fireLit } from './fireRules.js';
import { placedById } from './placeRules.js';

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const pickOffer = (p, id) => ({ kind: GRILL_ACT.pick, i: p.id, recipe: id, label: T.cook.start[id], anim: null, ms: 0 });
/** แถวย่างในการ์ดกองไฟ p · ไฟดับ = แถวเดียวบอกให้จุดก่อน */
export function grillRows(g, p) {
  if (!fireLit(g, p)) return [{ id: GRILL_TAG, icon: GRILL_RECIPES[0].id, label: T.dark, sub: T.darkSub, ok: false }];
  return GRILL_RECIPES.map((r) => {
    const row = cookRow(g, r, null, partsOf(g, r).every((x) => !x.miss)), [gives, ...parts] = row.sub;
    return { ...row, id: r.id, sub: [...parts, { ...gives, note: true }], offer: pickOffer(p, r.id) };
  });
}

/** หนึ่งตัวต่อแผนที่ · at = กลางกองที่กำลังย่าง */
export function createGrill(g, S) {
  const at = { x: 0, z: 0 };
  let id = null, here = null, from = null;   // id = กองที่ใช้ · here = จุดยืนล่าสุด · from = จุดยืนตอนเริ่มย่าง
  const box = { get cooked() { return g.sites[S.id]?.cooked; }, set cooked(v) { g.sites[S.id].cooked = v; } };
  const lit = () => fireLit(g, placedById(g, id));
  const C = createCooking(g, box, at, { recipes: GRILL_RECIPES, fuel: () => (lit() ? FREE_FUEL : null), tag: GRILL_TAG, text: T.cook, serve: true });
  const active = () => C.state.mode !== 'idle', serving = () => C.state.mode === 'serve', working = () => serving() || C.state.mode === 'cook';
  function aim(p) { id = p.id; at.x = p.x; at.z = p.z; }
  const mine = (o) => ({ ...o, kind: GRILL_ACT.hold, i: id, at: { ...at }, ms: 0 });

  /** ปุ่มระหว่างย่างหรือสุกแล้ว */
  function offerNow() {
    const o = mine(C.offer(at));
    return o.alt ? { ...o, alt: { ...o.alt, kind: GRILL_ACT.more, i: id, at: o.at, ms: 0 } } : o;
  }
  /** ปุ่มที่กอง p ตอนว่างมือ : มีของย่างได้ = ย่าง (ปุ่มรอง = การ์ดกองไฟ) · ไม่มี = open เดิม */
  function idleOffer(p, open) {
    aim(p);
    const o = C.offer(at);
    if (!o?.alt) return open;
    if (here && gap(here, p) > COOK.reach) return { ...open, hint: T.near };
    return { ...mine(o), hint: fireLeft(g, p) <= GRILL.min + COOK.done * 2 ? T.low : o.hint ?? open.hint, alt: { ...open, label: T.card } };
  }
  function offer(p, open) {
    if (active() && p.id === id) return offerNow();
    return active() || !fireLit(g, p) ? open : idleOffer(p, open);
  }
  /** เรียกทุกเฟรมจากชิ้นส่วนกองไฟ */
  function step(pos, dt, ctx) {
    here = { x: pos.x, z: pos.z };
    if (!active()) from = null; else from ??= here;
    if (working() && !lit()) { C.drop(); return [say(T.out)]; }
    if (C.state.mode === 'ready' && (!lit() || !has(g, C.state.id))) C.again();   // ไฟดับ (คืนปุ่มกองไฟ) หรือกินจากการ์ดไปแล้ว
    return C.step(here, dt, { ride: g.ride, moving: !!ctx?.moving || (!!from && gap(from, here) > GRILL.still) });
  }
  return {
    state: C.state, heat: C.heat, at, active, working, serving, offer, offerNow, step,
    down: () => C.down(), up: (ok) => C.up(ok), drop: () => C.drop(),
    serveOffer: () => ({ kind: GRILL_ACT.serve, i: id, at: { ...at }, label: T.cook.finish, anim: null, ms: 0, min: GRILL.min }),
    acts: {
      /** แตะที่กองไฟเฉย ๆ (ไม่ได้กดค้าง) : สุกแล้ว = กิน · ยังไม่ย่าง = เปิดการ์ด */
      [GRILL_ACT.hold]: () => { if (!active()) return [{ type: 'panel', panel: FIRE_PANEL }]; if (C.state.mode === 'ready') { C.down(); C.up(); } return []; },
      /** นาทีเดินไปแล้ว : ไฟต้องยังติดอยู่จึงได้ของ */
      [GRILL_ACT.serve]: () => { if (lit()) return C.finish(); C.drop(); return [say(T.out)]; },
      [GRILL_ACT.pick]: (game, site, o) => { C.choose(o.recipe); return []; },
      [GRILL_ACT.more]: () => { C.again(); return []; },
    },
  };
}
