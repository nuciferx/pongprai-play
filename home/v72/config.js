// config.js — ค่าคงที่ของที่ดินผืนแรก : ขนาด ของ ข้อความ ตัวเลข (ที่เดียว)
// ตารางที่ครอบด้วย tuned() ผู้เล่นปรับได้จากหน้า tools/tune.html (รายการอยู่ที่ tuneSchema.js)
import { COOKED } from './configCooking.js';
import { tuned } from './tune.js';
export const LAND = Object.freeze({ seed: 7, n: 17, side: 2, half: 17, plot: 12, waterY: -0.3 });
// ความสูงและความกว้างเทียบกับโมเดลป่าที่ปรับความสูงไว้ประมาณหนึ่งหน่วย
export const FOREST = Object.freeze({
  lowChance: 0.19, broadChance: 0.42,
  tree: { base: 2, range: 1.25, sink: 0.11 },
  shrub: { base: 0.42, range: 0.65, sink: 0.08 },
  models: {
    fir: [
      { file: 'forest_spruce.glb', weight: 0.56, width: 0.94, height: 1 },
      { file: 'forest_pine.glb', weight: 0.44, width: 1, height: 1.06 },
    ],
    broad: [
      { file: 'forest_oak.glb', weight: 0.55, width: 0.82, height: 0.92 },
      { file: 'forest_birch.glb', weight: 0.45, width: 0.92, height: 1 },
    ],
    low: [{ file: 'forest_scrub.glb', weight: 1, width: 1, height: 1 }],
  },
});

export const PLACE = Object.freeze({
  house: { x: -4.6, z: -5.4, w: 3.55, d: 3.03, yaw: 0 },   // ขนาดรวมชายคาของ bl_home/home_interior.glb (7.7 × 6.6 ม.) · yaw ได้เฉพาะทีละ 90° (walkIn.js)
  pump: { x: -0.6, z: -8.2 },
  shed: { x: -9.4, z: -0.6, w: 1.99, d: 2.14, yaw: Math.PI / 2 },   // รวมชายคาของ bl_shed/shed_interior.glb (4.32 × 4.65 ม.) ประตูหัน +x
  fire: { x: -3.4, z: -0.9 },
  car: { x: 8.2, z: -1.4 },
  pond: { x: 7.4, z: 7.2, r: 3.4 },
  gate: { x: 12, z: 1.6 },
  bed: { x: -0.3, z: -2.65, w: 4, d: 3.2 },   // กรอบรวมของแปลงปลูก 4 ผืน (ผังแปลงอยู่ที่ BED)
  start: { x: -3.2, z: -2.6 },
});
/** แปลงปลูก 4 ผืน (2×2) ตรงกับ bl_beds/farm_beds.glb : ขนาดแปลง ทางคั่น และจุดปลูกบนสันร่อง [x,y,z] ต่อแปลง (6 จุด) · ศูนย์กลางแปลงคิดจาก PLACE.bed */
export const BED = Object.freeze({
  cols: 2, rows: 2, w: 1.8, d: 1.4, gap: 0.4,
  site: Object.freeze(Array.from({ length: 6 }, (_, i) => Object.freeze([(i % 3 - 1) * 0.52, 0.127, i < 3 ? -0.28 : 0.28]))),
});
/** สวนที่ผู้เล่นจัดเอง (DESIGN_garden.md) : วางแปลงทีละแปลง ไม้ผล ระบบน้ำ · ระยะเป็นเมตร */
export const GARDEN = tuned('GARDEN', {
  grid: 0.25, cell: 0.5, bedMax: 8, turn: Math.PI / 2,
  clear: Object.freeze({ house: 0.5, path: 0.8, pond: 1.5, prop: 1.5, tree: 1, bed: 0.4, rock: 0.5, yard: 0.15 }),
  fruit: Object.freeze({ apple: { spacing: 4, canopy: 1.4, trunk: 0.15 }, orange: { spacing: 3.5, canopy: 1.2, trunk: 0.12 } }),
  growDays: Object.freeze([0, 1, 3, 5, 7, 10]), refruit: 3,
  /** ขุดแปลง : ถางหญ้า 3 แถบ แล้วยกสัน 3 สัน · pitch = ระยะแถบ (ตรงสันร่อง BED.site) · standOff = ยืนห่างขอบแปลง */
  dig: Object.freeze({ strips: 3, pitch: 0.52, standOff: 0.6, wells: 6,
    clear: Object.freeze({ anim: 'reap', ms: 1600, fiber: 1 }), ridge: Object.freeze({ anim: 'hoe2', ms: 2200 }) }),
  water: Object.freeze({ pump: { x: 4.5, z: 4.5 }, tankLitres: 64, tankHeight: 2, pipeLength: 1.5, holeLitres: 1, canLitres: 8, reach: 12 }),
});
/** ทางเดินจากหน้าบ้านถึงประตูรั้ว และต่อออกไปนอกที่ดิน */
export const PATH = Object.freeze([[-4.6, -3.2], [-3.6, -0.2], [0, 1.4], [4, 1.1], [8, 1.5], [12, 1.6], [17, 1.1]]);
export const TREES = Object.freeze([[-8.6, 5.6], [-6, 7.4], [-9.4, 8.8], [-5.4, 4.4]]);

