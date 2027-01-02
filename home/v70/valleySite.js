// valleySite.js — แผนที่ใหญ่ขั้นแรก (ทดลองเดิน) : ต่อผังกับภาพตามข้อตกลงของ siteMain.js 
// ทดลองเดิน : ?ch=1&map=valley[&at=<จุดเริ่ม>] (มีม้า เวลาหยุด) · เล่นจริง : ?ch=1&map=valley&live=1 (valleyLife.js)
import { VALLEY, VALLEY_TEXT } from './configValley.js';
import { createValleyGrass } from './valleyGrass.js';
import { createValleyGround } from './valleyGround.js';
import { createMiniMap, createValleyPaper } from './valleyMap.js';
import { make } from './valleyPlan.js';
import { createValleyPlaces } from './valleyPlacesView.js';
import { createValleyRelics } from './valleyRelicsView.js';
import { createValleySky } from './valleySky.js';
import { createValleyTown } from './valleyTown.js';
import { meter, trialRules } from './valleyTrial.js';
import { createValleyTrees } from './valleyTrees.js';
import { createValleyWater } from './valleyWater.js';
import { liveMap } from './ch1/saveKey.js';
import { enliven, liveRules } from './valleyLife.js';
import { bareRings, createLiveFinds, placedRings } from './valleyLifeView.js';
import { growWoods } from './valleyWoods.js';

function rules(g, S) {
  if (living()) return liveRules(g, S);
  return trialRules(g, S);
}
const living = () => liveMap() === VALLEY.id;
const SETTLE = 20;   // เฟรมหลังป่าขึ้น ก่อนถ่ายภาพสะท้อนของอ่าง
/** ของที่มีเฉพาะตอนเล่นจริง : ของเก็บได้ และหญ้าเว้นที่ให้ของที่วาง */
function liveScene(v, S, g, art, grass) {
  const items = createLiveFinds(v, S, g, art), cleared = placedRings(g, S, grass.clear);
  return { finds: items.show, update(dt, t, at, work) { items.update(dt, t, at, work); cleared(); } };
}
function scenes(v, S, g, art) {
  v.camera.far = VALLEY.far; v.camera.updateProjectionMatrix();
  const ground = createValleyGround(v, S.start), live = living(), grass = createValleyGrass(v, live ? bareRings(S) : []), show = live ? null : meter(v), extra = live ? liveScene(v, S, g, art, grass) : null;
  createValleyTown(v, art);
  const sky = createValleySky(v); let woods = null, wait = 0;
  const water = createValleyWater(v), relics = createValleyRelics(v), places = createValleyPlaces(v);
  Promise.all([createValleyTrees(v, S.woods, sky.woods), places.ready]).then(([w]) => { woods = w; wait = SETTLE; }).catch((e) => console.error('ปลูกป่าไม่สำเร็จ', e));
  const look = { finds: () => extra?.finds(), work: null, trunk: null, update(dt, t, dark, at) { ground.update(at); grass.update(at); relics.update(at); places.update(at); sky.update(); woods?.update(at); water.update(); if (wait && !--wait) water.reflect(); show?.(dt, at); extra?.update(dt, t, at, look.work); } };
  return look;
}
export const SITE = Object.freeze({ id: VALLEY.id, view: VALLEY.view, make: () => { const S = make(growWoods()); return living() ? enliven(S) : S; }, rules, scenes, rigs: {}, mini: createMiniMap, paper: createValleyPaper, hello: VALLEY_TEXT.hello });
