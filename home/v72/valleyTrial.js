// valleyTrial.js — โหมดทดลองเดินที่แผนที่ใหญ่กับแผนที่สุ่มใช้ร่วมกัน : เวลาหยุด ไม่หิว (เหนื่อยตามจริง) มีม้า และตัวเลขความลื่นมุมจอ
import { VITAL } from './config.js';
import { UNIT, VALLEY, VALLEY_TEXT } from './configValley.js';

const BARS = Object.freeze(['food', 'warm', 'wake']);
/** ระหว่างทดลองเดิน : เวลาหยุดตอนสาย ไม่หิว ไม่หนาว ไม่ง่วง · แรงเดินตามจริงให้ลองขึ้นเขา */
function rest(g) {
  g.min = VALLEY.hour;
  for (const id of BARS) if (id in (g.vit ?? {})) g.vit[id] = VITAL.max;
  return [];
}
/** ม้าของเรารออยู่ข้างจุดเริ่มทุกครั้งที่เปิด */
export function trialRules(g, S) {
  g.home = g.trial = true; g.ride = null; g.tools = { ...g.tools, compass: true, map: true };
  g.beasts = { ...g.beasts, horse: { where: S.id, ...S.horse, hunt: true } };
  return { step: rest, goal: () => null };
}
/** ตัวเลขความลื่นและตำแหน่ง (เมตร) มุมจอ · ไว้วัดผลเท่านั้น */
export function meter(v) {
  const box = document.createElement('div'); let wait = 0;
  box.id = 'valley-meter'; box.style.cssText = 'position:fixed;left:calc(8px + env(safe-area-inset-left));top:52px;padding:3px 10px;border-radius:9px;background:#2B2620B0;color:#F1E7D0;font:12px system-ui;pointer-events:none;z-index:5';
  document.body.append(box);
  return (dt, at) => {
    if ((wait -= dt) > 0) return; wait = 0.5;
    const { calls, triangles } = v.renderer.info.render;
    box.textContent = `${Math.round(v.pace.fps ?? 0) || '–'} ${VALLEY_TEXT.fps} · ${Math.round(at.x / UNIT)}, ${Math.round(at.z / UNIT)} ม. · ${Math.round(triangles / 1000)}k/${calls}`;
  };
}