/** ช่องหนึ่งของตารางอาหารสุก (configCooking.js) → { [id]: ค่า } */
const cookedOf = (key) => Object.fromEntries(Object.entries(COOKED).map(([id, c]) => [id, c[key]]));
export const ITEM = Object.freeze({
  wood: 'ไม้', twig: 'ไม้ท่อนเล็ก', pole: 'ลำไม้ยาว', stone: 'หิน', fiber: 'หญ้าแห้ง', resin: 'ยางไม้', torch: 'คบเพลิง', bean: 'ถั่ว', tuber: 'มัน', orange: 'ส้ม', beanSeed: 'เมล็ดถั่ว', tuberSeed: 'หัวพันธุ์มัน', mushroom: 'เห็ด', herb: 'ผักป่า',
  ammo_pistol: 'กระสุนปืนสั้น', ammo_shell: 'ลูกซอง', arrow: 'ลูกธนู', bolt: 'ลูกดอก',
  scrap: 'เศษเหล็ก', blade: 'แหนบรถเก่า', rubber: 'ยางเก่า', copper_wire: 'สายทองแดง', plank: 'ไม้กระดาน', rope: 'เชือก', pipe: 'ท่อน้ำ', valve: 'วาล์ว', crank: 'มือหมุน', belt: 'สายพาน', gear: 'เฟือง', alternator: 'ไดชาร์จ', ration: 'ห่อเสบียง', meat: 'เนื้อดิบ', fish: 'ปลา', feather: 'ขนไก่ป่า', hide: 'หนังกวาง', cloth: 'ผ้าเก่า', rabbit: 'กระต่ายทั้งตัว', ...cookedOf('name'),
});
/** หมวดในกระเป๋า (เรียงตามนี้) */
export const BAG = Object.freeze([
  { name: 'อาหารและเมล็ด', ids: ['bean', 'tuber', 'orange', 'mushroom', 'herb', 'meat', 'fish', ...Object.keys(COOKED), 'ration', 'beanSeed', 'tuberSeed'] },
  { name: 'วัสดุ', ids: ['wood', 'twig', 'pole', 'stone', 'fiber', 'resin', 'torch', 'scrap', 'blade', 'cloth', 'rubber', 'copper_wire'] },
  { name: 'กระสุน', ids: ['ammo_pistol', 'ammo_shell', 'arrow', 'bolt'] },
  { name: 'ของจากสัตว์', ids: ['rabbit', 'feather', 'hide'] },
  { name: 'อะไหล่', ids: ['plank', 'rope', 'pipe', 'crank', 'belt', 'valve', 'gear', 'alternator'] },
]);
export const CROP_SIZE = Object.freeze({ bean: 1.05, tuber: 1.9, orange: 1.75 });
export const CROP = tuned('CROP', { bean: { seed: 'beanSeed', model: 'crop_beans', yield: 3 }, tuber: { seed: 'tuberSeed', model: 'crop_tubers', yield: 2 } });
export const RULE = tuned('RULE', { reach: 1.25, cutReach: 0.95, canFull: 8, ripe: 4, growPerNight: 2, houseWood: 8, houseStone: 5, weedsGoal: 15, plantGoal: 6, walk: 1.2, run: 1.8, weedSlow: 0.72, dayMinPerSec: 2.6, dawn: 360, late: 1320, save: 'pongprai-farm-v1' });

