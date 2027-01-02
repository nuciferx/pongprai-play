// firePart.js — ชิ้นส่วนกองไฟ : ปุ่มที่กอง การ์ดจุด/เติม/รื้อ และภาพไฟ
// เติมทางเลือกในการ์ด (เช่น ย่าง) = เพิ่มฟังก์ชันหนึ่งบรรทัดใน CHOICES : (g, S, p) → [{ id, icon, label, sub, ok, offer }] · เลือกแล้วเริ่มงาน offer ผ่านทางเดียวกับปุ่ม
import { FIRE_ACT, FIRE_KIND, FIRE_PANEL, FIRE_TEXT as T } from './configFire.js';
import { PLACE_KINDS } from './configPlace.js';
import { feedNow, feedRows, fireLit, fireOffer, firesOn, lightNow, lightRow, timeOf } from './fireRules.js';
import { createGrill, grillRows } from './grillRules.js';
import { placedById, takeRow } from './placeRules.js';
import { fireSleepRows } from './sleepCard.js';

const CHOICES = Object.freeze([
  (g, S, p) => (fireLit(g, p) ? grillRows(g, p) : []),
  (g, S, p) => (fireLit(g, p) ? feedRows(g, p) : [lightRow(g, p), ...grillRows(g, p)]),
  (g, S, p) => fireSleepRows(g, S.id, p),
  (g, S, p) => [takeRow(p)],
]);

/** ภาพไฟกับภาพย่าง (ใช้กติกาย่างตัวเดียวกับปุ่ม) */
async function viewOf(m, grill) {
  const [fire, roast] = await Promise.all([import('./fireView.js'), import('./grillView.js')]), list = [fire.createFireView(m), roast.createGrillView(m, grill)].filter(Boolean);
  return { update: (...a) => list.forEach((x) => x.update?.(...a)), event: (e) => list.forEach((x) => x.event?.(e)) };
}

export function firePart(g, S) {
  const grill = createGrill(g, S);
  let looking = null;   // id ของกองที่เปิดการ์ดอยู่ (เฉพาะหน้านี้ ไม่อยู่ในเซฟ)
  function card({ hud, start }) {
    const p = placedById(g, looking);
    if (!p) return;
    const rows = CHOICES.flatMap((list) => list(g, S, p));
    hud.choose(fireLit(g, p) ? `${T.title} · ${T.now(timeOf(p.until))}` : T.title, rows.map(({ offer, ...row }) => row), (i) => start(rows[i].offer), FIRE_PANEL);
  }
  return {
    id: 'fire',
    things: () => firesOn(g, S.id).map((p) => ({ kind: FIRE_KIND, i: p.id, x: p.x, z: p.z, r: PLACE_KINDS[p.kind].r })),
    grill,   // บอทและภาพใช้
    offers: { [FIRE_KIND]: (game, i) => { const open = fireOffer(game, i); return open && grill.offer(placedById(game, i), open); } },
    step: (game, site, at, dt, ctx) => grill.step(at, dt, ctx),
    acts: {
      [FIRE_ACT.open]: (game, site, o) => { looking = o.i; return [{ type: 'panel', panel: FIRE_PANEL }]; },
      [FIRE_ACT.light]: (game, site, o) => lightNow(game, o.i),
      [FIRE_ACT.feed]: (game, site, o) => feedNow(game, o),
      ...grill.acts,
    },
    panels: (ctx) => ({ [FIRE_PANEL]: () => card(ctx) }),
    view: (m) => viewOf(m, grill),
  };
}
