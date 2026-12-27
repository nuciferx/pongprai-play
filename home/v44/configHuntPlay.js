// configHuntPlay.js — ค่าคงที่ของกติกาทุ่งรอยเท้ารุ่น 2 : สมองสัตว์ หอก เซฟ และข้อความสอน (ผังกับของป่าอยู่ที่ configHunting.js)
// ไม่ import อะไร (ห้ามวนกลับ config.js) · หน่วยระยะ = หน่วยเกมบนระนาบ x,z · เวลาสมองเป็นวินาทีจำลอง นับเป็น tick 1/60
// เพิ่มชนิดสัตว์ = เพิ่มแถวใน ANIMALS แล้วเพิ่มตัวใน ROSTER (โค้ดไม่ผูกกับชนิด)

/** นาฬิกาจำลองคงที่ : ทุก FPS ได้ผลเท่ากัน */
export const SIM = Object.freeze({ rate: 60, eps: 1e-6, maxTicks: 300 });

/** น้ำเปิด : ห่างแกนลำธารน้อยกว่านี้ (นอกสะพาน) ศูนย์กลางตัวห้ามเข้า */
export const WATER = 1;

/** ประสาทสัมผัส : ความสูงตา (เท่าของความสูงตัว) หน้าอกคน ตัวคูณระยะเห็น เสียงตามท่าทาง อัตราขึ้นของ A และเกณฑ์ */
export const SENSE = Object.freeze({
  eye: 0.8, chest: 0.65, chestLow: 0.35, step: 0.125,
  hideMul: 0.4, thinMul: 0.7, thinRun: 1, grazeMul: 0.85, restMul: 0.7,   // restMul = ตัวที่นอนอยู่เห็นสั้นลง (ยังได้ยินปกติ จึงตื่นเมื่อได้ยิน)
  hear: Object.freeze({ sneak: 0.8, walk: 3.5, run: 7.5, ride: 8 }),
  rise: Object.freeze({ see: 45, hear: 25, smell: 20 }), fall: 22, max: 100,
  suspect: 30, suspectOff: 20, watch: 60, watchOff: 40, flee: 90, hideA: 60,
  stalk: 0.35,                      // ย่อในพงเข้าข้างหลัง (นอกมุมตา) : ระยะ close เหลือเท่านี้ของเดิม จึงเข้าไปตีระยะประชิดได้
  turn: Math.PI,                    // เลี้ยวหาต้นสัญญาณ ไม่เกิน rad/วินาที
  spawnAway: 5, hideAway: 5,        // เกิดที่ H ไกลกว่าเมื่อคนใกล้ C กว่านี้ · ออกจาก hide เมื่อคนห่าง H และ C เท่านี้
});

/** เส้นทางหนี : limit = ขอบที่จุดหลบใช้ได้ · person = รัศมีรอบคนที่เส้นห้ามผ่าน · zig = เยื้องฉากของ R · lost = ลองวางทางใหม่ทุกกี่ tick เมื่อปิดหมด · radiusMax = ช่องชั่วคราวในรัศมีเท่านี้ */
export const FLEE = Object.freeze({ limit: 45, edge: 48, sample: 0.125, water: 0.2, grid: 0.5, person: 1, zig: 0.5, lost: 30, radiusMax: 8, stall: 30, stallEps: 1e-4 });

/**
 * ชนิดสัตว์ (ตารางข้อมูล) : hours = ช่วงกิน [[ชม.เริ่ม, ชม.จบ)] · see/arc = ระยะเห็น/มุมรวม (องศา) · smell = ระยะกลิ่น (0 = ไม่มี)
 * close = ชิดจนหนี · walk/flee = ความเร็ว · graze/peek/hideMin = วินาที · radius = รัศมีตัวตอนเดินหนี · size = ยาว × สูง (ตัวละคร footY)
 * zigzag = หนีซิกแซก · hideClip = ท่าตอนหลบ · items = ได้ต่อหนึ่งตัว · hit = ระยะโดนหอก (ไม่ใส่ = SPEAR.hit) · fly = บิน { takeoff วิ, height สูงจากพื้น, land วิสุดท้ายที่ลดระดับ }
 * suspectClip = ท่าตอนสงสัย (ไม่ใส่ = idle) · stagger = เริ่มกินเหลื่อมตามเลขท้าย id × วินาที · guard = ฝูงมีตัวเฝ้า · alertNews = ตัวหนึ่งจ้อง ส่งข่าวให้เพื่อนในฝูง
 */
