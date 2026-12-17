/**
 * gameDb.js — ตารางเกมและค่าสมดุลทั้งหมดของ "หมู่บ้านมีชีวิต" (ที่เดียวของโปรเจกต์)
 * ข้อมูลล้วน ไม่มีฟังก์ชัน · กลไกที่อ่านตารางเหล่านี้อธิบายใน docs/settlers/DESIGN.md
 * หน่วยเวลา : ...Min = นาทีในเกม · ...Hours = ชั่วโมงในเกม · ...Days = วันในเกม · 1 tick = GAME_META.minutesPerTick
 * หน่วยอาหาร : food 1 หน่วย = อาหารของผู้ใหญ่ 1 คน 1 วัน
 */

export const GAME_META = {
  version: '3.1.0-work-zones',
  mode: 'offline-deterministic',
  aiEnabled: false,
  minutesPerTick: 5,
  ticksPerDay: 288,
  daysPerSeason: 3,
  seasonsPerYear: 4,
  realSecPerDay: 240,        // ที่ความเร็ว ×1 · ใช้ใน ui เท่านั้น (sim ไม่อ่านเวลาจริง)
  speeds: [0, 1, 2, 4, 8],   // 0 = หยุด · ×8 = ปีละราว 6 นาที
  autosaveSec: 30,           // เซฟอัตโนมัติทุกกี่วินาทีจริงระหว่างเล่น (นอกจากทุกเช้าและตอนออกจากหน้า) · ใช้ใน ui เท่านั้น
};

export const RESOURCES = {
  wood:      { id: 'wood',      name: 'ไม้ / ฟืน',         tier: 1, category: 'raw',       weight: 1 },
  clay:      { id: 'clay',      name: 'ดินเหนียว',         tier: 1, category: 'raw',       weight: 1 },
  stone:     { id: 'stone',     name: 'หิน',              tier: 1, category: 'raw',       weight: 2 },
  food:      { id: 'food',      name: 'อาหาร',            tier: 1, category: 'food',      weight: 1 },
  herb:      { id: 'herb',      name: 'สมุนไพร',          tier: 1, category: 'medicine',  weight: 1 },
  pottery:   { id: 'pottery',   name: 'โอ่งดินเผา',        tier: 1, category: 'crafted',   weight: 1 },
  hide:      { id: 'hide',      name: 'หนังสัตว์',         tier: 2, category: 'raw',       weight: 1 },
  salt:      { id: 'salt',      name: 'เกลือ',            tier: 2, category: 'trade',     weight: 1 },
  copper_ore:{ id: 'copper_ore',name: 'แร่ทองแดง',        tier: 3, category: 'ore',       weight: 2 },
  tin_ore:   { id: 'tin_ore',   name: 'แร่ดีบุก',          tier: 3, category: 'ore',       weight: 2 },
  bronze:    { id: 'bronze',    name: 'โลหะสำริด',        tier: 3, category: 'crafted',   weight: 2 },
  charcoal:  { id: 'charcoal',  name: 'ถ่าน',             tier: 3, category: 'crafted',   weight: 1 },
  leather:   { id: 'leather',   name: 'หนังฟอก',          tier: 2, category: 'crafted',   weight: 1 },
  spear_wood:{ id: 'spear_wood',name: 'หอกไม้/หิน',       tier: 1, category: 'weapon',    weight: 1 },
  spear_brz: { id: 'spear_brz', name: 'หอกสำริด',         tier: 3, category: 'weapon',    weight: 1 },
};

/** ตารางวัน (นาทีของวัน 0–1439 · ไม่มีพักเที่ยงและไม่มีรวมตัวรอบกองไฟตายตัวตั้งแต่ H17) · night ข้ามเที่ยงคืน · แต่ละคนเหลื่อมเวลา ±jitterMin ตาม id */
export const DAILY_PHASES = [
  { id: 'wake',      from: 330,  to: 390,  behavior: 'HOME',     desc: 'ตื่น กินมื้อเช้าที่บ้าน' },
  { id: 'workday',   from: 390,  to: 1260, behavior: 'WORK',     desc: 'ทำงานต่อเนื่อง (H17) : มีงาน = ทำจนงานหมด · ไม่มีงาน = กลับบ้าน กินที่บ้าน · มีงานใหม่ = ออกมาทำอีก · เด็กและผู้สูงอายุอยู่รอบบ้าน' },
  { id: 'night',     from: 1260, to: 330,  behavior: 'SLEEP',    desc: 'กลับที่พักนอน ยกเว้นยามเวรกลางคืน' },
];
/** คบเพลิง : ช่วงมืด fromMin..toMin (นาทีของวัน ข้ามเที่ยงคืน) คนที่ตื่นและกำลังเดินอยู่นอกรัศมีกองไฟที่ติดอยู่ถือคบที่จุดแล้ว (ไม่ใช้ทรัพยากร) · สัตว์ป่าไม่เลือกคนถือคบเป็นเป้าและไม่เดินเข้า scareRadius ช่องรอบตัวเขา */
export const TORCH = { fromMin: 1170, toMin: 330, scareRadius: 1 };
/** แคมป์ : ตั้งแต่ fromMinute คนที่อยู่ช่วงนอนแต่ยังไม่ถึงที่นอนและต้องเดินต่ออีกเกิน maxMinutes (นาทีเกม) หยุดตั้งแคมป์ที่ช่องที่ยืน · อยู่ในรัศมี joinRadius ของแคมป์เดิมเข้าแคมป์นั้น
 *  แคมป์มีกองไฟอัตโนมัติ (ไม่ใช้ไม้) : scareRadius = รัศมีที่สัตว์ป่าไม่เข้า · warmRadius = รัศมีอุ่นของ EXPOSURE · แคมป์หายเมื่อสมาชิกออกหมดตอนเช้า */
export const CAMP = { fromMinute: 1320, maxMinutes: 45, joinRadius: 2, scareRadius: 2, warmRadius: 1 };
export const DAY_RULES = { jitterMin: 20, duskMin: 210,   // duskMin = แสงไล่ลงกี่นาทีก่อนเข้าช่วงนอน (แทนช่วงกองไฟเดิม 17:30–21:00)
   winterWorkEndMin: 990, rainShelter: true };

/** วัย : อายุเป็นปีของตัวคน (ไม่ใช่ปีเกม · เด็กโตเร็ว ดู LIFE.growth) · ageRange ปลายบนของวัยหนึ่ง = ต่ำกว่าปลายล่างของวัยถัดไป
 *  เด็ก : workFromAge = อายุที่เริ่มช่วยงานง่าย (เก็บของชนิดใน works ที่ช่องในรัศมี workRadius ช่องจากจุดรวม · ขนของที่ต้นทางและปลายทางอยู่ในรัศมีนั้น) · carryMult = แบกได้กี่เท่าของผู้ใหญ่ (ปัดลง · ของหนักแบกไม่ไหว) · retryTicks = หางานไม่เจอแล้วเล่นกี่ tick ก่อนถามใหม่ */
export const LIFE_STAGES = {
  child: {
    id: 'child', name: 'เด็ก', ageRange: [0, 14],
    laborMult: 0.25, mealsPerDay: 0.5, moveSpeed: 1.05, hp: 12,
    canWorkRoles: ['forager'], workFromAge: 10, works: ['food', 'herb'], workRadius: 6, carryMult: 0.5, retryTicks: 12, learnsAtCampfire: true,
  },
  adult: {
    id: 'adult', name: 'ผู้ใหญ่', ageRange: [15, 54],
    laborMult: 1.0, mealsPerDay: 1.0, moveSpeed: 1.0, hp: 20,
    canWorkRoles: ['carrier', 'builder', 'forager', 'potter', 'farmer', 'herder', 'healer', 'scout', 'smith', 'hauler', 'warrior', 'woodcutter', 'forester', 'digger', 'hunter', 'fisher', 'smoker', 'salter', 'tanner', 'charburner', 'prospector', 'miner'],
    learnsAtCampfire: false,
  },
  elder: {
    id: 'elder', name: 'ผู้สูงอายุ', ageRange: [55, 80],
    laborMult: 0.2, mealsPerDay: 0.7, moveSpeed: 0.65, hp: 14,
    canWorkRoles: ['healer'], teachBonusMult: 1.5,
  },
};

export const UNITS = {
  carrier:     { id: 'carrier',     name: 'คนขนส่ง',                 faction: 'player', stage: 1, assignedBy: 'road_node',        carryCap: 1, speedMult: 1.15 },
  builder:     { id: 'builder',     name: 'ช่างก่อสร้าง',             faction: 'player', stage: 1, assignedBy: 'planned_building', carryCap: 1, speedMult: 1.0 },
  forager:     { id: 'forager',     name: 'คนเก็บของป่า–ตัดไม้',       faction: 'player', stage: 1, assignedBy: 'camp_pile',             carryCap: 1, speedMult: 1.0 },
  potter:      { id: 'potter',      name: 'ช่างปั้นดินเผา',            faction: 'player', stage: 1, assignedBy: 'kiln',             carryCap: 1, speedMult: 0.95 },
  farmer:      { id: 'farmer',      name: 'ชาวไร่',                  faction: 'player', stage: 2, assignedBy: 'farmstead',           carryCap: 2, speedMult: 0.95 },
  herder:      { id: 'herder',      name: 'คนเลี้ยงสัตว์',             faction: 'player', stage: 2, assignedBy: 'pen',              carryCap: 2, speedMult: 1.0 },
  healer:      { id: 'healer',      name: 'คนเฝ้ากองไฟ–หมอยา',        faction: 'player', stage: 1, assignedBy: 'campfire',         carryCap: 1, speedMult: 0.9 },
  scout:       { id: 'scout',       name: 'นักสำรวจหน้าด่าน',          faction: 'player', stage: 3, assignedBy: 'outpost',          carryCap: 1, speedMult: 1.35, visionRadius: 5 },
  smith:       { id: 'smith',       name: 'ช่างหลอมสำริด',            faction: 'player', stage: 3, assignedBy: 'smelter',          carryCap: 1, speedMult: 0.9 },
  hauler:      { id: 'hauler',      name: 'คนคุมเกวียน',              faction: 'player', stage: 3, assignedBy: 'storehouse',       carryCap: 4, speedMult: 1.4, requiresAnimal: 'pack_animal' },
  woodcutter:  { id: 'woodcutter',  name: 'คนตัดไม้',                 faction: 'player', stage: 1, assignedBy: 'woodcutter',       carryCap: 1, speedMult: 1.0 },
  forester:    { id: 'forester',    name: 'คนปลูกต้นไม้',              faction: 'player', stage: 1, assignedBy: 'nursery',          carryCap: 1, speedMult: 1.0 },
  digger:      { id: 'digger',      name: 'คนขุดดินและหิน',            faction: 'player', stage: 1, assignedBy: 'clay_pit',         carryCap: 1, speedMult: 1.0 },
  hunter:      { id: 'hunter',      name: 'นายพราน',                  faction: 'player', stage: 1, assignedBy: 'hunter',           carryCap: 3, speedMult: 1.1 },
  fisher:      { id: 'fisher',      name: 'คนตกปลา',                  faction: 'player', stage: 1, assignedBy: 'fisher',           carryCap: 2, speedMult: 1.0 },
  tanner:      { id: 'tanner',      name: 'ช่างฟอกหนัง',              faction: 'player', stage: 2, assignedBy: 'tannery',          carryCap: 1, speedMult: 1.0 },
  charburner:  { id: 'charburner',  name: 'คนเผาถ่าน',                faction: 'player', stage: 3, assignedBy: 'charcoal_kiln',    carryCap: 1, speedMult: 0.95 },
  prospector:  { id: 'prospector',  name: 'นักหาแร่',                 faction: 'player', stage: 3, assignedBy: 'prospector',       carryCap: 1, speedMult: 1.1 },
  miner:       { id: 'miner',       name: 'คนขุดแร่',                 faction: 'player', stage: 3, assignedBy: 'mine',             carryCap: 1, speedMult: 0.95 },
  smoker:      { id: 'smoker',      name: 'คนรมควัน',                 faction: 'player', stage: 2, assignedBy: 'smokehouse',       carryCap: 1, speedMult: 0.95 },
  salter:      { id: 'salter',      name: 'คนต้มเกลือ',                faction: 'player', stage: 2, assignedBy: 'salt_works',       carryCap: 1, speedMult: 1.0 },
  warrior:     { id: 'warrior',     name: 'นักรบ / ยาม',             faction: 'player', stage: 1, assignedBy: 'watchtower',       carryCap: 1, speedMult: 1.15, hp: 30, atkBase: 6, atkBronze: 14, guardRadius: 3, nightShift: true },
  livestock:   { id: 'livestock',   name: 'หมู / แพะ',               faction: 'animal', stage: 2, assignedBy: 'pen',              produces: { food: 2, hide: 1 } },
  pack_animal: { id: 'pack_animal', name: 'สัตว์ลากเกวียน',           faction: 'animal', stage: 3, assignedBy: 'pen',              carryBonus: 3, speedMult: 1.35 },
  wildlife:    { id: 'wildlife',    name: 'สัตว์ป่า (หมาป่า/หมูป่า)',   faction: 'hostile_nature', stage: 1, spawnBiomes: ['forest', 'cliff_cave'], activeAt: ['night', 'winter'], hp: 18, atk: 5, avoidsFireRadius: true, targets: ['pen', 'forager'], lootOnDefeat: { food: 3, hide: 2 } },
  wild_tribe:  { id: 'wild_tribe',  name: 'คนป่า (เผ่าพื้นเมือง)',     faction: 'neutral',        stage: 2, spawnBiomes: ['forest', 'upland'], hp: 26, atk: 5, territoryRadius: 4, provokedBy: ['cut_in_territory', 'outpost_near'], befriendCost: { pottery: 3, salt: 2 }, befriendReward: { migrants: 3, revealRadius: 5 } },
  bandits:     { id: 'bandits',     name: 'โจรปล้นสะดม',             faction: 'hostile_raider', stage: 3, spawnCondition: { minWealthScore: 45, minYear: 3 }, hp: 32, atk: 7, stealAmount: 3, targets: ['storehouse', 'camp_pile', 'kiln', 'smelter', 'hauler'] },
};

