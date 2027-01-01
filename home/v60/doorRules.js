// doorRules.js — ประตูข้ามแผนที่ (site ↔ site) : เปิด/ปิด ข้อเสนอปุ่ม เดินผ่าน จุดเกิดฝั่งปลายทาง ข้อความตอนเปิดครั้งแรก · ตรรกะล้วน
// S.doors = [{ to, x, z, r, label, caption, when?(g), opened? }] · when ไม่มี = เปิดเสมอ · opened = ข้อความตอนเปิดครั้งแรก
// S.arrive = { [แผนที่ต้นทาง]: { x, z, yaw, cam } } จุดเกิดเมื่อมาจากแผนที่นั้น (ไม่มี = S.start)
// g.came = แผนที่ที่เพิ่งเดินผ่านประตูมา (ใช้ครั้งเดียวตอนเปิดแผนที่ใหม่)
import { TOWN } from './configTown.js';
import { say } from './bag.js';

export const doorOpen = (g, d) => !d.when || !!d.when(g);
export const doorThings = (S) => (S.doors ?? []).map((d, i) => ({ kind: 'door', i, x: d.x, z: d.z, r: d.r ?? 1 }));
export const doorOffer = (g, S, i) => (doorOpen(g, S.doors[i]) ? { label: S.doors[i].label, anim: null, ms: 0 } : null);
/** เดินผ่านประตู : ตั้งปลายทางในเซฟ (เวลาเดินทางและสัตว์ตาม journey ใน beastsTrip.js ตอน travel) */
export function doorAct(g, S, o) {
  const d = S.doors[o.i];
  g.where = d.to; g.came = S.id; g.enter = true;
  return [{ type: 'travel', to: d.to, door: true, caption: d.caption }];
}
/** จุดเกิดตอนเปิดแผนที่ S ด้วย g.enter · ใช้แล้วล้าง g.came */
export function entryPoint(g, S) {
  const from = g.came; g.came = null;
  return (from && S.arrive?.[from]) || S.start;
}
/** เข้าใกล้ประตูที่เพิ่งเปิดเป็นครั้งแรก → ข้อความ (จำในเซฟ) · ไม่มี = null */
export function doorNote(g, S, at) {
  const seen = (g.sites[S.id].seen ??= {});
  for (const [i, d] of (S.doors ?? []).entries()) {
    if (!d.opened || seen[i] || !doorOpen(g, d) || Math.hypot(d.x - at.x, d.z - at.z) > TOWN.doorNotice) continue;
    seen[i] = 1;
    return say(d.opened);
  }
  return null;
}
