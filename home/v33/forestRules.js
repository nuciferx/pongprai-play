// forestRules.js — กติกาในป่า : ของที่เก็บได้ งอกใหม่ทุกเช้า สถานีร้างกับยางไม้ ทางกลับบ้าน · ไม่รู้จักภาพและ DOM
import { FIND, PLACE, SPOT } from './config.js';
import { add, gain, say } from './rules.js';
import { fitList } from './ch1/migrate.js';
import { dayOf } from './ch1/mode.js';

const LABEL = Object.freeze({ mushroom: 'เก็บเห็ด', herb: 'เก็บผักป่า', stick: 'เก็บกิ่งไม้', scrap: 'เก็บเศษเหล็ก' });
const POSE = Object.freeze({ mushroom: ['gather', 800], herb: ['gather', 800], stick: ['pick', 650], scrap: ['gather', 900] });
/** จุดยืนเมื่อกลับถึงที่ดิน (หน้าประตูด้านใน หันเข้าบ้าน) */
export const HOME_AT = Object.freeze({ x: PLACE.gate.x - 1.4, z: PLACE.gate.z, yaw: -Math.PI / 2 });

const fresh = (F, day) => ({ v: 1, day, got: F.finds.map(() => 1), door: false, searched: false });
/** เข้าป่า : สร้างสถานะป่าครั้งแรก (จำนวนของเก็บไม่ตรงผัง = ซ่อมเฉพาะ got ประตู การค้น และทางที่ถางคงเดิม) และให้ของที่งอกใหม่ได้กลับมาเมื่อผ่านคืน */
export function enterForest(g, F) {
  if (g.wild?.v !== 1 || g.wild.got?.length !== F.finds.length) g.wild = { ...fresh(F, dayOf(g)), ...g.wild, v: 1, got: fitList(g.wild?.got, F.finds.length, 1) };
  if (g.wild.day < dayOf(g)) { g.wild.got = g.wild.got.map((n, i) => (FIND[F.finds[i].kind].regrow ? 1 : n)); g.wild.day = dayOf(g); }
  return g.wild;
}

export function forestThings(F) {
  return [
    ...F.finds.map((f, i) => ({ kind: 'find', i, x: f.x, z: f.z, r: 0.18 })),
    { kind: 'station', ...F.door, r: 0.5 }, { kind: 'home', ...SPOT.enter, r: 1.1 }, { kind: 'deep', ...SPOT.deep, r: 1.3 },
  ];
}

/** ตารางสิ่งที่ทำได้ ผูกกับผังป่า F (offerAt ของ rules.js ใช้ตารางนี้แทน) */
export function forestOffers(F) {
  return {
    find(g, i) {
      const k = F.finds[i].kind, [anim, ms] = POSE[k];
      return g.wild.got[i] ? { label: LABEL[k], anim, tool: null, ms } : null;
    },
    station(g) {
      const w = g.wild;
      if (!w.door) return { label: 'งัดประตูสถานี', anim: 'hammer', tool: 'tool_crowbar', ms: 1500 };
      return w.searched ? null : { label: 'ค้นในสถานี', anim: 'gather', tool: null, ms: 2200 };
    },
    home: () => ({ label: 'กลับบ้าน', anim: null, ms: 0 }),
    deep: () => ({ label: 'ไปป่าลึก', stop: 'ต้นไม้ใหญ่ล้มขวางทาง ต้องมีขวานที่ดีกว่านี้ถึงจะผ่านไปได้' }),
  };
}

const DO = {
  find(g, F, o) {
    const f = F.finds[o.i], rule = FIND[f.kind];
    g.wild.got[o.i] = 0; add(g, rule.get, rule.give);
    return [{ type: f.kind, i: o.i }, gain(rule.get, rule.give)];
  },
  station(g) {
    const w = g.wild;
    if (!w.door) { w.door = true; return [{ type: 'door' }, say('ประตูเปิดแล้ว ข้างในมืดและอับ')]; }
    w.searched = true; add(g, 'resin', 3); add(g, 'scrap', 2);
    return [{ type: 'station' }, gain('resin', 3), gain('scrap', 2), say('เจอถังยางไม้กับเศษเหล็ก ยางไม้ใช้ทำท่อน้ำได้')];
  },
  home(g) { g.where = 'home'; return [{ type: 'travel', to: 'home' }]; },
};
export function forestAct(g, F, offer) {
  if (offer.stop) return [say(offer.stop)];
  return DO[offer.kind](g, F, offer);
}
/** จุดที่ลูกศรชี้ในป่า : ยังไม่ค้นสถานี → สถานี · อย่างอื่น → ทางกลับบ้าน */
export function forestGoalAt(g, F, q) {
  if (!q) return null;
  return !g.wild.searched ? F.door : SPOT.enter;
}