/* ---------- เครื่องจักร อะไหล่ โต๊ะช่าง ---------- */
/** site = แผนที่ที่เครื่องตั้งอยู่ · needs = อะไหล่ทีละช่อง (ชื่อซ้ำได้) · note = บอกตอนตรวจ · goal = ข้อความเป้าหมาย */
export const MACHINE = Object.freeze({
  pump: { site: 'home', name: 'เครื่องสูบน้ำ', needs: ['pipe', 'pipe', 'valve', 'crank'], note: 'ท่อแตก มือหมุนหาย วาล์วถูกถอดไป ที่ปั๊มน้ำมันเก่าน่าจะมีวาล์ว' },
  mill: { site: 'mill', name: 'กังหันน้ำ', needs: ['plank', 'plank', 'gear', 'rope'], note: 'ใบพายผุหลุดไปสองใบ เฟืองหาย เชือกรั้งเพลาขาด' },
  generator: { site: 'garage', name: 'เครื่องปั่นไฟ', needs: ['alternator', 'crank', 'belt', 'copper_wire'], note: 'แท่นมือหมุนยังดี ต้องมีไดชาร์จ สายพาน และสายไฟ' },
  // extra = ไม่นับในเงื่อนไขจบต้นแบบ · go = ชื่อปุ่มตอนติดเครื่อง
  gate_road: { site: 'gate', extra: true, name: 'ทางเกวียนไม้', go: 'ตอกหมุดปูทาง', needs: ['plank', 'plank', 'plank', 'rope'], note: 'หล่มโคลนลึกจนล้อเกวียนจม ต้องปูไม้กระดานสามช่วงแล้วมัดเชือกยึดหมอนไม้' },
  market_well: { site: 'market', extra: true, name: 'รอกบ่อหิน', go: 'ผูกรอกตักน้ำ', needs: ['plank', 'rope', 'crank'], note: 'คานไม้เหนือบ่อผุ เชือกรอกขาด และมือหมุนหลุดหาย ตักน้ำขึ้นมาไม่ได้' },
  gate_rail: { site: 'gate', extra: true, name: 'รางเพาะชำ', go: 'เปิดน้ำเข้ารางเพาะชำ', needs: ['pipe', 'pipe', 'plank', 'rope'], note: 'ท่อส่งน้ำเข้ารางแตกสองท่อน แผ่นรองรางผุ และเชือกรั้งรางขาด' },
});
/** ของรางวัลแผนที่ประตูเมือง : ตอนซ่อมเสร็จ และถาดเพาะชำรายวัน */
export const GATE_REWARD = Object.freeze({
  road: { ration: 1 }, rail: { beanSeed: 3, tuberSeed: 2, orange: 2 }, tray: { beanSeed: 2, orange: 1 },
});
/** อะไหล่หาได้ที่ไหน · ท่าตอนใส่ */
export const PART = Object.freeze({
  pipe: { from: 'ทำได้ที่โต๊ะช่าง', anim: 'hammer', tool: 'tool_hammer' },
  valve: { from: 'น่าจะมีที่ปั๊มน้ำมันเก่า', anim: 'craft', tool: null },
  crank: { from: 'ทำได้ที่โต๊ะช่าง', anim: 'hammer', tool: 'tool_hammer' },
  plank: { from: 'ทำได้ที่โต๊ะช่าง', anim: 'hammer', tool: 'tool_hammer' },
  gear: { from: 'น่าจะตกอยู่ในโรงสี', anim: 'hammer', tool: 'tool_hammer' },
  rope: { from: 'ทำได้ที่โต๊ะช่าง', anim: 'craft', tool: null },
  alternator: { from: 'ถอดได้จากรถในอู่ที่ปั๊มเก่า', anim: 'craft', tool: null },
  belt: { from: 'ทำได้ที่โต๊ะช่าง', anim: 'craft', tool: null },
  copper_wire: { from: 'แกะได้จากรถเก่า', anim: 'craft', tool: null },
});
/** สูตรโต๊ะช่างในโรงเก็บของ : out = ได้อะไรกี่ชิ้น · use = ใช้อะไร */
export const RECIPE = Object.freeze([
  { out: ['plank', 2], use: { wood: 1 } },
  { out: ['rope', 1], use: { fiber: 3 } },
  { out: ['crank', 1], use: { scrap: 1, wood: 1 } },
  { out: ['pipe', 1], use: { scrap: 1, resin: 1 } },
  { out: ['belt', 1], use: { rubber: 1, fiber: 2 } },
]);
/** ถอดรถเก่าในที่ดินได้อะไร */
export const STRIP = Object.freeze({ rubber: 1, scrap: 2, copper_wire: 1 });
/** ms = เวลาท่าทาง · boot = วินาทีติดเครื่องครั้งแรก (ครั้งต่อไป quick) · hopper = ใส่ของในโรงสีได้กี่ชิ้น · late = ดึกสุดเมื่อมีไฟฟ้า */
export const WORK = Object.freeze({ inspect: 1800, fit: 1500, start: 1300, strip: 2200, craft: 1400, boot: 3.2, quick: 0.8, hopper: 6, late: 1440 });
/** แผนที่ปลายทางจากประตูฟาร์ม · site = เปิดด้วย siteMain.js กับ <id>Site.js · note = บอกในการ์ดเลือกทาง */
export const SITES = Object.freeze({
  forest: { name: 'ป่าตะวันออก', caption: 'เดินเข้าป่า…', note: 'เศษเหล็ก ยางไม้ เห็ด' },
  hunting: { name: 'ทุ่งรอยเท้า', caption: 'เดินไปทุ่งรอยเท้า…', note: 'ย่องล่ากระต่าย ตกปลา เก็บผักป่าและเห็ด', site: true },
  garage: { name: 'ปั๊มน้ำมันเก่า', caption: 'เดินตามถนนเก่าไปปั๊มน้ำมัน…', note: 'อู่ซ่อมรถ อะไหล่เยอะ', site: true },
  mill: { name: 'โรงสีริมน้ำ', caption: 'เดินลงเนินไปโรงสีริมน้ำ…', note: 'กังหันน้ำ หินโม่', site: true },
  gate: { name: 'ประตูเมือง Ravenmouth', caption: 'เดินตามทางเกวียนฝ่าแนวสนไป Ravenmouth…', note: 'ลานหน้าประตูตะวันตก', site: true },
  market: { name: 'ตลาด Ravenmouth', caption: 'เดินผ่านประตูตะวันตกเข้าตลาด Ravenmouth…', note: 'ตลาดและเนินไร่ในกำแพง', site: true, hidden: true },   // hidden = ไม่ขึ้นการ์ด "จะไปไหน" ที่ฟาร์ม · เข้าทางประตูเมืองเท่านั้น
  valley: { name: 'หุบเขื่อน', caption: 'กำลังเปิดแผนที่ใหญ่…', note: 'แผนที่ใหญ่ขั้นแรก (ทดลองเดิน · เปิดด้วยลิงก์ ?ch=1&map=valley)', site: true, hidden: true },
  wild: { name: 'แผนที่สุ่ม', caption: 'กำลังปั้นแผนที่…', note: 'ห้องทดลองแผนที่สุ่ม (เปิดด้วยลิงก์ ?ch=1&map=wild&seed=เลข)', site: true, hidden: true },
});
/** แผนที่ที่เลือกจากประตูฟาร์มได้ */
export const SITE_CARDS = Object.freeze(Object.keys(SITES).filter((id) => !SITES[id].hidden));

/* ---------- ชุดของตัวเรา (เปลี่ยนได้ที่บ้าน) ---------- */
/** model = คีย์ใน art.bl_hero · หัวและผมเหมือนกันทุกชุด */
export const OUTFIT = Object.freeze({
  scavenger: { name: 'ชุดคนเก็บซาก', note: 'เสื้อคลุมฮู้ดปะชุน', model: 'hero_scavenger' },
  farmer: { name: 'ชุดชาวไร่', note: 'เอี๊ยมกับหมวกปีก', model: 'hero_farmer' },
  mechanic: { name: 'ชุดช่าง', note: 'ชุดหมีเปื้อนน้ำมัน เข็มขัดเครื่องมือ', model: 'hero_mechanic' },
});

/** ไฟล์ผิว+กระดูก+ท่าของตัวเรา · ?hero=<คีย์> เลือก (ไม่ใส่ = base) · fx = ตัวที่ปั้นด้วย Effigy แปลงด้วย tools/sculpt/effigy_to_skin.py (ทุกชุดใช้ตัวเดียวกัน) */
export const HERO_SKIN = Object.freeze({ param: 'hero', base: 'hero_skin4.json', frame: 'hero_frame.json', files: Object.freeze({ old: 'hero_skin2.json', fx: 'hero_skin3.json', jacket: 'hero_skin4.json' }), motion: Object.freeze({ 'pp_hero5u.glb': 3, 'pp_hero6.glb': 4, 'pp_v1_coat.glb': 'V1' }), motionOld: 2, fallbackOutfit: 'default' });   // ตัวหลัก = คนเก็บซากแจ็กเก็ตช่างเขียว ไม่มีฮู้ด (Effigy pp_hero6) · ?hero=fx = ตัวฮู้ด · ?hero=old = ตัวเดิมสามชุด · motion = เลขชุดไฟล์ท่าเสริม hero_<ชุด>N.json ตาม glb ต้นทาง
export const HAND = Object.freeze({ relax: 0.25, run: 0.8, hold: 1, work: 0.45, speed: 8 });

