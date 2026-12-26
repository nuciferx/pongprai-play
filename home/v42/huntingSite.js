// huntingSite.js — แผนที่ทุ่งรอยเท้า : ต่อผัง กติกา (ล่าสัตว์ + ตกปลา) และภาพตามข้อตกลงของ siteMain.js
import { has } from './bag.js';
import { clearGrass } from './ch1/fieldEdit.js';
import { KNIFE } from './ch1/configCraft.js';
import { MACHETE } from './ch1/configMow.js';
import { THROW_ID } from './ch1/configThrow.js';
import { campLit, canFish, handOrder, handsOf } from './ch1/huntRules.js';
import { STAND } from './config.js';
import { COOK_TEXT } from './configCooking.js';
import { ITEM_LOOK } from './configItems.js';
import { HUNT, HUNT_GRASS } from './configHunting.js';
import { WEAPONS, WEAPON_TEXT } from './configWeapons.js';
import { createCooking } from './cookingRules.js';
import { createFishing } from './fishingRules.js';
import { createFishingView } from './fishingView.js';
import { grassView } from './forestGrassView.js';
import { coneStand, createStand } from './forestStandView.js';
import { createAnimalView } from './huntingAnimalView.js';
import * as art from './huntingArt.js';
import { campProps, createCampView } from './huntingCampView.js';
import { decor } from './huntingDecor.js';
import { createFarGrass } from './huntingFarGrass.js';
import { createGround } from './huntingGround.js';
import { createHurt } from './huntingHurt.js';
import { createHuntInput } from './huntingInput.js';
import { make } from './huntingPlan.js';
import { createRules, keepFinds } from './huntingRules.js';
import { createSpearView } from './huntingSpearView.js';
import { createThreatView } from './huntingThreatView.js';
import { createWeaponHud } from './huntingWeaponHud.js';
import { createWeaponView } from './huntingWeaponView.js';
import { createStreamSim } from './huntingWater.js';
import { createStreamView } from './huntingWaterView.js';
import { createItemLayer, workOn } from './itemLayer.js';

