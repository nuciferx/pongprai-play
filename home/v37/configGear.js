// configGear.js — ของติดตัวคนเก็บซาก (เป้โครงไม้ แว่นช่าง เข็มขัดเครื่องมือ ชะแลง) : ที่อยู่ไฟล์ ชิ้น → กระดูก เกณฑ์เป้พอง และชุดไหนใส่ชิ้นไหน
// โมเดล gear/hero_gear3.glb = แว่นพอดีหัวตัวแจ็กเก็ตช่าง (tools/art/blender/hero_gear3.py) ชิ้นอื่นมาจาก gear/hero_gear2.glb (เป้โครงไม้ · tools/art/blender/hero_gear2.py · เป้ผ้าใบเดิมอยู่ใน gear/hero_gear.glb) : หน่วยเกม y ขึ้น หน้า +z · ไม่มีกระดูก · โหนดบนสุดชื่อตรงกับคีย์ใน SLOT อยู่ที่จุดกำเนิด · ตัว mesh วางในพื้นที่ตัวละครท่ายืนพักตรงที่ใส่จริง

export const GEAR = Object.freeze({
  file: 'gear/hero_gear3.glb',
  /** ตัวละครที่หัวใหญ่กว่า (มีฮู้ด) ใช้แว่นชุดเดิม : ชื่อ glb ต้นทางของผิว → ไฟล์ */
  fit: Object.freeze({ 'pp_hero5u.glb': 'gear/hero_gear2.glb' }),
  warn: 'โหลดของติดตัวไม่ได้ เล่นต่อโดยไม่มีของติดตัว',
  /** ชิ้น → กระดูกที่ผูก (ชื่อกระดูกใน hero_skin*.json) */
  slot: Object.freeze({ pack: 'Spine2', pack_load: 'Spine2', pack_tool: 'Spine2', goggles: 'Head', belt_tools: 'Hips' }),
  /** ชิ้นที่แสดงตามน้ำหนักที่แบก (นอกนั้นแสดงตลอด) */
  loadPiece: 'pack_load',
  /** เป้พอง : สัดส่วนน้ำหนักที่แบกต่อพิกัด (weight ÷ VITAL.carry) · เริ่มแสดงที่ from โตเต็มที่ to · ย่อเริ่มต้น min เท่าของเต็ม · rate = ความเร็วเข้าหาเป้า (ต่อวินาที) */
  /** ชิ้นที่ผู้เล่นถอด/ใส่เองได้ (เรียงตามนี้ในการ์ดเปลี่ยนชุด) · needs = ชิ้นที่ต้องใส่อยู่ด้วยจึงจะเห็น (ของที่ติดอยู่กับเป้) */
  wear: Object.freeze(['pack', 'goggles', 'belt_tools', 'pack_tool']),
  needs: Object.freeze({ pack_load: 'pack', pack_tool: 'pack' }),
  name: Object.freeze({ pack: 'เป้โครงไม้', goggles: 'แว่นช่าง', belt_tools: 'เข็มขัดเครื่องมือ', pack_tool: 'ชะแลงข้างเป้' }),
  text: Object.freeze({ on: 'ใส่อยู่ · แตะเพื่อถอด', off: 'ถอดไว้ · แตะเพื่อใส่', needPack: 'ต้องใส่เป้ก่อน' }),
  load: Object.freeze({ from: 0.5, to: 1, min: 0.15, rate: 4, hide: 0.01 }),
});

/** ชุดไหนใส่ชิ้นไหน (false = ปิดชิ้นนั้นของชุดนั้น · ไม่ระบุ = ใส่) */
export const GEAR_OUTFIT = Object.freeze({
  scavenger: Object.freeze({ pack: true, pack_load: true, pack_tool: true, goggles: true, belt_tools: true }),
  farmer: Object.freeze({ pack: true, pack_load: true, pack_tool: true, goggles: true, belt_tools: true }),
  mechanic: Object.freeze({ pack: true, pack_load: true, pack_tool: true, goggles: true, belt_tools: true }),
});
