// configValley.js — แผนที่ใหญ่ (หุบเขื่อน) ขั้นแรก : พื้นเปล่า + ก้อนเมือง + ม้า · ระยะในไฟล์นี้เป็นหน่วยเกม เว้นที่บอกว่าเมตร
// พื้นดินอบไว้ใน valley_land.json (เมตร · tools/art/valley/bake.py) · ผัง design/bigmap/merged_plan.md
const f = Object.freeze;
export const UNIT = 0.46;                                   // 1 เมตร = 0.46 หน่วยเกม
export const VALLEY_LAND = './valley_land.json';

/** พิกัดเมือง (round5_coords.md) → แผนที่ใหญ่ : บวกค่านี้ */
export const TOWN_AT = f({ x: -50.6, z: 108.1 });
export const VALLEY = f({
  id: 'valley', horseGap: f({ ahead: 1.8, side: 2.1 }), hour: 600,   // hour = เวลาหยุดที่ 10:00 ระหว่างทดลองเดิน
  view: f({ fog: f([70, 620]), shade: 0.95, haze: '#A9B88A', cam: f({ pitch: 0.36, dist: 13, min: 5, max: 34, ahead: 2.5, low: 0.05, clear: 0.5, gaze: 2.4 }) }), far: 950,
});
/** เดินได้ถึงไหน : steep = ความชันสูงสุด (ระยะขึ้นต่อระยะราบ) · probe = ระยะวัดความชัน · slow = [เริ่มช้า, ช้าสุด, ตัวคูณ] · wade = ลุยน้ำลึกได้เท่านี้ */
export const VALLEY_WALK = f({ steep: 1.15, probe: 0.35, slow: f([0.3, 0.9, 0.6]), wade: 0.22, road: 1.4, edge: 2 });
/** จุดเริ่มทดลองจากลิงก์ ?at=<ชื่อ> (เมตร) · ไม่ใส่ = town */
export const VALLEY_STARTS = f({
  town: f({ x: -112, z: 289, yaw: Math.PI / 2, cam: -1.2 }), farm: f({ x: -168, z: 214, yaw: 0, cam: 0 }), hunt: f({ x: -206, z: 382, yaw: 0, cam: 0 }), mill: f({ x: -99, z: 434, yaw: 0, cam: 0 }),
  garage: f({ x: -412, z: 437, yaw: 0, cam: 0 }), pine: f({ x: -318, z: 122, yaw: 0, cam: 0 }), dam: f({ x: -100, z: 130, yaw: Math.PI, cam: 0 }), top: f({ x: -60, z: 71, yaw: 0, cam: Math.PI }),
  shore: f({ x: -286, z: -86, yaw: 0, cam: -1 }), rail: f({ x: 134, z: 424, yaw: 0, cam: 0 }), ridge: f({ x: 428, z: 244, yaw: 0, cam: 0 }), south: f({ x: -23, z: 356, yaw: Math.PI, cam: 0 }),
});

/** ผืนพื้น : cells = ช่อง 2 ม. ต่อแผ่น · detail = [ไกลจากตัวเราไม่เกิน (หน่วยเกม), ช่องละกี่ช่องของตาราง] ละเอียด → หยาบ · skirt = ขอบห้อยกันรอยต่อ · perFrame = แผ่นที่สร้างใหม่ต่อเฟรม */
export const VALLEY_GROUND = f({ cells: 32, detail: f([f([24, 0.5]), f([70, 1]), f([170, 2]), f([Infinity, 4])]), skirt: 1.2, perFrame: 1, hold: 4 });
/** สีพื้น : ชุดหญ้าเดียวกับทุ่งรอยเท้า (huntingGround.js) + หินบนที่ชัน + ดินในเมือง + ตลิ่ง · rock = [เริ่มเป็นหิน, เป็นหินเต็ม] ความชัน */
export const VALLEY_COLOR = f({
  grass: f(['#748A3E', '#B3A850']), meadow: '#5F7A3F', high: '#4C6A3A', highFrom: f([14, 42]), rock: f(['#8C8674', '#6F6B5E']), rockFrom: f([0.62, 1.05]),
  city: '#A28F69', woods: '#4A5A2E', bank: '#CDB381', bed: '#51533C', bankWide: 1.7,
});
/** ทางนอกเมืองกว้างครึ่งละเท่านี้ (เท่าทางในทุ่งรอยเท้า) · span = เก็บระยะทางถึงแค่นี้ */
export const VALLEY_LANE = f({ half: 1.15, span: 3, away: 9, bin: 6 });

