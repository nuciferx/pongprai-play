// foePart.js — ชิ้นส่วนลังเสบียงที่มีคนเฝ้า : ของที่แตะได้ ปุ่มเปิดลัง ผล กันเดินทะลุ และภาพ · ใช้ในทุ่งเมื่อเปิดระบบบาดแผล
import { CRATE, CRATE_KIND, FOE_BODY, FOE_SPOT, FOE_TEXT as T } from './configFoe.js';
import { clearGrass } from './fieldEdit.js';
import { layDown } from './reachRules.js';
import { pushOut } from './placeRules.js';
import { fights } from './woundRules.js';
import { LOOT_EVENT } from '../play/configPack.js';

export function foePart(g, S) {
  const s = g.sites?.[S.id]?.foe, { crate } = FOE_SPOT;
  if (!fights(g) || S.id !== 'hunting' || !s) return null;
  const thing = [{ kind: CRATE_KIND, i: 0, x: crate.x, z: crate.z, r: crate.r }];
  let at = crate;
  clearGrass(S, [{ x: crate.x, z: crate.z, r: crate.solid }], crate.clear);
  return {
    id: 'foe', things: () => (s.crate ? [] : thing),
    offers: { [CRATE_KIND]: () => ({ label: T.crate, anim: CRATE.anim, tool: null, ms: CRATE.ms, ring: true, once: true, halt: T.halt }) },
    acts: {
      [CRATE_KIND](game) {
        if (s.crate) return [];
        s.crate = true;
        const spot = { where: S.id, x: (crate.x + at.x) / 2, z: (crate.z + at.z) / 2 };
        return [{ type: CRATE_KIND, sound: 'crateOpen' }, { type: LOOT_EVENT, drop: layDown(game, spot, CRATE.bag, { name: T.crateName }) }];
      },
    },
    step(game, site, here) { at = here; return []; },
    block(p, from, radius) { pushOut(p, crate, crate.solid + radius); if (!s.end) pushOut(p, s, FOE_BODY.radius + radius * FOE_BODY.soft); },
    view: (m) => import('./foeView.js').then((v) => v.createFoeView(m)),
  };
}
