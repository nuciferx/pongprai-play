// roadRules.js — การเดินทางก่อนมีบ้าน : นาทีตามคู่ต้นทาง–ปลายทาง ที่ที่ไปได้จากทางออก และการออกเดิน · ตรรกะล้วน
import { SITES } from '../config.js';
import { CH1_ROAD, ROAD_PANEL, ROAD_TEXT } from './configRoad.js';

/** นาทีเดินเท้าระหว่างสองแผนที่ · ไม่มีทางถึงกัน = null */
export const roadMinutes = (from, to) => CH1_ROAD.min[[from, to].sort().join('-')] ?? null;
/** ที่ที่ทางออกของแผนที่ S พาไปได้ : รู้จักแล้ว มีทางถึง และไม่ใช่ที่ที่มีประตูของตัวเองอยู่แล้ว */
export const roadsFrom = (g, S) => Object.keys(SITES).filter((id) => g.places[id] && roadMinutes(S.id, id) != null && !S.doors?.some((d) => d.to === id));

export const roadOffer = () => ({ label: ROAD_TEXT.exit, anim: null, ms: 0 });
export const roadAct = () => [{ type: 'panel', panel: ROAD_PANEL }];
/** ออกเดินไปแผนที่ to · เวลาและสัตว์ตาม journey ใน beastsTrip.js */
export function roadGo(g, S, to) {
  if (!roadsFrom(g, S).includes(to)) return [];
  g.where = to; g.came = S.id; g.enter = true;
  return [{ type: 'travel', to, caption: SITES[to].caption }];
}
