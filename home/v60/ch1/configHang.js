// configHang.js — ของที่มัดกับเป้ : ชื่อโหนดในโมเดลเป้ และจำนวนต่อข้าง · กติกาอยู่ใน hangRules.js
/** ถุงนอนเก่า : เจอในซากรถ (configJunk.js) จำไว้ใน g.tools · มัดใต้เป้ · ถอดเก็บได้ในหน้าตัวเรา (g.gearOff) */
export const SLEEPBAG = 'sleepbag', SLEEPBAG_GEAR = 'pack_bed';
export const SLEEPBAG_TEXT = Object.freeze({ name: 'ถุงนอนใต้เป้', item: 'ถุงนอนเก่า', found: 'เจอถุงนอนเก่า ม้วนมัดไว้ใต้เป้แล้ว คืนนี้นอนพื้นได้อุ่นขึ้น' });
/** กิ่งไม้ยาวเกินช่องในเป้ : โคนลงช่องข้าง สายรัดสองเส้นดึงตัวกิ่งแนบเป้ · ข้างละไม่เกิน perSide กิ่ง (เกินนั้นนับน้ำหนักแต่ไม่วาดเพิ่ม) */
export const HANG = Object.freeze({ item: 'wood', perSide: 3 });
/** โหนดลูกของ pack ใน gear/pack_recon_*.glb (tools/art/blender/hero_recon.py) · L = ซ้ายของตัวเรา */
export const HANG_NODE = Object.freeze({
  prefix: 'hang_', wood: (side, n) => `hang_${side}_wood${n}`, free: (side) => `hang_${side}_free`,
  tools: 'hang_L_tools', axe: 'hang_L_axe', bed: 'hang_under_bed', noBed: 'hang_under_free',
});