/* ---------- ป่าผืนแรก (ช่องทางตะวันออกของที่ดิน) ---------- */
export const WOODS = Object.freeze({ seed: 11, n: 21, side: 2, half: 21, waterY: -0.38, east: 15.6 });
export const SPOT = Object.freeze({
  enter: { x: -18.2, z: 1.3 },                         // ทางกลับบ้าน (ขอบตะวันตก)
  deep: { x: 16.6, z: 1.9 },                           // ต้นไม้ล้มขวางทางไปป่าลึก
  station: { x: 8.6, z: -10.6, w: 4.2, d: 3.4 },       // สถานีร้าง ประตูหัน +z
  bridge: { x: -4, z: -0.9, len: 3.8, y: 0.16 },       // ขอนไม้ข้ามลำธาร วางตามแกน x
  grove: { x: -11, z: -9, r: 3.4 },                    // ดงเห็ดรอบต้นไม้ใหญ่
  meadow: { x: 2.2, z: 9, r: 4.4 },                    // ลานผักป่ากลางแดด
});
export const TRAIL = Object.freeze([[-23, 1.2], [-14, 2.4], [-8, 0.2], [-4, -0.9], [0, -1.8], [5, -1], [9, 2], [14, 1.6], [23, 2]]);
export const SPUR = Object.freeze([[5, -1], [7, -4.6], [8.6, -8.6]]);
export const STREAM = Object.freeze([[-6.5, -23], [-5, -13], [-3.2, -6], [-4, -0.9], [-5.2, 5], [-3, 12], [-4.6, 23]]);
/** ต้นไม้จริงในป่า (TreeGen · forestStand.js ผัง · forestStandView.js ภาพ) : ขนาดวัดจาก bounding box ของ glb ใน treegen/
 *  h = สูง ม. · w = กว้างพุ่ม ม. · dia = เส้นผ่านศูนย์กลางลำต้นประมาณ ซม. (ประมาณจากโมเดล ใช้ตัดสินตัดต้นไม้รอบหน้า) · max = จำนวนสูงสุดในป่า
 *  far = โมเดลเบาตอนอยู่ไกล (ปรับขนาดให้เท่าต้นเต็ม) · group = pine (สนและต้นเรียว ป่าทางใต้) | broad (ไม้ใบกว้าง ทางเหนือ) */
export const STAND = Object.freeze({
  // ระยะใช้โมเดลเต็มอยู่ที่ QUALITY.*.near
  see: 4.2, seeLow: -1,                                // รัศมีอุโมงค์มองทะลุพุ่มระหว่างกล้องกับตัวเรา (ม.) · ส่วนที่สูงกว่าเท้า+seeLow เท่านี้โปร่ง (ติดลบ = โปร่งหมดแม้กิ่งที่ห้อยถึงพื้น)
  sink: 0.05, scale: [0.88, 1.16], tint: [0.86, 1.14],
  gap: { pine: 0.55, broad: 0.38 },                     // ระยะระหว่างลำต้น = สัดส่วนนี้ × กว้างพุ่มเฉลี่ยของสองต้น (ไม้ใบกว้างพุ่มซ้อนกันได้)
  pad: { trail: 1.1, stream: 1.5, station: 1.4, enter: 6, meadow: 0.3, grove: 0.25, deep: 2.2, trunk: 0.7, edge: 1.6 },   // เว้นจากแนวทาง ลำธาร สถานี ทางเข้า ลานผัก ดงเห็ด ต้นล้ม ลำต้นชนกัน ขอบแผนที่
  cross: 0.1,                                          // โอกาสที่ต้นไม้ผิดเขตโผล่แซม (สนทางเหนือ ไม้ใบกว้างทางใต้)
  southZ: -8,                                          // ใต้เส้นนี้เป็นป่าสน
  old: { file: 'banyan_c', h: 8, w: 13, dia: 120, r: 0.9 },   // ไทรย้อยต้นเดียวกลางดงเห็ด (SPOT.grove)
  species: Object.freeze([
    { id: 'oak_l', file: 'tg_oak_l', far: 'tg_oak_l_mid', group: 'broad', size: 'l', h: 16, w: 17, dia: 100, max: 2 },
    { id: 'oak_m', file: 'tg_oak_m', far: 'tg_oak_m_mid', group: 'broad', size: 'm', h: 11, w: 14, dia: 70, max: 3 },
    { id: 'oak_s', file: 'tg_oak_s', far: 'tg_oak_s_mid', group: 'broad', size: 's', h: 6, w: 10, dia: 45, max: 3 },
    { id: 'ash_l', file: 'tg_ash_l', far: 'tg_ash_l_mid', group: 'broad', size: 'l', h: 17, w: 15.6, dia: 50, max: 1 },
    { id: 'ash_m', file: 'tg_ash_m', far: 'tg_ash_m_mid', group: 'broad', size: 'm', h: 11, w: 11.5, dia: 28, max: 3 },
    { id: 'ash_s', file: 'tg_ash_s', far: 'tg_ash_s_mid', group: 'broad', size: 's', h: 6, w: 8, dia: 14, max: 3 },
    { id: 'birch_l', file: 'tg_birch_l', far: 'tg_birch_l_mid', group: 'broad', size: 'l', h: 16, w: 7.6, dia: 45, max: 3 },
    { id: 'birch_m', file: 'tg_birch_m', far: 'tg_birch_m_mid', group: 'broad', size: 'm', h: 11, w: 6, dia: 35, max: 4 },
    { id: 'birch_s', file: 'tg_birch_s', far: 'tg_birch_s_mid', group: 'broad', size: 's', h: 6, w: 4.5, dia: 25, max: 4 },
    { id: 'pine', file: 'pine', far: 'forest_pine', group: 'pine', size: 'l', h: 10, w: 9.4, dia: 50, max: 6 },
    { id: 'pendulous', file: 'pine_pendulous', far: 'forest_pine', group: 'pine', size: 'm', h: 9, w: 3.6, dia: 28, max: 9 },
    { id: 'spruce', file: 'spruce', far: 'forest_spruce', group: 'pine', size: 's', h: 6, w: 3.6, dia: 22, max: 18 },
    { id: 'sheoak', file: 'sheoak', far: 'forest_spruce', group: 'pine', size: 's', h: 7, w: 1.9, dia: 15, max: 10 },
  ]),
});
/** ของในป่า : จำนวน · ได้อะไร · งอกใหม่ทุกเช้าไหม */
export const FIND = Object.freeze({
  mushroom: { n: 9, get: 'mushroom', give: 1, regrow: true },
  herb: { n: 7, get: 'herb', give: 1, regrow: true },
  stick: { n: 10, get: 'wood', give: 1, regrow: true },
  scrap: { n: 4, get: 'scrap', give: 1, regrow: false },
});

