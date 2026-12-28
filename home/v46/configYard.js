// configYard.js — ค่าภาพของลานหน้าประตู : พื้น หญ้า ต้นไม้ ชุดโมเดล และที่เกาะของเถาวัลย์ · ผังและกันชนอยู่ใน gatePlan.js
const f = Object.freeze;
/** พื้น : grass = สองสีที่ไล่กัน · city = ดินในกำแพง · dirt dust = ดินทางเกวียน · mud = ดินเปียกรอบหล่ม */
export const YARD_FLOOR = f({ x0: -30, x1: 30, z0: -28, z1: 28, grass: f(['#748A3E', '#B3A850']), deep: '#5F7A3F', city: '#A08E6C', dirt: '#8A6540', dust: '#C79F68', mud: '#574231' });
/** หญ้า (หน่วยเกม) : cell = ช่องละกอ · low = สูงในลาน · edge = สูงริมรั้วและซากที่ไม่มีใครเหยียบ · keep = เว้นจากขอบทาง · verge = ริมทางหญ้าเตี้ยกว้างเท่านี้ · bald = สัดส่วนที่โล่งเป็นหย่อม · trod = ที่สัตว์ย่ำ (สัดส่วนที่เหลือ) · reach lod = ระยะเลิกวาดและระยะใช้กอใบน้อย */
export const YARD_GRASS = f({
  seed: 61, cell: 0.5, x0: -30, x1: 18, z0: -24, z1: 24, low: f([0.1, 0.2]), edge: f([0.26, 0.42]), keep: 0.12, verge: 0.9, wall: 0.3, near: 1.1, bald: 0.3, trod: 0.35,
  reach: 40, lod: f({ near: 13, blades: 12 }), inside: 1.2,
});
/** ต้นไม้ TreeGen รอบลาน : ชนิดกับสัดส่วน · tall = สูงต่อขนาดในผัง · wide = กว้างต่อสูง */
export const YARD_TREES = f({ kinds: f([f({ id: 'spruce', upto: 0.8, tall: 1.3, wide: 0.56, r: 0.17 }), f({ id: 'sheoak', upto: 1, tall: 1.5, wide: 0.36, r: 0.16 })]) });
/** ของเก็บได้ → หน้าตาใน ITEM_LOOK (ตามชนิดของก่อน แล้วตามโมเดลเดิม) */
export const YARD_FIND = f({ item: f({ fiber: 'straw', wood: 'stick' }), model: f({ gate_find_scrap: 'scrap', gate_find_planks: 'planks', gate_find_tray: 'tray' }) });
/** ชุดโมเดลปั้น : files · node = คีย์ในผัง (gatePlan.js) → ชื่อโหนด · walls = แบบกำแพงที่วางสลับ · see = รัศมีอุโมงค์มองทะลุอาคาร */
export const YARD_KIT = f({
  files: f(['./gatekit/gate_ruins.glb', './gatekit/gate_works.glb', './gatekit/gate_mud.glb', './gatekit/gate_vines.glb']),
  node: f({ gate_pump: 'pump', gate_nursery: 'nursery', gate_seed_bed: 'seed_bed', gate_sign: 'sign', gate_wicket: 'wicket', gate_saw: 'saw', gate_tally: 'tally', gate_logs: 'logs', gate_pen: 'pen', gate_tower: 'tower' }),
  walls: f(['wall_a', 'wall_b', 'wall_c']), door: 'door', see: 1.1,
  seedlings: f({ files: f(['orange_0', 'orange_1']), h: f([0.2, 0.32]) }),
});
/** ที่เกาะของพืชรก : [โหนด, x, z, y, หัน, ขนาด] ในพิกัดแผนที่ */
const HALF = Math.PI / 2, BACK = Math.PI;
export const YARD_VINES = f([
  // โรงเพาะชำ
  ['ivy_a', 6.6, -4.18, 0, 0, 1], ['ivy_c', -0.9, -4.18, 0, 0, 0.9], ['ivy_b', 7.52, -7, 0, HALF, 1], ['ivy_a', -1.52, -8.6, 0, -HALF, 0.95], ['ivy_c', 1.2, -9.83, 0, BACK, 1], ['ivy_a', 4.6, -9.83, 0, BACK, 1.05],
  ['drape_a', 0.4, -4.18, 1.22, 0, 1], ['drape_b', 6.4, -9.83, 1.22, BACK, 1],
  // หลังเพิงเลื่อยกับเพิงชั่ง
  ['ivy_a', 1.9, 7.34, 0, 0, 1], ['ivy_c', 6.3, 7.34, 0, 0, 1.1], ['ivy_b', -3.7, 14.84, 0, 0, 0.72], ['ivy_c', -0.4, 14.84, 0, 0, 1],
  // รอยแตกของลานปั๊ม
  ['weed_a', -15.9, -2.75, 0.02, 0.4, 1], ['weed_c', -14.2, -4.6, 0.02, 1.9, 0.9], ['weed_b', -12.1, -5.2, 0.02, 2.6, 1], ['weed_c', -11.7, -2.6, 0.01, 0.9, 0.8], ['weed_b', -16.3, -5, 0.02, 4, 0.9],
  // โคนป้าย หอ กองซุง และพื้นเพิง
  ['weed_a', 11.2, -1.75, undefined, 0.3, 1], ['weed_b', 12.6, -2.9, undefined, 1.4, 1.1], ['weed_c', 12.8, -5.1, undefined, 3, 1], ['weed_a', 2.1, 12.2, undefined, 0.6, 1.1], ['weed_b', 7.9, 14.8, undefined, 2.2, 1], ['weed_c', 0.7, 3.7, undefined, 5, 0.9],
].map(f));
