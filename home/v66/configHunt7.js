// configHunt7.js — ค่าคงที่ของรุ่น 7 ขั้น 2 : หมาป่าล่าสัตว์ หอนเรียกพวก หมูป่าสู้กลับ กินซาก (design/hunting_v7_contract.md) · ไม่ import อะไร
// หน่วยระยะ = หน่วยเกมบนระนาบ x,z · เวลา = วินาทีจำลอง (โค้ดนับเป็น tick 1/60) · ความเร็ว = หน่วย/วินาที · ไม่มีค่าสุ่ม : ผลมาจากระยะ จังหวะ และภูมิประเทศจริง

/** สถานะของหมาป่าตอนล่าสัตว์ (รวมเข้า STATE ใน huntingBrain.js) · prowl=ย่อง dash=วิ่งไล่ maul=งับ howl=หอน join=วิ่งมาตามเสียงหอน wait=รอพวก (ตามห่าง ๆ) eat=กินซาก */
export const HSTATE = Object.freeze({ prowl: 'prowl', dash: 'dash', maul: 'maul', howl: 'howl', join: 'join', wait: 'wait', eat: 'eat' });

/** เหยื่อของหมาป่า : pace = ความเร็ววิ่งหนีของสมาชิกฝูงตามลำดับ (ตัวท้ายช้าสุด = เป้า) · slow = ถูกงับแล้วไม่ล้มวิ่งช้าลงเท่านี้ (จนถึงที่หลบ) · back/circle = (ตัวเล็ก) ย่องเข้าหลังเหยื่อห่างเท่านี้ก่อนพุ่ง (นอกมุมตา) โดยวนอ้อมที่รัศมี circle · need = หมาป่าที่ต้องมี (boar = สูงสุด ลดตามจำนวนตัวที่หิวและว่างในระยะหอน) · min = ขั้นต่ำที่ล่าได้ · spot = เห็นเหยื่อจากไกลสุด (ขณะเดินตรวจเขต) · pounce = ย่องถึงระยะนี้แล้วพุ่ง
 * hp/dmg = ทนกี่แรง/งับครั้งละเท่าไร (boar ใช้ hp จริงของตัว) · dash = ความเร็ววิ่งไล่ · reach = งับได้ไกลสุด (ไม่ใส่ = HUNT7.bite.reach · ไก่ป่า = กระโจนงับตอนเพิ่งบินขึ้น) · big = ซากใหญ่ (กิน 25 วิ เหลือ meat 1 + hide) · gap = เว้นกี่วินาทีระหว่างงับของหมาป่าตัวเดียว */
export const PREY = Object.freeze({
  rabbit: Object.freeze({ need: 1, min: 1, back: 1.1, circle: 2.8, spot: 9, pounce: 2.2, hp: 1, dmg: 1, dash: 3.6, big: false, gap: 0.8 }),
  pheasant: Object.freeze({ need: 1, min: 1, back: 1.1, circle: 2.8, spot: 9, pounce: 1.6, reach: 1.4, hp: 1, dmg: 1, dash: 3.4, big: false, gap: 0.8 }),
  deer: Object.freeze({ need: 2, min: 2, spot: 14, pounce: 5.5, hp: 2, dmg: 1, dash: 4.9, big: true, gap: 1.1, slow: 0.5, pace: Object.freeze([1, 0.88, 0.76]) }),
  boar: Object.freeze({ need: 3, min: 2, spot: 14, pounce: 5, hp: 2, dmg: 0.5, dash: 3.6, big: true, gap: 0.8 }),
});