/** เวลาสร้าง (H16) : workTime × BUILD.hoursPerWorkTime = ชั่วโมงเกมของแรงงานช่าง 1 คน (ฝีมือเริ่ม ~1.1 เท่า) นับเฉพาะตอนของครบที่ไซต์ · เวลาขนของไม่รวม
 *  คำนวณ : GAME_META.realSecPerDay 240 วินาที = 24 ชั่วโมงเกม ⇒ ที่ความเร็ว ×1 หนึ่งนาทีจริง = 6 ชั่วโมงเกม · อาคารเล็ก workTime 5–7 ≈ 1 นาทีจริง · บ้านจั่ว ป้อมหน้าด่าน 9 ≈ 1.5 นาที · สะพาน 14 ≈ 2.1 นาที · เตาหลอม 17 ≈ 2.6 นาที · อนุสรณ์สถาน 33 = 5 นาที (ที่ช่างฝีมือเริ่ม)
 *  ช่างหลายคนเร็วขึ้นตามจำนวน (สูงสุด BUILD.maxBuilders) · ขั้นถางที่ (BUILD.clearHours) คิดแยก สั้นกว่าเดิมมาก
 *  slots = จำนวนคนประจำ · cycleMin = นาทีแรงงานต่อรอบผลิต */
/** ห่วงโซ่การผลิต (GAME_BIBLE 13 "ห่วงโซ่การผลิตและลำดับปลดล็อก") : workRadius = รัศมีที่คนประจำออกไปทำงาน (ช่อง) · yields = ของที่คนประจำแบกกลับมาวางที่อาคารเอง (ตัด ล่า ตก)
 *  outputCap = ผลผลิตค้างที่อาคารได้สูงสุด (ไม่มี = BUILD.outputCap) คนขนของย้ายไปคลังกลาง · gathers = ผลผลิตเป็นของจากธรรมชาติ (ลง ledger.gathered แทน made) · staffOnOrder = มีคนประจำเฉพาะตอนมีใบสั่งประดิษฐ์
 *  keepTrees = มีคนประจำเฉพาะตอนต้นไม้ (รวมกล้า) ในรัศมีงานน้อยกว่านี้ (เรือนเพาะกล้า : ป่ายังหนา ผู้ใหญ่ไปทำงานอื่น)
 *  boost = ของเสริมที่ไม่บังคับ { inputs, outputs } : ตอนจบรอบ ถ้าในกองมี boost.inputs ครบ ใช้ไปแล้วได้ boost.outputs เพิ่ม · ไม่มีก็ผลิตตามปกติ (โรงรมควัน : เกลือ 1 = อาหารเพิ่ม 2) · คนขนเติมให้เหมือน inputs
 *  lick = โป่งเกลือ : ล่อกวางฝูงใหม่ 1 ฝูง (ห่างเตียงและกองไฟ ≥ LICK.minVillageDist) · ไม่มีคนประจำ คนขนเกลือมาเติมตาม inputs
 *  faces = อาคารหันหน้าเข้าผนังต่างระดับ : { types } ช่องที่วางต้องเดินได้และมีช่องติดกันทิศ d ที่ h สูงกว่าและชนิดอยู่ใน types (site.face = d) · needsVein = เหมือง ต้องมีสายแร่ที่เคาะเจอแล้วในช่องผนังนั้น · shaft = เหมืองปล่อง ช่องที่มีสายแร่ที่เจอแล้วและไม่ใช่ขอบลาดวางทับสายได้ (site.face = null)
 *  mines = เหมืองแร่ : ผลผลิตเป็นแร่ของสายที่หันเข้า (หรือสายใต้ตัวเมื่อเป็นเหมืองปล่อง) รอบละ 1 หน่วย หักจาก left ของสาย
 *  climbs = นั่งร้านไต่ผา : วางที่ตีนผา site.face = ทิศที่หันไปหาผา 0..5 · เสร็จแล้วเปิดขอบนั้นให้เดินข้ามได้ · auto = ผู้เล่นวางเองไม่ได้ (auto_only) ชาวบ้านตั้งเองเมื่อจำเป็น (planScaffold ใน sites.js)
 *  prospects = มีคนประจำเฉพาะตอนยังมีแร่ที่ยังไม่เจอสายและมีช่องให้เคาะในรัศมีงาน (กระท่อมนักหาแร่)
 *  keep = หยุดผลิตเมื่อของในคลัง + ค้างที่ทำงานถึงเท่านี้ (เตาเผา : โอ่งพอหน้าแล้ง 25 คน + เป้าด่าน 2 + ของกำนัล · ไม่เผาดินและไม้ทิ้ง) */
