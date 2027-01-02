// joinSite.js — รวมกติกาของแผนที่ (siteRules.js + SITE.rules) เข้ากับชิ้นส่วนของบท (parts.js) เป็นชุดเดียว · siteMain.js และบอทใช้ตัวนี้ร่วมกัน · ไม่รู้จัก three และ DOM
// รูปของชิ้นส่วนอยู่ใน parts.js · ไม่มีชิ้นส่วน = เหมือนกติกาของแผนที่ทุกอย่าง
import { say } from '../bag.js';
import { siteAct, siteGoalAt, siteOffers, siteThings } from '../siteRules.js';

/** รวมช่องหนึ่งของทุกชิ้นส่วนต่อจาก base · ชื่อซ้ำ = พังทันที (ตั้งชื่อขึ้นต้นด้วยชื่อระบบ) */
function merge(base, parts, slot, read = (part) => part[slot]) {
  const out = { ...base };
  for (const part of parts) for (const [name, fn] of Object.entries(read(part) ?? {})) {
    if (name in out) throw new Error(`ชิ้นส่วน ${part.id} : ${slot}.${name} ชนกับของที่มีอยู่`);
    out[name] = fn;
  }
  return out;
}

/** → { table, things(), refresh(), act(offer), step(at, dt, ctx), goal(at), panels(SITE, ctx), collide(base, radius) → (p, from) } */
export function joinSite(g, S, rules = {}, parts = []) {
  const table = merge({ ...siteOffers(S), ...rules.offers }, parts, 'offers'), acts = merge({}, parts, 'acts');
  let fixed = [];
  /** ของประจำแผนที่ : อ่านใหม่เมื่อเกิดเหตุการณ์ things · ของชิ้นส่วนอ่านสดทุกครั้ง */
  const refresh = () => { fixed = [...siteThings(S), ...(rules.things ?? [])]; };
  refresh();
  return {
    table, refresh,
    things: () => (parts.length ? [...fixed, ...parts.flatMap((p) => p.things?.() ?? [])] : fixed),
    act(o) {
      const own = acts[o.kind];
      if (!own) return (rules.act ?? siteAct)(g, S, o);
      return o.stop ? [say(o.stop)] : own(g, S, o) ?? [];
    },
    step: (at, dt, ctx) => [...(rules.step?.(g, S, at, dt, ctx) ?? []), ...parts.flatMap((p) => p.step?.(g, S, at, dt, ctx) ?? [])],
    /** จุดที่ลูกศรชี้ : ชิ้นส่วน → กติกาของแผนที่ → ของที่ยังไม่เก็บ/ทางออก */
    goal(at) {
      for (const p of parts) { const spot = p.goal?.(g, S, at); if (spot) return spot; }
      return rules.goal?.(g, S, at) ?? siteGoalAt(g, S, at);
    },
    /** การชน : สิ่งกีดขวางของชิ้นส่วนก่อน แล้วของแผนที่ (กำแพงและขอบแผนที่ตัดสินท้ายสุด) */
    collide(base, radius) {
      const extra = parts.filter((p) => p.block);
      return extra.length ? (p, from) => { for (const part of extra) part.block(p, from, radius); base(p, from); } : base;
    },
    /** แผงชื่อเดียวกับของแผนที่ = ของบทแทนที่ (เช่นร้านเจฟแบบใหม่) */
    panels: (SITE, ctx) => ({ ...SITE.panels?.(ctx), ...merge({}, parts, 'panels', (p) => p.panels?.(ctx)) }),
  };
}
