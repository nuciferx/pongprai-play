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