/* ---------- ความอิ่มกับแรง (ออกแบบใน DESIGN_vitals.md · ตารางการกระทำ × ค่า · เพิ่มค่าใหม่เช่นความอบอุ่น = เพิ่มคอลัมน์) ---------- */
/** ค่าเต็ม 100 · ต่อวินาทีจริง เว้น hunger ที่คิดต่อนาทีในเกม
 *  แรง = เหนื่อยระยะสั้น คืนเร็ว ไม่ทำให้เดินช้า (ADR 0015 ของ pp3) · อิ่มต่ำ → เพดานแรงลดอย่างเดียว */
export const VITAL = tuned('VITAL', {
  max: 100, start: { food: 70, energy: 100, lateT: 0 },
  hunger: 0.045,                                       // ความอิ่มลดต่อนาทีในเกม (ทั้งวันราว 43)
  night: 20,                                           // นอนหนึ่งคืนใช้ความอิ่มไปเท่านี้ · แรงกลับมาเต็ม
  rest: 6, sit: 18, stroll: 2,                         // แรงคืนต่อวินาที : ยืนพัก · นั่งพัก · เดินเบา (แบกไม่เกินพิกัด)
  overDrain: 0.4,                                      // แรงที่เสียต่อวินาทีตอนเดินขณะแบกเกินพิกัด
  hungry: 30, hungryCap: 70,                           // อิ่มต่ำกว่า hungry → แรงเต็มได้แค่ hungryCap
  tired: 25,                                           // แรงต่ำกว่านี้ตัวเราหอบ (ท่า) · ความเร็วลดเมื่อแรงหมดจริง (spent)
  lateGrace: 90,                                       // เลยดึกแล้วยังไม่นอน กี่วินาทีจริงถึงเป็นลม
  faint: { lose: 0.5, hours: 8, food: 15, energy: 70 },// เป็นลม : ของหล่นครึ่งหนึ่ง · เวลาหาย 8 ชม. · ตื่นมาหิว
  carry: 30, heavySlow: 0.35,                          // แบกได้สบาย (กก.) · แบกเกินพิกัดเต็มที่ (×1.5) เดินช้าลงเท่านี้
  pick: 0.8,                                           // เดินเข้าใกล้กองของที่หล่นแค่ไหนถึงเก็บได้
  spent: { slow: 0.45, until: 20 },                    // แรงหมด : เดินได้แค่ slow เท่าของปกติ และเดินอยู่แรงไม่ฟื้น ต้องหยุดยืนหรือนั่งจนแรงกลับถึง until
  runCost: 2, runAgain: 20,                            // วิ่งใช้แรงต่อวินาที (แรงเต็มวิ่งได้ราว 50 วินาที) · แรงหมดตอนวิ่ง → เดินช้า (spent) จนแรงกลับถึง runAgain ถึงวิ่งใหม่ได้ (ไม่เคยช้ากว่าเดิน)
});
/** ท่าตัวเราตามแรง : lean = โน้มตัวตอนยืนหอบ · sway = เซตอนเดิน (เริ่มเมื่อเหนื่อยเกิน swayFrom) · pant = ตัวขยับขึ้นลงตอนหอบ */
export const POSE = Object.freeze({ lean: 0.16, sway: 0.07, swayFrom: 0.6, swayHz: 2.4, pant: 0.012, pantHz: 10 });
/** ข้อความที่ร่างกายบอก (ขึ้นครั้งเดียวต่อครั้งที่เกิด) */
export const BODY_SAY = Object.freeze({
  tired: 'เหนื่อยเกินไป พักก่อนสักครู่',
  hungry: 'ท้องร้องแล้ว หิวจนแรงเต็มได้ไม่ถึงเดิม หาอะไรกินหน่อย',
  winded: 'หอบแล้ว วิ่งต่อไม่ไหว เดินไปก่อน',
  spent: 'หมดแรง ก้าวขาแทบไม่ออก หยุดพักให้แรงกลับมาก่อน',
  late: 'ดึกมากแล้ว ง่วงจนตาจะปิด กลับไปนอนที่บ้านเถอะ',
});
/** แรงที่ใช้ต่อการทำงานหนึ่งครั้ง · งานที่ใช้แรงน้อยทำได้แม้แรงต่ำ (HEAVY ที่แรงไม่พอ = ต้องพักก่อน) */
export const WORK_COST = tuned('WORK_COST', { reap: 3, hoe: 6, hoe2: 6, chop: 10, hammer: 6, pull: 3, transplant: 3, pour: 1, gather: 1, pick: 1, reach: 1, craft: 1 });
/** งานหนัก = ท่าที่ใช้แรงตั้งแต่ 3 ขึ้นไป (ตารางเดียวกับ WORK_COST ไม่ต้องจดซ้ำ) */
export const HEAVY = Object.freeze(Object.keys(WORK_COST).filter((a) => WORK_COST[a] >= 3));
/** น้ำหนักของ (กก.) */
export const WEIGHT = Object.freeze({
  wood: 2, twig: 0.6, pole: 1.2, stone: 3, fiber: 0.3, resin: 0.5, torch: 0.6, bean: 0.2, tuber: 0.5, orange: 0.3, beanSeed: 0.05, tuberSeed: 0.3, mushroom: 0.1, herb: 0.1,
  ammo_pistol: 0.02, ammo_shell: 0.05, arrow: 0.05, bolt: 0.06, scrap: 1.5, blade: 2.5, rubber: 2, copper_wire: 0.5, plank: 1.5, rope: 0.5, pipe: 1.5, valve: 1, crank: 1.5, belt: 0.5, gear: 2, alternator: 4, ration: 0.5, meat: 0.5, fish: 0.4, feather: 0.05, hide: 0.8, cloth: 0.3, rabbit: 1.5, ...cookedOf('kg'),
});
/** กินดิบได้ความอิ่มเท่าไร (ครึ่งหนึ่งของกินสุก · งานทำกับข้าวมาแทนทีหลัง) */
export const RAW_FOOD = Object.freeze({ bean: 8, tuber: 14, orange: 10, mushroom: 6, herb: 5, ration: 40 });
/** ของกินทุกอย่าง (ดิบ + สุก) → อิ่มขึ้นเท่าไร */
export const FOOD = Object.freeze({ ...RAW_FOOD, ...cookedOf('food') });
/** ที่ฝากของ (ลำดับตรงกับ g.store) : 0 = ชั้นในโรงเก็บของ · 1 = ตู้เสบียงในบ้าน · รับของได้ทุกอย่าง แยกกอง ไม่จำกัดจำนวน */
export const STORE = Object.freeze([{ name: 'ชั้นวางของ' }, { name: 'ตู้เสบียง' }]);
/** ของที่ปุ่ม "เก็บทั้งหมด" ข้ามไว้ (เมล็ดติดตัวไว้ปลูก) · แตะเก็บทีละอย่างได้ตามปกติ */
export const KEEP_ON = Object.freeze(['beanSeed', 'tuberSeed']);
/** ของกิน (ใช้แยกกลุ่มในเซฟเก่าที่ฝากรวมกองเดียว) */
export const PANTRY = Object.freeze(['bean', 'tuber', 'orange', 'mushroom', 'herb', 'meat', 'fish', ...Object.keys(COOKED), 'ration']);
/** ฟื้นจากเป็นลมที่ข้างเตียงในบ้าน (ตรงกับ prop_bed ของ home_interior.glb) */
export const REVIVE = Object.freeze({ x: -5.25, z: -5.9, yaw: -Math.PI / 2 });