/** ต้นไม้ TreeGen โหลดเสร็จแล้วขึ้นฉาก · โหลดไม่ได้ → ทรงกรวยกับลำต้นก้อนเดียว (ตำแหน่งและการชนเดิม) */
function growStand(v, S) {
  let stand = null;
  createStand(S.trees, v, S.height).then((s) => {
    if (s) { stand = s; v.scene.add(s.group); } else v.put('trees', coneStand(S.trees, S.height), { mat: v.seeThrough(STAND.see) });
  });
  return { update: (at) => stand?.update(at), trunk: (t, angle, y) => stand?.trunk(t, angle, y) };
}
/** ของป่าบนพื้น : โมเดลปั้น (itemLayer.js) · โหลดไม่ได้ = ก้อนเดิมจาก huntingArt.js */
function forage(v, S, got) {
  clearGrass(S, S.finds.map((f) => ({ x: f.x, z: f.z, r: ITEM_LOOK[f.kind].clear })), 0);
  let layer = null, plain = false;
  const show = () => { if (layer) layer.show((i) => got()[i]); else if (plain) v.put('finds', art.finds(S, got())); };
  createItemLayer(v, S.height, S.finds.map((f, i) => ({ look: f.kind, x: f.x, z: f.z, yaw: f.yaw, i }))).then((l) => { layer = l; plain = !l; show(); });
  return { show, update: (dt, t, at, work) => layer?.update(dt, t, at, work) };
}
function scenes(v, S, g, models, R) {
  const got = () => g.sites[S.id].got, items = forage(v, S, got), finds = items.show, look = { finds, work: null, trunk: null };
  createGround(v, S); v.put('decor', decor(S), { cast: false }); v.put('timber', art.timber()); v.put('camp', campProps(S, models.bl_farm, R.campLit));
  const camp = createCampView(v, S, R.cooking, R.campLit);
  const river = createStreamView(v, S, S.stream), signals = art.createSignals(v, S), stand = growStand(v, S);
  createFarGrass(v, S);
  const flora = grassView(v, S.field, { mode: HUNT_GRASS.mode, seed: S.seed });
  look.trunk = stand.trunk;
  look.update = (dt, t, dark, at) => { S.stream.step(dt); river.update(dt, t, at); signals.update(t, at, got()); stand.update(at); flora.update(at); camp.update(dt, t, dark); items.update(dt, t, at, look.work); };
  return look;
}
/** ปุ่มรองที่กองไฟ */
const campAct = (C, o) => { if (o.kind === 'cookMenu') return [{ type: 'cook-menu' }]; C.again(); return []; };
/** ขอนนั่งข้างกองไฟ : เป็นของที่แตะได้ · R.sitting = กำลังนั่ง (ไม่เก็บในเซฟ) */
function addSeat(R, S) {
  const list = R.things, log = { kind: 'sit', i: 0, x: S.sit.x, z: S.sit.z, r: S.camp.seat.r };
  Object.defineProperty(R, 'things', { get: () => [log, ...list] });
  R.offers.sit = (g) => (g.ride || R.sitting ? null : { label: COOK_TEXT.sit, hint: COOK_TEXT.hintSit, anim: null });
  R.sitting = false;
}
/** กติกาล่าสัตว์ + ตกปลา + ย่างอาหารในก้อนเดียว (R.fishing · R.cooking) */
function rules(g, S, heroAt) {
  const R = createRules(g, S, heroAt), F = createFishing(g, S), { step: hunt, act, goal } = R, box = g.sites[S.id], C = createCooking(g, box, S.camp);
  R.fishing = F; R.cooking = C; R.campLit = campLit(g); addSeat(R, S);
  if (!R.campLit) C.offer = () => null;
  if (!canFish(g)) F.offer = () => null;
  /** มีเนื้อหรือปลาแต่ยังไม่เคยย่าง → ชวนไปกองไฟ */
  R.invite = () => R.campLit && !box.cooked && (has(g, 'meat') > 0 || has(g, 'fish') > 0);
  R.goal = (...a) => (R.invite() ? S.camp : goal(...a));
  R.act = (gg, SS, o) => {
    if (o.kind === 'sit' || o.kind === 'stand') { R.sitting = o.kind === 'sit'; return [{ type: o.kind }]; }
    return o.kind === 'cookMenu' || o.kind === 'cookMore' ? campAct(C, o) : act(gg, SS, o);
  };
  R.step = (gg, SS, at, dt, ctx) => [...hunt(gg, SS, at, dt, ctx), ...F.step(at, dt, ctx, S.stream.at), ...C.step(R.sitting ? S.camp : at, dt, ctx)];
  return R;
}
/** ภาพที่ต้องรู้จักตัวเรา : สัตว์ อาวุธในมือ (หอก ขวาน เคียว + ปุ่มเลือก) เบ็ด */
function live(m) {
  const { v, S, hero, rules: R } = m, F = R.fishing, C = R.cooking, free = () => F.state.mode === 'idle' && C.state.mode === 'idle' && !R.sitting;
  hero.prepareSit(); hero.prepareAct(); hero.prepareHurt();
  const animals = createAnimalView(v, S), spear = createSpearView(v, hero, S), rod = createFishingView(v, hero, S, S.stream), arms = createWeaponView(hero, m.art, v.solid);
  const aimable = () => WEAPONS[R.weapon]?.thrown && R.arm.state === 'ready' && free() && !m.g.ride;
  R.handsBusy = () => !free();
  let input = null;
  const hurt = createHurt(m, () => input.disarm());
  input = createHuntInput(m, [
    { update: () => { m.look.work = workOn(hero, 'find'); } },
    { update: (dt, t) => animals.update(dt, t, R.herd, aimable() ? R.target() : null, R.carcasses), event: animals.event },
    createThreatView(m), hurt,
    { update: (dt, t) => spear.update(dt, t, R.spear, R.drop, !free(), R.weapon) },
    { update: () => { arms.update(R.weapon, !free()); m.knife?.hold(R.held === KNIFE && free()); m.machete?.hold(R.held === MACHETE && free()); } },
    { update: (dt, t) => rod.update(dt, t, F.state, F.shoals) },
  ]);
  const hud = createWeaponHud({ current: () => R.held, owned: () => handsOf(m.g), order: () => handOrder(m.g), count: (id) => (id === THROW_ID ? has(m.g, id) : 0), shut: () => m.shut(), pick: input.select, off: () => !!m.g.ride });
  return { ...input, hands: { held: () => R.held, pick: input.select }, update: (dt, t) => { input.update(dt, t); hud.sync(); } };
}

export const SITE = Object.freeze({
  id: HUNT.id, view: HUNT.view, hello: WEAPON_TEXT.hello, ghost: true, rigs: {},
  make(g) { const S = make(); S.stream = createStreamSim(S); keepFinds(g, S); return S; },
  rules, scenes, live,
});
