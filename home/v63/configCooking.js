// configCooking.js — ค่าคงที่ของการย่างอาหารที่กองไฟ : สูตร เวลา เชื้อไฟ ผลของมื้อ และข้อความ (ที่เดียว) · ไม่ import อะไร เพื่อให้ config.js เรียกใช้ได้โดยไม่วนกลับ
const f = Object.freeze;

/** อาหารสุก : name/kg ใส่ใน ITEM กับ WEIGHT · food = อิ่มขึ้น · meal = ผลพิเศษ (ไม่มี = อิ่มอย่างเดียว) : cap = แรงสูงสุดเพิ่ม · run = ตัวคูณแรงที่ใช้วิ่ง */
export const COOKED = f({
  fishGrill: f({ name: 'ปลาย่าง', kg: 0.3, food: 40, meal: f({ run: 0.5, text: 'วิ่งเหนื่อยช้าลงครึ่งหนึ่ง 1 วัน' }) }),
  meatGrill: f({ name: 'เนื้อย่าง', kg: 0.4, food: 40, meal: f({ cap: 20, text: 'แรงสูงสุด +20 นาน 1 วัน' }) }),
  mushGrill: f({ name: 'เห็ดย่าง', kg: 0.2, food: 22 }),
  tuberBake: f({ name: 'มันเผา', kg: 0.4, food: 28 }),
});
/** ผลของมื้อล่าสุดอยู่กี่นาทีในเกม (ครบหนึ่งวัน กินเย็นจึงมีผลถึงเย็นพรุ่งนี้) */
export const MEAL_MIN = 1440;

/** สูตร (เรียงตามที่เลือกให้ก่อน) : use = ของในกระเป๋า · out = [ได้อะไร, กี่ชิ้น] */
export const RECIPES = f([
  f({ id: 'fishGrill', use: f({ fish: 1, herb: 1 }), out: f(['fishGrill', 1]) }),
  f({ id: 'meatGrill', use: f({ meat: 1, herb: 1 }), out: f(['meatGrill', 1]) }),
  f({ id: 'mushGrill', use: f({ mushroom: 1, herb: 1 }), out: f(['mushGrill', 1]) }),
  f({ id: 'tuberBake', use: f({ tuber: 2 }), out: f(['tuberBake', 2]) }),
]);
/** เชื้อไฟต่อหนึ่งครั้ง : ใช้อย่างแรกที่มีครบ (หญ้าก่อน เก็บไม้ไว้ซ่อมบ้าน) */
export const FUEL = f([f({ id: 'fiber', n: 2 }), f({ id: 'wood', n: 1 })]);

/** วินาที : place = จุดไฟวางของ (ปล่อยก่อนนี้ = ยกเลิก) · sizzle–late = ช่วงปล่อยเพื่อพลิก · flip = หลังพลิกสุกในเท่านี้ · done = สุกเองถ้าไม่ได้พลิก · reach = ระยะจากกองไฟ */
export const COOK = f({ place: 0.4, sizzle: 1.3, late: 2.2, flip: 0.4, done: 3, reach: 1.3 });
/** ภาพ : idle/hot = ขนาดไฟตอนว่างและตอนย่าง · close = กล้องเข้าใกล้ · glow = ตัวคูณความสว่างของไฟ · stick = ไม้ที่ปักข้างไฟ (x z = โคนจากกลางไฟ · long ยาว · lean เอนเข้าหาไฟ · food = อาหารอยู่สูงแค่ไหนบนไม้) · hear = ระยะได้ยินฟืนปะทุ */
export const COOK_VIEW = f({ idle: 0.26, hot: 0.36, light: 6, glow: 0.48, close: 0.5, hear: 5.5,
  stick: f({ x: -0.5, z: 0.06, long: 0.66, lean: 0.3, food: 0.42 }),
  raw: f({ fishGrill: '#8FA9AE', meatGrill: '#C9605A', mushGrill: '#E2CDA8', tuberBake: '#B98A5E' }), done: '#B8651F' });

export const COOK_TEXT = f({
  menu: 'ย่างอะไรดี', open: 'ดูเมนูย่าง', pick: 'เลือกเมนู', again: 'ย่างต่อ', eat: 'กิน',
  start: f({ fishGrill: 'ย่างปลา', meatGrill: 'ย่างเนื้อ', mushGrill: 'ย่างเห็ด', tuberBake: 'เผามัน' }),
  light: 'จุดไฟ…', wait: 'กำลังย่าง…', flip: 'ปล่อย!', finish: 'ใกล้สุกแล้ว…',
  hintStart: 'กดค้าง พอได้ยินเสียงฉ่าแล้วปล่อย', hintHold: 'กดค้างไว้ รอเสียงฉ่า', hintFlip: 'สีสวยแล้ว ปล่อยเพื่อพลิก',
  sit: 'นั่งพัก', stand: 'ลุกขึ้น', hintStand: 'เดินเพื่อลุกขึ้น', hintSit: 'นั่งแล้วแรงฟื้นเร็วขึ้น',
  perfect: 'พลิกพอดี สีสวยเชียว', leave: 'ยังไม่สุก เก็บของคืนแล้ว', invite: 'เอาไปย่างที่กองไฟข้างสะพานได้', fuel: 'เชื้อไฟ',
});