export const ANIMALS = Object.freeze({
  rabbit: Object.freeze({
    label: 'กระต่าย', hours: Object.freeze([[6, 11], [15, 20]]), see: 5.5, arc: 260, smell: 0, close: 1.5,
    walk: 0.65, flee: 3.2, graze: 5, peek: 1.2, hideMin: 4, radius: 0.18, size: Object.freeze({ len: 0.43, h: 0.46 }),
    zigzag: true, hideClip: 'crouch', items: Object.freeze({ meat: 1 }),
  }),
  pheasant: Object.freeze({
    label: 'ไก่ป่า', hours: Object.freeze([[8, 12], [15, 19]]), see: 4.5, arc: 240, smell: 0, close: 1.8,
    walk: 0.8, flee: 4, graze: 4, peek: 1.4, hideMin: 6, radius: 0.2, size: Object.freeze({ len: 0.45, h: 0.32 }),
    zigzag: false, hideClip: 'crouch', suspectClip: 'crouch', stagger: 0.6, hit: 0.45, items: Object.freeze({ meat: 1, feather: 2 }),
    fly: Object.freeze({ takeoff: 0.3, height: 1.2, land: 0.3 }),
  }),
  deer: Object.freeze({
    label: 'กวาง', hours: Object.freeze([[6, 9], [16, 20]]), see: 9, arc: 280, smell: 0, close: 3,
    walk: 1, flee: 4.5, graze: 6, peek: 2, hideMin: 8, radius: 0.45, size: Object.freeze({ len: 0.95, h: 0.85 }),
    zigzag: false, hideClip: 'idle', hit: 0.65, guard: true, alertNews: true, items: Object.freeze({ meat: 3, hide: 1 }),
  }),
  // ภัย (v6) : hp = ทนกี่แรง (ไม่ใส่ = ล้มทันที) · threat = ชนิดสมองภัย (ค่าใน configPredators.js) · close ใช้ทำท่าขู่ ไม่ใช่หนี
  boar: Object.freeze({
    label: 'หมูป่า', hours: Object.freeze([[13, 18]]), see: 6, arc: 220, smell: 0, close: 2.6,
    walk: 0.8, flee: 3.4, graze: 5, peek: 1.2, hideMin: 4, radius: 0.3, size: Object.freeze({ len: 0.83, h: 0.5 }),
    zigzag: false, hideClip: 'idle', hit: 0.75, hp: 2, threat: 'boar', items: Object.freeze({ meat: 4, hide: 1 }),
  }),
  wolf: Object.freeze({
    label: 'หมาป่า', hours: Object.freeze([[5, 8], [17, 22]]), see: 9, arc: 220, smell: 0, close: 5,
    walk: 1.1, flee: 3.8, graze: 4, peek: 1.2, hideMin: 8, radius: 0.25, size: Object.freeze({ len: 0.64, h: 0.44 }),
    zigzag: false, hideClip: 'idle', hit: 0.65, hp: 2, threat: 'wolf', stagger: 0.5, items: Object.freeze({ meat: 1, hide: 2 }),
  }),
});

