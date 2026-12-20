import { createHero } from '../hero.js';
import { CROP, LAB, RULE } from '../config.js';
import { makePlot } from '../plot.js';
import { newGame, offerAt, SOIL } from '../rules.js';

export async function load(file) {
  const response = await fetch(new URL(file, import.meta.url));
  if (!response.ok) throw new Error(file);
  return response.json();
}

// ขอท่าจากสถานะแปลงตัวอย่างเท่านั้น ไม่เรียก act หรือเดินเวลาเกม
function bedOffers(at) {
  const game = newGame(makePlot());
  game.bag[CROP[game.seed].seed] = 1;
  game.can = RULE.canFull;
  const target = { kind: 'bed', i: 0, x: 0, z: RULE.cutReach, r: 0 };
  const offers = new Map();
  const samples = [[SOIL.wild], [SOIL.bare], [SOIL.tilled], [SOIL.planted], [SOIL.planted, RULE.ripe]];
  for (const [s, stage = 0] of samples) {
    Object.assign(game.bed[0], { s, stage, crop: game.seed, wet: false });
    const offer = offerAt(game, [target], at, 0);
    offers.set(offer.anim, offer);
  }
  return offers;
}

export async function loadArt() {
  const [art, hoe] = await Promise.all([load('../art.json'), load('../' + LAB.hoe + '.json')]);
  art.tools[LAB.hoe] = hoe;
  return art;
}

export function createPlayer(scene, art, skin, material) {
  const origin = { x: 0, z: 0 };
  const state = { driving: false };
  const hero = createHero(scene, art, material, origin, {
    skin,
    collide(at, from) {
      if (state.land) return state.land.collide(at, from);
      if (!state.driving && !state.garden) return Object.assign(at, from);
      const { limit } = LAB.yard;
      at.x = Math.max(-limit, Math.min(limit, at.x));
      at.z = Math.max(-limit, Math.min(limit, at.z));
    },
    height: (x, z) => state.land?.height(x, z) ?? 0,
  });
  hero.root.traverse(node => { if (node.isMesh) node.castShadow = true; });
  const offers = bedOffers(origin);
  const move = { walk: 1, run: RULE.run };

  function tick(dt) {
    const speed = move[state.pose];
    hero.move({ x: 0, z: speed ? 1 : 0 }, dt, speed || 1);
    hero.update(dt);
    if (hero.busy || !offers.has(state.pose)) return;
    hero.start(offers.get(state.pose), () => {});
    hero.update(0);
  }

  return playerControls(hero, offers, tick, state, origin);
}

function playerControls(hero, offers, tick, state, origin) {
  const saved = { ...origin, yaw: 0 };
  function drive(active) {
    if (state.driving === active) return;
    if (state.driving) Object.assign(saved, hero.at, { yaw: hero.yaw });
    state.driving = active;
    const next = active ? saved : origin;
    Object.assign(hero.at, { x: next.x, z: next.z });
    hero.yaw = next.yaw ?? 0;
    hero.pace = hero.speed = 0;
    select('idle');
  }

  function perform(key, duration) {
    if (!(state.driving || state.land) || hero.busy || !offers.has(key)) return;
    const x = hero.at.x + Math.sin(hero.yaw) * RULE.cutReach;
    const z = hero.at.z + Math.cos(hero.yaw) * RULE.cutReach;
    const offer = offers.get(key);
    hero.start({ ...offer, ms: duration ?? offer.ms, at: { x, z } }, () => {});
  }

  function select(key) {
    // ให้ update ปิดท่าเดิมและเก็บอุปกรณ์ก่อนเข้าท่าใหม่
    if (hero.busy) hero.busy.t = hero.busy.need;
    state.pose = key;
    tick(0);
  }
  return { land(value) { state.land = value; }, garden(value) { state.garden = value; }, tick, select, hero, drive, perform, actions: [...offers.keys()] };
}
