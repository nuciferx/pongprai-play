// configSleep.js — การนอนของบทที่ 1 : คุณภาพของที่นอนแต่ละแบบ เวลา ม้านั่งข้างถนน และข้อความ · กติกาอยู่ใน sleepRules.js
import { tuned } from '../tune.js';

/** kind ของที่นอนหญ้าใน g.placed */
export const GRASS_BED = 'grass_bed';
/** แบบของที่นอน (ช่อง kind ของ spot) */
export const BED = Object.freeze({ ground: 'ground', bag: 'bag', street: 'street', grass: 'grass', lodge: 'lodge' });

/** นาทีในเกม : from = เข้านอนยาวได้ตั้งแต่กี่โมงถึงเช้า · least = หลับสั้นกว่านี้ไม่คุ้ม ไม่ให้นอน · nap = งีบกลางวัน · napBelow = งีบได้เมื่อความตื่นไม่เกินนี้
 *  startle = อุ่นเหลือเท่านี้ระหว่างหลับ = สะดุ้งตื่น (ยังเหลือราวหนึ่งชั่วโมงก่อนสลบ) · near = ปุ่มนอนเลือกที่นอนหญ้าที่ห่างตัวไม่เกินนี้
 *  cap = เพดานแรงของวันถัดไปเมื่อไม่มีไฟ · fire = เพดานที่เพิ่มเมื่อมีไฟตลอดคืน (มีครึ่งคืน = ได้ครึ่งเดียว) · chill = ตัวคูณความหนาวตอนหลับ (หญ้ารองกันไอเย็น · กำแพงกันลม) */
export const SLEEP = tuned('SLEEP', {
  from: 1080, least: 60, nap: 120, napBelow: 45, startle: 20, near: 3, goMs: 2400,
  cap: { ground: 60, bag: 70, street: 60, grass: 70, lodge: 100 },
  fire: { ground: 10, bag: 15, street: 0, grass: 15, lodge: 0 },
  chill: { ground: 1, bag: 0.4, street: 0, grass: 0.4, lodge: 0 },
});

/** นอนก่อนเที่ยงคืน = วันถัดไปเปลืองแรงน้อยลง ease (ส่วน) นาน hours ชั่วโมงเกม · after = นับตั้งแต่กี่โมง
 *  bed = ได้กี่ส่วนตามที่นอน · fire = เพิ่มเมื่อมีไฟตลอดคืน · stretchMin = นาทีเกมหลังตื่นที่ยังบิดตัว */
export const FRESH = tuned('FRESH', { ease: 0.2, hours: 16, after: 1080, stretchMin: 6, fire: 0.5, bed: { ground: 0.5, bag: 1, street: 0.5, grass: 0.8, lodge: 1 } });

/** ม้านั่งชิดกำแพงร้านเจฟ (พิกัดเมือง) · w d = ขนาดกันชน · stand = จุดยืนตอนตื่น ห่างหน้าม้านั่ง */
export const STREET = Object.freeze({ X: 41.6, Z: 23.27, r: 0.4, w: 1, d: 0.3, stand: 0.55 });

export const SLEEP_KIND = Object.freeze({ bed: 'sleepBed', street: 'sleepStreet' });
export const SLEEP_ACT = Object.freeze({ open: 'sleepOpen', go: 'sleepGo', tend: 'sleepTend' });
export const SLEEP_EVENT = Object.freeze({ slept: 'slept', dayOne: 'dayOne' });
export const SLEEP_PANEL = 'sleep';

