// gearRules.js — ของบนตัวตามเครื่องมือที่มีจริงในบทที่ 1 (เป้มีตั้งแต่แรก) · เกมเดิมใส่ครบตามเดิม · ตรรกะล้วน
import { GEAR } from '../configGear.js';
import { KNIFE } from './configCraft.js';
import { KNIFE_GEAR, KNIFE_VIEW } from './configKnife.js';
import { MACHETE, MACHETE_GEAR, MACHETE_VIEW } from './configMow.js';
import { hasTool, isChapter } from './mode.js';

/** ชิ้นบนตัว → มีเครื่องมืออย่างน้อยหนึ่งอย่างในนี้จึงเห็น */
const NEEDS_TOOL = Object.freeze({ goggles: ['goggles'], belt_tools: ['hammer', 'axe', 'sickle', 'saw'], pack_tool: ['crowbar'] });
export const ownsGear = (g, piece) => !isChapter(g) || !NEEDS_TOOL[piece] || NEEDS_TOOL[piece].some((id) => hasTool(g, id));
/** ชิ้นที่ไม่แสดง : ที่ผู้เล่นถอดไว้ (g.gearOff) + ที่ยังไม่มี */
export const hiddenGear = (g) => ({ ...g.gearOff, ...Object.fromEntries(Object.keys(NEEDS_TOOL).filter((p) => !ownsGear(g, p)).map((p) => [p, true])) });
/** ชิ้นที่ถอด/ใส่ได้ในหน้าของติดตัว : ของที่มีแล้ว + มีดที่เข็มขัดและข้างเป้ (โมเดลแยก วาดใน knifeView.js) */
const BLADES = Object.freeze([[KNIFE, KNIFE_GEAR, KNIFE_VIEW], [MACHETE, MACHETE_GEAR, MACHETE_VIEW]]);
export const wearable = (g) => [...GEAR.wear.filter((id) => ownsGear(g, id)), ...(isChapter(g) ? BLADES.filter(([tool]) => hasTool(g, tool)).map(([, gear]) => gear) : [])];
export const gearName = (id) => BLADES.find(([, gear]) => gear === id)?.[2].name ?? GEAR.name[id];