/** ฝูง : news = A ที่เพิ่มให้เพื่อนเมื่อมีตัวจ้อง · radius = ข่าวถึงเพื่อนในระยะนี้ · duty = ตัวเฝ้าผลัดกันทุกกี่วินาทีของการกิน · sweep/cycle = กวาดสายตา ± องศา ครบไปกลับในกี่วินาที · axis = ทิศกลาง (yaw ของ +x) */
export const FLOCK = Object.freeze({ news: 60, radius: 10, duty: 8, sweep: 60, cycle: 4, axis: Math.PI / 2 });

/** ซาก : ท่า die ที่ภาพเล่นครั้งเดียวแล้วค้าง · เล่นเมื่อโดนในรอบเล่นนี้เท่านั้น (เปิดเซฟใหม่ = เฟรมสุดท้าย) · ถ้าไม่มีคลิป die ภาพพลิกตัวนอนตะแคงแทน */
export const CARCASS = Object.freeze({ clip: 'die', lay: Math.PI / 2 });

/** ตัวในทุ่ง (id ถาวรในเซฟ) : clearing = id ลานใน S.clearings · slot = เลื่อน z ของฝูง · flock = ชื่อฝูง (ไม่ใส่ = ตัวเดี่ยว) · teach = รอบสอน (กินที่ C จนเก็บห่อสำเร็จ) */
export const ROSTER = Object.freeze([
  Object.freeze({ id: 'R1', kind: 'rabbit', clearing: 'R1', slot: 0, teach: true }),
  Object.freeze({ id: 'R2', kind: 'rabbit', clearing: 'R2', slot: 0 }),
  Object.freeze({ id: 'R3', kind: 'rabbit', clearing: 'R3', slot: 0 }),
  Object.freeze({ id: 'P0', kind: 'pheasant', clearing: 'P', slot: 0, flock: 'P' }),
  Object.freeze({ id: 'P1', kind: 'pheasant', clearing: 'P', slot: -1, flock: 'P' }),
  Object.freeze({ id: 'P2', kind: 'pheasant', clearing: 'P', slot: 1, flock: 'P' }),
  Object.freeze({ id: 'D0', kind: 'deer', clearing: 'D', slot: 0, flock: 'D' }),
  Object.freeze({ id: 'D1', kind: 'deer', clearing: 'D', slot: -1, flock: 'D' }),
  Object.freeze({ id: 'D2', kind: 'deer', clearing: 'D', slot: 1, flock: 'D' }),
  // วงนอก (แผนที่ 4 เท่า) : กระต่ายสองลาน · ไก่ป่าฝูง Q ที่ลาน P2 · กวางฝูง E ที่ลาน D2 · ลาน W1 (predator) ไม่มีตัว
  Object.freeze({ id: 'R4', kind: 'rabbit', clearing: 'R4', slot: 0 }),
  Object.freeze({ id: 'R5', kind: 'rabbit', clearing: 'R5', slot: 0 }),
  Object.freeze({ id: 'Q0', kind: 'pheasant', clearing: 'P2', slot: 0, flock: 'Q' }),
  Object.freeze({ id: 'Q1', kind: 'pheasant', clearing: 'P2', slot: -1, flock: 'Q' }),
  Object.freeze({ id: 'Q2', kind: 'pheasant', clearing: 'P2', slot: 1, flock: 'Q' }),
  Object.freeze({ id: 'E0', kind: 'deer', clearing: 'D2', slot: 0, flock: 'E' }),
  Object.freeze({ id: 'E1', kind: 'deer', clearing: 'D2', slot: -1, flock: 'E' }),
  Object.freeze({ id: 'E2', kind: 'deer', clearing: 'D2', slot: 1, flock: 'E' }),
  // v6 : หมูป่าที่ลาน B (16,12) · ฝูงหมาป่า W ที่ลาน W1 (30,-30)
  Object.freeze({ id: 'B0', kind: 'boar', clearing: 'B', slot: 0 }),
  Object.freeze({ id: 'W0', kind: 'wolf', clearing: 'W1', slot: 0, flock: 'W' }),
  Object.freeze({ id: 'W1', kind: 'wolf', clearing: 'W1', slot: -1, flock: 'W' }),
  Object.freeze({ id: 'W2', kind: 'wolf', clearing: 'W1', slot: 1, flock: 'W' }),
  // v7 : หมูป่าตัวที่สองอยู่ใต้ (ตะวันออกเฉียงใต้) · หมาป่าสามตัวคนละเขต (จุดประจำของแต่ละตัวอยู่ configRoam.js HAUNTS · ลานที่ระบุ = ลานนำทางเท่านั้น)
  Object.freeze({ id: 'B1', kind: 'boar', clearing: 'B', slot: 0 }),
]);

