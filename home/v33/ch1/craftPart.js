// craftPart.js — ชิ้นส่วนทำของ : หน้าทำของ (ใช้ได้ทุกแผนที่) งานทำของ แถวชำแหละตัวที่หิ้วอยู่ และการจำสูตรจากของในกระเป๋า
import { bagRows } from './butcherRules.js';
import { CRAFT_EVENT, CRAFT_MAKE, CRAFT_PANEL, CRAFT_TEXT } from './configCraft.js';
import { canMake, craftOffer, learn, linesOf, make, placeEvent, recipesOf } from './craftRules.js';

function openCraft({ g, hud, play, start }) {
  if (hud.picking()) return;
  if (g.ride) return hud.say(CRAFT_TEXT.ride);
  const cuts = bagRows(g).map(({ offer, ...row }) => ({ row, go: () => start(offer) }));
  const crafts = recipesOf(g).map((r) => ({ row: { id: r.id, icon: r.icon, label: r.name, sub: linesOf(g, r), ok: canMake(g, r) }, go: () => (r.out.place ? play([placeEvent(r)]) : start(craftOffer(r))) }));
  const list = [...cuts, ...crafts];
  const none = { label: CRAFT_TEXT.none, sub: CRAFT_TEXT.noneSub, ok: false };
  hud.choose(CRAFT_TEXT.title, list.length ? list.map((x) => x.row) : [none], (i) => list[i].go(), CRAFT_PANEL);
}
export const craftPart = () => ({
  id: 'craft',
  acts: { [CRAFT_MAKE]: (g, S, o) => make(g, o.i) },
  step: (g) => learn(g).map((id) => ({ type: CRAFT_EVENT.known, id })),
  panels: (ctx) => ({ [CRAFT_PANEL]: () => openCraft(ctx) }),
  view: (m) => import('./craftView.js').then((x) => x.createCraftView(m)),
});
