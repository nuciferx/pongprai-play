// sleepPart.js — ชิ้นส่วนการนอน : ปุ่มที่ที่นอนหญ้าและม้านั่งข้างถนน การ์ดก่อนนอน (เปิดจากปุ่มนอน กองไฟ หรือป้ายที่พักก็ได้) และสรุปคืนแรก
import { repel } from '../townGround.js';
import { inTown, townOf } from './townSpot.js';
import { BED, SLEEP_ACT, SLEEP_KIND, SLEEP_PANEL, SLEEP_TEXT as T, STREET } from './configSleep.js';
import { placedById } from './placeRules.js';
import { dayOne, openOffer, sleepAct, sleepRows, tendAct } from './sleepCard.js';
import { STREET_SPOT, bedOn, bedSpot, sleepy, spotNear } from './sleepRules.js';

const labelOf = (g, kind) => (sleepy(g) ? T.open : T.look)[kind];

export function sleepPart(g, S) {
  const town = townOf(S), street = town?.place(STREET_SPOT), bench = town && { x: street.x, z: street.z, w: STREET.w, d: STREET.d };
  let looking = null, here = null;   // looking = ที่ที่การ์ดกำลังพูดถึง · here = จุดยืนล่าสุด (เฉพาะหน้านี้ ไม่อยู่ในเซฟ)
  function card({ hud, start }) {
    const spot = looking ?? (here && !inTown(S, here) ? spotNear(g, S.id, here) : null); looking = null;
    if (!spot) return hud.say(T.town);
    const rows = sleepRows(g, S.id, spot, street);
    hud.choose(T.title[spot.kind], rows.map(({ offer, ...row }) => row), (i) => start(rows[i].offer), SLEEP_PANEL);
  }
  const open = (spot) => { looking = spot; return [{ type: 'panel', panel: SLEEP_PANEL }]; };
  const bed = () => { const p = bedOn(g, S.id); return p ? [{ kind: SLEEP_KIND.bed, i: p.id, x: p.x, z: p.z, r: 0.3 }] : []; };
  return {
    id: 'sleep',
    things: () => [...(town ? [{ kind: SLEEP_KIND.street, i: 0, ...bench, r: STREET.r }] : []), ...bed()],
    offers: {
      [SLEEP_KIND.bed]: (game, id) => { const p = placedById(game, id); return p && openOffer(bedSpot(p), labelOf(game, BED.grass)); },
      [SLEEP_KIND.street]: (game) => openOffer(street, labelOf(game, BED.street)),
    },
    acts: {
      [SLEEP_ACT.open]: (game, site, o) => open(o.spot),
      [SLEEP_ACT.go]: (game, site, o) => sleepAct(game, o),
      [SLEEP_ACT.tend]: (game, site, o) => { looking = o.spot; return tendAct(game, o); },
    },
    step(game, site, at) { here = { x: at.x, z: at.z }; return dayOne(game); },
    block: (p, from, radius) => { if (town) repel(p, bench, radius); },
    panels: (ctx) => ({ [SLEEP_PANEL]: () => card(ctx) }),
    view: (m) => import('./sleepView.js').then((x) => x.createSleepView(m)),
  };
}
