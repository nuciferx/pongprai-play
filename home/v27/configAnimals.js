// ค่าคงที่ของสัตว์ใหญ่ (วัว ม้า) : ไฟล์โมเดล สี ท่า และจังหวะเดินเล่น · ใช้โดย animals3d.js animalWander.js
// โมเดล = .glb หน่วยเกม scale 1 หน้าหัน +z เท้าที่ y=0 · skinned + armature · ท่าลูป idle walk graze
// สีทำด้วยการเปลี่ยน base color ของวัสดุตามชื่อ (coat patch mane …) · สีตาม design/animals/cow_horse_ref.md (ชุด a/b)
export const ANIMALS = Object.freeze({
  clips: Object.freeze({ idle: 'idle', walk: 'walk', graze: 'graze' }),
  fade: 0.4,                         // วินาทีครอสเฟดระหว่างท่า
  kinds: Object.freeze({
    cow: Object.freeze({
      file: 'animals/cow.glb',
      stride: 0.68,                  // ระยะ (หน่วยเกม) ที่เดินได้ต่อหนึ่งรอบท่า walk (จาก animal_moves.py)
      speed: 0.35,                   // ความเร็วเดินเล่น (หน่วยเกม/วินาที)
      turn: 1.6,                     // เลี้ยวได้ (เรเดียน/วินาที)
      coats: Object.freeze({
        a: Object.freeze({ coat: '#7A3E26', patch: '#EDE4D3', mane: '#3A2820', hoof: '#2E2622', horn: '#D8C7A0', nose: '#C98C82', eye: '#1E1815' }),     // น้ำตาลแดง หน้าขาว
        b: Object.freeze({ coat: '#E8E3D8', patch: '#27292D', mane: '#E8E3D8', hoof: '#262426', horn: '#CFC5AE', nose: '#3B3538', eye: '#161618' }),     // ดำขาวด่าง
      }),
    }),
    horse: Object.freeze({
      file: 'animals/horse.glb',
      stride: 0.78, speed: 0.45, turn: 1.8,
      coats: Object.freeze({
        a: Object.freeze({ coat: '#8A4B2A', patch: '#EAE4D8', mane: '#211D1B', hoof: '#2B2522', nose: '#3A2C27', eye: '#1A1512' }),      // น้ำตาลแดง แผงคอดำ
        b: Object.freeze({ coat: '#C9CDD0', patch: '#8C9399', mane: '#E2E5E7', hoof: '#4A4947', nose: '#555457', eye: '#1B1C1E' }),      // เทาขาว
      }),
    }),
  }),
  // เดินเล่นในกรอบ : เวลาหยุด (วินาที [ต่ำสุด, สูงสุด]) · โอกาสหยุดแล้วกินหญ้า · โอกาสออกเดิน · ระยะเดินต่อเที่ยวไม่เกิน hop · margin = หดกรอบเข้าจากรั้ว
  wander: Object.freeze({ idle: [2.5, 6], graze: [5, 11], grazeChance: 0.6, walkChance: 0.45, hop: 2.5, margin: 0.9, arrive: 0.12, aim: 0.6 }),
});
export const ANIMAL_MATERIALS = Object.freeze(['coat', 'patch', 'mane', 'hoof', 'horn', 'nose', 'eye']);

