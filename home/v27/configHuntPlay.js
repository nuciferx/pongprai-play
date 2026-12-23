// configHuntPlay.js — ค่าคงที่ของกติกาทุ่งรอยเท้ารุ่น 2 : สมองสัตว์ หอก เซฟ และข้อความสอน (ผังกับของป่าอยู่ที่ configHunting.js)
// ไม่ import อะไร (ห้ามวนกลับ config.js) · หน่วยระยะ = หน่วยเกมบนระนาบ x,z · เวลาสมองเป็นวินาทีจำลอง นับเป็น tick 1/60
// เพิ่มชนิดสัตว์ = เพิ่มแถวใน ANIMALS แล้วเพิ่มตัวใน ROSTER (โค้ดไม่ผูกกับชนิด)

/** นาฬิกาจำลองคงที่ : ทุก FPS ได้ผลเท่ากัน */
export const SIM = Object.freeze({ rate: 60, eps: 1e-6, maxTicks: 300 });

/** น้ำเปิด : ห่างแกนลำธารน้อยกว่านี้ (นอกสะพาน) ศูนย์กลางตัวห้ามเข้า */
export const WATER = 1;

/** ประสาทสัมผัส : ความสูงตา (เท่าของความสูงตัว) หน้าอกคน ตัวคูณระยะเห็น เสียงตามท่าทาง อัตราขึ้นของ A และเกณฑ์ */
export const SENSE = Object.freeze({
  eye: 0.8, chest: 0.65, chestLow: 0.35, step: 0.125,
  hideMul: 0.4, thinMul: 0.7, thinRun: 1, grazeMul: 0.85,
  hear: Object.freeze({ sneak: 0.8, walk: 3.5, run: 7.5, ride: 8 }),
  rise: Object.freeze({ see: 45, hear: 25, smell: 20 }), fall: 22, max: 100,
  suspect: 30, suspectOff: 20, watch: 60, watchOff: 40, flee: 90, hideA: 60,
  turn: Math.PI,                    // เลี้ยวหาต้นสัญญาณ ไม่เกิน rad/วินาที
  spawnAway: 5, hideAway: 5,        // เกิดที่ H ไกลกว่าเมื่อคนใกล้ C กว่านี้ · ออกจาก hide เมื่อคนห่าง H และ C เท่านี้
});

/** เส้นทางหนี : limit = ขอบที่จุดหลบใช้ได้ · person = รัศมีรอบคนที่เส้นห้ามผ่าน · zig = เยื้องฉากของ R · lost = ลองวางทางใหม่ทุกกี่ tick เมื่อปิดหมด · radiusMax = ช่องชั่วคราวในรัศมีเท่านี้ */
export const FLEE = Object.freeze({ limit: 21, edge: 24, sample: 0.125, grid: 0.5, person: 1, zig: 0.5, lost: 30, radiusMax: 8, stall: 30, stallEps: 1e-4 });

/**
 * ชนิดสัตว์ (ตารางข้อมูล) : hours = ช่วงกิน [[ชม.เริ่ม, ชม.จบ)] · see/arc = ระยะเห็น/มุมรวม (องศา) · smell = ระยะกลิ่น (0 = ไม่มี)
 * close = ชิดจนหนี · walk/flee = ความเร็ว · graze/peek/hideMin = วินาที · radius = รัศมีตัวตอนเดินหนี · size = ยาว × สูง (ตัวละคร footY)
 * zigzag = หนีซิกแซก · hideClip = ท่าตอนหลบ · items = ได้ต่อหนึ่งตัว
 */
export const ANIMALS = Object.freeze({
  rabbit: Object.freeze({
    label: 'กระต่าย', hours: Object.freeze([[6, 11], [15, 20]]), see: 5.5, arc: 260, smell: 0, close: 1.5,
    walk: 0.65, flee: 3.2, graze: 5, peek: 1.2, hideMin: 4, radius: 0.18, size: Object.freeze({ len: 0.43, h: 0.46 }),
    zigzag: true, hideClip: 'crouch', items: Object.freeze({ meat: 1 }),
  }),
});

/** ตัวในทุ่ง (id ถาวรในเซฟ) : clearing = id ลานใน S.clearings · slot = เลื่อน z ของฝูง · teach = รอบสอน (กินที่ C จนเก็บห่อสำเร็จ) */
export const ROSTER = Object.freeze([
  Object.freeze({ id: 'R1', kind: 'rabbit', clearing: 'R1', slot: 0, teach: true }),
  Object.freeze({ id: 'R2', kind: 'rabbit', clearing: 'R2', slot: 0 }),
  Object.freeze({ id: 'R3', kind: 'rabbit', clearing: 'R3', slot: 0 }),
]);

/** หอกหนึ่งเล่ม : reach = ระยะเลือกเป้า · draw/flight = tick ง้าง/บิน (0.60/0.35 วิ) · hit = ระยะโดน · arc = ความโค้ง · noise = เสียงกระทบ · pick = ระยะเก็บ · gather = ms ท่าเก็บ */
export const SPEAR = Object.freeze({ reach: 4.5, draw: 36, flight: 21, hit: 0.45, hand: 0.8, arc: 0.6, sample: 0.125, noise: 4.5, pick: 1.25, gather: 450, ridgePad: 0.02, ridgeTail: 0.25 });

export const SAVE = Object.freeze({ version: 2, pathMax: 40, parkX: 1.5 });

/** ชื่อคลิปที่ภาพใช้ (ตรงกับ rabbit.glb) */
export const CLIP = Object.freeze({ idle: 'idle', walk: 'walk', graze: 'graze', alert: 'alert', run: 'run' });

/** บทสอนรอบแรก : arrive = เข้าใกล้จุดภายในเท่านี้ถึงเปลี่ยนจุด · cam = หมุนกล้องเกินนี้ (rad) เปลี่ยนข้อความ · retreat = ถอยห่าง C เกินนี้แล้วรอ */
export const TEACH = Object.freeze({ arrive: 0.5, camTurn: 0.35, retreat: 5, range: 4.5, camStart: -1.0 });

export const HUNT_TEXT = Object.freeze({
  enter: 'เข้าหญ้าสูงทางซ้าย', enterCam: 'เดินตามลูกศรเข้าหญ้าสูง', creep: 'เงยหน้าก็หยุด ก้มกินค่อยไป',
  hold: 'กดค้างให้วงเต็ม แล้วปล่อย', bundle: 'แตะห่อเพื่อเก็บ', spear: 'แตะหอกเพื่อเก็บ', back: 'ถอยห่างลาน รอกระต่ายกลับมา',
  throwBtn: 'พุ่งหอก', drawing: 'ง้าง…', release: 'ปล่อยเพื่อพุ่ง', pickAll: 'เก็บห่อและหอก', pickSpear: 'เก็บหอก',
  dismount: 'ต้องลงจากหลังสัตว์ก่อน',
  snareMeat: (n) => `ได้เนื้อจากบ่วงเดิม ${n} ชิ้น`,
});