/** เหมืองแร่ : hoursPerUnit = ชั่วโมงแรงงานของคนขุดต่อแร่ 1 หน่วย (ได้จาก left ของสายแร่ที่หันเข้า) · แร่มาจากเหมืองเท่านั้น (คนเก็บของป่าไม่ขุดสายแร่) */
export const MINE = { hoursPerUnit: 2 };
export const BUILDINGS = {
  camp_pile:   { id: 'camp_pile',   name: 'แคมป์กลาง',                    stage: 1, cost: {},                                    workTime: 0,   biomes: ['plain'],                                storageCap: 60, floodProof: true, role: 'healer', slots: 1, warmRadius: 2, scareWildlifeRadius: 3, gatheringPoint: true },   // คลังกลาง + กองไฟของหมู่บ้าน (HUB · K8),
  campfire:    { id: 'campfire',    name: 'กองไฟชุมชน',                  stage: 1, cost: { wood: 2 },                           workTime: 5, biomes: ['plain', 'riverbank', 'cliff_cave'],     role: 'healer', slots: 1, warmRadius: 2, scareWildlifeRadius: 3, gatheringPoint: true, auto: true, retired: true },   // เลิกใช้ (K8) : งานกองไฟย้ายไปแคมป์กลาง · เก็บไว้ให้เซฟเก่าอ่านได้
  tent:        { id: 'tent',        name: 'กระโจมฟาง',                   stage: 1, cost: { wood: 3 },                           workTime: 6, biomes: ['plain', 'riverbank', 'cliff_cave'],     beds: 3, floodProof: false },
  gable_house: { id: 'gable_house', name: 'บ้านไม้หลังคาฟางทรงจั่ว',       stage: 1, cost: { wood: 6, clay: 3 },                  workTime: 9, biomes: ['plain', 'cliff_cave'],                  beds: 7, floodProof: false },
  family_house: { id: 'family_house', name: 'เรือนสองชั้น',               stage: 3, cost: { wood: 8, stone: 4, clay: 4 },        workTime: 12, biomes: ['plain', 'cliff_cave'],                  beds: 10, floodProof: false },
  camp_up2:    { id: 'camp_up2',    name: 'ขยายแคมป์ : ลานแคมป์',          stage: 1, cost: { wood: 6, clay: 2 },                  workTime: 6,  biomes: ['plain'], auto: true, campLevel: 2 },
  camp_up3:    { id: 'camp_up3',    name: 'ขยายแคมป์ : ลานกลาง',           stage: 2, cost: { wood: 8, stone: 4, clay: 4 },        workTime: 9,  biomes: ['plain'], auto: true, campLevel: 3 },
  camp_up4:    { id: 'camp_up4',    name: 'ขยายแคมป์ : ทาวน์ฮอลล์',          stage: 3, cost: { wood: 10, stone: 8, clay: 6 },       workTime: 12, biomes: ['plain'], auto: true, campLevel: 4 },
  woodcutter:  { id: 'woodcutter',  name: 'กระท่อมคนตัดไม้',              stage: 1, cost: { wood: 4 },                           workTime: 6, biomes: ['plain', 'forest'],                      role: 'woodcutter', slots: 2, workRadius: 6, yields: ['wood'], outputCap: 12 },
  nursery:     { id: 'nursery',     name: 'เรือนเพาะกล้า',                stage: 1, cost: { wood: 3 },                           workTime: 5, biomes: ['plain', 'forest'],                      role: 'forester', slots: 2, workRadius: 5, keepTrees: 30 },
  hunter:      { id: 'hunter',      name: 'กระท่อมนายพราน',              stage: 1, cost: { wood: 4 },                           workTime: 6, biomes: ['plain', 'forest'],                      role: 'hunter', slots: 2, workRadius: 16, yields: ['food', 'hide'], outputCap: 16 },
  fisher:      { id: 'fisher',      name: 'เพิงตกปลา',                   stage: 1, cost: { wood: 3 },                           workTime: 5, biomes: ['riverbank'],                            role: 'fisher', slots: 2, workRadius: 12, yields: ['food'], outputCap: 12 },
  clay_pit:    { id: 'clay_pit',    name: 'บ่อดิน',                      stage: 1, cost: { wood: 2 },                           workTime: 5, biomes: ['riverbank'],                            role: 'digger', slots: 2, inputs: {}, outputs: { clay: 2 }, cycleMin: 90, outputCap: 12, gathers: true },
  kiln:        { id: 'kiln',        name: 'เตาเผาดินเผา',                stage: 1, cost: { clay: 4, wood: 2 },                  workTime: 6, biomes: ['riverbank', 'plain'],                   role: 'potter', slots: 1, inputs: { clay: 1, wood: 1 }, outputs: { pottery: 1 }, cycleMin: 204, keep: { pottery: 16 } },
  storehouse:  { id: 'storehouse',  name: 'คลังกลาง',                    stage: 1, cost: { wood: 5, clay: 2 },                  workTime: 7, biomes: ['plain', 'riverbank', 'cliff_cave'],     role: 'hauler', slots: 1, storageCap: 80, relayNode: true },
  watchtower:  { id: 'watchtower',  name: 'ป้อมยาม',                     stage: 1, cost: { wood: 4, stone: 2 },                 workTime: 7, biomes: ['plain', 'riverbank', 'cliff_cave'],     role: 'warrior', slots: 2, guardRadius: 3, visionRadius: 2 },
  farmstead:   { id: 'farmstead',   name: 'บ้านเพาะปลูก',                stage: 2, cost: { wood: 6, clay: 2 },                  workTime: 7, biomes: ['plain', 'riverbank'],                   workRadius: 2, fields: { max: 4, start: 4 } },
  farm:        { id: 'farm',        name: 'นา',                          stage: 2, cost: {},                                    workTime: 3, biomes: ['plain', 'riverbank'],                   role: 'farmer', slots: 1, auto: true },
  pen:         { id: 'pen',         name: 'คอกสัตว์รั้วไม้',               stage: 2, cost: { wood: 5 },                           workTime: 6, biomes: ['plain'],                                role: 'herder', slots: 1, unlocksPackAnimal: true },
  quarry:      { id: 'quarry',      name: 'ลานหิน',                      stage: 2, cost: { wood: 4 },                           workTime: 6, biomes: ['plain', 'foothill', 'forest', 'riverbank', 'cliff_cave'], faces: { types: ['cave', 'peak'] },                           role: 'digger', slots: 2, inputs: {}, outputs: { stone: 1 }, cycleMin: 150, outputCap: 10, gathers: true },
  tannery:     { id: 'tannery',     name: 'ลานฟอกหนัง',                  stage: 2, cost: { wood: 4, clay: 2 },                  workTime: 6, biomes: ['riverbank', 'plain'],                   role: 'tanner', slots: 1, inputs: { hide: 2, wood: 1 }, outputs: { leather: 1 }, cycleMin: 180, outputCap: 10, keep: { leather: 10 } },
  smokehouse:  { id: 'smokehouse',  name: 'โรงรมควัน',                   stage: 2, cost: { wood: 5, clay: 3 },                  workTime: 7, biomes: ['plain', 'riverbank'],                   role: 'smoker', slots: 1, inputs: { food: 4, wood: 1 }, outputs: { food: 5 }, boost: { inputs: { salt: 1 }, outputs: { food: 2 } }, cycleMin: 240, outputCap: 15 },
  salt_works:  { id: 'salt_works',  name: 'บ่อต้มเกลือ',                  stage: 2, cost: { wood: 4, clay: 3 },                  workTime: 6, biomes: ['salt_flat'],                            role: 'salter', slots: 2, inputs: { wood: 1 }, outputs: { salt: 2 }, cycleMin: 180, outputCap: 12, keep: { salt: 12 } },
  charcoal_kiln: { id: 'charcoal_kiln', name: 'เตาเผาถ่าน',                stage: 3, cost: { wood: 4, clay: 3 },                  workTime: 6, biomes: ['plain', 'forest'],                      role: 'charburner', slots: 1, inputs: { wood: 4 }, outputs: { charcoal: 2 }, cycleMin: 240, outputCap: 12, keep: { charcoal: 12 } },
  mine:        { id: 'mine',        name: 'เหมืองแร่',                    stage: 3, cost: { wood: 6, stone: 2 },                  workTime: 8, biomes: ['plain', 'foothill', 'forest', 'riverbank', 'cliff_cave'], faces: { types: ['cave'], needsVein: true, shaft: true },
                                role: 'miner', slots: 2, inputs: {}, outputs: { copper_ore: 0, tin_ore: 0 }, cycleMin: MINE.hoursPerUnit * 60, outputCap: 10, gathers: true, mines: true },
  prospector:  { id: 'prospector',  name: 'กระท่อมนักหาแร่',              stage: 3, cost: { wood: 3, stone: 1 },                 workTime: 5, biomes: ['plain', 'cliff_cave', 'forest'],        role: 'prospector', slots: 1, workRadius: 10, prospects: true },
  outpost:     { id: 'outpost',     name: 'ป้อมหน้าด่าน',                 stage: 3, cost: { wood: 5, clay: 2, stone: 3 },        workTime: 9, biomes: ['plain', 'riverbank', 'cliff_cave', 'forest'], role: 'scout', slots: 2, guardRadius: 3, visionRadius: 4, tradePost: true },
  bridge:      { id: 'bridge',      name: 'สะพานไม้ข้ามแม่น้ำ',           stage: 3, cost: { wood: 8, stone: 4 },                 workTime: 14, biomes: ['river'],                                enablesCrossing: true },
  smelter:     { id: 'smelter',     name: 'เตาหลอมสำริด',                stage: 3, cost: { clay: 6, stone: 6, wood: 4, leather: 2 }, workTime: 17, biomes: ['cliff_cave', 'plain'],                  role: 'smith', slots: 1, inputs: { copper_ore: 1, tin_ore: 1, charcoal: 2 }, outputs: { bronze: 1 }, cycleMin: 288, maxTempC: 1100, keep: { bronze: 16 } },
  cliff_scaffold: { id: 'cliff_scaffold', name: 'นั่งร้านไต่ผา',            stage: 2, cost: { wood: 8 },                          workTime: 14, biomes: ['plain', 'riverbank', 'cliff_cave', 'forest', 'foothill'], climbs: true, auto: true },
  salt_lick:   { id: 'salt_lick',   name: 'โป่งเกลือ',                    stage: 3, cost: { wood: 2, salt: 2 },                  workTime: 5, biomes: ['plain', 'forest'],                      inputs: { salt: 1 }, lick: true, floodProof: true },
  forge:       { id: 'forge',       name: 'โรงตีอาวุธ',                  stage: 3, cost: { stone: 4, clay: 4, wood: 4, leather: 2 }, workTime: 9, biomes: ['plain', 'cliff_cave'],                  role: 'smith', slots: 1, staffOnOrder: true },
  stone_wall:  { id: 'stone_wall',  name: 'กำแพงหิน',                    stage: 3, cost: { stone: 4 },                          workTime: 5, biomes: ['plain', 'riverbank', 'cliff_cave'],     blocksHostiles: true, hp: 120 },
  townhall:    { id: 'townhall',    name: 'ทาวน์ฮอลล์',                  stage: 3, cost: { wood: 10, stone: 8, clay: 6 },       workTime: 12, biomes: ['plain'],                                storageCap: 200, visionRadius: 4, floodProof: true, auto: true, retired: true },   // เลิกใช้ (K8) : เป็นแคมป์ระดับ 4
  monument:    { id: 'monument',    name: 'อนุสรณ์สถานเผ่า (เมกะโปรเจกต์)', stage: 4, cost: { stone: 30, wood: 20, bronze: 10, pottery: 10 }, workTime: 33, biomes: ['plain', 'cliff_cave'], repeatable: true },
};

/** ชื่อ biome ในตาราง BUILDINGS → ชนิดช่อง (tile.type) ที่วางได้ */
export const BIOME_TILES = {
  plain: ['plain'], foothill: ['upland', 'marsh', 'salt_flat'], riverbank: ['lowland'], cliff_cave: ['cave'], forest: ['forest'], river: ['stream'], salt_flat: ['salt_flat'],
};

export const SEASONS = [
  { id: 'spring', name: 'ฤดูใบไม้ผลิ',    farmMult: 1.2, foodDrainMult: 1.0, hazard: null },
  { id: 'summer', name: 'ฤดูร้อน (แล้ง)',   farmMult: 0.9, foodDrainMult: 1.0, hazard: 'drought', potteryPerPop: 0.25 },
  { id: 'rain',   name: 'ฤดูฝน (น้ำหลาก)', farmMult: 1.1, foodDrainMult: 1.0, hazard: 'flood',   floodBiomes: ['riverbank'] },
  { id: 'winter', name: 'ฤดูหนาว',        farmMult: 0.3, foodDrainMult: 1.2, hazard: 'cold',    wildlifeAggroMult: 1.6 },
];

export const POLICIES = {
  balanced: { id: 'balanced', name: 'สมดุล',       weights: { build: 1.0, food: 1.0, craft: 1.0, defense: 1.0 } },
  build:    { id: 'build',    name: 'ก่อสร้าง',    weights: { build: 1.6, food: 0.8, craft: 0.8, defense: 0.9 } },
  food:     { id: 'food',     name: 'อาหาร',       weights: { build: 0.8, food: 1.7, craft: 0.8, defense: 0.9 } },
  craft:    { id: 'craft',    name: 'ดินเผา/หลอม',  weights: { build: 0.8, food: 0.9, craft: 1.7, defense: 0.9 } },
  defense:  { id: 'defense',  name: 'ป้องกันภัย',   weights: { build: 0.9, food: 0.9, craft: 0.8, defense: 1.8 } },
};
/** อาชีพ → กลุ่มน้ำหนักของนโยบาย (อาชีพที่ไม่อยู่ในตาราง = ไม่ถูกนโยบายถ่วง) */
export const ROLE_GROUP = {
  builder: 'build', woodcutter: 'build', forester: 'build', forager: 'food', farmer: 'food', herder: 'food', hunter: 'food', fisher: 'food', smoker: 'food', digger: 'craft', potter: 'craft', smith: 'craft', charburner: 'craft', salter: 'craft', tanner: 'craft', prospector: 'craft', miner: 'craft', warrior: 'defense', scout: 'defense',
};

export const STAGES = [
  { id: 1, name: 'กรอบที่ 1: เอาชนะสิ่งแวดล้อม', goals: { minYear: 2, campLevel: 2, buildings: { tent: 1, woodcutter: 1, hunter: 1, clay_pit: 1, kiln: 1, gable_house: 1 } }, unlocks: ['farmstead', 'pen', 'quarry', 'smokehouse', 'tannery', 'salt_works', 'camp_up3'] },
  { id: 2, name: 'กรอบที่ 2: สร้างอาณานิคม',    goals: { minPop: 15, buildings: { farmstead: 1, pen: 1, storehouse: 1, quarry: 1, smokehouse: 1 }, minRes: { pottery: 6 } }, unlocks: ['family_house', 'outpost', 'bridge', 'smelter', 'forge', 'stone_wall', 'camp_up4', 'charcoal_kiln', 'prospector', 'mine', 'salt_lick'] },
  { id: 3, name: 'กรอบที่ 3: ขยายอาณาจักร',     goals: { minRevealedRatio: 0.65, hasCrossing: true, campLevel: 4, buildings: { smelter: 1, outpost: 1 }, minPop: 25 }, unlocks: ['monument'] },
  { id: 4, name: 'กรอบที่ 4: เล่นไม่รู้จักจบ (Endless Sandbox)', endless: true, scaling: { raidStrengthPerYear: 0.15, hazardIntensityPerYear: 0.08 } },
];

// ====================== ตารางเสริมสำหรับการจำลองระดับช่อง (ค่าเริ่มต้น จูนได้ใน ticket E5) ======================

/** บ้านของครอบครัว (HOUSING ข้อ 4–5 · K1–K6) : บ้าน 1 หลัง = 1 ครอบครัว · ชาวบ้านจองที่และสร้างบ้านเอง ยกระดับที่ช่องเดิมตาม ladder
 *  selfBuild = ชาวบ้านสร้างบ้านเอง (ปิด = ไม่มีใครสร้างบ้านให้ ใช้กับฉากเทสแบบเดิม) · playerPlaces = ผู้เล่นวางบ้านเองได้ (false = การ์ดที่พักในลิ้นชักกดไม่ได้ · คำสั่ง place ตอบ self_built) · maxSelfBuild = บ้านที่สร้าง/ยกระดับพร้อมกันได้ (ครอบครัวที่ไม่มีเตียงเลยไม่ติดเพดาน)
 *  searchRadius = รัศมีหาที่จากแคมป์หรือหอยาม · spacing = ระยะจากแคมป์หรือบ้านอื่นที่ได้คะแนนบวก [ต่ำ สูง] · score = น้ำหนักคะแนนช่อง (มาก = ดี) · tribeGap = ห่างค่ายคนป่าอย่างน้อย
 *  banKeep = จำนวนช่องบ้านที่ผู้เล่นรื้อที่จำไว้ (ไม่สร้างซ้ำที่เดิม) · housedByDay = เกณฑ์เทส : ไม่สั่งอะไรเลย ทุกคนมีเตียงภายในกี่วัน */
