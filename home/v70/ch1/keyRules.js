// keyRules.js — กดคีย์ตอนนี้แล้วเกิดอะไร : เมนูเปิดหรือกำลังเดินทาง = ไม่ทำ ยกเว้นปิดเมนู · ตรรกะล้วน
import { AGAIN, CARD_OF, DO, ESC, KEYS, LET, OLD_KEYS, PAGE_CARDS, PUSH } from './configKeys.js';

const isPush = (code) => code === PUSH.space || PUSH.enter.includes(code);
const isGame = (code) => code in KEYS || OLD_KEYS.includes(code) || isPush(code);

/** เมนูเปิด จอมืด หรือกำลังเดินทาง */
function whileShut(e, s) {
  if (s.leaving || !s.card) return isGame(e.code) || e.code === ESC ? LET.mute : LET.browser;
  if (!e.repeat && (e.code === ESC || CARD_OF[KEYS[e.code]] === s.card)) return DO.close;
  if (!e.repeat && PAGE_CARDS.includes(s.card) && PAGE_CARDS.includes(CARD_OF[KEYS[e.code]])) return KEYS[e.code];   // สลับระหว่างหน้าเป้กับหน้าทำของ
  if (!e.repeat && isPush(e.code) && s.inCard) return LET.browser;
  return isGame(e.code) || e.code === ESC ? LET.mute : LET.browser;
}
/** e = { code, repeat, ctrlKey, metaKey, altKey } · s = { leaving, covered = มีการ์ดหรือจอมืด, card = ชนิดการ์ดบนสุด | null, inCard = โฟกัสอยู่ในการ์ด } → ค่าใน DO หรือ LET */
export function keyAction(e, s) {
  if (e.ctrlKey || e.metaKey || e.altKey) return LET.browser;
  if (s.leaving || s.covered) return whileShut(e, s);
  if (e.code === ESC) return e.repeat ? LET.mute : DO.stop;
  if (PUSH.enter.includes(e.code)) return LET.mute;
  const go = KEYS[e.code];
  if (!go) return e.repeat && OLD_KEYS.includes(e.code) ? LET.mute : LET.free;
  return e.repeat && !AGAIN.includes(go) ? LET.mute : go;
}
