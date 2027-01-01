// configGunFx.js — ภาพของการยิงและวงเล็ง : ไฟปากกระบอก รอยกระสุน ปลอก ควัน และลายเล็งบนพื้นแยกตามชนิด
import { PISTOL, SHOTGUN } from './configGuns.js';

export const FX = Object.freeze({
  flash: Object.freeze({ life: 0.05, size: Object.freeze({ [PISTOL]: 0.055, [SHOTGUN]: 0.1 }), color: '#ffd27a' }),
  trail: Object.freeze({ life: 0.07, n: 8, width: 0.0035, color: '#fff0c0', opacity: 0.55 }),
  smoke: Object.freeze({ color: '#b9b4a8', n: Object.freeze({ [PISTOL]: 2, [SHOTGUN]: 5 }), size: 0.5 }),
  shell: Object.freeze({ n: 8, life: 1.6, side: 0.75, up: 1, fall: 5, spin: 17 }),
  hit: Object.freeze({ dust: 4, body: 10 }), shaftScale: 0.46,
});
/** ลายเล็งบนพื้น : lift = ลอยเหนือพื้น · touch = จอมือถือลายหนาขึ้นกี่เท่า · color = ปกติ · warn = มือเริ่มสั่น */
export const RETICLE = Object.freeze({
  lift: 0.03, color: '#fff3cc', warn: '#ff8a5c', opacity: 0.95, touch: 1.8,
  point: Object.freeze({ min: 0.075, width: 0.022, tick: 0.08, segs: 48 }),
  cone: Object.freeze({ from: 0.7, segs: 18, rows: 8, fill: 0.24, edge: 0.02 }),
  draw: Object.freeze({ dots: 16, dot: 0.022, ring: 0.18, width: 0.024 }),
  steady: Object.freeze({ from: 0.6, width: 0.013, segs: 40, dot: 0.06, fade: 0.6 }),
});
export const GUN_FILE = (id) => new URL(`./${id}.glb`, import.meta.url).href;
