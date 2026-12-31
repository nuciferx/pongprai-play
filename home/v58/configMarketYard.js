// configMarketYard.js — ค่าภาพของตลาด Ravenmouth : พื้น หญ้า ต้นไม้ แม่น้ำ ชุดโมเดล และของประดับ · ผังอาคารกับทางอยู่ใน marketPlan.js
const f = Object.freeze, HALF = Math.PI / 2;
/** พื้น : grass = สองสีที่ไล่กัน · deep = นอกกำแพง · city = ดินย่ำในเมือง · worn = จากขอบทางถึงระยะนี้ดินค่อยเปลี่ยนเป็นหญ้า · dirt dust = ดินทางเดิน · mud = ตลิ่ง */
export const MARKET_FLOOR = f({ x0: -24, x1: 54, z0: -44, z1: 40, grass: f(['#748A3E', '#B3A850']), deep: '#5F7A3F', city: '#A68F68', worn: 4, dirt: '#8A6A46', dust: '#C6A270', mud: '#4F3E2C' });
/** หญ้า : keep = เว้นจากขอบทาง · edge = ริมกำแพงและโคนอาคารที่ไม่มีใครเหยียบ (หนาแน่น hug) · low = กอเตี้ยเป็นหย่อมในเมือง · patch = หย่อมเกิดเมื่อค่าลายเกินนี้ · wild = นอกกำแพงและริมตลิ่ง */
export const MARKET_GRASS = f({
  seed: 83, cell: 0.5, x0: -14, x1: 44, z0: -34, z1: 30, keep: 0.15, low: f([0.08, 0.17]), edge: f([0.16, 0.34]), wild: f([0.24, 0.46]), near: 0.6, hug: 0.7, patch: 0.52, spot: 0.3,
  reach: 38, lod: f({ near: 13, blades: 12 }),
});
/** ต้นไม้ในเมือง [ชนิด TreeGen, x, z, สูง] เดินชนได้ */
export const MARKET_SHADE = f([['birch_m', 1.1, 12.2, 4.6], ['birch_m', 13.2, 8, 4.4], ['oak_s', 28, 11, 3.8], ['birch_m', 27.9, -17, 4.8], ['birch_m', 11.6, 12.9, 4.2], ['oak_s', 2.2, -9.3, 3.4]].map(f));
/** ต้นไม้นอกกำแพงและฝั่งตรงข้ามแม่น้ำ : tries สุ่ม · gap ห่างกัน · size สูงต่ำ · deep = ห่างกำแพงอย่างน้อย */
export const MARKET_WOODS = f({ tries: 1100, gap: 2, size: f([3.2, 5.2]), deep: 3.4, bank: 1.5 });
/** แม่น้ำ Raven ใต้เมือง (พิกัดเมือง round5_coords.md) · deep = ก้นลึก · y = ผิวน้ำ · bank = ความกว้างตลิ่งลาด */
export const MARKET_RIVER = f({ width: 8, points: f([[75, 0], [74, 10], [76, 21], [75, 32], [70, 39], [61, 44], [49, 46], [39, 46], [28, 47], [20, 51], [8, 60]].map(f)), deep: 1, bank: 1.6, y: -0.34, color: '#4F7F86', foam: '#A9C4BC' });
/** ชุดโมเดล : node = คีย์ในผัง → ชื่อโหนด (อาร์เรย์ = สลับแบบ) · walls ใช้ชุดเดียวกับลานหน้าประตู · see = รัศมีอุโมงค์มองทะลุอาคาร */
export const MARKET_KIT = f({
  files: f(['./marketkit/market_homes.glb', './marketkit/market_trades.glb', './marketkit/market_yard.glb', './gatekit/gate_works.glb', './gatekit/gate_ruins.glb', './gatekit/gate_vines.glb']),
  node: f({
    market_depot: 'depot', market_tower: 'tower', market_belltower: 'belltower', market_house: 'house', market_granary: 'granary', market_apothecary: 'apothecary', market_forge: 'forge', market_weaver: 'weaver', market_oven: 'oven',
    market_terrace: 'terrace', market_board: 'board', market_counter: 'counter', market_stall: f(['stall_a', 'stall_b']), market_stall_bread: 'stall_bread',
  }),
  yaw: f({ market_tower: -HALF }), walls: f(['wall_a', 'wall_b', 'wall_c']), see: 1.1, well: f(['well_broken', 'well_fixed']),
});
/** แนวกำแพงต่อออกนอกเขตเดิน (ภาพอย่างเดียว · พิกัดเมือง) */
export const MARKET_WALL_MORE = f([[[66, 9], [61, 7.33]], [[31, 38], [28, 43]]]);
/** ของประดับที่เดินชนได้ : [โหนด, x, z, y, หัน, ขนาด] · กล่องชนตาม MARKET_DECOR_BOX */
export const MARKET_DECOR = f([
  ['barrels', 2.55, -6.6, undefined, HALF, 1], ['crates', 2.5, -4.7, undefined, HALF, 1], ['lamp', 1.4, 2.3, undefined, 0.4, 1], ['lamp', 13.6, -2.3, undefined, 0, 1], ['lamp', 14.5, 3.1, undefined, 2, 1], ['lamp', 26.2, -3.2, undefined, 1, 1],
  ['woodpile', 18.6, -6.6, undefined, -HALF, 1], ['planter', 25.4, -5.4, undefined, HALF, 1], ['laundry', 22, -9.2, undefined, 0.05, 1], ['crates', 18, -14.6, undefined, -HALF, 1], ['planter', 28.4, -12.6, undefined, HALF, 1], ['barrels', 23.95, -15.2, undefined, HALF, 0.9],
  ['woodpile', 5.6, 5.6, undefined, Math.PI, 1], ['junk', 1.5, 8.4, undefined, HALF, 1], ['barrels', 8.6, 6.3, undefined, HALF, 1], ['laundry', 22.4, 12.6, undefined, 0.3, 1], ['crates', 20.6, 12, undefined, HALF, 1], ['woodpile', 26.4, 8.3, undefined, Math.PI, 1],
  ['wicket', 29.6, -0.95, undefined, HALF, 1.1], ['wicket', 29.7, 0.95, undefined, HALF, 1.1], ['junk', 29.2, 2.3, undefined, -HALF, 1.1],
].map(f));
export const MARKET_DECOR_BOX = f({ barrels: f([0.8, 0.5]), crates: f([0.9, 0.6]), lamp: f([0.16, 0.16]), woodpile: f([1.2, 0.5]), planter: f([0.8, 0.4]), laundry: f([2.2, 0.12]), junk: f([0.9, 0.4]), wicket: f([1.6, 0.3]) });
/** หินปูพื้นและพืชเลื้อย (ไม่ชน) */
export const MARKET_DRESS = f([
  ['pave_a', 13.4, 1.6, undefined, 0.4, 1.1], ['pave_b', 19.2, 1.9, undefined, 1.9, 1.15], ['pave_c', 16.2, -0.6, undefined, 3.3, 1], ['pave_a', 21.6, -0.4, undefined, 4.4, 0.95], ['pave_c', 10.2, -0.5, undefined, 5.3, 1.05], ['pave_b', 7.2, -0.9, undefined, 0.8, 0.9], ['pave_c', 17.6, 3, undefined, 2.4, 0.8], ['pave_b', 24.8, 1.8, undefined, 3.9, 1], ['pave_a', 3.4, 0.3, undefined, 2.8, 0.85], ['pave_c', 22.6, 7.6, undefined, 1.1, 0.8],
  ['weed_a', 13.95, -6.4, undefined, 0.5, 1], ['weed_b', 18.1, -1.7, undefined, 2, 0.9], ['weed_c', 1.9, 6.1, undefined, 4, 1], ['weed_a', 25.3, -8.3, undefined, 3, 1], ['weed_b', 14, 13.8, undefined, 1, 1.1], ['weed_c', 11.4, -8.3, undefined, 5, 1],
].map(f));
/** ของเก็บได้ → หน้าตาใน ITEM_LOOK (ตามชนิดของก่อน แล้วตามโมเดลเดิม) */
export const MARKET_FIND = f({ item: f({ fiber: 'straw', wood: 'stick', scrap: 'scrap', herb: 'herb' }), model: f({ market_find_crate: 'crate', market_find_sack: 'sack', market_find_basket: 'basket' }) });
