// npcTalk.js — ชาวเมืองในแผนที่ย่อย : คุยแล้วจำ · ชนเป็นวงกลม · ทิศที่หันมอง · ตรรกะล้วน ไม่รู้จัก three และ DOM
// npc = { id, file?, x, z, yaw, name, lines: { first, idle, done? } } (line เป็นข้อความหรือรายการข้อความที่วนไปเรื่อย ๆ)
// g.talk = { [id]: { n: จำนวนครั้งที่คุย, done?: 1 } } อยู่ในเซฟ · ระบบอื่นเปลี่ยนเป็นคำพูด "ทำงานให้แล้ว" ด้วย setNpcDone(g, id)
import { TOWN } from './configTown.js';
import { say } from './bag.js';

const N = TOWN.npc;
export const talkOf = (g, id) => ((g.talk ??= {})[id] ??= { n: 0 });
/** ระบบอื่น (บอร์ดงาน ร้านแลกของ) เรียกเมื่อทำงานให้เขาแล้ว → คำพูดเปลี่ยนเป็น done (ถ้าไม่มี done ใช้ idle ต่อ) */
export function setNpcDone(g, id, on = true) { const t = talkOf(g, id); if (on) t.done = 1; else delete t.done; }
export const npcMet = (g, id) => (g.talk?.[id]?.n ?? 0) > 0;
const pick = (v, n) => (Array.isArray(v) ? v[n % v.length] : v);

/** คำพูดครั้งนี้ (ยังไม่นับครั้ง) : done → done · ยังไม่เคยคุย → first · นอกนั้น idle */
export function peekLine(g, npc) {
  const t = talkOf(g, npc.id), L = npc.lines;
  if (t.done && L.done) return pick(L.done, t.n);
  if (t.n === 0 && L.first) return pick(L.first, 0);
  return pick(L.idle ?? L.first, Math.max(0, t.n - (L.first ? 1 : 0)));
}
/** คุยหนึ่งครั้ง : คืนข้อความแล้วนับครั้ง */
export function speak(g, npc) { const text = peekLine(g, npc); talkOf(g, npc.id).n++; return text; }

/** ของให้แตะคุย (เข้ารายการ things ของ siteRules) */
export const npcThings = (npcs = []) => npcs.map((n, i) => ({ kind: 'talk', i, x: n.x, z: n.z, r: n.r ?? N.r }));
export const npcOffer = (npcs, i) => ({ label: `${N.talk} ${npcs[i].name}`, anim: null, ms: 0 });
/** npc.panel (ถ้ามี) = แตะคุยแล้วเปิดแผงนั้นต่อ เช่นร้านแลกของของเจฟ */
export const npcAct = (g, npcs, o) => [{ type: 'talk', id: npcs[o.i].id }, say(speak(g, npcs[o.i])), ...(npcs[o.i].panel ? [{ type: 'panel', panel: npcs[o.i].panel }] : [])];

/** ครอบฟังก์ชันชนของแผนที่ : ชาวเมืองเป็นวงกลมเล็ก ตัวเราถูกดันออก */
export function npcBlock(npcs = [], base, radius) {
  if (!npcs.length) return base;
  return (p, from) => {
    base(p, from);
    for (const n of npcs) {
      const d = Math.hypot(p.x - n.x, p.z - n.z) || 1e-6, r = (n.r ?? N.r) + radius;
      if (d < r) { p.x = n.x + (p.x - n.x) / d * r; p.z = n.z + (p.z - n.z) / d * r; }
    }
  };
}

/** ทิศที่ชาวเมืองอยากหัน : มาทางผู้เล่นเมื่อเข้าใกล้ ไม่งั้นกลับทิศเดิม */
export function wantYaw(n, at) {
  const dx = at.x - n.x, dz = at.z - n.z;
  return Math.hypot(dx, dz) < N.notice ? Math.atan2(dx, dz) : n.yaw ?? 0;
}
/** หมุนจาก cur ไป want ทางสั้นสุด */
export function turnYaw(cur, want, dt) {
  const d = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
  return cur + d * Math.min(1, dt * N.turn);
}