/**
 * หญ้าสองวงรอบจุดหน้าตัวเรา lead : plot = แปลงละกี่หน่วย · cell = ช่องละกอ · reach = ไกลสุด · fade = เริ่มเตี้ยลงก่อนสุดระยะ · looks = [ใกล้กว่านี้, ทรง, รับเงา]
 * touch = ค่าวงใกล้บนจอสัมผัส · touchLook = ตัวคูณระยะของทรงละเอียดบนจอสัมผัส · rush = ควบม้า : ความเร็ว [from, to] หน่วย/วินาที ทรงละเอียดหดเหลือ look เท่า ค่อย ๆ เปลี่ยน
 * looks = [ใกล้กว่านี้, ใบต่อกอ, รับเงา] · ink = ความสว่างกอ [ต่ำสุด, ช่วงสุ่ม] · root = ความสว่างโคน · far = วงไกล เฉพาะหย่อมพงสูง (ไกลกว่านี้ใช้ลายพื้น valleyFloor.js)
 * mid = วงกลาง (กอหยาบ บางตา) คลุมพื้นต่อจากวงใกล้ · midTouch = ค่าบนจอสัมผัส · grow = กอใหญ่ขึ้นกี่เท่า
 */
export const VALLEY_GRASS = f({
  seed: 37, cell: 0.5, plot: 8, reach: 24, fade: 7, lead: 7, perFrame: 2, low: f([0.13, 0.23]), high: f([0.41, 0.62]), keep: 0.25, steep: 0.75, bank: 0.7, root: 0.92, ink: f({ low: f([0.94, 0.23]), high: f([0.7, 0.23]) }),
  looks: f([f([8, 36, true]), f([14, 22, false]), f([Infinity, 14, false])]),
  mid: f({ plot: 24, cell: 1.1, reach: 72, fade: 22, perFrame: 1, grow: 2.1, blades: 12 }), midTouch: f({ cell: 1.4, reach: 60, fade: 20, grow: 2.6 }),
  far: f({ plot: 60, cell: 2.3, reach: 210, fade: 60, perFrame: 1, grow: 4.6, blades: 14 }), farTouch: f({ cell: 3, reach: 150, fade: 50, grow: 6 }),
  touch: f({ cell: 0.58, reach: 19, fade: 6 }), touchLook: 0.65, rush: f({ from: 2.4, to: 4.4, look: 0.45, ease: 0.04 }),
});
/** ทรงกอหญ้า : count = ใบ · wide = กว้างโคนใบ · bones = ท่อนต่อใบ · ears = ก้านรวง · dry = สัดส่วนใบแห้ง · shade = ความสว่างที่โคน (far = วงกลาง ให้กลืนกับพื้น) · green gold wood = สีคูณตามหย่อม */
export const VALLEY_TUFT = f({
  foot: 0.36, tall: f([0.45, 1]), dry: 0.13, ear: 1.22, sink: 0.03, shade: 0.42, far: 0.95, green: f([0.92, 1, 0.86]), gold: f([1.3, 1.13, 0.86]), wood: f([0.62, 0.74, 0.6]),
  ink: f({ root: '#3A4A24', leaf: '#6B8A3A', tip: '#A9B95A', dryRoot: '#5D5630', dry: '#A3924F', straw: '#D3BE7C' }),
  looks: f({ fine: f({ count: 26, wide: 0.058, bones: 3, ears: 1 }), plain: f({ count: 13, wide: 0.1, bones: 2, ears: 1 }), thin: f({ count: 7, wide: 0.17, bones: 2 }), mid: f({ count: 5, wide: 0.2, bones: 1 }) }),
});

/** เขื่อน (เมตร) : โมเดลจุดกำเนิดอยู่กลางสัน · ชุดเดียวกับที่พื้นถูกอบมา */
export const VALLEY_DAM = f({ file: './valleykit/graywall_dam.glb', x: -13.65, y: 44, z: 72.99, turn: -3.51, lift: 0.04, half: 113, crest: 4.6, lean: 0.75 });