/** แคมป์กลาง (กองของติดตัว) 4 ระดับ · HOUSING ข้อ 2 (ส่วนที่เก็บของ · รวมกองไฟและทาวน์ฮอลล์เข้าแคมป์ = K8 ส่วนที่เหลือ)
 *  levels[i] = ระดับ i+1 : cap = ที่เก็บของ · up = ชนิด site ขยาย (BUILDINGS · ชาวบ้านสร้างที่ช่องเดิม ระหว่างสร้างยังเก็บของได้)
 *  autoUpgrade = ชาวบ้านขยายเองเมื่อของในคลังทั้งหมดถึง upgradeAt ของที่เก็บ · warnAt = เตือนคลังใกล้เต็ม
 *  foodKeep = ที่ในคลังแต่ละหลังที่กันไว้ให้อาหาร (ของอื่นวางทับไม่ได้ · ไม่เกินหนึ่งในสามของที่เก็บ)
 *  goodsShare = ส่วนของคลังแต่ละหลังที่กันไว้ให้ของที่ไม่ใช่อาหาร (อาหารวางทับไม่ได้ · ใบ L2) */
export const HUB = {
  levels: [
    { name: 'แคมป์ไฟ', cap: 60 },
    { name: 'ลานแคมป์', cap: 120, up: 'camp_up2' },
    { name: 'ลานกลาง', cap: 200, up: 'camp_up3' },
    { name: 'ทาวน์ฮอลล์', cap: 300, up: 'camp_up4', vision: 4 },
  ],
  autoUpgrade: true, upgradeAt: 0.75, warnAt: 0.9, foodKeep: 20, goodsShare: 0.25,
};

export const HOMES = {
  selfBuild: true, playerPlaces: false, ladder: ['tent', 'gable_house', 'family_house'], maxSelfBuild: 2, searchRadius: 6, spacing: [1, 3], tribeGap: 5, banKeep: 12,
  score: { workDist: 1, spacing: 3, far: 1, worn: 3, workDoor: 2 }, housedByDay: 3,
};

/** เปิดเกม (H15) : วางได้ตั้งแต่ต้นเฉพาะ alwaysOpen · อาคารอื่นปลดเมื่อทุกคนมีเตียง (ความจุเตียงของอาคารที่เสร็จ ≥ จำนวนคน) แล้วจดลง history 'shelter' ครั้งเดียว */
export const OPENING = { shelterFirst: false, openStage: 1, alwaysOpen: ['tent'] };

/** จุดเริ่มเกม : กองของติดตัว (hub) วางบนช่องที่ราบ · ของติดตัวอยู่ใน stock ของกอง */
export const START = {
  // ผู้ใหญ่ตอนเริ่ม = สามีภรรยา couples คู่ (ชาย 1 หญิง 1 ต่อครอบครัว) อายุสุ่มใน coupleAge ปี · adults ต้องเท่ากับ couples × 2
  couples: 3, coupleAge: [18, 40], adults: 6, children: 2, elders: 1, hub: 'camp_pile',
  stock: { food: 24, wood: 7, herb: 2 },
  visionRadius: 6,
};

/** นอนนอกบ้าน (H15) : ตรวจทุกคืนที่ checkMinute (นาทีของวัน) กับคนที่นอนอยู่ · ไม่มีเตียง = hp ลด hpPerNight (นอนในรัศมีกองไฟที่ติดอยู่ × warmMult) และสะสม exposure 1 (ในรัศมีไฟ × warmMult)
 *  exposure ≥ sickAt = ป่วย (ทำงาน × sickWorkMult · เดิน × sickMoveMult) · คืนที่นอนในบ้านลด exposure ลง recoverPerBedNight จนต่ำกว่า recoverBelow แล้วหาย · วันถัดไปหลังนอนนอกบ้านไม่ฟื้น hp (healHpPerDay) */
export const EXPOSURE = {
  checkMinute: 0, hpPerNight: 1, warmMult: 0.5, sickAt: 3, recoverPerBedNight: 1, recoverBelow: 1, sickWorkMult: 0.6, sickMoveMult: 0.7,
};

/** การเดิน : ต้นทุนต่อก้าว = terrain[type] + climbPerLevel × ระดับที่ต่าง แล้วคูณ wearMult ของขอบ · ความเร็ว = tilesPerTick × speedMult ÷ ต้นทุน */
export const MOVE = {
  tilesPerTick: 1.0, loadedMult: 0.85,
  terrain: { plain: 1.0, lowland: 1.0, forest: 1.6, upland: 1.4, marsh: 2.2, salt_flat: 1.1, cave: 1.8 },
  blocked: ['stream', 'peak'],          // stream เดินได้เมื่อมีสะพานเสร็จบนช่องนั้น
  climbPerLevel: 0.8, siteTile: 4.0,    // ช่องที่มีอาคาร : เดินผ่านแพง เข้าได้เมื่อเป็นปลายทาง
  wearMult: { faint: 0.9, dirt: 0.75, packed: 0.6 },
  // ผา : ขอบระหว่างช่องติดกันที่ระดับต่างกัน ≥ cliffDrop หรือ (≥ rockCliffDrop และช่องที่สูงกว่าเป็นชนิดใน rockTypes) เดินข้ามไม่ได้ เว้นแต่ขอบนั้นมีนั่งร้านไต่ผาที่เสร็จแล้ว · scaffoldStep / trailStep = ต้นทุนเพิ่มของก้าวผ่านนั่งร้าน / ทางธรรมชาติขึ้นเขา (map.trails)
  cliffDrop: 2, rockCliffDrop: 1, rockTypes: ['cave', 'peak'], scaffoldStep: 2.0, trailStep: 0.3,
};

/** ความสึกของทาง (ต่อขอบระหว่างช่องติดกัน) · ปรับทุกเช้า : W += ก้าวของเมื่อวาน − (regrowBase[ฤดู] + regrowRate × W)
 *  เป้า (ขอบที่มี 48 ก้าว/วัน) : ถึง faint ใน 2–5 วัน · dirt 12–22 วัน · packed 40–70 วัน · ขอบที่เพิ่งถึง dirt แล้วเลิกใช้ กลับต่ำกว่า faint ใน 25–45 วัน */
export const WEAR = {
  step: { adult: 1, child: 0.5, elder: 1, cart: 3, animal: 1 },
  regrowBase: { spring: 4, summer: 2, rain: 5, winter: 1 }, regrowRate: 0.03,
  faint: 150, dirt: 600, packed: 1200, max: 2000,
};

/** ก่อสร้าง : ลำดับขั้นของ site · วัสดุครึ่งแรก (frameShare) ต้องมาถึงก่อนขึ้นโครง ที่เหลือก่อนปิดงาน */
/** noRim : ห้ามวางอาคารบนช่องขอบลาด (ช่องที่มีเพื่อนบ้านต่ำกว่า ไม่นับลำธาร · map.js isRim) เพราะภาพ 3D ลดขั้นบันไดในช่องที่สูงกว่า อาคารจึงลอย · ช่องตีนเนินและช่องราบวางได้ · ไม่กระทบ site ที่มีอยู่ · ลำธาร (สะพาน) ยกเว้น */
export const BUILD = {
  noRim: true,
  stages: ['planned', 'clearing', 'framing', 'finishing', 'done'],
  hoursPerWorkTime: 1, frameShare: 0.5, frameLaborShare: 0.4, maxBuilders: 3,
  clearHours: { bare: 0.25, grass: 0.5, tree: 1.5, rock: 2 },   // ชั่วโมงเกม · tree และ rock คิดต่อชิ้นที่อยู่ในช่อง · ถางช่องหญ้าเปล่า ≈ 5 วินาทีจริง
  outputCap: 6,                                             // ผลผลิตค้างที่อาคารได้สูงสุดก่อนหยุดผลิต
};

/** การขน : หน่วยต่อ carryCap 1 ตามน้ำหนักของทรัพยากร (weight 1 = light · 2 = heavy) · ลำดับความเร่งด่วนของคำขอขน */
export const HAUL = {
  unitsPerCap: { light: 2, heavy: 1 }, handleMin: 5,
  priority: ['meal', 'fire', 'build', 'input', 'store'],
};

/** เก็บจากธรรมชาติ : ชนิดช่องที่เก็บได้ · ชั่วโมงแรงงานต่อเที่ยว · หน่วยที่ได้ต่อเที่ยว */
export const GATHER = {
  wood:       { from: 'tree',                          hours: 1.5, units: 2 },
  food:       { tiles: ['forest', 'plain', 'lowland'], hours: 2.5, units: 2, seasonMult: { spring: 1, summer: 1, rain: 1.1, winter: 0.5 } },
  clay:       { tiles: ['lowland'],                    hours: 1.5, units: 2 },
  stone:      { from: 'rock', tiles: ['cave'],         hours: 3,   units: 1 },
  herb:       { tiles: ['forest', 'marsh'],            hours: 2,   units: 2 },
  salt:       { tiles: ['salt_flat'],                  hours: 2,   units: 2 },
};
/** นักหาแร่ : สายแร่ซ่อนอยู่จนกว่าจะเคาะเจอ · tapHours = ชั่วโมงยืนเคาะต่อช่อง · oreTiles = ชนิดช่องที่มีสายของแร่นั้น · deposits = จำนวนสายต่อชนิดแร่ (ได้น้อยกว่านี้ถ้าช่องไม่พอ แต่มีช่องชนิดนั้น = อย่างน้อย 1) · units = แร่ต่อสาย · minGap = ระยะห่างสายขั้นต่ำ (ช่อง)
 *  ตำแหน่งสายกำหนดจาก seed ด้วย hash (map.js pickOreVeins) ไม่ใช้ rand(w) · เก็บใน w.ore = [{ tile, res, left, found }] · ช่องที่เคาะแล้ว = w.oreChecked · surveyHours / surveyRadius = นักหาแร่ส่องประเมินชั้นบนที่ตีนผา แล้วปักป้ายแร่ w.oreSigns (คำขอนั่งร้าน) */
export const PROSPECT = {
  tapHours: 1, surveyHours: 2, surveyRadius: 5, oreTiles: { copper_ore: ['cave'], tin_ore: ['cave'] }, deposits: { copper_ore: 4, tin_ore: 3 }, units: 25, minGap: 3,
};

/** ต้นไม้ไม่งอกเอง (H13) : ช่องที่ตัดหมดแล้วเหลือตอ ต้องมีคนปลูกคืนจากเรือนเพาะกล้า (FORESTRY) */
export const NATURE = { treesPerForestTile: 2, woodPerTree: 6, stonePerRock: 4 };

/** ป่าไม้ (H13 · wildlife.js) : ต้นไม้ 4 ระยะ กล้า → ต้นเล็ก → ต้นรุ่น → โตเต็ม (w.trees นับเฉพาะโตเต็ม) · growDays = วันโตจากกล้าถึงโตเต็ม × seasonMult ของฤดู (ฝนเร็ว หนาวหยุด) ⇒ ราว 1 ปีเกม
 *  fell = ชั่วโมงแรงงานของคนตัดไม้ต่อต้น แยกขั้น ฟัน ล้ม ลิดกิ่ง ตัดท่อน (รวม 2.25 ชม. ต่อ woodPerTree 6 หน่วย = 0.375 ชม./หน่วย · คนเก็บของป่า GATHER.wood 0.75 ชม./หน่วย = ครึ่งความเร็ว)
 *  stumpRotDays = ตอผุหายกี่วัน (ช่องที่มีตอปลูกไม่ได้) · plantHours = ชั่วโมงปลูกกล้า 1 ต้น · plantTiles = ชนิดช่องที่ปลูกได้ */
