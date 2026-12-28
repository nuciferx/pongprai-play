// saveKey.js — คีย์เซฟและโหมดจากลิงก์ที่เปิด : ?ch=1 = บททดลอง ใช้เซฟคนละชุด · ไม่ใส่ = เกมเดิม คีย์เดิม
import { RULE } from '../config.js';
import { MODE, SAVE_QUERY, SAVE_TAG } from './configSave.js';

const here = () => globalThis.location?.search ?? '';
/** โหมดของเกมใหม่ที่ลิงก์นี้ขอ */
export const askedMode = (search = here()) => (new URLSearchParams(search).get(SAVE_QUERY.name) === SAVE_QUERY.chapter ? MODE.chapter : MODE.classic);
/** แผนที่ทดลองเดิน (SAVE_TAG.trial) เก็บเซฟแยก ไม่แตะเซฟที่เล่นอยู่ */
const trial = (search) => { const map = new URLSearchParams(search).get('map'); return SAVE_TAG.trial.includes(map) ? `-${map}` : ''; };
export const saveKey = (search = here()) => (askedMode(search) === MODE.chapter ? `${RULE.save}-${SAVE_TAG.chapter}` : RULE.save) + trial(search);
