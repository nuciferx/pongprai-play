// valleyLife.js — แผนที่ใหญ่แบบเล่นจริง : เติมชาวเมือง ร้าน ของเก็บได้ น้ำ ทาง และเขตเมืองให้ผังเดิน (valleyPlan.js) · ตรรกะล้วน
import { CH1_SITES } from './ch1/configSites.js';
import { VALLEY_FOOD } from './ch1/configValleySpots.js';
import { FOOD_IDS } from './ch1/configThrow.js';
import { dayOf } from './ch1/mode.js';
import { HUNT_FIND, HUNT_KIND, HUNT_TRAIL_HALF } from './configHunting.js';
import { VALLEY_TEXT, VALLEY_WALK as WALK } from './configValley.js';
import * as gate from './gatePlan.js';
import { renewFinds } from './huntingRules.js';
import * as market from './marketPlan.js';
import { FRAME } from './valleyLand.js';
import { fromGate, fromMarket, laneAt, onDeck, toMarket, waterY } from './valleyPlan.js';

const TOWN = CH1_SITES.market, YARD = CH1_SITES.gate;
/** ของค้นได้ครั้งเดียวของเมืองกับลาน : เฉพาะที่ใช้มือเปล่าและมีประโยชน์ในบทนี้ (เงื่อนไขเดียวกับ sitePlan.js) */
const once = (list, cfg, move) => list.filter((q) => !q.tool && !cfg.skip.includes(q.item)).map((q) => ({ ...move(q), say: cfg.say[q.item] ?? q.say }));
const food = ({ x, z, kind }, i) => ({ ...HUNT_FIND, ...HUNT_KIND[kind], kind, x, z, yaw: (i * 2.4) % (Math.PI * 2), tool: null });
/** ลำดับคือช่องในเซฟ : ของป่าอยู่ท้ายสุด เพิ่มจุดได้โดยไม่ขยับของเดิม */
const finds = () => [...once(market.FINDS, TOWN, fromMarket), ...once(gate.FINDS, YARD, fromGate), ...VALLEY_FOOD.map(food)];

const well = market.PROPS.find((o) => o.key === 'market_well');
const looks = () => [...market.LOOKS.map(fromMarket), { ...fromMarket(well), r: 1.2, ...TOWN.notes.market_well }];

/** ในกำแพงเมือง (รวมช่องประตู) */
function inside(p) {
  const [x, z] = toMarket(p.x, p.z), b = market.MARKET.bounds;
  return x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && market.outside(x, z) < 0;
}
const e = WALK.edge, bounds = Object.freeze({ x0: FRAME.x0 + e, x1: FRAME.x1 - e, z0: FRAME.z0 + e, z1: FRAME.z1 - e });

/** S = ผังจาก make() ของ valleyPlan.js → ผังที่ระบบของบทที่ 1 ใช้ได้ครบ */
export function enliven(S) {
  const { yaw, cam } = market.MARKET.start, start = { ...fromMarket(market.MARKET.start), yaw, cam };
  return {
    ...S, start, horse: undefined, hello: VALLEY_TEXT.live, bounds, onBridge: onDeck,
    standAt: (p) => (S.standAt(p) === p ? p : start),
    isWet: (x, z) => !onDeck(x, z) && waterY(x, z) > -Infinity,
    trailOf: (p) => (laneAt(p.x, p.z)?.edge ?? Infinity) + HUNT_TRAIL_HALF,   // ห่างขอบทางเท่าไร ในมาตราที่ placeRules.js ใช้
    town: { place: fromMarket, has: inside },
    npcs: market.NPCS.map(fromMarket), panels: market.PANELS.map(fromMarket), finds: finds(), looks: looks(),
  };
}

/** กติกาของแผนที่ : ของป่าที่เก็บแล้วงอกใหม่ตามคืน (g.sites.valley.pickedDay) · เคยหาของกินได้แล้ว (fed) */
export function liveRules(g, S) {
  const s = g.sites[S.id]; s.pickedDay = S.finds.map((_, i) => s.pickedDay?.[i] ?? null);
  return {
    step() {
      const day = dayOf(g);
      if (!s.fed && FOOD_IDS.some((id) => g.bag[id] > 0)) s.fed = 1;   // เป้าหมายหาของกิน (valleyGoals.js)
      s.got.forEach((left, i) => { if (!left) s.pickedDay[i] ??= day; });
      return renewFinds(s, S.finds, day) ? [{ type: 'refresh' }] : [];
    },
  };
}