export const FORESTRY = {
  growDays: 10, seasonMult: { spring: 1, summer: 1, rain: 1.5, winter: 0 },
  fell: { chop: 1, fall: 0.25, limb: 0.5, buck: 0.5 },
  stumpRotDays: 6, plantHours: 1, plantTiles: ['forest'],
  zoneTiles: ['plain', 'forest', 'lowland', 'upland'], zoneRadius: 10,
};
/** เขตทำงานที่ผู้เล่นเลือกเองได้ (คำสั่ง work_zone · หน้าจอแก้เขตเดียวกันทุกอาคาร) : เขตว่าง = ทำงานทั่วรัศมีงานเหมือนเดิม · มีเขต = ทำเฉพาะในเขต
 *  radius = รัศมีที่เลือกได้ (ไม่ระบุ = workRadius ของอาคาร) · tiles = ชนิดช่องที่รับ · walk = ช่องต้องเดินได้และไม่มีอาคาร
 *  fields = เขตนา : ทุกช่องในเขตกลายเป็นนา (farm · auto) ของบ้านนั้น ช่องที่เป็นนาของบ้านเองยังเลือกได้ · เขตว่าง = ไม่มีนา · จำนวนช่องไม่เกิน BUILDINGS.farmstead.fields.max
 *  ผลต่องาน : เรือนเพาะกล้าปลูก · คนตัดไม้ล้มต้น · นายพรานตามฝูงที่มีตัวอยู่ในเขต · คนตกปลาตกจุดปลาในเขต · นักหาแร่เคาะและส่องจากตีนผาที่ติดเขต */
export const WORK_ZONE = {
  nursery:    { radius: FORESTRY.zoneRadius, tiles: FORESTRY.zoneTiles, walk: true },
  woodcutter: { tiles: ['plain', 'forest', 'lowland', 'upland', 'marsh'], walk: true },
  hunter:     { tiles: ['plain', 'forest', 'lowland', 'upland', 'marsh', 'salt_flat'], walk: true },
  fisher:     { tiles: ['stream'], walk: false },
  prospector: { tiles: ['cave'], walk: true },
  farmstead:  { tiles: ['plain', 'lowland'], walk: true, fields: true },
};
/** ป่าดึกดำบรรพ์ : ช่องป่าลึกเริ่มด้วยต้นใหญ่ · ตัวคูณตามชั้น 0..3 (ชั้น = min(3, ลึก − 1) · ต้นที่ปลูกทีหลังเป็นชั้น 0) · wood คูณ NATURE.woodPerTree (ปัดเลข) · hours คูณทุกขั้นของ FORESTRY.fell */
export const OLD_GROWTH = { wood: [1, 1.5, 2, 3], hours: [1, 1.6, 2.2, 3] };
/** โป่งเกลือ : วางห่างเตียงและกองไฟอย่างน้อย minVillageDist ช่อง (กวางหนีคน) · ทุกต้นฤดูใช้เกลือ saltPerSeason จากกองของโป่ง · เกลือหมด = ฝูงของโป่งที่ถูกล่าหมดไม่กลับมาในฤดูนั้น (ฝูงเดิมยังอยู่) · ฝูงกลับมาที่โป่งหลัง WILDLIFE.deer.restockDays วัน */
export const LICK = { minVillageDist: 6, saltPerSeason: 1 };
/** สำรองที่ forager เก็บไว้ในคลัง (หน่วย) : สมุนไพร และเกลือ (เฉพาะเมื่อมีช่องเกลือที่เดินถึง · ใช้กับโป่งเกลือและของกำนัลคนป่า) */
export const FORAGE_RESERVE = { herb: 2, salt: 6 };

/** นายพราน (H5) : shootRange = ยิงจากระยะกี่ช่อง (นอก WILDLIFE.deer.sneakRadius ฝูงจึงยังไม่หนี) · trackMin sneakMin drawMin = นาทีตามรอย ย่อง ง้าง เมื่อถึงระยะยิง
 *  hit = [โอกาสโดนพื้นฐาน, เพิ่มตามฝีมือเต็ม] · showTicks = ค้างท่าโดน/พลาดกี่ tick ให้ภาพเล่น · carcass = ซากกวาง 1 ตัว · dressMin = นาทีชำแหละที่ซาก · lastStartMin = หลังนาทีนี้ของวันไม่ออกตามฝูงใหม่ (ซากที่ค้างยังไปแบก)
 *  เป้า : 1 คนเลี้ยงได้ราว 2.5 คน (วัดในชุด chain) */
export const HUNT = {
  shootRange: 3, trackMin: 60, sneakMin: 40, drawMin: 10, hit: [0.4, 0.3], showTicks: 2,
  carcass: { food: 6, hide: 2 }, dressMin: 30, lastStartMin: 1080,
};

/** คนตกปลา (H6) : ยืนริมฝั่งติดจุดปลาที่สำรวจเจอแล้ว · castMin = เหวี่ยงเบ็ด · waitMin = [ต่ำสุด, สูงสุด] นาทีรอปลากิน (สุ่ม) · pullMin = ดึง · hit = [โอกาสได้พื้นฐาน, เพิ่มตามฝีมือเต็ม]
 *  stopHazard = ฤดูที่ตกไม่ได้ (น้ำหลาก) · ปลา 1 ตัว = อาหาร 1 · เป้า : 1 คนเลี้ยงได้ราว 3 คน (วัดในชุด chain) */
export const FISHING = { castMin: 5, waitMin: [80, 200], pullMin: 5, hit: [0.5, 0.3], stopHazard: 'flood', showTicks: 2 };

/** ของที่คนประจำบ่อดิน ลานหิน และกระท่อมคนตัดไม้ ผลิตไว้ล่วงหน้าเกินความต้องการของไซต์และเตา (หน่วยรวมทั้งหมู่บ้าน) · ถึงแล้วหยุดทำ ไม่ให้คลังเต็มไปด้วยไม้ ดิน หิน */
export const STOCKPILE = { wood: 24, clay: 12, stone: 12 };

/** อาหารในคลังคิดเป็นวัน (อาหาร ÷ จำนวนคน) : urgentDays = ต่ำกว่านี้รีบหาอาหารก่อนทุกอย่าง · targetDays = เป้าที่คนเก็บของป่าเก็บถึง · rainDays = เป้าในฤดูฝน (ตุนก่อนหนาวที่ของป่าได้ครึ่งเดียว)
 *  surplusDays = เกินเป้าของฤดูไปอีกเท่านี้ถือว่าอาหารล้น : พักนายพรานและคนตกปลา (ใบ L2) · คลังเต็มถึง HUB.warnAt และอาหารถึงเป้าแล้วก็นับว่าล้น */
export const FOOD_STOCK = { urgentDays: 2, targetDays: 5, rainDays: 9, surplusDays: 3 };

/** แบ่งคนประจำอาคาร (ใบ L1) : คนว่างที่เว้นไว้ให้ก่อสร้าง เก็บของ ขน = floorLeaves + ที่ว่างช่าง + เที่ยวขนและเก็บที่ทำได้จริง ÷ tripsPerHand (เที่ยวต่อคนต่อวัน) แต่ไม่เกิน spareShare ของผู้ใหญ่ (ปัดลง : ผู้ใหญ่ 2 คนไม่เว้น)
 *  ส่วนที่ขยายเกินเพดาน spareShare ใช้กับคนแรกของแต่ละอาคารเท่านั้น · คนที่สองขึ้นไปยังติดเพดานเดิม */
export const STAFFING = { spareShare: 0.4, floorLeaves: 2, tripsPerHand: 4 };

/** กองไฟ : ติดเฉพาะช่วงมืด (ช่วงเดียวกับ TORCH) · กลางวันพักไฟ ไม่ไหม้ ไม่กินฟืน ท่อนที่ไหม้ค้างเก็บไว้ต่อคืนถัดไป
 *  burnPerDay = ท่อนที่ไหม้ต่อ 24 ชม. ของเวลาที่ไฟติด (คืนหนึ่งมืด 10 ชม. จึงใช้ราว 0.42 เท่าของค่านี้) */
export const FIRE = { keep: 3, capacity: 8, burnPerDay: { spring: 2, summer: 1, rain: 2, winter: 4 } };

/** แปลงปลูก : โตวันละ farmMult ของฤดู (ไม่มีคนดูแล = ครึ่งเดียว) สุกเมื่อสะสมถึง growDays */
export const FARM = { growDays: 4, sowHours: 8, tendHoursPerDay: 2, harvestHours: 10, yield: 36 };
/** นาข้าวแบบหว่าน (H7) : จุดต้นข้าวต่อแปลง · รัศมีกระจาย (หน่วย = ระยะกึ่งกลางช่องถึงช่องข้าง ๆ = 1) · ขอบผันผวน (เศษของรัศมี) · ขนาดต้น [ต่ำสุด, สูงสุด] · ความหนาแน่นกระจุกที่กลางแปลง (ยกกำลังของรัศมีสุ่ม 1 = เรียบ) */
/** แบบของนาตามชนิดช่อง (ภาพ) : ริมน้ำเป็นนาดำ (paddy) · ที่อื่นเป็นนาข้าวสาลี (wheat) */
export const FIELD_OF_TILE = Object.freeze({ lowland: 'paddy' });
export const FIELD_DEFAULT = 'wheat';
/** นาดำ (paddy) : แทนการหว่าน (FARM.sowHours) ด้วยสี่ขั้นที่ชาวไร่ลงมือตามลำดับ steps แล้วดูแล โต เกี่ยว ได้ผลเท่านาทั่วไป (FARM.growDays · FARM.harvestHours · FARM.yield)
 *  hours = ชั่วโมงแรงงานของแต่ละขั้น : seedbed ตกกล้าในแปลงกล้ามุมนา · puddle ไขน้ำทำเทือก · pull ถอนกล้า · plant ปักดำทีละกอไล่แถว (รวม 10 ชม. · ลงแรงทั้งรอบมากกว่านาหว่านราว 7%)
 *  seedlingHours = กล้าในแปลงกล้าโตกี่ชั่วโมงเกมหลังตกกล้าเสร็จจึงถอนได้ (เวลาเดินเองระหว่างที่ชาวไร่ทำเทือก)
 *  ตอนเกี่ยว ข้าวเข้า stock ของนาทีละส่วนตามแถวที่เกี่ยว · sheafFood = อาหารต่อฟ่อน (ภาพฟ่อนบนคันนา = อาหารที่ยังอยู่ในนา ก่อนคนขนไป) */
export const PADDY = Object.freeze({
  steps: Object.freeze(['seedbed', 'puddle', 'pull', 'plant']),
  hours: Object.freeze({ seedbed: 1.5, puddle: 3, pull: 1.5, plant: 4 }),
  seedlingHours: 4, sheafFood: 3,
});
/** สวนผักหลังบ้าน (fields.js) : homes = ชนิดบ้านที่มีแปลงผักเล็กในช่องของตัวเอง (ไม่กินช่องอื่น) · sowMin tendMin harvestMin = นาทีแรงงานของการหว่าน · ดูแลต่อวัน · เก็บ
 *  growDays = วันโต (วันละ farmMult ของฤดู × ส่วนที่ดูแลครบเมื่อวาน · ไม่มีใครดูแล = ไม่โต) · yield = อาหารต่อรอบ เข้า stock ของบ้านแล้วคนขนไปคลัง
 *  ผู้ดูแล = เด็กโต (LIFE_STAGES.child.workFromAge ขึ้นไป) ที่อยู่บ้านนั้น ช่วงทำงาน · ไม่มีเด็กโต = ผู้หญิงผู้ใหญ่ของบ้าน (แม่) เฉพาะ motherWindows (นาทีของวัน เหลื่อมตามคน : ช่วงตื่นเช้า · ชั่วโมงสุดท้ายของช่วงทำงาน)
 *  เป้า : รอบละราว 6 วัน ⇒ บ้านละราว 0.5 อาหาร/วัน (อัตราเลี้ยงดูรวมเพิ่มไม่เกิน 10%) */
