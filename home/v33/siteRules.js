// siteRules.js — กติกาของสถานที่เก่า (โรงสี ปั๊มน้ำมัน) : ของที่ค้นได้ครั้งเดียว เครื่องจักรประจำที่ ทางกลับฟาร์ม · ไม่รู้จักภาพและ DOM
// ผัง S จาก <site>Plan.js : { id, start, exit?: { x, z, r } (ทางกลับฟาร์ม), doors?: [...] (doorRules.js), arrive?, npcs?: [...] (npcTalk.js), panels?: [{ x, z, r, label, panel }] (panelRules.js · แตะแล้วเปิดแผงของแผนที่), finds: [{ item, n, x, z, r, label, anim, tool, ms, say?, crowbar? }], machines: { [id]: { x, z, yaw, r } }, looks?: [{ x, z, r, label, say, when?(g) }] }
import { PLACE } from './config.js';
import { add, gain, say } from './bag.js';
import { machineAct, machineOffer } from './machines.js';
import { doorAct, doorOffer, doorThings } from './doorRules.js';
import { npcAct, npcOffer, npcThings } from './npcTalk.js';
import { fitList } from './ch1/migrate.js';
import { hasHome } from './ch1/mode.js';
import { roadAct, roadOffer } from './ch1/roadRules.js';
import { panelAct, panelOffer, panelThings } from './panelRules.js';

/** จุดยืนเมื่อกลับถึงฟาร์ม (หน้าประตูด้านใน หันเข้าบ้าน) */
export const FARM_AT = Object.freeze({ x: PLACE.gate.x - 1.4, z: PLACE.gate.z, yaw: -Math.PI / 2 });

/** สถานะของสถานที่ : got[i] = 1 ยังไม่ได้เก็บ · จำนวนของไม่ตรงผัง = ซ่อมเฉพาะ got (met seen และอื่น ๆ คงเดิม) */
export function enterSite(g, S) {
  const s = g.sites[S.id];
  if (!s || s.got?.length !== S.finds.length) g.sites[S.id] = { ...s, got: fitList(s?.got, S.finds.length, 1) };
  return g.sites[S.id];
}
export function siteThings(S) {
  return [
    ...S.finds.map((f, i) => ({ kind: 'find', i, x: f.x, z: f.z, r: f.r ?? 0.3 })),
    ...Object.entries(S.machines).map(([id, m]) => ({ kind: 'machine', i: id, x: m.x, z: m.z, r: m.r ?? 0.7 })),
    ...(S.looks ?? []).map((l, i) => ({ kind: 'look', i, x: l.x, z: l.z, r: l.r ?? 0.5 })),
    ...(S.exit ? [{ kind: 'exit', x: S.exit.x, z: S.exit.z, r: S.exit.r ?? 1.1 }] : []),
    ...doorThings(S), ...npcThings(S.npcs), ...panelThings(S.panels),
  ];
}
/** ตารางสิ่งที่ทำได้ ใช้กับ offerAt ของ rules.js · ของเครื่องจักร i = id เครื่อง */
export function siteOffers(S) {
  return {
    find(g, i) {
      const f = S.finds[i];
      if (!g.sites[S.id].got[i]) return null;
      return { label: f.label, anim: f.anim ?? 'gather', tool: f.tool ?? null, ms: f.ms ?? 1200, stop: f.crowbar && !g.shed && 'ต้องมีชะแลงจากโรงเก็บของที่ฟาร์ม' };
    },
    machine: (g, i) => machineOffer(g, i),
    look: (g, i) => (S.looks[i].when && !S.looks[i].when(g) ? null : { label: S.looks[i].label, anim: null, ms: 0 }),
    exit: (g) => (hasHome(g) ? { label: 'กลับฟาร์ม', anim: null, ms: 0 } : roadOffer()),
    door: (g, i) => doorOffer(g, S, i),
    talk: (g, i) => npcOffer(S.npcs, i),
    panel: (g, i) => panelOffer(S.panels, i),
  };
}

const DO = {
  find(g, S, o) {
    const f = S.finds[o.i];
    g.sites[S.id].got[o.i] = 0; add(g, f.item, f.n);
    return [{ type: 'find', i: o.i, item: f.item }, gain(f.item, f.n), ...(f.say ? [say(f.say)] : [])];
  },
  machine: (g, S, o) => machineAct(g, o.i, o),
  look: (g, S, o) => [say(S.looks[o.i].say)],
  exit(g) {
    if (!hasHome(g)) return roadAct();
    g.where = 'home'; g.came = null; return [{ type: 'travel', to: 'home' }];
  },
  door: (g, S, o) => doorAct(g, S, o),
  talk: (g, S, o) => npcAct(g, S.npcs, o),
  panel: (g, S, o) => panelAct(S.panels, o),
};
export function siteAct(g, S, o) {
  if (o.stop) return [say(o.stop)];
  return DO[o.kind](g, S, o);
}
/** ลูกศรชี้ : เครื่องที่ยังไม่เดิน (ถ้ามีอะไหล่ครบหรือยังไม่ตรวจ) → ของที่ยังไม่เก็บใกล้สุด → ทางกลับ */
export function siteGoalAt(g, S, from) {
  const stuck = Object.entries(S.machines).find(([id]) => !g.mach[id].on && (!g.mach[id].seen || !machineOffer(g, id)?.stop));
  if (stuck) return stuck[1];
  const got = g.sites[S.id].got, left = S.finds.filter((_, i) => got[i]);
  if (!left.length) return S.exit ?? null;
  return left.reduce((a, b) => (Math.hypot(a.x - from.x, a.z - from.z) < Math.hypot(b.x - from.x, b.z - from.z) ? a : b));
}
