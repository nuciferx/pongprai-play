// beastsSpook.js — ม้าตกใจและตื่นตัวเพราะสัตว์ร้าย (ตรรกะล้วน ไม่รู้จัก three) : ตกใจ = ความเร็ว 0 ไม่เกิน sec แล้วควบต่อได้ · ตื่นตัว = ม้าที่ไม่มีคนขี่ร้องกับท่า alert
import { SPOOK_VIEW } from './configHuntView.js';

/** → { spook(riding), alert(riding), step(dt), rear, alerting } · spook คืน true เมื่อเริ่มตกใจใหม่ (ไม่ได้ขี่หรือกำลังตกใจอยู่ = false ไม่ซ้อน) */
export function createSpook(cfg = SPOOK_VIEW) {
  let spookT = 0, alertT = 0;
  return {
    spook(riding) { if (!riding || spookT > 0) return false; spookT = cfg.sec; return true; },
    alert(riding) { if (!riding) alertT = cfg.alertSec; },
    step(dt) { spookT = Math.max(0, spookT - dt); alertT = Math.max(0, alertT - dt); },
    get rear() { return spookT > 0; },
    get alerting() { return alertT > 0; },
  };
}
