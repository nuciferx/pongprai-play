// inputGuard.js — กันเบราว์เซอร์แย่งปุ่มเมาส์ของเกม : ไม่มีเมนูคลิกขวา ไม่ลากรูป/ข้อความ ไม่เลื่อนหน้าด้วยปุ่มกลาง · รู้จักแค่ DOM
// ใช้ : guardPage() ครั้งเดียวต่อหน้า · onLost(fn) = เรียก fn เมื่อมืออาจหลุดโดยไม่มีสัญญาณปล่อย (สลับหน้าต่าง/แท็บ) · released(e) = เมาส์ขยับทั้งที่ไม่ได้กดปุ่มไหน (สัญญาณปล่อยหายไป)

export const LEFT = 0;
const MIDDLE = 1;
const typing = (e) => !!e.target?.closest?.('input,textarea,select,[contenteditable]');
/** กดด้วยปุ่มหลักไหม (นิ้ว ปากกา เมาส์ซ้าย) */
export const primary = (e) => e.pointerType !== 'mouse' || e.button === LEFT;
export const released = (e) => e.pointerType === 'mouse' && e.buttons === 0;

let guarded = false;
export function guardPage() {
  if (guarded) return; guarded = true;
  for (const t of ['contextmenu', 'dragstart', 'selectstart']) addEventListener(t, (e) => { if (!typing(e)) e.preventDefault(); });
  addEventListener('mousedown', (e) => { if (e.button === MIDDLE) e.preventDefault(); });
}
export function onLost(fn) {
  addEventListener('blur', fn);
  document.addEventListener('visibilitychange', () => { if (document.hidden) fn(); });
}
