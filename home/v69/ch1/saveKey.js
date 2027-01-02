// saveKey.js — คีย์เซฟและโหมดจากลิงก์ที่เปิด : ?ch=1 = บททดลอง ใช้เซฟคนละชุด · ไม่ใส่ = เกมเดิม คีย์เดิม
import { RULE } from '../config.js';
import { FIGHT } from './configWound.js';
import { MODE, SAVE_QUERY, SAVE_TAG } from './configSave.js';

const here = () => globalThis.location?.search ?? '';
/** โหมดของเกมใหม่ที่ลิงก์นี้ขอ */
export const askedMode = (search = here()) => (new URLSearchParams(search).get(SAVE_QUERY.name) === SAVE_QUERY.chapter ? MODE.chapter : MODE.classic);
/** แผนที่หลักของเกม : ลิงก์บทที่ 1 ที่ไม่ระบุแผนที่ */
const MAIN_MAP = SAVE_TAG.trial[0];
/** แผนที่ใหญ่ที่ลิงก์นี้ขอเล่นจริง (เวลาเดิน หิว หนาว ง่วง) · ทดลองเดินหรือแผนที่อื่น = null */
export function liveMap(search = here()) {
  const ask = new URLSearchParams(search), map = ask.get('map');
  if (!map) return askedMode(search) === MODE.chapter && ask.get(FIGHT.param) !== SAVE_QUERY.on ? MAIN_MAP : null;
  return ask.get(SAVE_QUERY.live) === SAVE_QUERY.on && askedMode(search) === MODE.chapter && SAVE_TAG.trial.includes(map) ? map : null;
}
/** แผนที่ใหญ่ (SAVE_TAG.trial) เก็บเซฟแยก ไม่แตะเซฟที่เล่นอยู่ · เล่นจริงกับทดลองเดินก็คนละก้อน */
const trial = (search) => { const map = new URLSearchParams(search).get('map') ?? liveMap(search); return SAVE_TAG.trial.includes(map) ? `-${map}${liveMap(search) ? `-${SAVE_TAG.live}` : ''}` : ''; };
/** ลิงก์ทดสอบการต่อสู้ : เซฟแยก ตายหรือเจ็บไม่กระทบเกมที่เล่นอยู่ */
export const askedFight = (search = here()) => askedMode(search) === MODE.chapter && new URLSearchParams(search).get(FIGHT.param) === SAVE_QUERY.on;
export const saveKey = (search = here()) => (askedMode(search) === MODE.chapter ? `${RULE.save}-${SAVE_TAG.chapter}` : RULE.save) + trial(search) + (askedFight(search) ? `-${FIGHT.tag}` : '');