/** สะพานไม้ชั่วคราวใต้เมือง (พิกัดเมือง) : แทนช่วงสะพานขาดเพื่อให้ลองเดินข้ามได้ */
export const VALLEY_BRIDGE = f({ x: 40, z0: 39.6, z1: 52.4, half: 1.5, thick: 0.12, plank: 0.42, wood: '#8A6A47', post: '#5F4A35' });
/** อาคารฝั่งท่าน้ำและใต้แม่น้ำ : กล่องกันชน (โมเดลอยู่ใน configTownKit.js) [ชื่อ, x, z, กว้าง, ลึก, สูง, เดินทะลุได้] พิกัดเมือง */
export const VALLEY_CLAY = f([
  ['ประตูรับน้ำ', 66, 10, 3, 1.4, 1.2], ['โรงสี', 63, 21, 5.5, 5, 2.4], ['กังหันยักษ์', 68, 23, 1.2, 5, 4.6], ['หอพักซากเรือ', 68, 31, 4, 8, 2.6], ['เพิงปลา', 62, 37, 5, 3, 1.3],
  ['โป๊ะเหนือ', 71, 36, 7, 1.4, 0.12, true], ['โป๊ะใต้', 70, 38.5, 7, 1.4, 0.12, true], ['คลังพัง', 34, 55, 8, 5, 2], ['บ้านจมตะวันตก', 46, 51.4, 5, 3, 1.3], ['บ้านจมตะวันออก', 52, 52, 4, 3, 1.3], ['เสาวิทยุเก่า', 58, 59, 1.6, 1.6, 7],
].map(f));
/** ทางในเมืองส่วนที่ผังย่อยยังไม่มี [กว้าง, จุด...] พิกัดเมือง */
export const VALLEY_STREETS = f([
  [1.7, [65, 25], [64, 30], [65, 35], [68, 37]], [1.4, [61, 20], [61, 14], [66, 10]], [2, [41, 35], [40, 38], [40, 40]], [1.8, [40, 52], [40, 54], [47, 57], [56, 57]], [3.6, [48, 25], [65, 25]],
].map(f));

export const VALLEY_TEXT = f({ live: 'ประตูเมืองเปิดอยู่ ออกไปทางตะวันตกแล้วเดินลงใต้คือทุ่งหญ้า เตรียมไม้กับไม้ขีดก่อนค่ำ', hello: 'แผนที่ใหญ่ขั้นแรก พื้นยังเปล่าอยู่ ม้ารออยู่ข้างหลัง ลองเดินดูได้ทุกทาง', fps: 'ภาพ/วิ', edge: 'สุดแผนที่แล้ว' });

/** แผนที่กระดาษ (เมตร) : contour = เส้นชั้นความสูงทุกกี่เมตร · walk ride = รัศมีที่วงเล็กเห็นตอนเดินกับขี่ม้า · pixels = ความละเอียดวงเล็ก */
export const VALLEY_MAP = f({
  low: '#D9C68C', high: '#A98C62', top: 120, contour: 10, line: 0.86, shade: 0.55, water: '#6F9FA3', road: '#8A5E34', edge: '#EAD9A6', ink: '#4A331C', stone: '#CFC7B4', blank: '#C4A871', tree: '#5F7340A0', me: '#C8402D',
  dam: f([f([-125, 66]), f([98, 80])]), walk: 95, ride: 165, pixels: 320, apart: 34, north: 'น', horse: 'ม้า', here: 'คุณอยู่ที่นี่', fold: 'พับเก็บ', open: 'กางแผนที่',
});

/**
 * ป่า (ระยะในรายการเขตเป็นเมตร) : gap = ช่องละหนึ่งต้น (หน่วยเกม) · hill grove = ความทึบบนเนินกับในที่ราบ · hillFrom pineFrom = ช่วงความสูงที่เริ่มเป็นป่าเนิน / เป็นสน
 * dense open = เขตทึบและเขตโล่ง { d ความทึบ, r, soft } · keep bank = เว้นจากขอบทางและน้ำ · near = ระยะที่เป็นโมเดลจริง (จอคอม / จอสัมผัส) · fade = ช่วงสลับเป็นภาพ · shadow = ทอดเงาในระยะนี้ · shy = ภาพไกลไม่โผล่ชิดกล้อง
 */
