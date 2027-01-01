// beastsPlay.js — ต่อม้า วัว เกวียนเข้ากับแผนที่ไหนก็ได้ (เหมือน vitalsPlay.js) : ปุ่ม ความเร็ว ตามรอย ภาพ เกวียนเป็นที่ฝากของ
// ใช้ : const beasts = createBeasts({ v, g, hero, hud, where, art, play, collide, blocked }) แล้วเรียก offer/press/update/speed ในแต่ละ main
import { KEEP_ON, RULE, VITAL } from './config.js';
import { BEAST } from './configAnimals.js';
import { createSpook } from './beastsSpook.js';
import { say } from './bag.js';
import { bagList } from './storage.js';
import { weight } from './vitals.js';
import { arrive, beastAct, chooseOffer, fillBeasts, gather } from './beasts.js';
import { cartDeposit, cartDepositAll, cartList, cartLoad, cartWithdraw } from './beastsCart.js';
import { createTrail, stepBeasts } from './beastsTrail.js';
import { createGait, turnRate } from './beastsGait.js';
import { createMounter } from './beastsMount.js';
import { createBeastsView } from './beastsView.js';

const NOTE_GAP = 3000;
const inside = (p, b) => Math.abs(p.x - b.x) < b.w / 2 && Math.abs(p.z - b.z) < b.d / 2;