export const SLEEP_TEXT = Object.freeze({
  button: 'นอน', buttonHint: 'หาที่นอน',
  title: Object.freeze({ ground: 'นอนบนพื้นตรงนี้', bag: 'กางถุงนอนตรงนี้', street: 'ม้านั่งข้างร้านเจฟ', grass: 'ที่นอนหญ้า', lodge: 'เรือนของ Martha' }),
  open: Object.freeze({ grass: 'เข้านอน', street: 'นอนข้างถนน' }), look: Object.freeze({ grass: 'ดูที่นอน', street: 'ดูม้านั่ง' }),
  night: Object.freeze({ ground: 'นอนถึงเช้า', bag: 'นอนในถุงนอนถึงเช้า', street: 'นอนข้างถนน ไม่เสียเงิน', grass: 'นอนถึงเช้า', lodge: 'จ่ายค่าห้องแล้วเข้านอน' }),
  nap: (hours) => `งีบ ${hours} ชั่วโมง`,
  byFire: 'นอนข้างไฟ', byFireBed: 'นอนบนที่นอนหญ้าข้างไฟ', byFireBag: 'นอนในถุงนอนข้างไฟ', byFireSub: 'ดูก่อนว่าคืนนี้จะหลับเป็นอย่างไร',
  wake: (time) => `ตื่นราว ${time}`, called: (time) => `ถูกปลุก ${time}`, cap: (n) => `แรงเต็มพรุ่งนี้ราว ${n}`, capNow: (n) => `แรงเต็มหลังงีบราว ${n}`,
  fresh: 'นอนก่อนเที่ยงคืน พรุ่งนี้จะเหนื่อยช้าลง', late: 'เลยเที่ยงคืนแล้ว พรุ่งนี้แรงปกติ',
  startle: (time) => `จะหนาวจนสะดุ้งตื่นราว ${time}`,
  fireOk: (time) => `ไฟอยู่ถึง ${time}`, fireOut: (time) => `ไฟจะดับ ${time} ก่อนเช้า`, fireNone: 'ไม่มีไฟข้างตัว', wall: 'กำแพงช่วยกันลม แต่ม้านั่งแข็ง', room: 'ห้องอุ่นทั้งคืน',
  food: (n) => `อิ่มตอนตื่นราว ${n}`, hungry: (n) => `ตื่นมาหิว อิ่มเหลือราว ${n}`,
  because: Object.freeze({ food: 'เพราะหิว', warm: 'เพราะตัวเย็น', wake: 'เพราะนอนน้อย' }),
  early: (time) => `ยังไม่ค่ำ เข้านอนได้ตั้งแต่ราว ${time}`, nearDawn: 'ใกล้เช้าแล้ว รออีกนิด', cold: 'หนาวเกินจะหลับ ต้องหาไฟหรือที่กำบังก่อน', awake: 'ยังไม่ง่วงพอจะงีบ',
  instead: 'นอนข้างถนนแทน', insteadSub: 'ม้านั่งข้างร้านเจฟ ไม่เสียเงิน',
  town: 'ในเมืองนอนได้ที่ม้านั่งข้างร้านเจฟ หรือพักที่เรือนของ Martha',
});
/** บอกหลังตื่น : หลับเป็นอย่างไร เพราะอะไร */
export const WAKE_TEXT = Object.freeze({
  startled: (out) => `หนาวจนสะดุ้งตื่นกลางดึก ${out ? 'ไฟดับไปแล้ว' : 'ไม่มีไฟข้างตัว'} รีบหาไฟหรือที่กำบัง`,
  fresh: 'นอนแต่หัวค่ำ ตื่นมาตัวเบา วันนี้เหนื่อยช้าลง',
  nap: 'งีบไปพักหนึ่ง ตาสว่างขึ้น',
  street: 'หลับ ๆ ตื่น ๆ บนม้านั่งแข็ง จนถูกปลุกตอนเช้า', lodge: 'หลับเต็มตื่นในห้องอุ่น',
  grass: Object.freeze({ full: 'หลับดีบนที่นอนหญ้า มีไฟอุ่นถึงเช้า', part: 'ไฟดับกลางดึก หลังจากนั้นหลับไม่ค่อยสนิท', none: 'หญ้ารองช่วยได้บ้าง แต่ไม่มีไฟ หลับไม่ค่อยสนิท' }),
  bag: Object.freeze({ full: 'หลับสบายในถุงนอน มีไฟอุ่นถึงเช้า', part: 'ไฟดับกลางดึก แต่ถุงนอนยังพอกันหนาวได้', none: 'ถุงนอนช่วยกันหนาวได้บ้าง แต่ไม่มีไฟ หลับไม่ค่อยสนิท' }),
  ground: Object.freeze({ full: 'ไฟอุ่นถึงเช้า แต่พื้นแข็งจนปวดหลัง', part: 'พื้นแข็ง แล้วไฟยังดับกลางดึก หลับได้ไม่ดี', none: 'พื้นทั้งแข็งทั้งเย็น หลับได้ไม่ดี' }),
  cap: (n) => `วันนี้แรงเต็ม ${n}`,
  low: Object.freeze({ food: 'หิวมาก หาอะไรกินก่อน', warm: 'ตัวยังเย็นอยู่ หาไฟหรือที่กำบังก่อน', wake: 'ยังง่วงอยู่มาก' }),
});
/** จบวันแรก : บอกครั้งเดียวตอนเช้าวันที่ 2 */
export const DAY_ONE = Object.freeze({
  title: 'เช้าวันที่ 2', go: 'เล่นต่อ',
  text: Object.freeze({
    grassFire: 'ผ่านคืนแรกมาได้ในค่ายของตัวเอง บนที่นอนหญ้าข้างกองไฟ', grass: 'ผ่านคืนแรกมาได้บนที่นอนหญ้า คืนหน้ามีไฟถึงเช้าคงอุ่นกว่านี้',
    bagFire: 'ผ่านคืนแรกมาได้ในถุงนอนเก่าข้างกองไฟที่ก่อเอง', bag: 'ผ่านคืนแรกมาได้ในถุงนอนเก่า คืนหน้ามีไฟถึงเช้าคงอุ่นกว่านี้',
    groundFire: 'ผ่านคืนแรกมาได้บนพื้นข้างกองไฟที่ก่อเอง', ground: 'ผ่านคืนแรกมาได้บนพื้นเปล่า ๆ',
    street: 'ผ่านคืนแรกมาได้บนม้านั่งข้างร้านเจฟ เมืองเริ่มตื่นแล้ว', lodge: 'ผ่านคืนแรกมาได้ในห้องอุ่นที่เรือนของ Martha',
    broken: 'หลับได้แค่ครึ่งคืน แต่ก็อยู่มาจนเห็นฟ้าสาง', awake: 'ผ่านคืนแรกมาโดยไม่ได้นอน ฟ้าสว่างแล้ว', faint: 'คืนแรกล้มลงไปพักใหญ่ แต่ก็ตื่นมาเจอเช้าวันใหม่',
  }),
  next: (price) => `จากนี้ค่อย ๆ เก็บเหรียญ ห้องที่เรือนของ Martha คืนละ ${price} เหรียญ`, room: 'จากนี้จะไปทางไหนก็ได้ตามใจ',
});
/** จังหวะจอมืด : hold = ค้างคำบนจอมืดอีกกี่มิลลิวินาที */
export const SLEEP_VIEW = Object.freeze({ key: 'KeyZ', id: 'rest-open', hold: 700, far: 1.5, morning: (day) => `เช้าวันที่ ${day}`, midnight: 'กลางดึก', rested: 'ตื่นแล้ว' });
