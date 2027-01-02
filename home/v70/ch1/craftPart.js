// craftPart.js — ชิ้นส่วนทำของ : หน้าทำของ (ใช้ได้ทุกแผนที่) งานทำของ แถวชำแหละตัวที่หิ้วอยู่ และการจำสูตรจากของในกระเป๋า
// แถว = { id, icon, label, sub, ok, sheet(opts) } · sheet = หน้ารายละเอียดจาก craftBook.js · pick(i, opts) : opts = { n, alt } หรือ { pin: true }
import { bagRows } from './butcherRules.js';
import { CRAFT_EVENT, CRAFT_MAKE, CRAFT_PANEL, CRAFT_PIN, CRAFT_TEXT } from './configCraft.js';
import { PAGE_CARDS } from './configKeys.js';
import { ME_CARD } from '../play/configPlay.js';
import { cutSheet, recipeSheet } from './craftBook.js';
import { canMake, craftOffer, learn, linesOf, make, pinOffer, placeEvent, planOf, bookRecipes, togglePin } from './craftRules.js';

const SWAPS = Object.freeze([...PAGE_CARDS, ME_CARD]);   // เปิดทับหน้าเหล่านี้ได้ (แถบสลับหน้า)
const cutEntry = (g, start, { offer, ...row }) => ({ row: { ...row, sheet: () => cutSheet(g, row) }, go: () => start(offer) });
function craftEntry(g, play, start, r) {
  const row = { id: r.id, icon: r.icon, label: r.name, sub: linesOf(g, r), ok: canMake(g, r), sheet: (opts) => recipeSheet(g, r, opts) };
  const go = ({ pin, n = 1, alt } = {}) => {
    if (pin) return start(pinOffer(r));
    return r.out.place ? play([placeEvent(r)]) : start(craftOffer(r, planOf(g, r, { n, alt }), { n, alt }));
  };
  return { row, go };
}
const missing = (g, r, opts) => linesOf(g, r, opts).filter((l) => l.miss).map((l) => l.text).join(' · ');
/** เริ่มสูตร r จากวงล้อหรือห่อผ้า ผ่านทางเดียวกับหน้าทำของ · ของไม่ครบ = บอกว่าขาดอะไร · opts = { n, alt } → true = เริ่มแล้ว */
export function startRecipe({ g, hud, play, start }, r, opts = {}) {
  const short = g.ride ? CRAFT_TEXT.ride : missing(g, r, opts);
  if (short) { hud.say(g.ride ? short : CRAFT_TEXT.lack(r.name, short)); return false; }
  craftEntry(g, play, start, r).go(opts);
  return true;
}
function openCraft({ g, hud, play, start }) {
  if (hud.picking() && !SWAPS.some((kind) => hud.picking(kind))) return;
  if (g.ride) return hud.say(CRAFT_TEXT.ride);
  const list = [...bagRows(g).map((row) => cutEntry(g, start, row)), ...bookRecipes(g).map((r) => craftEntry(g, play, start, r))];
  const none = { label: CRAFT_TEXT.none, sub: CRAFT_TEXT.noneSub, ok: false };
  hud.choose(CRAFT_TEXT.title, list.length ? list.map((x) => x.row) : [none], (i, opts) => list[i].go(opts), CRAFT_PANEL);
}
export const craftPart = () => ({
  id: 'craft',
  acts: { [CRAFT_MAKE]: (g, S, o) => make(g, o.i, o), [CRAFT_PIN]: (g, S, o) => togglePin(g, o.i) },
  step: (g) => learn(g).map((id) => ({ type: CRAFT_EVENT.known, id })),
  panels: (ctx) => ({ [CRAFT_PANEL]: () => openCraft(ctx) }),
  view: (m) => import('./craftView.js').then((x) => x.createCraftView(m)),
});
