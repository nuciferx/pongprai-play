// configShop.js — ร้านเจฟในบทที่ 1 : ราคารับซื้อ จำนวนที่รับต่อวัน ราคาไม้ขีด และข้อความในแผง · ใช้โดย shopRules.js shopPart.js
import { tuned } from '../tune.js';

/** price = เหรียญต่อชิ้น · day = รับซื้อต่อวันไม่เกินกี่ชิ้น (นับใน g.sold) */
export const CH1_BUYS = tuned('CH1_BUYS', {
  scrap: { price: 2, day: 3 },
  cloth: { price: 1, day: 3 },
  rabbit: { price: 4, day: 3 },
  meat: { price: 2, day: 4 },
  hide: { price: 6, day: 3 },
});
/** ไม้ขีดหนึ่งกล่อง : ราคา และจุดไฟได้กี่ครั้ง (เพิ่มใน g.lights) */
export const CH1_MATCH = tuned('CH1_MATCH', { price: 3, uses: 3 });
/** ของแลกที่ไม่ขึ้นในบทนี้ : เมล็ดกับหัวพันธุ์ยังไม่มีแปลงให้ปลูก */
export const SWAP_SKIP = Object.freeze(['beanSeed', 'tuberSeed']);

/** รหัสไอคอนของสิ่งที่ไม่อยู่ในกระเป๋า (รูปจาก itemArt) */
export const COIN = 'coin', MATCH = 'match';
export const SHOP_PANEL = 'trade', SHOP_KIND = 'shop';

export const SHOP_TEXT = Object.freeze({
  title: 'ร้านเจฟ', coins: 'เหรียญ', back: 'กลับ', none: 'ยังไม่มีของที่ทำได้ตอนนี้',
  tip: 'เจฟรับซื้อของเก่ากับของป่า', tipSub: 'เศษเหล็ก ผ้าเก่า กระต่าย เนื้อ และหนัง · กองของเก่าอยู่ที่ลานหน้าประตูเมือง',
  sell: 'ขายของ', sellSub: 'ขายได้ตอนนี้', kinds: 'อย่าง',
  buy: 'ซื้อของ', buySub: 'ไม้ขีด เข็มทิศ แผนที่ · เริ่มที่', owned: 'มีอยู่แล้ว',
  swap: 'แลกของ', swapSub: 'ของแลกของ ไม่ใช้เหรียญ',
  each: 'ชิ้นละ', have: 'มี', left: 'วันนี้ยังรับอีก', full: 'วันนี้รับพอแล้ว พรุ่งนี้มาใหม่',
  one: 'ขาย', half: 'ขายครึ่งหนึ่ง', all: 'ขายทั้งหมด', piece: 'ชิ้น', get: 'ได้',
  match: 'ไม้ขีด 1 กล่อง', uses: 'จุดไฟได้', times: 'ครั้ง', now: 'ตอนนี้จุดได้อีก',
  sold: 'ขาย', bought: 'ซื้อไม้ขีดแล้ว', noSale: 'เจฟรับซื้อจำนวนนี้ไม่ได้', noCoins: 'เหรียญไม่พอ',
});