export const HUNT7 = Object.freeze({
  dayKills: 3,                 // ทั้งทุ่งล้มได้ไม่เกินนี้ต่อวัน (จากหมาป่า)
  minLeft: 0.5,                // ไม่ล่าชนิดที่เหลือน้อยกว่าสัดส่วนนี้ของทั้งหมด
  every: 10,                   // ตัดสินใจเริ่มล่าทุกกี่ tick
  humanFar: 14,                // เริ่มล่าเฉพาะเมื่อคนห่างหมาป่าเกินนี้ (ไม่ใช่ตอนเห็นคน)
  margin: 3,                   // เหยื่อต้องอยู่นอกกรอบกลางเกินนี้ถึงจะล่า (ไม่ล่าติดขอบกรอบ)
  prowl: 1.4,                  // ความเร็วย่อง
  air: 0.5,                   // ลอยสูงกว่านี้ = บินอยู่ งับไม่ได้
  stuck: 90,                   // ขยับไม่ได้ติดกันกี่ tick = เลิกล่า
  howl: Object.freeze({ sec: 2, range: 70, speed: 3, wait: 25, stationRing: Object.freeze([5.2, 6.4]), join: 8 }),   // wait = รอพวกครบกี่วินาทีหลังหอนเสร็จ · station = ห่างเหยื่อกี่หน่วยตอนรอ · join = (หอนเรียกคน) มาถึงห่างตัวเรียกเท่านี้ = เข้าล้อมคน
  chase: Object.freeze({ max: 6, rest: 25, start: 7, fight: 28, prowl: 40 }),   // วิ่งไล่ได้นานสุด · พักหลังเลิก · ห่างเหยื่อที่ตื่นเกินนี้ไม่ไล่ · สู้หมูป่านานสุด · ย่องตามนานสุดก่อนเลิก
  bite: Object.freeze({ reach: 0.95, maul: 0.6, sep: 0.45 }),        // งับได้เมื่อห่างไม่เกิน reach · maul = ท่างับค้างกี่วินาที
  lead: Object.freeze([0, 2.6, 5]),   // ตัวที่ n ของวิ่งไล่ เล็งนำหน้าเหยื่อตามทิศวิ่งกี่หน่วย (ตัวหลัง ๆ ตัดหน้า)
  eat: Object.freeze({ small: 12, big: 25, ring: 0.95, keep: Object.freeze({ meat: 1 }) }),   // กินกี่วินาที · ซากใหญ่เหลือ meat เท่า keep + ของอื่นเดิม
  // ตัวคูณระยะเห็นของเหยื่อต่อสถานะหมาป่า (ย่องในหญ้า/ตามห่าง ๆ เห็นยาก · วิ่งไล่เห็นไกล) · behind = หมาป่าอยู่นอกมุมตาเหยื่อ
  notice: Object.freeze({ prowl: 0.4, dash: 1.4, maul: 1.4, howl: 0.8, join: 0.5, wait: 0.4, eat: 0.25, behind: 0.5 }),
  boar: Object.freeze({ finish: 1.5, foe: 2.6, warn: 0.7, recover: 0.9, maxLen: 3.2, reach: 0.7, speed: 3.6, loss: 1, hurtRest: 30, woundBack: 30 }),   // หมูป่าสู้กลับ : finish = หมูป่าเหลือ hp ไม่เกินนี้ หมาป่าที่เหลือตัวเดียวสู้ต่อจนจบ (ไม่งั้นตัวเดียว = เลิกล่า) · หมาป่าเข้า ≤ foe → ขู่ warn วิ → พุ่งขวิด · loss = hp หมาป่าที่เสียต่อครั้ง · hurtRest = หมาป่าที่โดนพักกี่วินาที
  wolfDeaths: 1,               // หมาป่าตายจากหมูป่าได้ไม่เกินนี้ต่อวัน (เกิน = โดนแล้วหนีเฉย ๆ ไม่ตาย)
  wolfMin: 1,                  // hp ต่ำสุดที่เหลือเมื่อกันตายครบโควตา
  humanNear: 4, humanBack: 7,  // กำลังล่า/กินอยู่ คนเข้า ≤ humanNear = หันมาขู่คน · คนถอยพ้น humanBack = กลับไปกิน
  lone: Object.freeze({ near: 12 }),   // ตัวเดียว = ไม่มีหมาป่าตัวอื่นที่ยังอยู่ห่างกว่านี้ภายใน (เท่า PRED.wolf.packNear)
  detour: Object.freeze({ treeMax: 1.5, ring: 3, corner: 3.5, bridgeZ: 42, side: 4, leg: 0.3 }),   // เดินอ้อมกรอบกลาง : มุมห่างขอบกรอบ corner · ข้ามลำธารที่สะพานวงนอก z=±bridgeZ (จุดต้นสะพานห่างแกนน้ำ side) · leg = ตรวจแนวเดินทุกกี่หน่วย
  stalk: Object.freeze({ turn: 0.7, step: 0.6 }),   // ย่องหลังเหยื่อ : เบี่ยงจากทิศหลังเกินเท่านี้ (rad) = วนอ้อมทีละ step (rad) ที่รัศมี circle
  keepDays: 0,                 // ซากที่สัตว์ล้มอยู่ข้ามวันได้กี่วัน (0 = หายเมื่อขึ้นวันใหม่)
});
