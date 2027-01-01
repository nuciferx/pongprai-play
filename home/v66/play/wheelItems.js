// wheelItems.js — ของในแต่ละหมวดของวงล้อ ณ ตอนกาง : { icon, text, n?, dim?, on?, go() } · อ่านของจริงจาก g ทุกครั้ง
import { ITEM } from '../config.js';
import { CAMPFIRE } from '../ch1/configBody.js';
import { HAND_ITEM } from '../ch1/configEquip.js';
import { MATCH } from '../ch1/configShop.js';
import { THROW_ID } from '../ch1/configThrow.js';
import { GRASS_BED } from '../ch1/configSleep.js';
import { TORCH } from '../ch1/configTorch.js';
import { startRecipe } from '../ch1/craftPart.js';
import { recipeOf } from '../ch1/craftRules.js';
import { eatRows } from '../ch1/eatRules.js';
import { fireLit, firesOn, lightOffer } from '../ch1/fireRules.js';
import { bedOn, isNight, sleepy } from '../ch1/sleepRules.js';
import { inTown } from '../ch1/townSpot.js';
import { hasTorch, lightTorch, stowTorch, torchLit } from '../ch1/torchRules.js';
import { treatOffer } from '../ch1/woundRules.js';
import { has } from '../bag.js';
import { beastOffers } from '../beasts.js';
import { itemArt as png } from '../itemArt.js';
import { eat } from '../vitals.js';
import { PLAY_TEXT as T, WHEEL } from './configPlay.js';
import { hasMap } from './mapRules.js';

const HAND = 'ui/eq/hand.svg', NEAR = 1.4;
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < NEAR;

function tools(m, ui) {
  const held = ui.hand.held();
  return [...ui.hand.list().map((id) => ({ icon: HAND_ITEM[id].icon, text: HAND_ITEM[id].name, n: id === THROW_ID ? has(m.g, id) : 0, on: id === held, go: () => ui.hand.pick(id) })),
    { icon: HAND, text: T.hand, on: held === null, go: () => ui.hand.pick(null) }];
}
/** คีย์ F กับช่องคบเพลิง */
export function toggleTorch(m) { m.play(torchLit(m.g) ? stowTorch(m.g) : lightTorch(m.g, m.S.id, m.hero.at), m.hero.at); }
function strike(m) {
  const cold = firesOn(m.g, m.S.id).find((p) => !fireLit(m.g, p) && near(p, m.hero.at));
  if (cold && m.g.lights > 0) m.press(lightOffer(cold)); else m.hud.say(T.matchLeft(m.g.lights));
}
const fires = (m) => [
  { icon: png('torch'), text: torchLit(m.g) ? T.torchOff : T.torch, n: has(m.g, TORCH), dim: !hasTorch(m.g), on: torchLit(m.g), go: () => toggleTorch(m) },
  { icon: png(MATCH), text: T.match, n: m.g.lights, dim: !m.g.lights, go: () => strike(m) },
  { icon: png(CAMPFIRE), text: T.campfire, go: () => startRecipe(m.craftCtx, recipeOf(CAMPFIRE)) },
];
function foods(m) {
  const rows = eatRows(m.g).slice(0, WHEEL.max);
  if (!rows.length) return [{ icon: HAND, text: T.noFood, dim: true, go() {} }];
  return rows.map((r) => ({ icon: png(r.icon), text: ITEM[r.id], n: has(m.g, r.id), dim: !r.ok, go: () => (r.ok ? m.play(eat(m.g, r.id), m.hero.at) : m.hud.say(r.sub)) }));
}
function poses(m, ui) {
  const bed = !inTown(m.S, m.hero.at) && !bedOn(m.g, m.S.id) && !isNight(m.g);
  const rest = bed || !sleepy(m.g)
    ? { icon: png(GRASS_BED), text: T.bed, go: () => startRecipe(m.craftCtx, recipeOf(GRASS_BED)) }
    : { icon: 'ui/hudicon/rest.png', text: T.sleep, go: () => m.rest?.() };
  const hurt = m.wound ? [{ icon: png('cloth'), text: T.bandage, dim: !treatOffer(m.g), go: () => m.wound.treat() }] : [], down = m.g.ride === 'horse' ? [{ icon: png('boots'), text: T.dismount, go: () => m.press(beastOffers(m.g, m.S.id, m.hero.at)[0]) }] : [];
  return [...hurt, ...down,
    { icon: png('herb'), text: ui.pose.squat() ? T.up : T.low, on: ui.pose.squat(), go: () => ui.pose.crouch() },
    { icon: 'ui/hudicon/rest.png', text: ui.pose.prone.on() ? T.up : T.prone, on: ui.pose.prone.on(), go: () => ui.pose.prone() },
    { icon: 'ui/hudicon/wake.png', text: ui.pose.seat() ? T.stand : T.sit, on: !!ui.pose.seat(), go: () => ui.pose.sit() }, rest,
  ];
}
const bags = (m, ui) => [{ icon: 'ui/hudicon/bag.png', text: T.open, go: () => ui.openBag() }, ...(hasMap(m.g) ? [{ icon: png('map'), text: T.map, go: () => ui.openMap() }] : [])];
/** ลำดับตรงกับ PLAY_TEXT.cats */
export const wheelItems = (m, ui) => [tools(m, ui), fires(m), foods(m), poses(m, ui), bags(m, ui)];