export const GARDEN = { homes: ['gable_house'], sowMin: 60, tendMin: 30, harvestMin: 45, growDays: 4, yield: 3, motherWindows: [[330, 390], [1200, 1260]] };
export const FARM_SOW = { spots: 28, radius: 0.46, edgeWobble: 0.3, size: [0.75, 1.25], centerBias: 0.7 };
export const PEN = { startHerd: 2, maxHerd: 6, breedPerSeason: 1, foodPerAnimalDay: 0.5, tendHoursPerDay: 3, slaughter: { food: 6, hide: 1 } };

export const RECIPES = {
  spear_wood: { at: ['watchtower'], role: 'warrior', inputs: { wood: 1, stone: 1 }, hours: 2 },
  spear_brz:  { at: ['forge'],              role: 'smith',   inputs: { bronze: 1, wood: 1 }, hours: 3 },
};

/** ความต้องการของคน : หิว หนาว เจ็บ (ไม่มีหลอดขวัญ ผลเป็นพฤติกรรมและพลังชีวิตจริง) */
export const NEEDS = {
  starveDays: 4, hungerHpPerDay: 3,
  coldHpPerNight: { noBed: 6, bedOutsideWarm: 2 },   // เฉพาะฤดูหนาว · เตียงที่มี hide 1 ผืนนับว่าอุ่น
  healHpPerDay: 2, herbHealHp: 8, thirstHpPerDay: 2,
};

/** ชีวิต : 1 ปีเกม = seasonsPerYear × daysPerSeason วัน · โอกาสคิดต่อฤดู
 *  birthChance 0.12 (เดิม 0.18) : เด็กโตเป็นผู้ใหญ่ใน 3 ปีเกมแทน 14 ปี ผู้ใหญ่กินเต็มมื้อและมีลูกต่อได้เร็ว · ลดลงให้ประชากรปลายเกมใกล้เดิม
 *  migration.max 0.45 : เพดานความน่าอยู่ (สูงกว่านี้คนย้ายเข้าเร็วกว่าอาหารโตทัน)
 *  growth : เด็กโตปีเกมละ perYear ขวบจนถึง untilAge แล้วจากนั้นแก่ปีเกมละ 1 ปี (เกิดใหม่ถึง 15 ขวบใน 3 ปีเกม)
 *  homes : ครอบครัวย้ายเข้าบ้านที่มีเตียงว่างพอทั้งครอบครัวเองเมื่อระยะเดินจริงเฉลี่ยจากบ้านถึงที่ทำงานของสมาชิก (ไม่มีที่ทำงาน = จุดรวม) สั้นลงอย่างน้อย moveCloser ก้าว และอยู่บ้านเดิมมาแล้ว stayDays วัน
 *  migration : โอกาสคนย้ายเข้าต่อฤดู = chance + ความน่าอยู่ (appeal) ไม่เกิน max · ต้องมีเตียงว่างพอกลุ่มเล็กสุดและอาหารพอ minFoodDays วัน
 *    appeal : foodPerDay ต่อวันอาหารที่เกิน minFoodDays (สูงสุด foodCap) · perOpenJob ต่อที่ว่างคนประจำอาคารที่ยังขาดคน (สูงสุด jobsCap) · friendlyTribe เมื่อคนป่าเป็นมิตร · townhall เมื่อมีทาวน์ฮอลล์ · perStage ต่อด่านที่ผ่านแล้ว */
export const LIFE = {
  birthChance: 0.12, childDeathChance: 0.01, elderDeathBase: 0.03, elderDeathPerYear: 0.006,
  growth: { perYear: 5, untilAge: 15 },
  homes: { moveCloser: 4, stayDays: 6 },
  migration: {
    chance: 0.25, max: 0.45, group: [2, 4], minFoodDays: 4, needFreeBeds: true,
    appeal: { foodPerDay: 0.03, foodCap: 0.3, perOpenJob: 0.05, jobsCap: 0.25, friendlyTribe: 0.15, townhall: 0.15, perStage: 0.05 },
  },
  skill: { start: 0.2, taught: 0.4, gainPerWorkDay: 0.02, speedAtFull: 1.5 },
};

export const VISION = { building: 2, person: 2 };
/** โหมดของสัตว์/คนนอก (hazards.js) · retreat flee = กำลังจากไป ไม่ไล่ใคร */
export const CREATURE_MODE = Object.freeze({ idle: 'idle', approach: 'approach', retreat: 'retreat', steal: 'steal', flee: 'flee', wander: 'wander' });
export const COMBAT = { roundMin: 30, unarmedMult: 0.5, fleeRadius: 4 };
export const THREATS = {
  wildlife: { nightChance: 0.15, pack: [1, 3], penLossGapHours: 12 },   // penLossGapHours = คอกเดียวกันเสียสัตว์ได้ 1 ตัวต่อช่วงเวลานี้ (คืนละตัว · ตัวอื่นในฝูงที่มาถึงคอกถอยไป)
  bandits: { raidChancePerSeason: 0.25, party: [2, 4] },
  wealth: { pottery: 1, bronze: 4, hide: 1, leather: 2, salt: 2, foodPer10: 1 },
};

/** สัตว์ป่าเล็ก (H4 · wildlife.js) : กวางเป็นฝูง · จุดปลาชุมบนช่องน้ำ · หน่วยระยะ = ช่อง · หน่วยเวลา = tick หรือวัน
 *  deer : herds = จำนวนฝูงที่โลกพยายามมี · size = ขนาดฝูงตอนเกิด · maxSize = เพดานฝูง · graze = ชนิดช่องที่กินหญ้า · spread = ช่องที่ตัวในฝูงห่างจากจุดนำได้ · homeRadius = ถิ่น (ห่างจุดตั้งต้นของฝูง)
 *         fleeRadius = คนทั่วไปเข้าใกล้เท่านี้ฝูงหนี · sneakRadius = นายพรานย่องเข้าได้ (H5 ใช้ role 'hunter') · calmTicks = สงบกี่ tick แล้วเลิกหนี · walkSpeed fleeSpeed = ช่อง/tick · idleChance = โอกาสต่อ tick ที่ตัวที่ยืนอยู่ขยับ
 *         anchorEveryTicks = จุดนำขยับทุกกี่ tick · breedSeason breedChance = ฤดูออกลูกและโอกาสต่อฝูง · hp = พลังชีวิตกวาง
 *         startDist = ระยะจากจุดเริ่มของฝูงแรก (นอกหมอก) · restockDays = ฝูงหายไปแล้วกี่วันจึงมีฝูงใหม่ · restockFar = ฝูงใหม่ไกลขึ้นฝูงละกี่ช่องต่อฝูงที่ถูกล่าหมด (ไม่เกิน restockMax)
 *  fish : spots = จำนวนจุดปลา [ต่ำสุด, สูงสุด] · gap = ระยะห่างจุดขั้นต่ำ · nearCamp = { count, radius } จุดใกล้ค่ายที่ snapshot ส่งตั้งแต่ต้นแม้ยังเป็นหมอก (แม่น้ำอยู่ห่างจุดเริ่ม 4–8 ช่อง · ไกลกว่า radius = ใช้ช่องที่ใกล้ที่สุด) · start max = ปลาตอนเกิดและเพดาน · perDay = ปลาเพิ่มต่อวัน · seasonMult = ตัวคูณตามฤดู */
export const WILDLIFE = {
  deer: {
    herds: 3, size: [2, 5], maxSize: 6, graze: ['forest', 'plain'], spread: 2, homeRadius: 5,
    fleeRadius: 4, sneakRadius: 2, calmTicks: 24, walkSpeed: 0.2, fleeSpeed: 0.6, idleChance: 0.04,
    anchorEveryTicks: 36, breedSeason: 'spring', breedChance: 0.7, hp: 10,
    startDist: [8, 14], restockDays: 4, restockFar: 2, restockMax: 10,
  },
  fish: {
    spots: [6, 8], gap: 5, nearCamp: { count: 2, radius: 9 }, start: 12, max: 12, perDay: 2,
    seasonMult: { spring: 1, summer: 1, rain: 1.5, winter: 0.5 },
  },
};

// ====================== Path B : โลกหลังล่ม (STEP2A_SURVIVAL_CORE.md) ======================
/** ค่าทั้งหมดของ ruleset 'path_b' (ข้อมูลล้วน) · ตารางข้างบนเป็นของโหมดเดิมและไม่ถูกแก้ · โค้ดอ่านผ่านตัวช่วยใน state.js (bldgDef resDef stagesOf ...)
 *  buildingOverrides = ค่าที่ทับแถวใน BUILDINGS · retired* = ของที่ปิดใช้ · waterCap = เลี้ยงคนได้กี่คนในหน้าแล้ง
 *  forage : อาหารป่าจำกัด · cap = หน่วยสูงสุดต่อช่องตามชนิดช่อง · regrowChance = โอกาสงอกคืน 1 หน่วยต่อช่องต่อวันตามฤดู
 *  migrants : คนเร่ร่อนขอเข้า · chance = โอกาสต่อฤดู · waitDays = รอคำตอบกี่วัน · minDay = วันแรกที่มาได้
 *  crops : พืชไร่ 3 อย่าง · yield = อาหารต่อรอบเกี่ยวตอนดินเต็ม · soilDelta = +1 ดินจืดลง −1 ดินฟื้น หนึ่งขั้น · minSoilMult = ดินจืดแค่ไหนก็ยังได้ส่วนนี้ · wetTolerant = น้ำหลากไม่ล้างแปลง
 *  cropPlans : แผนปลูกของบ้านเพาะปลูก · staple = พืชหลักซ้ำ · rotate = ดินถึง soil.rotateBelow แล้วสลับปลูกถั่ว · pioneer : ตัวฉัน · orderTimeoutDays 0 = คำสั่งไม่หมดอายุ
 *  cold : คนไม่มีชุดกันหนาวรับงานหน้าหนาวได้ไม่เกิน nearFireRadius ช่องจากแคมป์ · drought : baseCap = คนที่แหล่งน้ำธรรมชาติเลี้ยงได้ · maxSlow = งานช้าลงมากสุดเมื่อขาดน้ำทั้งหมด */