/* ---------- วัวลากเกวียนกับม้าขี่ (beasts*.js) · ตัวเลขสมดุลจาก design/animals/ride_cart_numbers.md · ชั่วคราว รอเจ้าของเกมปรับ ---------- */
// พิกัดเริ่มต้นเป็นพิกัดแผนที่ gate (พิกัดเมือง − (18, 25)) · วัวยืนหน้าเกวียนนอกคอก · เกวียนจอดใกล้คอก · ม้าที่จุดผูกเดิม
export const BEAST = Object.freeze({
  start: Object.freeze({
    ox: Object.freeze({ where: 'gate', x: -0.1, z: 9.2, yaw: 2.3 }),   // ยืนหน้าเกวียนนอกคอก (วัวกับเกวียนไม่ชนรั้ว ถ้าเริ่มในคอกจะลากทะลุรั้ว)
    cart: Object.freeze({ x: -1.6, z: 10.6, yaw: 2.3 }),
    horse: Object.freeze({ where: 'gate', x: -8.6, z: 13.6, yaw: 4.4 }),
  }),
  coat: Object.freeze({ ox: 'a', horse: 'b' }),
  reach: Object.freeze({ horse: 1.7, ox: 1.8, cart: 1.9 }),             // เดินเข้าใกล้ตัวสัตว์แค่ไหนถึงมีปุ่ม
  // เวลาเดินข้ามแผนที่ (นาทีในเกม · เดินเท้าขาเดียวจากฟาร์ม) × ตัวคูณตามวิธีเดินทาง
  travelMin: Object.freeze({ forest: 15, hunting: 15, mill: 35, garage: 60, gate: 120, market: 130 }),   // market = ประตูเมือง 120 + ผ่านประตู 10
  timeK: Object.freeze({ foot: 1, horse: 0.55, ox: 1.35 }),
  speed: Object.freeze({ ride: 2.1, gallop: 2.8, lead: 0.95 }),          // หน่วยเกม/วินาที · ขี่ไม่กินแรง · จูงวัวห้ามวิ่ง
  capacity: 180,                                                          // เกวียนจุกี่กก. (ตาม WEIGHT)
  follow: Object.freeze({
    gap: 1.5,                    // วัวตามหลังตัวเราห่างตามรอยเท้าเท่านี้
    pitch: 0.12,                 // ตัวเราขยับเกินนี้ถึงจดจุดรอยใหม่
    speed: 1.6,                  // วัวเดินไล่ทันได้เร็วสุด
    turn: 3,                     // วัวเลี้ยวตามรอย (เรเดียน/วินาที)
    tow: 0.45,                   // จุดแอกอยู่หน้าจุดกลางตัววัวเท่านี้
    beam: 1.56,                  // เพลาเกวียนถึงปลายคาน (cart.glb : hitch.z)
    cartSpeed: 1.8, cartTurn: 5, // เกวียนถูกลากตามสายผูก
  }),
  ride: Object.freeze({
    seat: Object.freeze({ x: 0, y: 0.754, z: 0.204 }),   // ที่นั่งเมื่อไม่มี saddle.glb (ในกรอบม้า)
    hipsAbove: 0.04,                                     // สะโพกตัวเราสูงกว่าที่นั่งเท่านี้
    thigh: 1.35, splay: 0.3, shin: 1.5,                   // ท่านั่งคร่อม (เรเดียน) : ต้นขายกไปข้างหน้า · กางออก · หน้าแข้งงอลง
    dismountSide: 0.9, maxTimeScale: 3,                  // ลงม้าเดินออกข้างเท่านี้ · ท่า walk ของม้าเร็วสุดกี่เท่า (ยังไม่มีท่าควบ)
  }),
  wheelR: 0.299,
  files: Object.freeze({ yoke: 'animals/yoke.glb', saddle: 'animals/saddle.glb', cart: 'animals/cart.glb' }),
  bones: Object.freeze({ yoke: 'neck', saddle: 'body' }),
  // ของแทนเมื่อไฟล์ไม่มี : กล่อง [กว้าง ยาว สูง สี] (ถ้ามีโมเดล art.bl_gate ใช้ตัวนั้นก่อน)
  fallback: Object.freeze({ ox: Object.freeze(['gate_ox', 0.6, 1.3, 0.75, '#6b4a36']), horse: Object.freeze([null, 0.4, 1.2, 0.95, '#c9cdd0']), cart: Object.freeze(['gate_cart', 1, 2, 0.55, '#8f6b43']) }),
  rideOk: Object.freeze(['exit', 'go', 'travel', 'home', 'door']),               // ของที่ทำได้ขณะขี่ (ทางออก/ประตูเดินทาง)
  label: Object.freeze({ mount: 'ขึ้นม้า', dismount: 'ลงม้า', lead: 'จูงวัว', release: 'ปล่อยวัว', cart: 'เปิดเกวียน' }),
  say: Object.freeze({
    dismountFirst: 'ลงม้าก่อน', noEnter: 'ม้าเข้าตัวบ้านไม่ได้ ลงม้าก่อน', mounted: 'ขึ้นหลังม้าแล้ว เดินเร็วกว่าปกติและไม่เปลืองแรง', dismounted: 'ลงจากม้าแล้ว ม้ายืนรออยู่ตรงนี้',
    led: 'จูงวัวแล้ว วัวจะเดินตามหลัง (วิ่งไม่ได้) พาไปเกี่ยวเกวียนได้', released: 'ปล่อยวัวแล้ว วัวกับเกวียนอยู่ตรงนี้', cartFull: 'เกวียนเต็มแล้ว', cartPart: 'เกวียนจุได้อีกไม่พอ ใส่ได้เท่าที่เหลือ',
  }),
});
