// tapThings.js — ของที่แตะได้เพิ่มจากรายการของแผนที่ : ม้า วัว เกวียน กองของที่พื้น วังน้ำ · และคนเฝ้าลัง (แตะแล้วไม่เกิดอะไร ไม่เดินชน ไม่ตี)
// แต่ละชิ้น { kind, x, z, r, h?, offer(จุดยืน) → ข้อเสนอ | null, mute?, wet?(จุดบนพื้น) } ใช้กับ tapMove.js
import { beastOffers } from '../beasts.js';
import { MOW_KIND } from '../ch1/configMow.js';
import { POOLS, TIME } from '../configFishing.js';
import { VITAL } from '../config.js';
import { FINGER } from './configPlay.js';
import { PILE_LABEL } from './configPack.js';

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function beasts(g, where) {
  const { horse, ox } = g.beasts ?? {}, offer = (...acts) => (p) => beastOffers(g, where, p).find((o) => acts.includes(o.act)) ?? null, out = [];
  if (g.ride === 'horse') return out;
  if (horse?.where === where) out.push({ kind: 'horse', x: horse.x, z: horse.z, r: FINGER.beast, offer: offer('mount') });
  if (ox?.where === where) out.push({ kind: 'ox', x: ox.x, z: ox.z, r: FINGER.beast, offer: offer('lead', 'release') }, { kind: 'cart', x: ox.cart.x, z: ox.cart.z, r: FINGER.cart, offer: offer('cart') });
  return out;
}
const piles = (m) => m.g.drops.map((d, i) => ({ d, i })).filter(({ d }) => d.where === m.S.id)
  .map(({ d, i }) => ({ kind: 'drop', x: d.x, z: d.z, r: FINGER.pile, offer: (p) => (gap(p, d) < VITAL.pick ? { kind: 'drop', i, at: d, anim: null, label: PILE_LABEL } : null) }));
/** r กว้างถึงฝั่ง : เดินเข้าหากลางวังจนยืนริมน้ำแล้วเริ่มตก · wet = แตะลงน้ำจริงจึงนับ */
function pools(m) {
  const F = m.rules.fishing, { S } = m;
  if (!F || !S.streamX) return [];
  return POOLS.map((p) => { const c = { x: S.streamX(p.z), z: p.z }; return { kind: 'pool', ...c, r: TIME.reach - FINGER.bank, offer: F.offer, wet: (q) => !!S.isWet?.(q.x, q.z) && gap(q, c) <= TIME.reach }; });
}
function foes(m) {
  const foe = m.rules.foe;
  return foe?.alive() ? [{ kind: 'man', x: foe.body.x, z: foe.body.z, r: foe.body.def.radius, mute: true }] : [];
}
/** ทุกอย่างที่นิ้วแตะได้ตอนนี้ · หญ้าสูงไม่อยู่ในนี้ : ฟันด้วยมีดยาวจากปุ่มใหญ่ */
export const touchThings = (m) => [...foes(m), ...beasts(m.g, m.S.id), ...piles(m), ...pools(m), ...m.join.things().filter((t) => t.kind !== MOW_KIND)];
