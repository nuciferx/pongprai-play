// beastsPlay.js — ต่อม้า วัว เกวียนเข้ากับแผนที่ไหนก็ได้ (เหมือน vitalsPlay.js) : ปุ่ม ความเร็ว ตามรอย ภาพ เกวียนเป็นที่ฝากของ
// ใช้ : const beasts = createBeasts({ v, g, hero, hud, where, art, play, collide, blocked }) แล้วเรียก offer/press/update/speed ในแต่ละ main
import { KEEP_ON, RULE, VITAL } from './config.js';
import { BEAST } from './configAnimals.js';
import { say } from './bag.js';
import { bagList } from './storage.js';
import { weight } from './vitals.js';
import { arrive, beastAct, chooseOffer, fillBeasts, gather } from './beasts.js';
import { cartDeposit, cartDepositAll, cartList, cartLoad, cartWithdraw } from './beastsCart.js';
import { createTrail, stepBeasts } from './beastsTrail.js';
import { createBeastsView } from './beastsView.js';

const NOTE_GAP = 3000;
const inside = (p, b) => Math.abs(p.x - b.x) < b.w / 2 && Math.abs(p.z - b.z) < b.d / 2;

/** ctx = { v, g, hero, hud, where, art, height, play(events, at), collide(p, from), blocked? : [{ x, z, w, d }] ที่ม้าเข้าไม่ได้ (ตัวบ้าน โรงเก็บของ) } */
export function createBeasts(ctx) {
  const { g, hero, hud, where } = ctx, trail = createTrail(), view = createBeastsView(ctx.v, ctx.art, where, ctx.height);
  let noted = -NOTE_GAP;
  fillBeasts(g); gather(g, where); arrive(g, where, hero);
  if (g.ride === 'ox') trail.reset(g.beasts.ox, hero.at);

  const riding = () => g.ride === 'horse';
  /** ข้อเสนอของแผนที่ (offerAt ฯลฯ) → รวมกับปุ่มสัตว์ที่อยู่ใกล้ */
  const offer = (base) => chooseOffer(g, where, hero.at, base);

  function openCart() {
    const read = () => ({ bag: bagList(g), kept: cartList(g), load: `${cartLoad(g)} · แบกอยู่ ${Math.round(weight(g))}/${VITAL.carry} กก.` });
    hud.trade('เกวียน', read, (dir, id) => ctx.play(dir === 'in' ? cartDeposit(g, id) : cartWithdraw(g, id), hero.at), () => ctx.play(cartDepositAll(g, KEEP_ON), hero.at));
  }
  function run(act) {
    const events = beastAct(g, where, hero, act);
    if (act === 'dismount') { const from = { ...hero.at }; ctx.collide(hero.at, from); }
    if (act === 'lead') trail.reset(g.beasts.ox, hero.at);
    if (act === 'cart') return openCart();
    ctx.play(events, hero.at);
  }
  /** true = จัดการแล้ว (main ไม่ต้องทำต่อ) : ปุ่มสัตว์ หรืองานที่ขี่อยู่ทำไม่ได้ */
  function press(o) {
    if (!o) return false;
    if (o.kind === 'beast') { run(o.act); return true; }
    if (riding() && !BEAST.rideOk.includes(o.kind)) { ctx.play([say(BEAST.say.dismountFirst)], hero.at); return true; }
    return false;
  }
  /** ตัวคูณความเร็วเดิน : ขี่ = 2.1 (วิ่ง 2.8) ไม่กินแรง · จูงวัว = 0.95 วิ่งไม่ได้ · นอกนั้นตามกติกาแรงเดิม */
  function speed(vit, wantRun) {
    if (g.ride === 'horse') { vit.speed(false); return (wantRun ? BEAST.speed.gallop : BEAST.speed.ride) / RULE.walk; }
    if (g.ride === 'ox') { vit.speed(false); return BEAST.speed.lead / RULE.walk; }
    return vit.speed(wantRun);
  }
  /** ทุกเฟรม หลัง hero.update และ vit.update */
  function update(dt) {
    hero.sit = riding() && g.beasts.horse.where === where;
    const st = stepBeasts(g, where, hero, dt, trail);
    view.update(dt, g, hero, st);
  }
  /** ใส่เป็น collide ของตัวเรา : ขี่ม้าอยู่ ห้ามเข้าตัวบ้าน */
  function block(p, from) {
    if (!riding() || !ctx.blocked?.some((b) => inside(p, b))) return;
    p.x = from.x; p.z = from.z;
    const now = performance.now();
    if (now - noted > NOTE_GAP) { noted = now; hud.say(BEAST.say.noEnter); }
  }
  return { offer, press, update, speed, block, riding, leading: () => g.ride === 'ox', ready: view.ready };
}
