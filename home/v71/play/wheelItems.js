// wheelItems.js — ช่องของวงเลือกกลางจอ ณ ตอนกาง (รูปของช่องดู wheelView.js) · อ่านของจริงจาก g ทุกครั้ง · แปดช่องหลักอยู่ที่เดิมเสมอ ให้มือจำทิศได้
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

const HAND = 'ui/eq/hand.svg', figure = (name) => `ui/eq/pose_${name}.svg`, NEAR = 1.4;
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
  { icon: png('torch'), text: torchLit(m.g) ? T.torchOff : T.torch, n: has(m.g, TORCH), dim: !hasTorch(m.g), why: hasTorch(m.g) ? '' : T.needFire, key: 'T', on: torchLit(m.g), go: () => toggleTorch(m) },
  { icon: png(MATCH), text: T.match, n: m.g.lights, dim: !m.g.lights, why: m.g.lights ? '' : T.noMatch, go: () => strike(m) },
  { icon: png(CAMPFIRE), text: T.campfire, go: () => startRecipe(m.craftCtx, recipeOf(CAMPFIRE)) },
];
function foods(m) {
  const rows = eatRows(m.g).slice(0, WHEEL.max);
  if (!rows.length) return [{ icon: HAND, text: T.noFood, dim: true, go() {} }];
  return rows.map((r) => ({ icon: png(r.icon), text: ITEM[r.id], n: has(m.g, r.id), dim: !r.ok, why: r.ok ? '' : r.sub, go: () => (r.ok ? m.play(eat(m.g, r.id), m.hero.at) : m.hud.say(r.sub)) }));
}
const POSE_TAG = Object.freeze({ walk: T.walk, run: T.run, low: T.low, prone: T.prone, sit: T.sit });
/** ท่าตอนนี้ → { name, icon, text } (ปุ่มท่าบนมือถือ) */
export function poseNow(ui) {
  const p = ui.pose, name = p.seat() ? 'sit' : p.prone.on() ? 'prone' : p.squat() ? 'low' : p.dash() ? 'run' : 'walk';
  return { name, icon: figure(name), text: POSE_TAG[name] };
}
function restItem(m) {
  const bed = !inTown(m.S, m.hero.at) && !bedOn(m.g, m.S.id) && !isNight(m.g);
  return bed || !sleepy(m.g)
    ? { icon: png(GRASS_BED), text: T.bed, go: () => startRecipe(m.craftCtx, recipeOf(GRASS_BED)) }
    : { icon: 'ui/hudicon/rest.png', text: T.sleep, go: () => m.rest?.() };
}
function poses(m, ui) {
  const down = m.g.ride === 'horse' ? [{ icon: png('boots'), text: T.dismount, go: () => m.press(beastOffers(m.g, m.S.id, m.hero.at)[0]) }] : [];
  return [...down,
    { icon: figure('low'), text: ui.pose.squat() ? T.up : T.low, key: 'C', on: ui.pose.squat(), go: () => ui.pose.crouch() },
    { icon: figure('prone'), text: ui.pose.prone.on() ? T.up : T.prone, key: 'Z', on: ui.pose.prone.on(), go: () => ui.pose.prone() },
    { icon: figure('sit'), text: ui.pose.seat() ? T.stand : T.sit, key: 'V', on: !!ui.pose.seat(), go: () => ui.pose.sit() }, restItem(m),
  ];
}
/** วงท่าของมือถือ : เลือกท่าที่อยากอยู่ตรง ๆ ไม่ใช่สลับเปิดปิด · ขี่ม้าอยู่ = ลงม้าอย่างเดียว */
export function poseItems(m, ui) {
  if (m.g.ride) return poses(m, ui).filter((x) => x.text === T.dismount);
  const now = poseNow(ui).name, go = { walk: () => ui.pose.go(false), run: () => ui.pose.go(true), low: () => ui.pose.crouch(), prone: () => ui.pose.prone(), sit: () => ui.pose.sit() };
  return [...Object.keys(go).map((name) => ({ icon: figure(name), text: POSE_TAG[name], on: name === now, go: () => { if (name !== now) go[name](); } })), restItem(m)];
}
/** แปดช่องหลัก ตามเข็มจากบน (มือถือเจ็ด) */
export const wheelItems = (m, ui) => {
  const hurt = !!m.wound && !!treatOffer(m.g), held = ui.hand.held();
  return [
    { icon: HAND_ITEM[held]?.icon ?? HAND, text: T.tools, list: tools(m, ui) },
    { icon: png(TORCH), text: T.fire, on: torchLit(m.g), list: fires(m) },
    { icon: 'ui/hudicon/eat.png', text: T.food, list: foods(m) },
    { icon: png('cloth'), text: T.bandage, key: 'B', dim: !hurt, why: hurt ? '' : T.noWound, go: () => (hurt ? m.wound.treat() : m.hud.say(T.noWound)) },
    ...(ui.touch?.() ? [] : [{ icon: png('boots'), text: T.pose, list: poses(m, ui) }]),   // มือถือมีปุ่มท่าแยก
    { icon: 'ui/hudicon/craft.png', text: T.craft, key: 'K', go: () => m.craft?.open() },
    { icon: 'ui/hudicon/bag.png', text: T.open, key: 'Tab', go: () => ui.openBag() },
    { icon: png('map'), text: T.map, key: 'M', dim: !hasMap(m.g), why: hasMap(m.g) ? '' : T.noMap, go: () => ui.openMap() },
  ];
};
