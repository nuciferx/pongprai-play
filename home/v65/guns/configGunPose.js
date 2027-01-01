// configGunPose.js — ท่าถือ เล็ง ยิง และบรรจุ : จุดจับบนอาวุธ (ซม. แกน x ปากกระบอก y ขึ้น z ขวา) และตำแหน่งอาวุธเทียบอก (เมตร)
import { BOW, CROSSBOW, PISTOL, SHOTGUN } from './configGuns.js';

const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
/** จุดจับ : p · up = แนวด้ามออกทางนิ้วชี้ · tip = ทิศปลายนิ้ว (กรอบเดียวกับ handGrip.js) */
const at = (p, up, tip) => Object.freeze({ p, up, tip });
export const ANCHOR = Object.freeze({
  [PISTOL]: Object.freeze({ grip: at([-5.6, -5.6, 0], [0.3, 0.95, 0], [0.95, -0.3, 0]), wrap: at([-4.2, -6.4, -1.6], [0.3, 0.95, 0], [0.9, -0.3, 0.3]), base: at([-8.2, -11.6, 0], X, Z), slide: at([-6, 2.4, 0], [-1, 0, 0], Z) }),
  [SHOTGUN]: Object.freeze({ grip: at([-18, -6, 0], [0.5, 0.86, 0], [0.86, -0.5, 0]), pump: at([13.5, -3.9, 0], X, Z), butt: at([-49.8, -6.5, 0], X, Z), port: at([1, -5.5, -0.5], X, Z) }),
  [BOW]: Object.freeze({ grip: at([0, -1.5, 0], Y, X), string: at([0, 0, 0], Y, X) }),
  [CROSSBOW]: Object.freeze({ grip: at([-16, -9, 0], [0.5, 0.86, 0], [0.86, -0.5, 0]), fore: at([9, -4.8, 0], X, Z), butt: at([-44.6, -6, 0], X, Z), rail: at([6, 3, 0], [-1, 0, 0], [0, -0.3, -1]), ropeR: at([0, 1.5, 9], [0, 0, -1], X), ropeL: at([0, 1.5, -9], Z, X) }),
});
/** จุดบนตัว เทียบอก (เมตร · ขวา ขึ้น หน้า) : ถุงกระสุนหน้าเอวซ้าย กระบอกลูกธนูที่สะโพกขวา */
export const BODY = Object.freeze({
  pouch: Object.freeze({ p: [-0.13, -0.3, 0.13], up: [-1, 0, 0], tip: [0, -1, 0.2] }),
  quiver: Object.freeze({ p: [0.21, -0.25, 0.06], up: [1, 0, 0], tip: [0, -1, 0.1] }),
});

/**
 * p = ตำแหน่งจุดศูนย์กลางอาวุธเทียบอก [ขวา ขึ้น หน้า] เมตร (ground = เทียบพื้นใต้ตัว) · pitch กดปลายลง · yaw หันซ้าย · roll เอียงขวา (องศา)
 * seat = ยึดพานท้ายไว้ที่ร่องไหล่ขวา [ขวา ขึ้น หน้า] เมตรจากข้อไหล่ ปืนหมุนรอบจุดนี้ (ไม่ใช้ p) · cheek = แนบแก้ม [ก้ม เอียงขวา หันขวา] องศา · press = ทิ้งน้ำหนักลงเท้าหน้า [หน้า ลง] เมตร
 * twist = บิดอกไปทางขวา · lean = ก้ม · tilt = เอียงหัวหาพานท้าย · r l = มือขวา/ซ้ายจับอะไร (null = ปล่อยแกว่งตามท่าเดิน)
 */
