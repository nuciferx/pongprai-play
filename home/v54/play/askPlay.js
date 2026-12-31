// askPlay.js — ของตรงหน้ามีแค่ดาวกับปุ่ม E · กดแล้วจึงบอกว่าทำอะไรได้ : ทำได้อย่างเดียว = ลงมือเลย · หลายอย่างหรือกำลังจะออกจากที่นี่ = ขึ้นคำให้เลือกก่อน
import { BUTCHER_ACT } from '../ch1/configButcher.js';
import { BUSH_KIND } from '../ch1/configBush.js';
import { JUNK_KIND } from '../ch1/configJunk.js';
import { MOW_KIND } from '../ch1/configMow.js';
import { POLE_KIND } from '../ch1/configPole.js';
import { STONE_KIND } from '../ch1/configStone.js';
import { TINDER_KIND } from '../ch1/configTinder.js';
import { PILE_KIND } from './configPack.js';
import { STAR } from './configPlay.js';

/** ออกจากแผนที่ : ถามก่อนเสมอ กันกดพลาด */
const LEAVE = Object.freeze(['door', 'exit']);
/** ของที่มีดาวให้เห็นตั้งแต่ยังเดินไม่ถึง (ต้นไม้ที่มียางกับหญ้ามีทั่วไป จึงขึ้นเมื่อถึงตัวเท่านั้น) */
const STARRED = Object.freeze([JUNK_KIND, STONE_KIND, TINDER_KIND, BUSH_KIND, POLE_KIND, 'find', 'carcass', BUTCHER_ACT.field]);
const keyOf = (o) => `${o.kind}|${o.i}|${o.alt?.kind ?? ''}`;

/** quiet(o) = ปุ่มนี้เป็นของอาวุธหรืองานที่กำลังทำ ไม่ต้องถาม */
export function createAsk(quiet) {
  let key = '';
  /** ฟันหญ้าต้องฟันต่อเนื่องได้แม้มีกองหญ้าอยู่ข้างตัว จึงไม่ถาม */
  const needs = (o) => !!o && !quiet(o) && o.kind !== MOW_KIND && (!!o.alt || (!o.stop && LEAVE.includes(o.kind)));
  const open = (o) => !!o && key === keyOf(o);
  return {
    needs, open,
    /** กด E ครั้งแรกกับของที่ต้องเลือก = true (แสดงคำ ยังไม่ทำ) */
    ask(o) { if (!needs(o) || open(o)) { key = ''; return false; } key = keyOf(o); return true; },
    /** เดินพ้นไปแล้ว = เลิกถาม */
    watch(o) { if (key && !open(o)) key = ''; },
  };
}
/** ของใกล้สุดที่เก็บได้ในระยะ STAR.see → { x, z } | null */
export function createStar(m) {
  let wait = 0, spot = null;
  const live = (t) => { const o = m.join.table[t.kind]?.(m.g, t.i); return !!o && !o.stop; };
  function find() {
    const at = m.hero.at, far = (t) => Math.hypot(t.x - at.x, t.z - at.z), piles = m.g.drops.filter((d) => d.where === m.SITE.id).map((d) => ({ kind: PILE_KIND, x: d.x, z: d.z }));
    const near = [...m.join.things().filter((t) => STARRED.includes(t.kind)), ...piles].filter((t) => far(t) < STAR.see).sort((a, b) => far(a) - far(b));
    return near.find((t) => t.kind === PILE_KIND || live(t)) ?? null;
  }
  return (dt) => { if ((wait -= dt) <= 0) { wait = STAR.every; spot = find(); } return spot; };
}
