// configBiome.js — เขตพื้นของแผนที่สุ่ม : ทุนดรา (พื้นหลัก) เขียว และหิมะ กระจายตามเลขแผนที่ · ระยะเป็นหน่วยเกม (1 ม. = 0.46)
const f = Object.freeze;
/** share = สัดส่วนพื้นที่ของเขตนั้นทั้งผืน (ที่เหลือเป็นทุนดรา) · wave = ความถี่เขต [ใหญ่, ขอบหยัก] · ragged = ขอบหยักแค่ไหน · high = ที่สูงชวนหิมะ · low = ที่ต่ำชวนเขียว · edge = ความกว้างรอยต่อ · thaw = แถบทุนดราคั่นระหว่างหิมะกับเขียวกว้างแค่ไหน */
export const BIOME = f({
  share: f({ snow: 0.28, green: 0.34 }), wave: f([0.013, 0.09]), ragged: 0.16, high: 0.8, low: 0.2, edge: 0.05, thaw: 0.1,
});
export const BIOME_LOOK = f({
  /** พื้น : หญ้าเข้ม หญ้าอ่อน ดินชื้น · หิมะสว่าง หิมะในเงา */
  ink: f({ lush: '#4B5232', fresh: '#727548', loam: '#40382A', snow: '#D9DEE2', shade: '#9FAAB6' }),
  /** ใบไม้ : ย้อมเขียว k · leaf = สีคูณความสว่างเดิม */
  tree: f({ leaf: '#98A368', k: 0.75, gain: 1.45, cap: 0.85, far: 0.5 }),
  /** กอหญ้า : alive = ความสดในเขตเขียว · cap = ปลายขาว · tall = สูงเท่าไรของเดิม [เขียว, หิมะ] */
  grass: f({ alive: 0.6, dim: 0.82, cap: 0.75, tall: f([1.15, 0.55]) }),
  /** แผนที่กระดาษ */
  paper: f({ green: f([176, 190, 112]), snow: f([238, 241, 240]), k: 0.72 }),
  sound: 0.5,                                          // เขตเข้มเกินนี้ เสียงเท้าเปลี่ยน
});
/** ต้นไม้เปลี่ยนชนิดตามเขต : ชนิดเดิม → ชนิดที่ขึ้นจริงในเขตนั้น (ตัวเลือกหลายชนิดเลือกจากตัวเลขประจำต้น) */
export const BIOME_TREES = f({
  snow: f({ oak_l: ['pine_l', 'spruce'], oak_m: ['spruce', 'pine_m', 'dead'], oak_s: ['pine_s', 'spruce'], oak_b: ['spruce', 'pine_m'], ash_l: ['pine_l'], ash_m: ['pine_m', 'dead'], ash_s: ['pine_s'], maple: ['spruce'], willow: ['birch'], hazel: ['scrub'], berry: ['scrub'], fern: ['scrub'] }),
  green: f({ dead: ['oak_m', 'birch'], scrub: ['hazel', 'berry'], spruce: ['oak_m', 'maple'], pine_s: ['oak_s', 'birch'] }),
});