export const VALLEY_TREES = f({
  seed: 91, gap: 2.5, hill: 0.62, grove: 0.5, hillFrom: f([7, 17]), pineFrom: f([10, 24]), keep: 0.9, bank: 1.2, steep: 0.95, size: f([0.8, 1.18]),
  town: f([-122, 222, 92, 384]), townSoft: 6,
  dense: f([f({ x: -335, z: 95, r: 85, soft: 45, d: 0.82 })]),
  open: f([
    f({ x: -232, z: 402, r: 88, soft: 30, d: 0.03 }), f({ x: -175, z: 208, r: 40, soft: 25, d: 0 }), f({ x: -420, z: 440, r: 42, soft: 25, d: 0.02 }), f({ x: -95, z: 452, r: 26, soft: 18, d: 0 }), f({ x: 150, z: 435, r: 45, soft: 25, d: 0.02 }),
    f({ x: 430, z: 235, r: 24, soft: 20, d: 0.02 }), f({ x: -285, z: -90, r: 34, soft: 20, d: 0.02 }), f({ x: -30, z: 165, r: 62, soft: 30, d: 0.05 }), f({ x: -5, z: 72, r: 90, soft: 25, d: 0.12 }), f({ x: -330, z: 110, r: 12, soft: 8, d: 0 }),
  ]),
  kinds: f({
    pine_l: f({ file: 'wood_pine_l', h: 18, r: 0.2, tint: 1, leaf: 'pine' }), pine_m: f({ file: 'wood_pine_m', h: 13, r: 0.16, tint: 1, leaf: 'pine' }), pine_s: f({ file: 'wood_pine_s', h: 7, r: 0.12, tint: 1, leaf: 'pine' }),
    oak_l: f({ file: 'wood_oak_l', h: 15, r: 0.22, tint: 1, leaf: 'oak' }), oak_m: f({ file: 'wood_oak_m', h: 11, r: 0.17, tint: 1, leaf: 'oak' }), oak_s: f({ file: 'wood_oak_s', h: 6, r: 0.12, tint: 1, leaf: 'oak' }),
    birch: f({ file: 'tg_birch_m_mid', h: 11, r: 0.14, tint: 1, leaf: 'birch' }), dead: f({ file: 'wood_dead', h: 9, r: 0.14, tint: 1 }),
    ash_l: f({ file: 'tg_ash_l_mid', h: 15, r: 0.2, tint: 1, leaf: 'ash' }), ash_m: f({ file: 'tg_ash_m_mid', h: 11, r: 0.16, tint: 1, leaf: 'ash' }), ash_s: f({ file: 'tg_ash_s_mid', h: 5.5, r: 0.12, tint: 1, leaf: 'ash' }),
    spruce: f({ file: 'forest_spruce', h: 12, r: 0.15, tint: 1, leaf: 'pine' }), scrub: f({ file: 'forest_scrub', h: 2.1, r: 0.12, tint: 1, leaf: 'scrub' }),
    willow: f({ file: 'vt_willow_m', h: 10, r: 0.2, tint: 1, leaf: 'willow' }), maple: f({ file: 'vt_maple_m', h: 12, r: 0.2, tint: 1, leaf: 'maple' }), oak_b: f({ file: 'vt_oak_b', h: 12, r: 0.24, tint: 1, leaf: 'maple' }), birch_b: f({ file: 'vt_birch_b', h: 9, r: 0.13, tint: 1, leaf: 'birch' }),
    hazel: f({ file: 'vt_hazel_bush', h: 2.3, r: 0.12, tint: 1, leaf: 'hazel' }), berry: f({ file: 'vt_berry_bush', h: 1.3, r: 0.08, tint: 1, leaf: 'hazel' }), fern: f({ file: 'vt_fern', h: 0.75, r: 0, tint: 1 }),
  }),
  mix: f({
    pine: f([f(['pine_s', 0.2]), f(['pine_m', 0.44]), f(['pine_l', 0.3]), f(['dead', 0.03]), f(['birch', 0.03])]),
    broad: f([f(['oak_s', 0.24]), f(['birch', 0.24]), f(['oak_m', 0.34]), f(['oak_l', 0.14]), f(['pine_m', 0.04])]),
    wet: f([f(['birch', 0.62]), f(['oak_s', 0.38])]),
  }),
  cap: 420, near: f({ mouse: 26, touch: 16 }), fade: 4, shadow: 13, shy: f([5, 9]), farLight: 1, atlas: f({ w: 128, h: 160, turns: 8, light: 1, bleed: '#3c4a28' }),
});
/** ฟ้าและเนินไกล : rings = [ออกจากขอบพื้น, ยกสูง] · sides = ช่องต่อด้านอย่างน้อย · span = ช่องยาวไม่เกิน · woods = ต้นต่อพื้นที่ · bare = เนินช่วงที่โล่ง */
export const VALLEY_SKY = f({ top: '#6FA3C7', cloud: '#F6F4EC', hills: '#5F7446', radius: 800, sides: 28, span: 20, seed: 17, woods: 0.02, bare: 0.36, tall: f([6, 10]), rings: f([f([0, 0]), f([40, 4]), f([110, 15]), f([210, 36]), f([330, 52]), f([430, 0])]) });