/** ctx = { v, g, hero, hud, where, art, height, play(events, at), collide(p, from), blocked? : [{ x, z, w, d }] ที่ม้าเข้าไม่ได้ (ตัวบ้าน โรงเก็บของ) } */
export function createBeasts(ctx) {
  const { g, hero, hud, where } = ctx, trail = createTrail(), view = createBeastsView(ctx.v, ctx.art, where, ctx.height);
  const mounter = createMounter({ g, hero, collide: ctx.collide });
  const gait = createGait(), fright = createSpook();   // fright = ม้าตกใจ (ความเร็ว 0) / ตื่นตัวเพราะสัตว์ร้าย
  let noted = -NOTE_GAP, last = performance.now(), told = 0;   // told = วินาทีก่อนบอกว่าม้ารออยู่ที่ทุ่งรอยเท้า (ม้าเพิ่งย้ายมา)
  fillBeasts(g); told = g.beasts.horse.note ? 1.5 : 0; gather(g, where); arrive(g, where, hero);
  if (g.ride === 'horse' || g.beasts.horse.where === where) hero.prepareAct?.();
  if (g.ride === 'ox') trail.reset(g.beasts.ox, hero.at);

  const riding = () => g.ride === 'horse';
  /** ข้อเสนอของแผนที่ (offerAt ฯลฯ) → รวมกับปุ่มสัตว์ที่อยู่ใกล้ */
  const offer = (base) => {
    if (mounter.busy()) return null;
    const o = chooseOffer(g, where, hero.at, base);
    if (o?.act === 'mount' || o?.alt?.act === 'mount') hero.prepareAct?.();   // ใกล้ม้าแล้ว : โหลดคลิปขึ้นม้ารอไว้
    return o;
  };

  function openCart() {
    const read = () => ({ bag: bagList(g), kept: cartList(g), load: `${cartLoad(g)} · แบกอยู่ ${Math.round(weight(g))}/${VITAL.carry} กก.` });
    hud.trade('เกวียน', read, (dir, id) => ctx.play(dir === 'in' ? cartDeposit(g, id) : cartWithdraw(g, id), hero.at), () => ctx.play(cartDepositAll(g, KEEP_ON), hero.at));
  }
  function run(act) {
    if (act === 'mount' || act === 'dismount') return void mounter.start(act);   // ขึ้น/ลงเป็นขั้นตอน (กดซ้ำระหว่างทำไม่ซ้อน)
    const events = beastAct(g, where, hero, act);
    if (act === 'lead') trail.reset(g.beasts.ox, hero.at);
    if (act === 'cart') return openCart();
    ctx.play(events, hero.at);
  }
  /** true = จัดการแล้ว (main ไม่ต้องทำต่อ) : ปุ่มสัตว์ หรืองานที่ขี่อยู่ทำไม่ได้ */
  function press(o) {
    if (mounter.busy()) return true;
    if (!o) return false;
    if (o.kind === 'beast') { run(o.act); return true; }
    if (riding() && !BEAST.rideOk.includes(o.kind)) { ctx.play([say(BEAST.say.dismountFirst)], hero.at); return true; }
    return false;
  }
  /** ความเร็วขี่ : กดวิ่ง = ค่อย ๆ เร่งสู่ควบ 4.6 · ปล่อย = ผ่อนกลับ 2.1 · หยุดเดิน = เริ่มใหม่จากเดิน · dt ไม่ส่ง = วัดจากนาฬิกา */
  function gallop(wantRun, dt) {
    const now = performance.now(), step = dt ?? Math.min(0.1, (now - last) / 1000);
    last = now;
    return gait.step(wantRun, hero.pace >= 0.05, step);
  }
  /** ตัวคูณความเร็วเดิน : ขี่ = 2.1 · กดวิ่ง = ควบ 4.6 (เร่ง/ผ่อนนุ่ม) ไม่กินแรง · จูงวัว = 0.95 วิ่งไม่ได้ · นอกนั้นตามกติกาแรงเดิม */
  function speed(vit, wantRun, dt) {
    if (g.ride === 'horse' && fright.rear) { vit.speed(false); gait.step(false, false, 0); return 0; }   // ม้ายกขาหน้า : ยืนนิ่งจนท่าจบ แล้วควบต่อได้
    if (g.ride === 'horse') { vit.speed(false); return gallop(wantRun, dt) / RULE.walk; }
    if (g.ride === 'ox') { vit.speed(false); return BEAST.speed.lead / RULE.walk; }
    return vit.speed(wantRun);
  }
  /** ทุกเฟรม หลัง hero.update และ vit.update */
  function update(dt) {
    const events = mounter.step(dt), arc = mounter.arc();
    if (events.length) ctx.play(events, hero.at);
    hero.sit = (riding() && g.beasts.horse.where === where) || !!arc;
    hero.sitK = arc ? arc.k : 1;
    hero.turnK = riding() ? turnRate(gait.v) : null;   // ขี่เลี้ยวนุ่ม ยิ่งเร็วยิ่งกว้าง
    const st = stepBeasts(g, where, hero, dt, trail);
    if (told > 0 && (told -= dt) <= 0) { hud.say(BEAST.say.horseWaits); delete g.beasts.horse.note; }
    fright.step(dt);
    view.update(dt, g, hero, { ...st, arc, busy: mounter.busy(), rear: fright.rear, alert: fright.alerting });
  }
  /** ใส่เป็น collide ของตัวเรา : ขี่ม้าอยู่ ห้ามเข้าตัวบ้าน */
  function block(p, from) {
    if (!riding() || !ctx.blocked?.some((b) => inside(p, b))) return;
    p.x = from.x; p.z = from.z;
    const now = performance.now();
    if (now - noted > NOTE_GAP) { noted = now; hud.say(BEAST.say.noEnter); }
  }
  /** ม้าตกใจตอนขี่ (เหตุการณ์ spook) : true = เริ่มตกใจ · ไม่ได้ขี่หรือกำลังตกใจอยู่ = false */
  const spook = () => fright.spook(riding());
  /** ม้าที่ไม่มีคนขี่ตื่นตัว (หมาป่าอยู่ใกล้) : ท่า alert ชั่วคราว */
  const alert = () => fright.alert(riding());
  /** ตัวเราตาย : เลิกขึ้นลงม้าที่ค้างอยู่ */
  const stop = () => mounter.cancel();
  return { offer, press, update, speed, block, riding, spook, alert, stop, leading: () => g.ride === 'ox', ready: view.ready };
}
