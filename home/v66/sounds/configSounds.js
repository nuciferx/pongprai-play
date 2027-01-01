// configSounds.js — เสียงจากไฟล์ : ชุดไฟล์ ความดัง และจังหวะก้าว (ที่เดียว) · ไฟล์สร้างจาก tools/sound/cut_sounds.py ที่มาอยู่ใน CREDITS.md
import { KNIFE } from '../ch1/configCraft.js';
import { MACHETE } from '../ch1/configMow.js';
import { BAG_CARD, MAP_CARD } from '../ch1/configKeys.js';
import { LOOT_CARD } from '../play/configPack.js';
import { ME_CARD } from '../play/configPlay.js';
import { FIGHT_SAMPLES } from './configFight.js';

const f = Object.freeze;
/** id → ชื่อไฟล์ขึ้นต้น จำนวนไฟล์ ความดัง และช่วงสุ่มความสูงเสียง · id ที่ซ้ำกับ SOUNDS ใน sound.js = ใช้ไฟล์แทนเสียงสังเคราะห์ (โหลดไม่ได้ = กลับไปเสียงสังเคราะห์) */
export const SAMPLES = f({
  ...FIGHT_SAMPLES,
  snow: f({ file: 'snow', n: 9, loud: 0.85, sway: 0.04 }), sand: f({ file: 'sand', n: 10, loud: 0.8, sway: 0.04 }), dirt: f({ file: 'dirt', n: 7, loud: 0.8, sway: 0.05 }), wood: f({ file: 'wood', n: 9, loud: 0.85, sway: 0.04 }),
  grass: f({ file: 'grass', n: 8, loud: 0.9, sway: 0.06 }), brush: f({ file: 'brush', n: 7, loud: 1, sway: 0.12 }), hoof: f({ file: 'hoof', n: 4, loud: 0.9, sway: 0.08 }),
  bag: f({ file: 'bag', n: 2, loud: 0.8, sway: 0.04 }), give: f({ file: 'shut', n: 2, loud: 0.8, sway: 0.05 }), gain: f({ file: 'pick', n: 4, loud: 0.85, sway: 0.07 }),
  gunPistol: f({ file: 'pistol', n: 5, loud: 0.85, sway: 0.03 }), gunShotgun: f({ file: 'shotgun', n: 4, loud: 0.95, sway: 0.03 }), gunPump: f({ file: 'pump', n: 3, loud: 0.8, sway: 0.03 }), gunShell: f({ file: 'shell', n: 1, loud: 0.7, sway: 0.05 }),
  gunMagOut: f({ file: 'magout', n: 2, loud: 0.8, sway: 0.03 }), gunMagIn: f({ file: 'magin', n: 2, loud: 0.8, sway: 0.03 }), gunSlide: f({ file: 'slide', n: 1, loud: 0.8, sway: 0.03 }), gunDry: f({ file: 'dry', n: 1, loud: 0.8, sway: 0.04 }),
  bowShot: f({ file: 'bow', n: 2, loud: 0.9, sway: 0.04 }), xbowShot: f({ file: 'xbow', n: 1, loud: 0.9, sway: 0.03 }), stuck: f({ file: 'stuck', n: 1, loud: 0.9, sway: 0.08 }),
  wear: f({ file: 'wear', n: 2, loud: 1, sway: 0.05 }), blade: f({ file: 'blade', n: 3, loud: 0.9, sway: 0.04 }), eat: f({ file: 'eat', n: 6, loud: 0.9, sway: 0.06 }),
});
/** เสียงพื้นหลังวนต่อเนื่อง : จุดวนอยู่ข้างในไฟล์ (วินาที) */
export const NIGHT_BED = f({ file: 'night', from: 0.1, secs: 9, loud: 0.55, dark: f([0.45, 0.85]), ease: 2.5 });

/** ก้าวเท้า : hush/walk/run = ความดังตอนย่อง เดิน วิ่ง · swing = เท้าแกว่งกลับเท่านี้ (หน่วยเกม) จึงนับว่าลงพื้น · gap = ห่างกันอย่างน้อย (วินาที) · other = เท้าอีกข้างเบากว่าเท่านี้ ให้ฟังเป็นจังหวะเดิน */
export const STEP = f({ still: 0.15, hush: 0.2, walk: 0.52, run: 0.85, runAt: 1.7, swing: 0.012, gap: 0.16, low: 0.45, other: 0.62 });
/** พื้นแต่ละแบบเล่นเสียงอะไรบ้าง [id, ความดัง] */
export const GROUND = f({ snow: 'snow', sand: 'sand', dirt: 'dirt', wood: 'wood', water: 'water', grass: 'grass' });
export const LAYERS = f({
  snow: f([['snow', 1]]), sand: f([['sand', 0.9]]), dirt: f([['dirt', 0.9]]), wood: f([['wood', 1]]), water: f([['splash', 0.9], ['dirt', 0.3]]), grass: f([['dirt', 0.55], ['grass', 0.8]]),
});
export const SNOW_FROM = 0.45;                                         // หิมะหนาเกินนี้ = เสียงเหยียบหิมะ
/** ฝ่าหญ้าสูง : ดังทุกก้าว เพิ่มจากเสียงพื้น · ย่องเบา วิ่งดัง */
export const BRUSH = f({ hush: 0.24, walk: 0.7, run: 1 });
/** กีบม้า : จังหวะลงกีบในหนึ่งรอบท่า (0–1) และความดัง */
export const HOOF = f({ walk: f({ beats: f([0, 0.25, 0.5, 0.75]), loud: 0.45 }), trot: f({ beats: f([0, 0.5]), loud: 0.7 }), gallop: f({ beats: f([0, 0.16, 0.34]), loud: 0.95 }), ground: 0.5 });

/** เปิดหน้าไหนดังอะไร · ปิดเป้ = CLOSE */
export const OPEN = f({ [BAG_CARD]: 'bag', [LOOT_CARD]: 'gain', [ME_CARD]: 'gain', [MAP_CARD]: 'gain' });
export const CLOSE = f({ [BAG_CARD]: 'give', [LOOT_CARD]: 'give' });
/** หยิบขึ้นมือ : ใบมีดมีเสียงชัก นอกนั้นเสียงจับของ */
export const HOLD = f({ [KNIFE]: 'blade', [MACHETE]: 'blade' }), HOLD_ANY = 'gain';
/** คลานหมอบ : ดังทุกกี่หน่วยเกม · ความดังผ้าลากพื้น · ใบหญ้า */
export const CRAWL = Object.freeze({ every: 0.17, loud: 0.3, grass: 0.35 });
