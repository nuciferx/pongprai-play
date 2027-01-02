// equipRules.js — ของบนตัวและในมือ : อ่านเป็นช่องให้หน้าจอ ถอด/ใส่ และเลือกของที่ถือ · ตรรกะล้วน
// hands = มือของทุ่งล่าสัตว์ { held(), pick(id) } | null (แผนที่อื่น : ของที่ถือค้างไว้จำใน g.hand)
import { GEAR, PACKS } from '../configGear.js';
import { EQUIP_SLOTS, EQUIP_TEXT as T, HAND_GEAR, HAND_ITEM, HOLD_ANYWHERE } from './configEquip.js';
import { flipGear } from './clothesRules.js';
import { gearName, packOf, tonesOf, wearable } from './gearRules.js';
import { handsOf } from './huntRules.js';

function pieceOf(g, id, held) {
  const base = GEAR.needs[id], blocked = !!base && !!g.gearOff?.[base];
  return { id, name: gearName(id, g), on: !g.gearOff?.[id] && !blocked, blocked, held: held === id };
}
/** ช่องหนึ่งช่อง : state = on ใส่อยู่ · off มีแต่ถอดไว้ · fixed ติดมากับตัว · empty ไม่มีอะไร */
function slotOf(g, own, slot, held) {
  const pieces = slot.pieces.filter((id) => own.includes(id)).map((id) => pieceOf(g, id, held)), worn = pieces.filter((p) => p.on || p.held);
  const state = worn.length ? 'on' : pieces.length ? 'off' : slot.body ? 'fixed' : 'empty';
  const text = { on: (worn.some((p) => !p.held) ? worn.filter((p) => !p.held).map((p) => p.name).join(' · ') : T.inHand), off: T.off, fixed: slot.body, empty: T.empty }[state];
  const back = slot.pieces.includes('pack');
  return { ...slot, icon: back ? PACKS[packOf(g)].icon : slot.icon, tones: back ? tonesOf(g) : [], pieces, state, text };
}
/** inHandId = ของที่ถืออยู่ (มีดที่ถือไม่ได้อยู่ในปลอก) */
export function slotsOf(g, inHandId = null) { const own = wearable(g); return EQUIP_SLOTS.map((slot) => slotOf(g, own, slot, HAND_GEAR[inHandId])); }
/** ถอดหรือใส่ชิ้นที่มีอยู่จริง → true = เปลี่ยนแล้ว */
export function togglePiece(g, id) {
  if (!wearable(g).includes(id) || pieceOf(g, id).blocked) return false;
  flipGear(g, id);
  return true;
}

const canHold = (g, id) => HOLD_ANYWHERE.includes(id) && handsOf(g).includes(id);
/** ของในมือขวานอกทุ่งล่าสัตว์ | null */
export const inHand = (g) => (canHold(g, g.hand) ? g.hand : null);
/** มือขวา : { id, options: [{ id | null, name, icon, on }], later: [ชื่อของที่ถือได้เฉพาะในทุ่ง] } */
export function rightHand(g, hands) {
  const own = handsOf(g), id = hands ? hands.held() : inHand(g), list = hands ? own : own.filter((x) => canHold(g, x));
  const options = list.map((x) => ({ id: x, ...HAND_ITEM[x], on: x === id }));
  if (!hands && list.length) options.unshift({ id: null, name: T.free, icon: null, on: id === null });
  return { id, options, later: own.filter((x) => !list.includes(x)).map((x) => HAND_ITEM[x].name) };
}
/** เลือกของที่ถือ → true = เปลี่ยนแล้ว */
export function hold(g, hands, id) {
  if (hands) return hands.pick(id);
  if (id !== null && !canHold(g, id)) return false;
  g.hand = id;
  return true;
}