export const PATH_B = Object.freeze({
  id: 'path_b', mapV: 2, daysPerSeason: 5, realSecPerDay: 150,
  start: {
    couples: 2, coupleAge: [20, 36], adults: 4, children: 1, elders: 0, hub: 'camp_pile',
    stock: { food: 18, wood: 7, herb: 2, clothes: 2 },
    visionRadius: 6,
  },
  retiredResources: ['clay', 'pottery', 'leather', 'copper_ore', 'tin_ore', 'bronze', 'charcoal', 'spear_brz'],
  retiredBuildings: ['clay_pit', 'kiln', 'prospector', 'mine', 'charcoal_kiln', 'smelter', 'monument'],
  resources: { clothes: { id: 'clothes', name: 'ชุดกันหนาว', tier: 1, category: 'crafted', weight: 1 } },
  buildings: {
    cistern: { id: 'cistern', name: 'หอเก็บน้ำฝน', stage: 1, cost: { wood: 5, stone: 3 }, workTime: 7, biomes: ['plain', 'riverbank', 'cliff_cave'], waterCap: 10, floodProof: false },
  },
  buildingOverrides: {
    gable_house: { cost: { wood: 6, stone: 2 } },
    family_house: { cost: { wood: 8, stone: 6 } },
    camp_up2: { cost: { wood: 6, stone: 2 } },
    camp_up3: { cost: { wood: 8, stone: 6 } },
    camp_up4: { cost: { wood: 10, stone: 10 } },
    storehouse: { cost: { wood: 5, stone: 2 } },
    farmstead: { stage: 1, cost: { wood: 6, stone: 2 }, fields: { max: 7, start: 4 } },
    farm: { name: 'แปลงพืช', stage: 1 },
    pen: { stage: 1, cost: { wood: 5 } },
    quarry: { stage: 1, cost: { wood: 4 } },
    tannery: { name: 'โรงเย็บชุดกันหนาว', stage: 1, cost: { wood: 5 }, inputs: { hide: 2, wood: 1 }, outputs: { clothes: 1 }, cycleMin: 180, outputCap: 10, keep: { clothes: 12 } },
    smokehouse: { cost: { wood: 5, stone: 3 } },
    salt_works: { cost: { wood: 4, stone: 3 } },
    outpost: { stage: 2, cost: { wood: 5, stone: 4 } },
    bridge: { stage: 2, cost: { wood: 8, stone: 4 } },
    stone_wall: { stage: 2 },
    forge: { name: 'โรงช่างเหล็กเก็บกู้', stage: 2, cost: { stone: 4, wood: 5 } },
  },
  stages: [
    { id: 1, name: 'กรอบที่ 1: เอาชนะสิ่งแวดล้อม', goals: { minYear: 2, campLevel: 2, buildings: { tent: 1, woodcutter: 1, cistern: 1 }, minRes: { clothes: 4 } }, unlocks: ['smokehouse', 'salt_works', 'outpost', 'bridge', 'forge', 'stone_wall', 'camp_up3'] },
    { id: 2, name: 'กรอบที่ 2: ขยายเขตตั้งถิ่นฐาน', goals: { minPop: 10, buildings: { storehouse: 1, smokehouse: 1, outpost: 1 }, hasCrossing: true }, unlocks: ['family_house', 'salt_lick', 'camp_up4'] },
    { id: 3, name: 'กรอบที่ 3: อยู่รอดยืนระยะ', goals: { minYear: 5, minPop: 16, campLevel: 4, minRevealedRatio: 0.35 }, unlocks: [] },
    { id: 4, name: 'กรอบที่ 4: เล่นไม่รู้จักจบ', endless: true, scaling: { raidStrengthPerYear: 0.15, hazardIntensityPerYear: 0.08 } },
  ],
  tribeBefriendCost: { food: 6, salt: 2 },
  wealth: { clothes: 2, hide: 1, salt: 2, foodPer10: 1 },
  forage: { reach: 6, cap: { forest: 1, lowland: 1, plain: 0 }, regrowChance: { spring: 0.002, summer: 0.001, rain: 0.002, winter: 0 } },
  migrants: { waitDays: 2, minDay: 3, chance: 0.45, skill: 0.6, age: 24, roles: ['woodcutter', 'hunter', 'fisher', 'farmer', 'tanner', 'builder', 'forager'] },
  soil: { lossPerHarvest: 0.6, min: 0, restPerSeason: 1, warnBelow: 0.5, rotateBelow: 0.55 },
  crops: {
    tubers: { id: 'tubers', name: 'หัวมัน', tile: 'plain', yield: 36, soilDelta: 1, minSoilMult: 0, wetTolerant: false, reap: 'dig' },
    taro: { id: 'taro', name: 'เผือก', tile: 'lowland', yield: 34, soilDelta: 1, minSoilMult: 0, wetTolerant: true, reap: 'lift' },
    beans: { id: 'beans', name: 'ถั่ว', tile: 'any', yield: 16, soilDelta: -1, minSoilMult: 0.75, wetTolerant: false, reap: 'pick' },
  },
  /** งานเปิดดินและลงพืช (ชั่วโมงแรงงาน) : รวมเท่าเวลาหว่านเดิม (FARM.sowHours) · reap ของพืช = วิธีเก็บ : dig ขุดหัว · lift ถอนหัว · pick เด็ดฝัก */
  /** ขนาดไร่ของบ้านเพาะปลูก : tiles = กี่ช่องติดกันเป็นผืนเดียว · hands = ชาวไร่ที่ต้องใช้ · feeds = พอเลี้ยงราวกี่คน (วัดจากเล่น 16 วันตอนดินยังดี · ไว้บอกผู้เล่น) (เขตที่ผู้เล่นวาดเองนับตามช่อง) */
  fieldSizes: { small: { id: 'small', tiles: 2, hands: 1, feeds: 6 }, medium: { id: 'medium', tiles: 4, hands: 1, feeds: 11 }, large: { id: 'large', tiles: 7, hands: 2, feeds: 19 } },
  fieldWork: { hours: { plough: 5, sow: 3 } },
  cropPlans: ['staple', 'rotate'],
  pioneer: { defaultName: 'ฉัน', maxNameLen: 20, orderTimeoutDays: 0 },
  /** บังคับตัวฉันเดินเอง (WASD / จอย) · หน่วยโลก (ช่องติดกันห่าง √3) : speed ต่อวินาทีจริง · timeScale = เวลาในเกมช้าลงเท่านี้ · body = รัศมีตัวคน
   *  solid / fire = รัศมีอาคารและกองไฟที่ชน · pass = อาคารที่เดินผ่านได้ · maxStep = ก้าวสูงสุดต่อคำสั่ง · perTick = ระยะสูงสุดต่อ tick · idleTicks = ปล่อยมือนานเท่านี้แล้วกลับไปทำงานเอง · minHp = เลือดต่ำกว่าสัดส่วนนี้ต้องเอาตัวรอดก่อน · joinAt = จุดเริ่มห่างจากตำแหน่งจริงได้ไม่เกินนี้
   *  climbMax = ปีนตลิ่งและผาได้กี่ขั้น · climbBand = ระยะรอบขอบที่นับว่ากำลังปีน · climbSlow[ขั้น] = ความเร็วตอนปีน · climbHome = ช่องต่อ tick ตอนปีนกลับเองจากที่ซึ่งคนอื่นเดินไม่ถึง · wade = พื้นที่ชาวบ้านเดินไม่ได้แต่ตัวฉันลุยได้ (น้ำ ยอดเขา) · wadeSlow = ความเร็วตอนลุย */
  walk: {
    speed: 1.9, timeScale: 0.5, body: 0.14, solid: 0.56, fire: 0.26, pass: ['farm', 'orchard', 'bridge', 'cliff_scaffold', 'sub_rail'],
    maxStep: 0.25, subStep: 0.05, perTick: 2.8, idleTicks: 8, minHp: 0.35, joinAt: 1.3, loaded: 0.85, sick: 0.8,
    climbMax: 2, climbBand: 0.45, climbSlow: [1, 0.6, 0.38], climbHome: 0.4, wade: ['stream', 'peak'], wadeSlow: 0.5,
  },
  hideKeep: 6,
  cold: { nearFireRadius: 3, outdoorRoles: ['forager', 'hunter', 'fisher', 'woodcutter', 'forester', 'digger', 'farmer', 'herder', 'scout', 'warrior', 'builder'] },
  drought: { baseCap: 2, maxSlow: 0.45 },
});

/** ต้นแบบ 5 วัน (docs/settlers/PROTO_5DAY.md) : โลก Path B ที่มี w.proto · เริ่มกลางซากหมู่บ้าน ซ่อมหรือรื้อซากก่อนพายุหนาวคืนที่ 5
 *  ruins : จำนวนซาก ระยะจากกองไฟ (ช่อง) · finds : ของที่รื้อได้ของแต่ละหลัง (หลังละแบบ ไม่ซ้ำ) · toolSpeed = งานเร็วขึ้นของผู้ใหญ่ที่มีเครื่องมือ 1 ชิ้นต่อคน
 *  storm : fromMinute = นาทีของวันสุดท้ายที่หิมะเริ่มตก · hitMinute = นาทีหลังเที่ยงคืนที่คิดผล · hp = ที่เสีย (open ไม่มีที่อุ่น · fire นอนข้างกองไฟที่ติดอยู่) · clothesSave = ที่ชุดกันหนาวช่วยลด */
export const PROTO = Object.freeze({
  id: 'five_days', days: 5, daysPerSeason: 6,   // ฤดูยาวกว่าเกม 1 วัน : คืนพายุ (หลังเที่ยงคืนวันสุดท้าย) ยังอยู่ฤดูเดิม
  stock: { food: 12, wood: 4, herb: 2 },
  ruins: { count: 5, dist: [2, 4], gap: 2 },
  ruin: 'ruin_house', home: 'ruin_home', bare: 'ruin_bare',
  buildings: ['woodcutter', 'hunter', 'fisher'],
  finds: {
    smith: { id: 'smith', name: 'บ้านช่าง', gives: { tools: 3 } },
    kitchen: { id: 'kitchen', name: 'บ้านครัว', gives: { food: 10 } },
    tailor: { id: 'tailor', name: 'บ้านช่างเย็บ', gives: { clothes: 2 } },
    timber: { id: 'timber', name: 'บ้านไม้เก่า', gives: { wood: 6, stone: 2 } },
    healer: { id: 'healer', name: 'บ้านหมอ', gives: { herb: 4, clothes: 1 } },
  },
  toolSpeed: 1.35,
  storm: { fromMinute: 960, hitMinute: 180, hp: { open: 22, fire: 20 }, clothesSave: 11 },
  resources: { tools: { id: 'tools', name: 'เครื่องมือเหล็ก', tier: 1, category: 'crafted', weight: 1 } },
  sites: {
    ruin_house: { id: 'ruin_house', name: 'ซากบ้าน', stage: 1, cost: {}, workTime: 0, biomes: ['plain', 'riverbank'], auto: true, proto: true, floodProof: true },
    ruin_home: { id: 'ruin_home', name: 'บ้านที่ซ่อมแล้ว', stage: 1, cost: { wood: 6, stone: 2 }, workTime: 24, biomes: ['plain', 'riverbank'], auto: true, proto: true, beds: 3, floodProof: true },
    ruin_bare: { id: 'ruin_bare', name: 'ซากที่รื้อแล้ว', stage: 1, cost: {}, workTime: 18, biomes: ['plain', 'riverbank'], auto: true, proto: true, floodProof: true },
  },
});

/** ต้นแบบเมือง ("town") : โลก Path B ที่มี w.town · เมืองเล็กที่อยู่ได้แล้ว กับซาก 4 แห่งรอบเมือง ซากละของหนึ่งชิ้นที่เปลี่ยนเมือง
 *  sites : อาคารของโหมดนี้ (โหมดอื่นวางไม่ได้) · start = อาคารที่มีตั้งแต่เริ่ม · buildings = ชนิดที่วางได้ · ruins : item = ของที่เจอ to = อาคารที่ติดตั้ง scrap = เศษเหล็กที่แบกกลับ
 *  trip : searchHours installHours = ชั่วโมงแรงงานรวมของทั้งทีม · team = จำนวนคน · food = เสบียงต่อคน (big dry = เมื่อมีตู้อบแห้ง)
 *  ผลของของ : seed = แปลงโตเร็วและได้มากขึ้น · pump = น้ำพอคนมากขึ้นและมีคนมาอยู่เพิ่ม · dryer = อาหารหมดช้าลง เสบียงเบา ไปได้มากคน */
