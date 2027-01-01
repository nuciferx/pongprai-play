// hangRules.js — อะไรมัดอยู่ตรงไหนของเป้ ตามของที่มีจริง · ตรรกะล้วน
// ข้างหนึ่งใส่ของแบบเดียว : ขวา = กิ่งไม้ · ซ้าย = ของด้ามยาว ไม่มีเลยจึงแบ่งกิ่งไม้มาถ่วงสองข้าง · ใต้เป้ = ถุงนอน · ไม่มีของ = สายแนบเป้
import { has } from '../bag.js';
import { HANG, HANG_NODE as N, SLEEPBAG, SLEEPBAG_GEAR } from './configHang.js';
import { MACHETE, MACHETE_GEAR } from './configMow.js';
import { hasTool } from './mode.js';

const AXE = 'axe', AXE_HELD = 'tool_axe';
const carried = (g, tool, gear) => hasTool(g, tool) && !g.gearOff?.[gear];
/** กิ่งไม้ข้างละกี่กิ่ง → [ขวา, ซ้าย] · ซ้ายไม่ว่าง = อยู่ขวาทั้งหมด */
export function splitWood(n, leftBusy) {
  if (leftBusy) return [Math.min(n, HANG.perSide), 0];
  const total = Math.min(n, HANG.perSide * 2);
  return [Math.ceil(total / 2), Math.floor(total / 2)];
}
const side = (id, n) => (n ? N.wood(id, n) : N.free(id));
/** ชื่อโหนดที่ต้องเห็น · using = offer.tool ของงานที่ทำอยู่ (ขวานในมือไม่อยู่ข้างเป้) */
export function hangOf(g, using = null) {
  const axe = hasTool(g, AXE), tools = axe || carried(g, MACHETE, MACHETE_GEAR) || carried(g, 'crowbar', 'pack_tool'), [right, left] = splitWood(has(g, HANG.item), tools);
  return [
    side('R', right), tools ? N.tools : side('L', left), ...(axe && using !== AXE_HELD ? [N.axe] : []),
    carried(g, SLEEPBAG, SLEEPBAG_GEAR) ? N.bed : N.noBed,
  ];
}
