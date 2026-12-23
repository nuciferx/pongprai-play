// configPredators.js — ค่าคงที่ของหมูป่ากับหมาป่า (design/hunting_v6_contract.md) : จังหวะขู่-พุ่ง ระยะ แรงที่เสีย เขต คิวฝูง และข้อความสอน · ไม่ import อะไร
// หน่วย : ระยะ = หน่วยเกมบนระนาบ x,z · เวลา = วินาทีจำลอง (นับเป็น tick 1/60 ในโค้ด) · ความเร็ว = หน่วย/วินาที
// ข้อมูลประสาทสัมผัส/ท่าเดินของสัตว์อยู่ที่ ANIMALS ใน configHuntPlay.js (boar wolf) · ไฟล์นี้มีเฉพาะส่วนที่เป็น "ภัย"

/** สถานะเพิ่มของสมองสัตว์ (รวมเข้า STATE ใน huntingBrain.js) · stalk=เดินอ้อมล้อม chase=ตามเข้าวง warn=ขู่ charge=พุ่ง recover=ตั้งหลัก hit=ชะงัก */
export const PSTATE = Object.freeze({ stalk: 'stalk', chase: 'chase', warn: 'warn', charge: 'charge', recover: 'recover', hit: 'hit' });

/** ผลของสมองรายชนิดต่อ tickAnimal : shy = สมองเดิมทำงานเต็ม · bold = สมองเดิมทำงานแต่ไม่หนีเพราะคนชิด · done = จบ tick แล้ว */
export const MODE = Object.freeze({ shy: 0, bold: 1, done: 2 });

export const PRED = Object.freeze({
  grace: 3,          // วินาทีหลังเปิดเกม/ขึ้นวันใหม่ที่ห้ามเริ่มขู่ (ให้ผู้เล่นตั้งตัว)
  immune: 1.5,       // หลังโดนคนแล้ว กันโดนซ้ำกี่วินาที
  aimLead: 0.5,      // ปลายช่วงขู่ที่โชว์แนวพุ่ง
  hitStun: 0.4,      // ชะงักเมื่อโดนอาวุธ
  ramp: 0.3,         // วินาทีที่ออกตัวไล่ความเร็วขึ้น (ให้หลบข้างทัน) · rampFrom = ส่วนของความเร็วเต็มตอนเริ่ม
  rampFrom: 0.35,
  safeHalf: 24,      // ในกรอบ |x|,|z| ≤ นี้ หมาป่าไม่เห็นคน (พื้นที่กลาง + ทางเข้าตะวันตกปลอดภัยเด็ดขาด)
  near: 4.6,         // ปุ่มอาวุธชนะปุ่มเก็บของเมื่อมีตัว warn/charge ในระยะนี้
  hunted: 8,         // มีตัวล้อม/ไล่/ขู่ในระยะนี้ = กำลังถูกล่า (แรงไม่ฟื้น กล้องอยู่กลางตัว ซ่อนบทสอน)
  sep: 0.45,         // ห่างกันอย่างน้อยเท่านี้ระหว่างผู้ล่าด้วยกัน
  turn: 5,           // rad/วินาที หันหาคนตอนขู่
  boar: Object.freeze({
    warn: 1.6, near: 2.6, see: 4, warnOut: 4.5,   // เข้า ≤near หรือเห็นคน ≤see = ขู่ · ถอยพ้น warnOut ระหว่างขู่ (ยังไม่โดนอาวุธ) = เลิก
    maxLen: 5, over: 1, speed: 3.6, recover: 0.8, recoverTree: 1.4, reach: 0.55, loss: 35,
    again: 1,         // โดนอาวุธมาแล้ว ขู่ซ้ำได้อีกกี่ครั้งก่อนหนี
    leash: 8, box: null,
  }),
  wolf: Object.freeze({
    warn: 1.5, maxLen: 4.5, over: 0.8, speed: 3.4, recover: 1, recoverTree: 1.4, reach: 0.55, loss: 25, warnOut: 6.5,
    ring: Object.freeze([4, 5.5]), leadR: 3.8, engage: 4.2,   // ล้อมห่าง ring · ตัวถัดไปที่จะพุ่งเข้าใกล้ leadR · ขู่ได้เมื่อห่าง ≤ engage
    gap: 1.8,         // เว้นกี่วินาทีระหว่างตัวที่พุ่ง (คิวฝูง)
    stalkSpeed: 1.1, chaseSpeed: 2.2, chaseFar: 1.2,      // chase เมื่อห่างวงนอกเกินนี้
    wake: 4,          // นอนพักอยู่ คนเข้าใกล้ ≤ นี้ = ตื่นทั้งฝูง
    leash: 20, box: Object.freeze({ half: 26, xMax: 6 }),  // ไล่ไม่เกิน leash จากกลางลาน · ไม่เข้ากรอบ |x|,|z|≤half กับ x<xMax
    minPack: 2,       // เหลือน้อยกว่านี้ = ไม่กล้าพุ่ง (ทำตัวเหมือนสัตว์ขี้ตื่น)
    scatter: 60,      // ฝูงแตกแล้วพักกี่วินาที
    woundsMax: 2,     // โดนรวมกี่ครั้ง (ไม่ล้ม) ฝูงถึงแตก
  }),
});

/** ข้อความสอนครั้งเดียวต่อชนิด (จำใน s.huntV2.told) */
export const THREAT_TEXT = Object.freeze({
  boar: 'หมูป่าขู่แล้ว ถอยออกมา หรือหลบข้างตอนมันพุ่ง',
  wolf: 'หมาป่ามาเป็นฝูง หันหน้าเข้าหาตัวที่ขู่',
});

/** ขีดจำกัดซากที่ค้างบนพื้นพร้อมกัน (เกิน = เก่าสุดหาย) */
export const DROPS_MAX = 8;
