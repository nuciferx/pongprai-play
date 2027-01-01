// valleyLifeView.js — ภาพของแผนที่ใหญ่แบบเล่นจริง : ของเก็บได้บนพื้น และที่ที่หญ้าต้องเว้นให้
import { Bucket } from 'quad/mesh.js';
import { MARKET_FIND } from './configMarketYard.js';
import { YARD_FIND } from './configYard.js';
import { BUSH, BUSH_SPOTS } from './ch1/configBush.js';
import { JUNK_PILES, JUNK_VIEW } from './ch1/configJunk.js';
import { PLACE_VIEW } from './ch1/configPlace.js';
import { POLE_RULE, POLE_SPOTS } from './ch1/configPole.js';
import { STONE_SPOTS } from './ch1/configStone.js';
import { TINDER_SPOTS } from './ch1/configTinder.js';
import { circlesOf } from './ch1/junkRules.js';
import { placedAt } from './ch1/placeRules.js';
import { createSiteFinds } from './siteFinds.js';

const LOOK = Object.freeze({ item: { ...YARD_FIND.item, ...MARKET_FIND.item, mushroom: 'mushroom' }, model: { ...YARD_FIND.model, ...MARKET_FIND.model } }), SMALL = 0.32;
export const createLiveFinds = (v, S, g, art) => createSiteFinds(v, S, g, art, LOOK, () => new Bucket());

/** วงที่หญ้าไม่ขึ้น : ของเก็บได้ทุกจุด กองของเก่า พุ่ม */
export function bareRings(S) {
  const ring = (r) => ({ x, z }) => ({ x, z, r }), id = S.id;
  return [
    ...[...S.finds, ...(STONE_SPOTS[id] ?? []), ...(TINDER_SPOTS[id] ?? [])].map(ring(SMALL)),
    ...(BUSH_SPOTS[id] ?? []).map(ring(BUSH.clear)), ...(POLE_SPOTS[id] ?? []).map(ring(POLE_RULE.clear)),
    ...Object.values(JUNK_PILES).filter((p) => p.map === id).flatMap(circlesOf).map((c) => ({ ...c, r: c.r + JUNK_VIEW.clear })),
  ];
}
/** ของที่ผู้เล่นวาง (กองไฟ ที่นอน) : เรียกทุกเฟรม · รายการเปลี่ยน = แจ้งวงที่เปลี่ยนให้หญ้าปลูกใหม่ */
export function placedRings(g, S, redo) {
  let old = [];
  return () => {
    const now = placedAt(g, S.id); if (now.length === old.length && now.every((p, i) => p.id === old[i].id)) return;
    const was = old; old = now.map(({ id, x, z }) => ({ id, x, z, r: PLACE_VIEW.clear }));
    redo(old, [...was, ...old]);
  };
}