export const TOWN = Object.freeze({
  id: 'town', daysPerSeason: 10,
  start: { couples: 3, adults: 6, children: 1, stock: { food: 24, wood: 12, stone: 6, herb: 2, clothes: 2 } },
  prebuilt: ['town_home', 'town_water', 'town_kitchen', 'farmstead'],
  buildings: ['town_home', 'town_shop', 'farmstead', 'farm', 'orchard'],
  lot: { dist: [1, 3], gap: 2 },
  ruinDist: [8, 11], ruinSight: 2,
  ruins: {
    home: { id: 'home', type: 'town_ruin_home', name: 'บ้านร้าง', item: 'seed', to: 'farmstead', scrap: 3 },
    garage: { id: 'garage', type: 'town_ruin_garage', name: 'โรงซ่อมเก่า', item: 'pump', to: 'town_water', scrap: 4 },
    diner: { id: 'diner', type: 'town_ruin_diner', name: 'ร้านอาหารร้าง', item: 'dryer', to: 'town_kitchen', scrap: 3 },
    grove: { id: 'grove', type: 'town_ruin_grove', name: 'สวนส้มร้าง', item: 'citrus', to: 'farmstead', scrap: 0, dist: [4, 6], fruit: 16, digHours: 6 },
  },
  trip: { searchHours: 20, installHours: 4, team: 2, food: 2, teamBig: 3, foodDry: 1 },
  /** เจอของชิ้นแรกแล้วเลือก : กลับเลย หรือค้นต่อ hours ชั่วโมงแรงงาน · luck = โอกาสเจอของเพิ่ม (loot ตามซาก · กองไว้ที่ซากให้คนขนมาเก็บ) · hurt = โอกาสเจ็บ 1 คน เสีย hp · ไม่เลือกภายใน waitHours = กลับ */
  deeper: { hours: 10, waitHours: 3, luck: 0.7, hurt: 0.35, hp: 35, loot: { home: ['clothes', 3], garage: ['tools', 2], diner: ['food', 12] } },
  /** สวนส้ม : ปลูกครั้งเดียวเก็บทุกปี · ruins.grove.fruit = ผลที่เก็บกลับได้ถ้าเลือกกินก่อน (ครั้งเดียว) digHours = ชั่วโมงแรงงานไปขุดกล้ารอบสอง
   *  sizes : tiles = ช่อง (ช่องละ perTile ต้น) hands = ชาวไร่ที่เพิ่มจากไร่ผัก · radius = หาที่ปลูกห่างบ้านได้กี่ช่อง (ลองวงใกล้ก่อน)
   *  hours = ชั่วโมงแรงงานต่อต้น (water = ต่อต้นต่อวัน) · growDays = วันที่ต้นกล้าโตจนให้ผลได้ (รดน้ำครบ) · dry = โตกี่ส่วนเมื่อไม่มีคนรดน้ำ
   *  season = ระยะของต้นที่โตแล้วตามฤดู · frost : คลุมต้นเล็กตั้งแต่วันที่ coverDay ของฤดูฝน · covered = ส่วนที่ยังโตได้ในหน้าหนาว · loss = วันโตที่เสียต่อวันถ้าไม่ได้คลุม
   *  fruit = ผลต่อต้นต่อปี (ดูแลครบ) · poor = ส่วนที่ได้เมื่อไม่ดูแลเลย · unpruned = ตัวคูณปีที่ไม่ได้ตัดแต่งกิ่ง · old = ต้นเก่าในสวนร้าง : fruit ต่อปี · prune pick = ชั่วโมงฟื้นต้นและเก็บผล · ripeDays = ฟื้นแล้วผลสุกในกี่วัน */
  orchard: {
    perTile: 8, radius: [3, 5, 8], sizes: { small: { id: 'small', tiles: 2, hands: 0 }, medium: { id: 'medium', tiles: 4, hands: 0 }, large: { id: 'large', tiles: 7, hands: 1 } },
    hours: { dig: 0.5, plant: 0.4, cover: 0.2, water: 0.075, pick: 0.4, prune: 0.3 }, growDays: 26, dry: 0.5,
    season: { spring: 'bloom', summer: 'green', rain: 'green', winter: 'ripe' }, frost: { coverDay: 8, covered: 0.5, loss: 0.8 },
    fruit: 4, poor: 0.6, unpruned: 0.75, old: { fruit: 14, prune: 6, pick: 2, ripeDays: 4 },
  },
  sown: { fields: 2, growth: 2 },
  seed: { growth: 2, yield: 1.5, boost: 2 },
  water: { base: 8, pump: 16 }, pump: { newcomers: 3 },
  dryer: { meals: 0.75 },
  resources: {
    scrap: { id: 'scrap', name: 'เศษเหล็ก', tier: 1, category: 'raw', weight: 1 },
    seed: { id: 'seed', name: 'เมล็ดปริศนา', tier: 1, category: 'crafted', weight: 1 },
    pump: { id: 'pump', name: 'เครื่องสูบน้ำ', tier: 1, category: 'crafted', weight: 2 },
    dryer: { id: 'dryer', name: 'ตู้อบแห้ง', tier: 1, category: 'crafted', weight: 2 },
    citrus: { id: 'citrus', name: 'กล้าส้ม', tier: 1, category: 'crafted', weight: 1 },
  },
  sites: {
    town_home: { id: 'town_home', name: 'บ้าน', stage: 1, cost: { wood: 6, stone: 2 }, workTime: 8, biomes: ['plain', 'riverbank'], town: true, beds: 5, floodProof: true },
    town_shop: { id: 'town_shop', name: 'โรงช่าง', stage: 1, cost: { wood: 6, stone: 4 }, workTime: 10, biomes: ['plain', 'riverbank'], town: true, floodProof: true,
      role: 'smith', slots: 1, inputs: { scrap: 1, wood: 1 }, outputs: { tools: 1 }, cycleMin: 120, keep: { tools: 9 } },
    town_water: { id: 'town_water', name: 'จุดน้ำ', stage: 1, cost: {}, workTime: 8, biomes: ['plain', 'riverbank'], town: true, auto: true, floodProof: true },
    town_kitchen: { id: 'town_kitchen', name: 'ครัวรวม', stage: 1, cost: {}, workTime: 8, biomes: ['plain', 'riverbank'], town: true, auto: true, storageCap: 60, floodProof: true },
    town_ruin_home: { id: 'town_ruin_home', name: 'บ้านร้าง', stage: 1, cost: {}, workTime: 0, biomes: ['plain', 'riverbank'], town: true, auto: true, floodProof: true },
    town_ruin_garage: { id: 'town_ruin_garage', name: 'โรงซ่อมเก่า', stage: 1, cost: {}, workTime: 0, biomes: ['plain', 'riverbank'], town: true, auto: true, floodProof: true },
    town_ruin_diner: { id: 'town_ruin_diner', name: 'ร้านอาหารร้าง', stage: 1, cost: {}, workTime: 0, biomes: ['plain', 'riverbank'], town: true, auto: true, floodProof: true },
    town_ruin_grove: { id: 'town_ruin_grove', name: 'สวนส้มร้าง', stage: 1, cost: {}, workTime: 0, biomes: ['plain', 'riverbank'], town: true, auto: true, floodProof: true, role: 'farmer', slots: 1 },
    orchard: { id: 'orchard', name: 'สวนส้ม', stage: 1, cost: {}, workTime: 0, biomes: ['plain', 'riverbank'], town: true, auto: true, floodProof: true, role: 'farmer', slots: 1 },
    sub_clinic: { id: 'sub_clinic', name: 'คลินิกร้าง', stage: 1, cost: {}, workTime: 0, biomes: ['plain', 'riverbank'], town: true, auto: true, floodProof: true },
    sub_rail: { id: 'sub_rail', name: 'ราวเหล็กเก่า', stage: 1, cost: {}, workTime: 0, biomes: ['plain', 'riverbank'], town: true, auto: true, floodProof: true },
    sub_shop: { id: 'sub_shop', name: 'ร้านขายของร้าง', stage: 1, cost: {}, workTime: 0, biomes: ['plain', 'riverbank'], town: true, auto: true, floodProof: true },
  },
});

/** ชานเมืองเก่าของต้นแบบเมือง (docs/settlers/SUBURB.md) : ถนนเก่าในหมอกไปถึงถนนตรงที่มีอาคารร้างสองข้าง เปิดทีละช่วง
 *  dist = ปากถนนห่างกองไฟกี่ช่อง · partTiles × parts = ความยาวถนน · lots = [ช่องถนนที่อาคารตั้งข้าง ๆ, ฝั่ง 0 | 1] · order = ชนิดอาคาร (สลับตาม seed · หลังแรกเป็นบ้านเสมอ) · roadFrom = วาดถนนตั้งแต่ห่างกองไฟกี่ช่อง · grove = [ต้นไม้ขึ้นห่างถนนตรงไม่เกินกี่ช่อง, สัดส่วนช่องที่มีต้นไม้]
 *  searchHours deepHours = ชั่วโมงแรงงานรวมของทีมต่อหลัง · luck hurt hp = ค้นลึก : โอกาสได้ของเพิ่ม โอกาสเจ็บ เลือดที่เสีย · bonus = ของเพิ่มเป็นกี่ส่วนของกองแรก · loot = [ของ, จำนวน, น้ำหนักสุ่ม]
 *  slump = จุดถนนทรุด : [ขั้นเนินที่นับต้องห่างต้นถนนอย่างน้อยกี่ช่อง, ไม่มีเนิน = ห่างปลายถนนกี่ช่อง] · rail = ราวเหล็กตรงจุดนั้น : strip = รื้อ (ได้แน่นอน ค้นลึกไม่ได้) · hours = ชั่วโมงแรงงานรวมแทน searchHours */
export const SUBURB = Object.freeze({
  dist: [14, 20], parts: 3, partTiles: 3, gap: 3, sight: 2, roadFrom: 4, grove: [3, 0.55],
  lots: [[0, 0], [2, 1], [3, 0], [5, 1], [6, 0], [8, 1], [8, 0]], order: ['home', 'shop', 'home', 'clinic', 'garage', 'home', 'diner'],
  searchHours: 8, deepHours: 6, waitHours: 3, luck: 0.6, hurt: 0.3, hp: 30, bonus: 0.75, slump: [4, 3],
  kinds: {
    rail: { id: 'rail', type: 'sub_rail', name: 'ราวเหล็กเก่า', strip: true, hours: 4, loot: [['scrap', 4, 1]] },
    home: { id: 'home', type: 'town_ruin_home', name: 'บ้านร้าง', loot: [['clothes', 3, 3], ['food', 8, 3], ['tools', 1, 2], ['herb', 2, 1]] },
    diner: { id: 'diner', type: 'town_ruin_diner', name: 'ร้านอาหารร้าง', loot: [['food', 14, 3], ['scrap', 3, 1]] },
    garage: { id: 'garage', type: 'town_ruin_garage', name: 'อู่ซ่อมรถร้าง', loot: [['scrap', 6, 3], ['tools', 2, 2]] },
    clinic: { id: 'clinic', type: 'sub_clinic', name: 'คลินิกร้าง', loot: [['herb', 6, 3], ['clothes', 3, 1]] },
    shop: { id: 'shop', type: 'sub_shop', name: 'ร้านขายของร้าง', loot: [['food', 10, 2], ['clothes', 4, 2], ['tools', 2, 1]] },
  },
});

/** อาคารที่มีเฉพาะใน Path B อ่านผ่านโปรโตไทป์ของ BUILDINGS ได้ (ไม่ใช่คีย์ของตาราง : Object.keys / hasOwn / JSON ของ BUILDINGS เท่าเดิมทุกตัว)
 *  เพราะโค้ดเส้นทาง ป่า และภาพ (map.js wildlife.js world3d.js) อ่าน BUILDINGS[site.type] ตรง ๆ กับทุก site ในโลก */
Object.setPrototypeOf(BUILDINGS, Object.create(Object.prototype, Object.fromEntries(Object.entries({ ...PATH_B.buildings, ...PROTO.sites, ...TOWN.sites }).map(([id, value]) => [id, { value }]))));
