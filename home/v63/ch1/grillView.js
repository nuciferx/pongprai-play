// grillView.js — มือและภาพของการย่างที่กองไฟที่ก่อเอง : กดค้าง/ปล่อยจากปุ่มหลัก ไม้เสียบข้างไฟ ท่าย่อ กล้อง และเสียง · ไม่แก้สถานะเกม (ได้ของผ่าน m.press)
import { COOK_VIEW } from '../configCooking.js';
import { playCook } from '../cookingMenu.js';
import { createRoast } from '../huntingCampView.js';
import { GRILL_ACT, GRILL_TAG, GRILL_VIEW as V } from './configGrill.js';

const face = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const PLACED = `${GRILL_TAG}-fire`;   // วางข้างไฟ : ไฟติดอยู่แล้ว ไม่มีเสียงจุดไฟ

/** m.grill = { active(), busy() = มือไม่ว่าง (สุกแล้วรอกินไม่นับ), holding(), offer(), down(offer) → true = รับไว้แล้ว, up(ok), pose() } ให้ siteMain.js เรียก */
export function createGrillView(m, grill) {
  const { v, hero, hud, sound } = m, roast = createRoast(v.scene, m.foot, grill);
  let grip = false, posed = false;
  roast.show(false);
  function down(o) {
    if (grip) return true;
    if (o?.kind !== GRILL_ACT.hold) return false;
    if (hero.busy || m.leaving) return true;
    grip = true; m.tap.clear();
    if (!grill.active()) roast.place(grill.at.x, grill.at.z, face(grill.at, hero.at) + V.side, V.out);
    grill.down();
    return true;
  }
  function up(ok) { if (grip) { grip = false; grill.up(ok); } }
  /** ท่าและกล้องระหว่างอยู่ที่ไฟ · จบแล้วคืนค่าครั้งเดียว */
  function pose() {
    const on = grill.active();
    if (on) {
      v.cam.focus = grill.at; v.cam.close = COOK_VIEW.close;
      hero.crouch(grill.working()); if (grill.working()) hero.yaw = face(hero.at, grill.at);
    } else if (posed) { v.cam.focus = null; v.cam.close = 1; hero.crouch(false); }
    posed = on;
  }
  /** เปิดการ์ด เริ่มงานอื่น หรือถูกไล่ = วางมือ ของอยู่ครบ */
  const taken = () => hud.picking() || !!hero.busy || !!hero.tense || !!m.place?.active();
  m.grill = { active: grill.active, busy: () => grip || grill.working(), holding: () => grip, offer: grill.offerNow, down, up, pose };
  return {
    update(dt, t) {
      if (grill.working() && taken()) grill.drop();
      if (grill.serving()) m.press(grill.serveOffer());
      roast.show(grill.active()); roast.update(dt, t);
    },
    event(e) { if (e.type !== PLACED) playCook(sound, e, GRILL_TAG); },
  };
}