/** หอกหนึ่งเล่ม (พุ่ง) : reach = ระยะเลือกเป้า · draw/flight = tick ง้าง/บิน (0.60/0.35 วิ) · hit = ระยะโดน · arc = ความโค้ง · noise = เสียงกระทบ · pick = ระยะเก็บ · gather = ms ท่าเก็บ */
export const SPEAR = Object.freeze({ reach: 4.5, draw: 36, flight: 21, hit: 0.45, hand: 0.8, arc: 0.6, sample: 0.125, noise: 4.5, pick: 1.25, gather: 450, ridgePad: 0.02, ridgeTail: 0.25 });

export const SAVE = Object.freeze({ version: 2, pathMax: 40, parkX: 1.5 });

/** ชื่อคลิปที่ภาพใช้ (ตรงกับ <ชนิด>2.glb · ไม่มีไฟล์ 2 ใช้ <ชนิด>.glb) */
export const CLIP = Object.freeze({ idle: 'idle', walk: 'walk', graze: 'graze', alert: 'alert', run: 'run', flee: 'flee', crouch: 'crouch', takeoff: 'takeoff', fly: 'fly', die: 'die', stalk: 'stalk', warn: 'warn', charge: 'charge', hit: 'hit', drink: 'drink', scratch: 'scratch', root: 'root', rest: 'rest', howl: 'howl', eat: 'eat' });
/** คลิปที่ไฟล์เก่าไม่มี ใช้ตัวนี้แทน */
export const CLIP_FALLBACK = Object.freeze({ flee: 'run', fly: 'run', takeoff: 'run', crouch: 'idle', die: 'idle', stalk: 'walk', warn: 'alert', charge: 'run', hit: 'idle', drink: 'graze', scratch: 'graze', root: 'graze', eat: 'graze', rest: 'crouch', howl: 'alert' });

/** บทสอนรอบแรก : arrive = เข้าใกล้จุดภายในเท่านี้ถึงเปลี่ยนจุด · cam = หมุนกล้องเกินนี้ (rad) เปลี่ยนข้อความ · retreat = ถอยห่าง C เกินนี้แล้วรอ · see = กระต่ายอยู่ในระยะนี้จึงบอกเรื่องย่อง (ถือหิน) */
export const TEACH = Object.freeze({ arrive: 0.5, camTurn: 0.35, retreat: 5, range: 4.5, see: 8, camStart: -1.0 });

export const HUNT_TEXT = Object.freeze({
  enter: 'เดินตามลูกศรไปหากระต่าย', enterCam: 'เดินตามลูกศรเข้าหญ้าสูง', creep: 'เงยหน้าก็หยุด ก้มกินค่อยไป',
  hold: 'กดค้างให้วงเต็ม แล้วปล่อย', carcass: (label) => `แตะ${label}เพื่อเก็บ`, spear: 'แตะหอกเพื่อเก็บ', back: 'ถอยห่างลาน รอกระต่ายกลับมา',
  throwBtn: 'พุ่งหอก', drawing: 'ง้าง…', release: 'ปล่อยเพื่อพุ่ง', pick: (label) => `เก็บ${label}`, pickSpear: 'เก็บหอก',
  dismount: 'ต้องลงจากหลังสัตว์ก่อน',
  snareMeat: (n) => `ได้เนื้อจากบ่วงเดิม ${n} ชิ้น`,
});
