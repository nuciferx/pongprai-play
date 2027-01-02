// stepRules.js — ตรรกะเสียงก้าว : ยืนบนพื้นอะไร เท้าลงเมื่อไร ดังแค่ไหน · ไม่รู้จักภาพและไม่รู้จักลำโพง
import { snowAt } from '../mood/moodRules.js';
import { GROUND as G, SNOW_FROM, STEP } from './configSounds.js';

/** พื้นใต้เท้า · S.planks/S.onBridge = ไม้ · S.wade = ลุยน้ำตื้น · S.soil(x, z) = เขตพื้นของแผนที่สุ่ม · S.grassy หรือมีช่องหญ้า = พงหญ้า · air = { fall (ความหนาหิมะ), dry (ทะเลทราย) } */
export function groundAt(S, { x, z }, { fall = 0, dry = false } = {}) {
  if (S.planks?.(x, z) || S.onBridge?.(x, z)) return G.wood;
  if (S.wade?.(x, z)) return G.water;
  if (S.soil) return G[S.soil(x, z)];
  if (dry) return G.sand;   // ทะเลทรายใช้ค่า fall เป็นกองทราย ไม่ใช่หิมะ
  if (snowAt(x, z, fall) > SNOW_FROM) return G.snow;
  return S.grassy?.(x, z) || S.field?.cellAt?.({ x, z }) ? G.grass : G.dirt;
}
/** ตัวจับเท้าลงพื้น : ป้อนระยะที่เท้าซ้ายนำเท้าขวาทุกเฟรม → true เมื่อก้าวสุดแล้วเริ่มแกว่งกลับ */
export function createFootfall({ swing, gap } = STEP) {
  let far = null, ahead = 1, wait = 0;
  return {
    reset() { far = null; },
    step(lead, dt) {
      wait -= dt;
      if (far === null) { far = lead; return false; }
      if ((lead - far) * ahead >= 0) { far = lead; return false; }
      if (Math.abs(lead - far) < swing) return false;
      ahead = -ahead; far = lead;
      if (wait > 0) return false;
      wait = gap; return true;
    },
  };
}
/** ความดังตามความเร็ว (เท่าของการเดินปกติ) : ย่อง → เดิน → วิ่ง */
export function loudOf({ hush, walk, run }, pace, low) {
  if (low) return hush;
  if (pace <= 1) return hush + (walk - hush) * Math.max(0, (pace - STEP.low) / (1 - STEP.low));
  return walk + (run - walk) * Math.min(1, (pace - 1) / (STEP.runAt - 1));
}
/** จังหวะกีบที่ผ่านไประหว่างสองเฟรม (from, to = ส่วนของรอบท่า 0–1) */
export const beatsIn = (beats, from, to) => beats.filter((b) => (to >= from ? b > from && b <= to : b > from || b <= to)).length;
