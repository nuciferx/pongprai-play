// wardrobe.js — การ์ดเปลี่ยนชุด : เลือกชุดจาก OUTFIT แล้วตัวเราเปลี่ยนทันที · จำชุดไว้ใน g.outfit
import { OUTFIT } from './config.js';

export function wardrobe(hud, hero, g) {
  const ids = Object.keys(OUTFIT);
  const rows = ids.map((id) => ({ label: OUTFIT[id].name + (id === hero.outfit ? ' · ใส่อยู่' : ''), sub: OUTFIT[id].note, ok: id !== hero.outfit }));
  hud.choose('เปลี่ยนชุด', rows, (i) => { hero.wear(ids[i]); g.outfit = ids[i]; });
}
