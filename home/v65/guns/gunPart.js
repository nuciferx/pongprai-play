// gunPart.js — ชิ้นส่วนอาวุธยิงในทุ่งล่า : ลูกธนูและลูกดอกที่ตกอยู่เก็บคืนได้ (การยิงอยู่ใน gunRules.js · ภาพและมืออยู่ใน gunPlay.js)
import { HUNT } from '../configHunting.js';
import { GUN_TEXT, SHAFT, SHAFT_KIND } from './configGuns.js';
import { pickShaft, shaftsOn } from './gunRules.js';

export function gunPart(g, S) {
  if (S.id !== HUNT.id) return null;
  const box = () => g.sites[S.id];
  /** อยู่ใต้ซาก : เก็บซากก่อน */
  const free = (p) => !(box().huntV2?.drops ?? []).some((d) => d.animalId && Math.hypot(d.x - p.x, d.z - p.z) <= SHAFT.under);
  return {
    id: 'guns',
    things: () => shaftsOn(box()).filter(free).map((p) => ({ kind: SHAFT_KIND, i: p.id, x: p.x, z: p.z, r: SHAFT.r })),
    offers: { [SHAFT_KIND](_, id) { const p = shaftsOn(box()).find((q) => q.id === id); return p ? { label: GUN_TEXT.pick[p.kind], tool: null, anim: SHAFT.anim, ms: SHAFT.ms } : null; } },
    acts: { [SHAFT_KIND]: (game, site, o) => pickShaft(game, box(), o.i) },
  };
}