/** ห้องลองท่า · ค่าแต่ละมุมเป็นมุมหมุน มุมเงย ระยะ และจุดเล็ง (y,z) */
export const LAB = Object.freeze({
  land: {
    arrange: 'จัดสวนตัวอย่าง', missing: 'โหลดต้นไม้สำหรับสวนไม่ครบ',
    garden: [
      { id: 'banyan_c', x: -0.76, z: 7, scale: 0.68, yaw: 3.1 },
      { id: 'oak', x: 3.96, z: 10.57, scale: 0.24, yaw: 4.17 },
      { id: 'apple_orchard', x: 2.3, z: -8.6, scale: 1.03, yaw: 2.18 },
      { id: 'apple_orchard', x: 5.1, z: -8.6, scale: 1.08, yaw: 5.34 },
      { id: 'apple_orchard', x: 2.3, z: -5.7, scale: 0.98, yaw: 0.63 },
      { id: 'apple_orchard', x: 5.1, z: -5.7, scale: 1.04, yaw: 3.27 },
      { id: 'orange', x: 7.9, z: -5.7, scale: 1.07, yaw: 5.72 },
      { id: 'orange', x: 10.5, z: -5.7, scale: 0.95, yaw: 1.59 },
      { id: 'sheoak', x: -7.9, z: -10.94, scale: 0.82, yaw: 3.76 },
      { id: 'sheoak', x: -5.6, z: -10.94, scale: 0.94, yaw: 2.13 },
      { id: 'sheoak', x: -3.3, z: -10.94, scale: 0.87, yaw: 5.62 },
      { id: 'sheoak', x: -1, z: -10.94, scale: 1, yaw: 0.35 },
      { id: 'sheoak', x: 1.3, z: -10.94, scale: 0.9, yaw: 4.56 },
      { id: 'sheoak', x: 4.3, z: -10.94, scale: 0.81, yaw: 1.07 },
      { id: 'spruce', x: 7.8, z: -10.65, scale: 0.67, yaw: 1.26 },
      { id: 'spruce', x: 10.43, z: -10.42, scale: 0.78, yaw: 4.29 },
      { id: 'spruce', x: 9.34, z: -8.1, scale: 0.57, yaw: 2.54 },
      { id: 'pine_pendulous', x: -10.38, z: -10.32, scale: 0.79, yaw: 0.72 },
      { id: 'pine_pendulous', x: -10.45, z: -7.54, scale: 0.63, yaw: 5.15 },
    ],
    title: 'ลองวาง', view: [0, 1.1, 59, 0, -0.9, 0, 0.93], turn: 0.45, sun: [10, 22, 12],
    hint: 'แตะพื้นเพื่อปลูก · ลากหมุน · จีบซูม', loading: 'กำลังเปิดที่ดิน…',
    error: 'โหลดที่ดินไม่ได้ ลองเปิดแท็บใหม่', outside: 'แตะพื้นดินในรั้ว',
    tree: 'เลือกต้นไม้', sizes: [1, 1.5, 2], enlarge: 'ขยาย ×', count: 'ต้น · ปิดหน้าแล้วหาย',
    plant: 'ปลูก', remove: 'เอาออก', clear: 'ล้างทั้งหมด', picking: 'แตะของที่วางเพื่อเอาออก',
  },
  garden: {
    file: '../water.json', title: 'จัดสวน', tree: 'ต้นไม้',
    grown: { orange: 'orange', apple: 'apple_orchard' },   // ระยะโตใช้ treegen/<id>_0..5.glb (ต้นไม้ทุกต้นมาจาก TreeGen)
    items: { bed: 'แปลงผัก', orange: 'กล้าส้ม', apple: 'กล้าแอปเปิล', tank: 'ถังน้ำ' },
    rotate: 'หมุน', place: 'วาง', cancel: 'ยกเลิก', rings: 'วงพุ่ม', day: 'วันที่ ',
    reserve: 'จอง', reservable: 'จองได้', gridLabel: 'ตาราง',
    grid: { y: 0.055, opacity: 0.36, line: 0xfff8dc, lineOpacity: 0.32 },
    parts: 'farm_bed_parts.glb', marker: { margin: 0.08 },
    dig: {
      start: 'เริ่มขุด', stop: 'หยุด', ready: 'พร้อมขุด', paused: 'พักขุด', done: 'ขุดเสร็จ', idle: 'จองแปลงก่อน',
      clear: 'ถางแถบ', ridge: 'ยกร่อง', walk: 'เดินไปที่แปลง',
      status: (note, fiber) => `${note} · หญ้าแห้ง ${fiber}`,
    },
    hint: 'แตะพื้นเพื่อดูตำแหน่ง · แตะอีกที่เพื่อย้าย', ready: 'วางได้',
    crank: 'หมุนปั๊ม (กดค้าง)', fill: 'เติมบัว', seconds: 3, tankRadius: 0.5, pumpRadius: 0.45,
    pivot: [0, 0.84, 0.14], depth: 0.39, treeRadius: 0.28, pickRadius: 0.6, weedPad: 0.1,
    route: (note, pipes) => `${note} · ${pipes}`,
    tones: { ok: 0x31ff83, no: 0xff2837, shade: 0xffd21a },
    reasons: {
      fence: 'นอกรั้ว', house: 'ชิดบ้าน', shed: 'ชิดโรงเก็บของ', path: 'ทับทางเดิน',
      pond: 'ใกล้บ่อ', yard: 'ทับของในลาน', rock: 'ทับหินหรือท่อนไม้', tree: 'ชิดต้นไม้',
      bed: 'ชิดแปลงอื่น', shade: 'อยู่ใต้ร่มไม้ผล', full: `แปลงครบ ${GARDEN.bedMax} แล้ว`,
      far: 'ไกลเกินท่อ', taken: 'มีถังแล้ว · เอาถังเดิมออกก่อน',
    },
    beds: ({ count, max }) => `แปลงผัก ${count}/${max}`,
    pipes: ({ pipes, length }) => `ท่อ ${pipes} อัน · ${length.toFixed(1)} ม.`,
    level: n => `น้ำในถัง ${n}/${GARDEN.water.tankLitres} ลิตร · พอรด ${Math.floor(n / GARDEN.water.holeLitres)} หลุม`,
  },
  gardenZoom: [0.08, 180],
  plants: {
    bean: ITEM.bean, tuber: 'หัวมัน', orange: ITEM.orange, apple: 'แอปเปิล', oak: 'โอ๊ก', pine: 'สน',
    apple_orchard: 'แอปเปิลสวน', treegen: 'ต้นไม้ (TreeGen)',
    pine_pendulous: 'สนใบห้อย', spruce: 'สนสปรูซ', sheoak: 'สนริมทาง',
    banyan: 'ไทรย้อย (รุ่นแรก)', banyan_c: 'ไทรย้อย', banyan_g: 'ไทรย้อย (แบบ GPT)',
  },
  plot: {
    file: 'farm_beds.glb', view: [0.32, 0.69, 5.75, 0.2, 0.12], reach: 0.55, start: 4,
    night: 'ข้ามคืน', reset: 'เริ่มแปลงใหม่', empty: 'พร้อมปลูก', picked: 'เก็บแล้ว',
    dry: 'ดินแห้ง', wet: 'ดินเปียก', missed: 'ต้นยังไม่โต เพราะเมื่อวานไม่ได้รดน้ำ',
    hint: 'แตะจุดปลูก · ลากเพื่อหมุน · จีบเพื่อซูม', error: 'โหลดแปลงไม่ได้ แตะเพื่อลองใหม่',
    ring: 0xffe281, loading: 'กำลังโหลดแปลง…', stage: 'ระยะ',
  },
  shelf: {
    file: '../trees.json', treeIds: ['apple', 'oak', 'pine'], person: 'คน 1.75 ม.',
    comparison: {
      folder: '../treegen/',
      extraIds: ['orange', 'apple_orchard', 'pine_pendulous', 'spruce', 'sheoak', 'banyan_c', 'banyan_g', 'banyan'],
      mature: { apple: 5, oak: 3, pine: 3 }, generated: 'TreeGen', local: 'เกม',
    },
    stages: ['ต้นกล้า', 'กิ่งเล็ก', 'ต้นอ่อน', 'โตเต็ม', 'ออกดอก', 'ติดผล'], stump: 'ตอ',
    orange: ['ไม่มีผล', 'มีผล'], all: 'ดูทั้งหมด', hint: 'แตะต้นหรือป้ายเพื่อดูใกล้ ๆ',
    base: 0xb89368, gap: 0.48, depth: 0.12, tilt: 0.16,
  },
  skin: 'jacket', spacing: 0.56, loading: 'กำลังโหลดตัวละคร…', all: 'ทุกคน',
  heroes: [['original', 'เดิม', 'hero_skin.json'], ['base', 'ตัวเดิมสามชุด', HERO_SKIN.files.old], ['fx', 'คนเก็บซากตัวฮู้ด', HERO_SKIN.files.fx], ['jacket', 'คนเก็บซากแจ็กเก็ตช่าง', HERO_SKIN.base]],
  villagers: [
    ['jeff', 'เจฟ'], ['m1_farmer', 'ชาวนา'], ['m2_smith', 'ช่างตีเหล็ก'], ['m3_miller', 'คนโรงสี'],
    ['m4_carpenter', 'ช่างไม้'], ['m5_fisher', 'คนหาปลา'], ['f1_baker', 'คนทำขนมปัง'],
    ['f2_herbalist', 'หมอสมุนไพร'], ['f3_weaver', 'ช่างทอ'], ['f4_shepherd', 'คนเลี้ยงสัตว์'], ['f5_elder', 'ยาย'],
  ],
  hoe: 'tool_hoe2', maxStep: 0.05, pixelRatio: 2,
  poses: { pour: 'รดน้ำ', transplant: 'ปลูก', hoe2: 'พรวน', pull: 'เก็บ', reap: 'ถาง', idle: 'ยืน', walk: 'เดิน', run: 'วิ่ง' },
  speeds: [[1, '1×'], [0.5, '½×'], [0.25, '¼×']],
  views: { front: 'หน้า', side: 'ข้าง', back: 'หลัง', hands: 'ดูมือ' },
  initial: [0.72, 0.27, 2.25, 0.41, 0.1],
  angles: {
    front: [0, 0.16, 2.2, 0.41, 0], side: [Math.PI / 2, 0.16, 2.2, 0.41, 0.16],
    back: [Math.PI, 0.16, 2.2, 0.41, 0], hands: [1.05, 0.36, 1.2, 0.35, 0.24],
  },
  zoom: [0.55, 5], tilt: [0.04, 1.45], tapSlop: 6, drag: 0.008, wheel: 0.001,
  modes: [[true, 'บังคับ'], [false, 'ดูท่า']],
  driveHint: 'แตะพื้นเพื่อเดิน · ลากเพื่อหมุน · จีบเพื่อซูม',
  keyHint: 'คลิกพื้นหรือใช้ WASD · Shift วิ่ง · ลากเพื่อหมุน · ล้อเมาส์เพื่อซูม',
  yard: { distance: 7.5, limit: 10, grass: 0x8db05b, line: 0x75994c, axis: 0x587d3c, fog: [14, 30] },
  floor: 0xdce5d3, sky: 0xbcd7d2,
  pause: 'หยุด', play: 'เล่น', error: 'โหลดตัวละครไม่ได้',
});
export * from './configWood.js';   // ค่าคงที่ของไม้ (ที่เดียว)

