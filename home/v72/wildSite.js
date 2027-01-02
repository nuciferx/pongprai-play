// wildSite.js — ห้องทดลองแผนที่สุ่ม : ?ch=1&map=wild&seed=<เลข> · พื้นจาก wild/wildLand.js ผ่าน valleyLand.js · ต้นไม้ หญ้า น้ำ ฟ้า ฝุ่นชุดเดียวกับแผนที่ใหญ่ · มีเหมืองบนเขาสูงสามลูก · ยังไม่มีซาก สัตว์ แคมป์
import { VALLEY, VALLEY_TREES } from './configValley.js';
import { createValleyGrass } from './valleyGrass.js';
import { createValleyGround } from './valleyGround.js';
import { createMiniMap, createValleyPaper } from './valleyMap.js';
import { createValleyPlaces } from './valleyPlacesView.js';
import { make } from './valleyPlan.js';
import { createRocks } from './valleyRocksView.js';
import { createValleySky } from './valleySky.js';
import { createValleyTrees } from './valleyTrees.js';
import { meter, trialRules } from './valleyTrial.js';
import { createValleyWater } from './valleyWater.js';
import { growWoods } from './valleyWoods.js';
import { settle, soilAt, tallAt } from './wild/biome.js';
import { farTree, greenGrass, nearTree, snowCap } from './wild/biomeView.js';
import { WILD_ID, WILD_TEXT } from './wild/configWild.js';
import { tundraFloor } from './wild/tundraFloor.js';
import { noHay } from './wild/wildHay.js';
import { wildSeed } from './wild/wildSeed.js';
import { createSeedBar } from './wild/wildView.js';

/** ของที่วางหรือทิ้งไว้บนผืนเก่า ไม่ตามมาโผล่ในผืนใหม่ */
function fresh(g, seed) {
  if (g.wildSeed === seed) return;
  g.wildSeed = seed;
  if (g.placed) g.placed = g.placed.filter((p) => p.map !== WILD_ID);
  if (g.drops) g.drops = g.drops.filter((d) => d.where !== WILD_ID);
}
function rules(g, S) { fresh(g, wildSeed()); return trialRules(g, S); }
function scenes(v, S) {
  v.camera.far = VALLEY.far; v.camera.updateProjectionMatrix();
  const ground = createValleyGround(v, S.start, tundraFloor), grass = createValleyGrass(v, [], noHay, { tall: tallAt, dress: greenGrass }), sky = createValleySky(v), water = createValleyWater(v), places = createValleyPlaces(v), show = meter(v); let woods = null;
  createRocks(v, snowCap); createSeedBar(wildSeed());
  createValleyTrees(v, S.woods, settle(sky.woods, VALLEY_TREES.kinds), { near: nearTree, far: farTree }).then((w) => { woods = w; }).catch((e) => console.error('ปลูกป่าไม่สำเร็จ', e));
  return { finds() {}, work: null, trunk: null, update(dt, t, dark, at) { ground.update(at); grass.update(at); sky.update(); woods?.update(at); water.update(); places.update(at); show(dt, at); } };
}
export const SITE = Object.freeze({ id: WILD_ID, view: VALLEY.view, make: () => ({ ...make(settle(growWoods(), VALLEY_TREES.kinds)), id: WILD_ID, soil: soilAt }), rules, scenes, rigs: {}, mini: createMiniMap, paper: createValleyPaper, hello: WILD_TEXT.hello });
