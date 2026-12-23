// huntingThreatView.js — เสียงและฝุ่นของหมูป่า/หมาป่า : ขู่ พุ่ง ร้อง · หมาป่าหอนครั้งแรกที่ฝูงเห็นคน · ม้าไม่มีคนขี่ตื่นตัวเมื่อหมาป่าใกล้ · ม้าที่ขี่อยู่ตกใจ (spook)
// เจ้าของเกมสั่ง (2026-12-23) : ไม่มีป้าย ! แถบแนวพุ่ง หรือลูกศรขอบจอ ผู้เล่นอ่านจากท่าทางสัตว์กับเสียง
// อ่านอย่างเดียวจาก R.herd (state) และเหตุการณ์ warn charge wound spook · ไม่ตัดสินกติกา · ค่าทั้งหมดอยู่ configHuntView.js
import { THREAT_VIEW as T } from './configHuntView.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function createThreatView(m) {
  const { v, S, g, hero, sound } = m;
  let howled = false, quiet = 0, horseGap = 0;
  const loud = (x, z) => clamp(1 - Math.hypot(x - hero.at.x, z - hero.at.z) / T.hear, T.quiet, 1);
  /** หมาป่าตื่นอยู่ไหม → หอนครั้งแรกที่ฝูงเห็น · ม้าที่ไม่มีคนขี่ตื่นตัวถ้าหมาป่าอยู่ใกล้ */
  function pack(awake, dt) {
    const wolf = awake.filter((h) => h.kind === 'wolf');
    if (wolf.length) { quiet = 0; if (!howled) { howled = true; const n = wolf[0]; sound.play('wolfHowl', Math.max(0.5, loud(n.x, n.z))); } }
    else if ((quiet += dt) > T.howlOff) howled = false;
    horseGap = Math.max(0, horseGap - dt);
    const horse = g.beasts?.horse;
    if (!horse || g.ride || horse.where !== S.id || !wolf.some((h) => Math.hypot(h.x - horse.x, h.z - horse.z) <= T.horseAlert)) return;
    m.beasts?.alert(); if (horseGap <= 0) { horseGap = T.horseGap; sound.play('horseNeigh', Math.max(0.5, loud(horse.x, horse.z))); }
  }
  const update = (dt) => pack(m.rules.herd.filter((h) => h.visible && T.states.includes(h.state)), dt);
  /** เสียงและฝุ่นตามเหตุการณ์จากสมอง */
  function event(e) {
    const kind = e.kind, at = { x: e.x ?? hero.at.x, z: e.z ?? hero.at.z };
    if (e.type === 'warn' || e.type === 'charge') sound.play(T.sound[e.type][kind] ?? 'boarGrunt', loud(at.x, at.z));
    if (e.type === 'charge') v.burst({ x: at.x, y: S.footY(at.x, at.z), z: at.z }, T.dust.color, T.dust.n);
    if (e.type === 'wound') sound.play('yelp', loud(at.x, at.z));
    if (e.type === 'spook') { sound.play('horseNeigh'); m.beasts?.spook(); }
  }
  return { update, event };
}