// คุณภาพภาพ 3 ระดับ (quality.js เลือก · หน้าตั้งค่าเปลี่ยน) · ratio = เพดานความคมต่อพิกเซลจอ · shadow = ขนาดแผนที่เงา (0 = ปิดเงา)
// near = ต้นไม้ในป่าใกล้กว่านี้ใช้โมเดลเต็ม (หน่วยเกม) · blades = จำนวนใบต่อกอหญ้า (หญ้าขึ้นเต็มแผนที่ทุกระดับ) · auto = จอสัมผัสเริ่มที่กลาง จอเมาส์เริ่มที่สูง
export const QUALITY = Object.freeze({
  key: 'pongprai-quality-v1', order: ['high', 'mid', 'low'], touch: 'mid', mouse: 'high',
  high: Object.freeze({ name: 'สูง', note: 'คมที่สุด เงานุ่ม หญ้าแน่น', ratio: 2, aa: true, shadow: 2048, near: 15, blades: 36 }),
  mid: Object.freeze({ name: 'กลาง', note: 'สมดุล เหมาะกับมือถือส่วนใหญ่', ratio: 1.5, aa: true, shadow: 1024, near: 9, blades: 22 }),
  low: Object.freeze({ name: 'ต่ำ', note: 'ลื่นที่สุด ไม่มีเงา หญ้าใบน้อย', ratio: 1, aa: false, shadow: 0, near: 5, blades: 14 }),
});

