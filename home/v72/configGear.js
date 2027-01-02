// configGear.js — ของติดตัวคนเก็บซาก (เป้โครงไม้ เข็มขัดเครื่องมือ ชะแลง) : ที่อยู่ไฟล์ ชิ้น → กระดูก เกณฑ์เป้พอง และชุดไหนใส่ชิ้นไหน
// โมเดล gear/hero_gear3.glb มีแว่นช่างติดอยู่แต่ไม่ได้ใช้ (ถอดออก 2026-12-31 รอแบบใหม่) (tools/art/blender/hero_gear3.py) ชิ้นอื่นมาจาก gear/hero_gear2.glb (เป้โครงไม้ · tools/art/blender/hero_gear2.py · เป้ผ้าใบเดิมอยู่ใน gear/hero_gear.glb) : หน่วยเกม y ขึ้น หน้า +z · ไม่มีกระดูก · โหนดบนสุดชื่อตรงกับคีย์ใน SLOT อยู่ที่จุดกำเนิด · ตัว mesh วางในพื้นที่ตัวละครท่ายืนพักตรงที่ใส่จริง

export const GEAR = Object.freeze({
  file: 'gear/hero_gear3.glb',
  /** ตัวละครที่หัวใหญ่กว่า (มีฮู้ด) ใช้ของชุดเดิม : ชื่อ glb ต้นทางของผิว → ไฟล์ */
  fit: Object.freeze({ 'pp_hero5u.glb': 'gear/hero_gear2.glb' }),
  warn: 'โหลดของติดตัวไม่ได้ เล่นต่อโดยไม่มีของติดตัว',
  /** ชิ้น → กระดูกที่ผูก (ชื่อกระดูกใน hero_skin*.json) */
  slot: Object.freeze({ pack: 'Spine2', pack_load: 'Spine2', pack_tool: 'Spine2', belt_tools: 'Hips' }),
  /** ชิ้นที่แสดงตามน้ำหนักที่แบก (นอกนั้นแสดงตลอด) */
  loadPiece: 'pack_load',
  /** เป้พอง : สัดส่วนน้ำหนักที่แบกต่อพิกัด (weight ÷ VITAL.carry) · เริ่มแสดงที่ from โตเต็มที่ to · ย่อเริ่มต้น min เท่าของเต็ม · rate = ความเร็วเข้าหาเป้า (ต่อวินาที) */
  /** ชิ้นที่ผู้เล่นถอด/ใส่เองได้ (เรียงตามนี้ในการ์ดเปลี่ยนชุด) · needs = ชิ้นที่ต้องใส่อยู่ด้วยจึงจะเห็น (ของที่ติดอยู่กับเป้) */
  wear: Object.freeze(['pack', 'belt_tools', 'pack_tool']),
  needs: Object.freeze({ pack_load: 'pack', pack_tool: 'pack', pack_bed: 'pack' }),
  name: Object.freeze({ pack: 'เป้โครงไม้', belt_tools: 'เข็มขัดเครื่องมือ', pack_tool: 'ชะแลงข้างเป้' }),
  text: Object.freeze({ on: 'ใส่อยู่ · แตะเพื่อถอด', off: 'ถอดไว้ · แตะเพื่อใส่', needPack: 'ต้องสะพายกระเป๋าก่อน' }),
  packPieces: Object.freeze(['pack', 'pack_load', 'pack_tool']),   // ชิ้นที่เปลี่ยนตามใบที่สะพาย (PACKS)
  load: Object.freeze({ from: 0.5, to: 1, min: 0.15, rate: 4, hide: 0.01 }),
});

/** กระเป๋าแต่ละใบ : file = โมเดลที่มี packPieces (null = ใช้ในไฟล์หลัก) · name tool = ชื่อที่ผู้เล่นเห็น · icon = รูปใน ui/eq/ · เพิ่มใบใหม่ = เพิ่มแถว
 *  ห่อผ้า : tools/art/blender/hero_sling.py · เป้เก่าสี่สี : tools/art/blender/hero_recon.py (ช่องในเป้ 6×6 ช่องละราว 10 ซม.)
 *  seat = ชุดตำแหน่งเหน็บของที่ใช้ร่วมกัน (byPack ใน configMow.js configCarry.js · ไม่ใส่ = คีย์ของใบนั้น) · tone = ชื่อสี ใบที่ seat เดียวกันสลับสีกันได้ · strap = คู่สีสายบ่า ใบที่มีจะทาบหลังและสายแนบเสื้อตามท่า (packFit.js) · hang = มีสายมัดของ (ch1/hangRules.js) */
const recon = (id, tone, strap) => Object.freeze({ file: `gear/pack_${id}.glb`, name: 'เป้เก่า', tool: 'ชะแลงข้างเป้', icon: id, seat: 'recon', tone, strap, hang: true });
export const PACK = Object.freeze({ navy: 'recon_navy', brick: 'recon_brick', ochre: 'recon_ochre', lilac: 'recon_lilac', sling: 'sling', frame: 'frame' });
export const PACKS = Object.freeze({
  [PACK.navy]: recon(PACK.navy, 'กรมท่าซีด', ['#2C3D54', '#61748C']), [PACK.brick]: recon(PACK.brick, 'แดงอิฐ', ['#7A3127', '#AC6757']), [PACK.ochre]: recon(PACK.ochre, 'เหลืองดิน', ['#9A7027', '#C8A35E']), [PACK.lilac]: recon(PACK.lilac, 'ม่วงพาสเทล', ['#8E78BC', '#C6B4E6']),
  [PACK.sling]: Object.freeze({ file: 'gear/pack_sling.glb', name: 'ห่อผ้าสะพาย', tool: 'ชะแลง', icon: 'sling' }),
  [PACK.frame]: Object.freeze({ file: null, name: GEAR.name.pack, tool: GEAR.name.pack_tool, icon: 'pack' }),
});
/** ใบแรกของบทที่ 1 (เซฟที่ไม่ได้ระบุ g.pack = ใบนี้) · เกมเดิมใช้เป้โครงไม้ */
export const FIRST_PACK = PACK.navy;

/** ชุดไหนใส่ชิ้นไหน (false = ปิดชิ้นนั้นของชุดนั้น · ไม่ระบุ = ใส่) */
export const GEAR_OUTFIT = Object.freeze({
  scavenger: Object.freeze({ pack: true, pack_load: true, pack_tool: true, belt_tools: true }),
  farmer: Object.freeze({ pack: true, pack_load: true, pack_tool: true, belt_tools: true }),
  mechanic: Object.freeze({ pack: true, pack_load: true, pack_tool: true, belt_tools: true }),
});
