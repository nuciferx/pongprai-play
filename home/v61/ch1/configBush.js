// configBush.js — พุ่มไม้ในทุ่ง : ตัดเอาไม้ท่อนเล็ก · จุด จำนวน เวลา ข้อความ และภาพ · กติกาอยู่ใน bushRules.js · เพิ่มจุด = ต่อท้ายรายการ (ลำดับคือช่องที่จำในเซฟ)
import { tuned } from '../tune.js';
import { VALLEY_BUSHES } from './configValleySpots.js';

export const TWIG = 'twig', BUSH_KIND = 'bushCut';
const at = (x, z) => Object.freeze({ x, z });
export const BUSH_SPOTS = Object.freeze({
  valley: VALLEY_BUSHES,
  hunting: Object.freeze([at(-34.8, -1.8), at(-25, 2.1), at(-20.3, -1.7), at(-14.8, 1.6), at(-6.5, -1.8), at(0.1, 1.7), at(8.8, 1.4), at(-35.5, 5.4), at(-35.7, -11.6), at(-35.5, 12.8), at(-4.4, 16), at(1.7, 16)]),
});
/** n = ได้กี่ท่อนต่อพุ่มเมื่อใช้มีด · bare = หักด้วยมือเปล่า · days = กี่เช้าถึงโตเต็มตัดได้อีก · r = ระยะแตะ · clear = เว้นหญ้ารอบโคน */
export const BUSH = tuned('BUSH', { n: 4, bare: 3, days: 4, r: 0.35, clear: 0.55 });
/** วิธีเอากิ่งตามของที่มี (มือเปล่าก็ได้ แต่ช้ากว่า) : ท่าซ้ำ cuts ครั้งในเวลา ms */
export const BUSH_WORK = tuned('BUSH_WORK', {
  machete: { anim: 'reap', cuts: 3, ms: 2700, min: 5 },
  knife: { anim: 'transplant', cuts: 5, ms: 4600, min: 8 },
  hand: { anim: 'pull', cuts: 4, ms: 5800, min: 10 },
});
export const BUSH_TEXT = Object.freeze({ act: 'ตัดพุ่มไม้', bare: 'หักกิ่งไม้', stop: 'หยุดมือแล้ว พุ่มไม้ยังอยู่' });

/**
 * ภาพ (หน่วยเกม) : stems = กิ่งต่อพุ่ม · tall = ยาวกิ่ง [สั้นสุด ยาวสุด] · lean = เอนออก [กลาง ริม] เรเดียน · r = หนาที่โคน · stub = ตอ
 * leaf = ใบ : n ต่อกิ่ง · size ยาว · from = เริ่มมีใบที่สัดส่วนความยาวกิ่ง
 * sway = ลมไหว · brush = ตัวเราเดินเฉียดแล้วพุ่มสะบัด · shake = สะเทือนตอนโดนมีด
 * fall = กิ่งล้ม (วินาที) · rest = นอนนิ่ง · hop = ท่อนไม้ลอยเข้าเป้ (วินาที · gap = ห่างกันท่อนละ · up = โค้งสูง) · tug = พุ่มเอนตามแรงดึงมือเปล่า · fist = แรงกำกิ่ง · stepIn = ก้าวเข้าหาโคนพุ่มให้เหลือ gap
 */
export const BUSH_VIEW = Object.freeze({
  seed: 4127, stems: 8, tall: Object.freeze([0.44, 0.66]), lean: Object.freeze([0.08, 0.7]), r: 0.0125, foot: 0.045, stub: 0.05,
  bark: '#7A4632', young: '#9A6242', cut: '#E3CB98', leaves: Object.freeze(['#4A7A3E', '#5E9147', '#7BAA50', '#9CBF5E']),
  leaf: Object.freeze({ n: 62, size: 0.088, from: 0.2 }), twigs: 4,
  sway: Object.freeze({ hz: 1.5, k: 0.028 }), brush: Object.freeze({ r: 0.42, k: 0.5 }), shake: Object.freeze({ k: 0.2, hz: 23, fade: 4.5 }),
  fall: 0.62, rest: 0.35, hop: 0.5, gap: 0.09, up: 0.2, bag: 0.5, stepIn: Object.freeze({ gap: 0.5, speed: 7 }),
  flakes: Object.freeze({ n: 90, size: 0.042, perHit: 12, perStem: 6, life: 2.2, sink: 0.34, drift: 0.22 }),
  hit: 'cut', snap: 'crack', drop: 'crack', tug: 0.24, fist: 0.9, near: 16,
});