// หญ้าแบบกอ 3 มิติ (แบบหลักของป่า · forestGrassGeo.js) · ?grass=cards = แผ่นภาพเดิม · ?grass=mix = พงผสม (เก็บไว้ใช้ในทุ่งล่าสัตว์)
// ใบละ (2×segments−1) สามเหลี่ยม · width = ความกว้างโคนใบ · foot = รัศมีโคนกระจาย · reach = ใบโน้มออก [ต่ำสุด, สูงสุด] (สัดส่วนของกอ)
// splay/twist = ทิศเอนและหน้าใบเบี่ยงสุ่ม (เรเดียน) · near = วงแหวกรอบตัว [เริ่ม, หมด] · sink = ฝังโคน · plot = ขนาดแปลงที่กล้องคัดวาด (หน่วยเกม) · tint = [ต่ำสุด, ช่วง] · fade = เริ่มย่อกอที่ขอบรัศมี
export const GRASS_LOOK = Object.freeze({ param: 'grass', cards: 'cards', blades: 36, segments: 2, width: 0.07, foot: 0.3, reach: [0.08, 0.3], splay: 0.6, twist: 0.5,
  sway: 0.45, bend: 0.35, near: [0.12, 0.6], sink: 0.035, tint: [0.78, 0.22], plot: 6,
  top: 0.67, wave: 0.32, wobble: 0.3 });   // ยอดสูงสุดราวไหล่ (≈1.45 ม.) · ไล่จาก GRASS.height (เอว) เป็นคลื่นนุ่ม wave ต่อหน่วย + สุ่มรายกอ wobble

// พงผสมสี่ชนิด (ทดลอง · ?grass=mix · forestFlora.js สุ่มชนิด/ความสูง · floraGeo.js ปั้นกอ)
// patch = ขนาดหย่อม (หน่วยเกม ≈ 4.8 ม.) · mix = สัดส่วนหย่อม · tall = [เมตร, น้ำหนัก] · bank = ระยะลำธารที่กกขึ้น
// stray = โอกาสหญ้าแซม · odd = โอกาสต้นสูงต่างจากหย่อม · sway/bend = แรงลมและการแหวกต่อชนิด
export const FLORA = Object.freeze({
  solid: 'mix', metre: 0.46, patch: 2.2, warp: 0.8, stray: 0.12, odd: 0.25, bank: 2.6, bankReed: 0.75, trailM: 0.9, sink: 0.07,
  kinds: ['grass', 'corn', 'cane', 'reed'],
  mix: [['grass', 0.48], ['corn', 0.22], ['cane', 0.22], ['reed', 0.08]],
  tall: {
    grass: [[0.9, 0.55], [1.0, 0.35], [1.2, 0.1]],
    reed: [[1.0, 0.25], [1.2, 0.45], [1.5, 0.3]],
    corn: [[1.5, 0.55], [1.8, 0.45]],
    cane: [[1.2, 0.15], [1.5, 0.35], [1.8, 0.5]],
  },
  sway: { grass: 1, reed: 0.8, cane: 0.5, corn: 0.35 },
  bend: { grass: 1, reed: 0.9, cane: 0.6, corn: 0.6 },
});

export const GHOST = Object.freeze({ color: '#F3E2B3', opacity: 0.45 });   // เงาตัวเราเมื่อถูกพงหรือลำต้นบัง (heroGhost.js)

export const GRASS = tuned('GRASS', {
  height: 0.46, cell: 0.5,   // height เป็นหน่วยเกม (1 ม. = 0.46) · 0.46 ≈ 1 ม. สูงราวเอว
  regrowDays: 5, swath: 1, stepLen: 2, pathBonus: 1, trailThin: 0.8,
  trailWidth: 1, radius: 12, reap: { anim: GARDEN.dig.clear.anim, tool: 'tool_sickle', ms: 520 },
});
