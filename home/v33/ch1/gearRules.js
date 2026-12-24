// gearRules.js — ของบนตัวตามเครื่องมือที่มีจริงในบทที่ 1 (เป้มีตั้งแต่แรก) · เกมเดิมใส่ครบตามเดิม · ตรรกะล้วน
import { GEAR } from '../configGear.js';
import { KNIFE } from './configCraft.js';
import { KNIFE_GEAR, KNIFE_VIEW } from './configKnife.js';
import { hasTool, isChapter } from './mode.js';

/** ชิ้นบนตัว → มีเครื่องมืออย่างน้อยหนึ่งอย่างในนี้จึงเห็น */
const NEEDS_TOOL = Object.freeze({ goggles: ['goggles'], belt_tools: ['hammer', 'axe', 'sickle', 'saw'], pack_tool: ['crowbar'] });
export const ownsGear = (g, piece) => !isChapter(g) || !NEEDS_TOOL[piece] || NEEDS_TOOL[piece].some((id) => hasTool(g, id));
/** ชิ้นที่ไม่แสดง : ที่ผู้เล่นถอดไว้ (g.gearOff) + ที่ยังไม่มี */
export const hiddenGear = (g) => ({ ...g.gearOff, ...Object.fromEntries(Object.keys(NEEDS_TOOL).filter((p) => !ownsGear(g, p)).map((p) => [p, true])) });
/** ชิ้นที่ถอด/ใส่ได้ในหน้าของติดตัว : ของที่มีแล้ว + มีดที่เข็มขัด (โมเดลแยก วาดใน knifeView.js) */
export const wearable = (g) => [...GEAR.wear.filter((id) => ownsGear(g, id)), ...(isChapter(g) && hasTool(g, KNIFE) ? [KNIFE_GEAR] : [])];
export const gearName = (id) => (id === KNIFE_GEAR ? KNIFE_VIEW.name : GEAR.name[id]);