const pose = (o) => Object.freeze({ yaw: 0, roll: 0, pitch: 0, twist: 0, lean: 0, tilt: 0, seat: null, cheek: null, press: null, r: 'grip', l: null, ...o });
/** ประทับบ่า (ลูกซอง หน้าไม้) : พานท้ายแนบร่องไหล่ แก้มแนบปืน โน้มไปหน้า */
const SHOULDERED = Object.freeze({ seat: [0.0, -0.085, 0.135], cheek: [14, 12, 0], press: [0.07, 0.03], twist: 14, lean: 12 });
export const POSE = Object.freeze({
  [PISTOL]: Object.freeze({
    rest: pose({ p: [0.2, -0.22, 0.2], pitch: 48, yaw: 6 }), aim: pose({ p: [0.03, 0.2, 0.44], l: 'wrap', lean: 6 }),
    work: pose({ p: [0.09, 0.06, 0.31], pitch: -18, yaw: 16, roll: 14, l: 'wrap', lean: 4 }),
  }),
  [SHOTGUN]: Object.freeze({
    rest: pose({ p: [0.03, -0.24, 0.25], pitch: -12, yaw: 52, roll: -8, l: 'pump', twist: 8 }), aim: pose({ ...SHOULDERED, p: [0.17, 0.09, 0.5], l: 'pump' }),
    work: pose({ p: [0.08, -0.02, 0.32], pitch: -14, yaw: 24, roll: -38, l: 'pump', twist: 20, lean: 6 }),
  }),
  [BOW]: Object.freeze({
    rest: pose({ p: [-0.22, -0.26, 0.16], pitch: 30, yaw: 8, roll: -14, r: null, l: 'grip' }), aim: pose({ p: [-0.05, 0.17, 0.52], r: 'string', l: 'grip', twist: 46, roll: 8 }),
    work: pose({ p: [-0.12, -0.04, 0.34], pitch: 14, yaw: -8, roll: 28, r: 'string', l: 'grip', twist: 14 }),
  }),
  [CROSSBOW]: Object.freeze({
    rest: pose({ p: [0.03, -0.14, 0.26], pitch: 26, yaw: 40, roll: -6, l: 'fore', twist: 8 }), aim: pose({ ...SHOULDERED, p: [0.12, 0.12, 0.45], l: 'fore' }),
    work: pose({ p: [0.05, -0.06, 0.32], pitch: 4, yaw: 16, l: 'fore', twist: 8, lean: 10 }), cock: pose({ p: [0, 0.51, 0.3], ground: true, pitch: 86, r: 'ropeR', l: 'ropeL', lean: 34 }),
  }),
});
/** ขั้นบรรจุ → ท่าและจุดที่มือไป · from = เลยส่วนนี้ของขั้นแล้วเปลี่ยนไปจุดใหม่ */
export const STEP_POSE = Object.freeze({
  [PISTOL]: { out: { pose: 'work', l: 'base' }, fetch: { pose: 'work', l: 'pouch' }, in: { pose: 'work', l: 'base' }, rack: { pose: 'work', l: 'slide' } },
  [SHOTGUN]: { tip: { pose: 'work', l: 'pouch' }, shell: { pose: 'work', l: 'port', then: [0.55, 'pouch'] }, level: { pose: 'work', l: 'pump' }, rack: { l: 'pump' } },
  [BOW]: { reach: { pose: 'work', r: 'quiver' }, nock: { pose: 'work', r: 'string' } },
  [CROSSBOW]: { foot: { pose: 'cock' }, pull: { pose: 'cock' }, lift: { pose: 'work', r: 'quiver' }, bolt: { pose: 'work', r: 'rail' } },
});
/** ขยับชิ้น (ซม.) : slide ลำเลื่อนถอย · pump ปั๊มถอย · drop ซองกระสุนหลุดลงตามด้าม · draw สายธนู พัก → ง้างสุด · cock สายหน้าไม้ พัก → เกี่ยวนัต · rope = เชือกช่วยขึ้นสายยาว */
export const TRAVEL = Object.freeze({ slide: 3.3, pump: 7.5, drop: 9, down: [-0.3, -0.95, 0], draw: [-17.3, -56], cock: [21.6, -0.6], rope: 24 });
/** ปลายที่ผูกสาย (ซม.) : พัก → ง้างสุด ข้างเดียว อีกข้างกลับเครื่องหมาย */
export const STRING = Object.freeze({
  [BOW]: { from: [-15.9, 69, 0], to: [-36.6, 61.5, 0], side: 1, y: 0, r: 0.22, color: '#e3d9bd' },
  [CROSSBOW]: { from: [22.2, -1.4, 30.2], to: [17.6, -1.4, 27.8], side: 2, y: 0.1, r: 0.3, color: '#d8cdb0' },
});
/** ลูกบนอาวุธ (ซม.) : จุดท้ายลูกเทียบสาย */
export const SEAT = Object.freeze({ [BOW]: [0, 1.6, 0], [CROSSBOW]: [0.6, 1.1, 0] });
/** แรงถีบ : rock = ตัวโยกไปหลัง (องศา ท่าประทับบ่า) · back ถอย (เมตร) · up งัดปากขึ้น (องศา) · calm ความเร็วคืนตัว */
export const KICK = Object.freeze({ [PISTOL]: { back: 0.035, up: 13, calm: 11 }, [SHOTGUN]: { back: 0.075, up: 9, calm: 7, rock: 9 }, [BOW]: { back: -0.02, up: 0, calm: 9 }, [CROSSBOW]: { back: 0.03, up: 3, calm: 9, rock: 3 } });
/** move = ความเร็วที่อาวุธเลื่อนเข้าท่า · hand = ความเร็วมือ · show = วินาทีที่ชักขึ้น/เก็บ · fist = แรงกำ · reach = เหยียดแขนได้กี่ส่วน · scale = ย่อของยาวให้พอดีแขน */
export const FEEL = Object.freeze({ world: 0.46, move: 11, hand: 15, body: 8, show: 0.22, fist: 0.86, open: 0.45, reach: 0.985, scale: Object.freeze({ [PISTOL]: 1.12, [SHOTGUN]: 0.85, [BOW]: 0.9, [CROSSBOW]: 0.88 }) });
/** ปลายกระบอก (ซม.) และรูคัดปลอก */
export const MUZZLE = Object.freeze({ [PISTOL]: [9.4, 0.6, 0], [SHOTGUN]: [50, 0.6, 0], [BOW]: [4, 1.6, 0], [CROSSBOW]: [40, 1, 0] });
export const PORT = Object.freeze({ [PISTOL]: [-0.5, 1.2, 1.4], [SHOTGUN]: [-4, 0, 2.2] });
/** ทิศข้อศอก (ขวา ขึ้น หน้า) */
export const ELBOW = Object.freeze({ right: [0.45, -1, -0.1], left: [-0.5, -1, 0], draw: [0.9, -0.3, -0.8] });
