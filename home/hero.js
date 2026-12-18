// hero.js — ตัวเรา : เดิน ชนสิ่งกีดขวาง ท่าทำงานหนึ่งครั้งต่อการกด และเครื่องมือในมือ
import { HAND, buildRig, ease, holdTool, humanSpec, lerp, toolGroup, walkSwing } from 'rig3d';
import { LAND, PLACE, RULE, TREES } from './config.js';
import { height, isWet } from './plot.js';

export const RADIUS = 0.24;
const SCALE = 0.62, TURN = 11, STEP = 9.5, HIT = 0.6, REAP_WALK = 0.7;
const GRIP = Object.freeze({ tool_sickle: [1.57, 0, 0], tool_hoe: [1.57, 0, 0], tool_crowbar: [1.2, 0, 0], tool_sledge: [1.57, 0, 0], tool_hammer: [1.57, 0, 0], tool_watering_can: [1.15, 0, 0] });

/** ขึ้นช้าลงเร็ว : 0 → 1 (ง้างสุด) → 0 (กระทบที่ HIT) */
const wind = (k) => (k < 0.42 ? ease(k / 0.42) : 1 - ease((k - 0.42) / (HIT - 0.42)));
const hump = (k) => Math.sin(Math.min(1, Math.max(0, k)) * Math.PI);
/** ท่าตามความคืบหน้า k 0–1 ของการทำหนึ่งครั้ง */
const POSES = {
  reap: (k) => { const c = ease((k - 0.2) / 0.45); return { _y: -0.05, torso: [0.6, lerp(0.5, -0.5, c), 0], legL: [-0.4, 0, 0.1], legR: [0.1, 0, -0.1], armL: [-0.7, 0, 0.3], armR: [-1.25, lerp(-0.8, 0.7, c), -0.2] }; },
  chop: (k) => { const a = lerp(-0.5, -2.5, wind(k)); return { torso: [lerp(0.5, -0.15, wind(k)), 0, 0], head: [0.2, 0, 0], armR: [a, 0, 0], armL: [a, 0, 0.2], legL: [-0.25, 0, 0], legR: [0.2, 0, 0] }; },
  hoe: (k) => { const a = lerp(-0.6, -1.9, wind(k)); return { torso: [lerp(0.5, 0.1, wind(k)), 0, 0], head: [0.15, 0, 0], armR: [a, 0, -0.1], armL: [a + 0.15, 0, 0.1], legL: [-0.25, 0, 0], legR: [0.2, 0, 0] }; },
  hammer: (k) => { const b = (k * 3) % 1, a = lerp(-0.6, -2.2, wind(b)); return { torso: [0.3, 0, 0], head: [0.2, 0, 0], armR: [a, 0, 0], armL: [-0.6, 0, 0.2], legL: [-0.2, 0, 0], legR: [0.15, 0, 0] }; },
  gather: (k) => ({ torso: [0.85 * hump(k), 0, 0], head: [0.2, 0, 0], armL: [-1.3 * hump(k), 0, 0.1], armR: [(-1.3 + 0.3 * Math.sin(k * 18)) * hump(k), 0, -0.1], legL: [-0.3 * hump(k), 0, 0], legR: [0.25 * hump(k), 0, 0] }),
  transplant: (k) => ({ _y: -0.06 * hump(k), torso: [1.05 * hump(k), 0, 0], head: [-0.3, 0, 0], armL: [-1.2 * hump(k), 0, 0.2], armR: [-1.6 * hump(k), 0, -0.1], legL: [-0.35, 0, 0.1], legR: [-0.3, 0, -0.1] }),
  pull: (k) => { const d = k < HIT ? ease(k / 0.3) : 1 - ease((k - HIT) / 0.2); return { torso: [1 * d, 0, 0], head: [-0.2, 0, 0], armL: [-1.5 * d - (1 - d) * 0.9, 0, 0.12], armR: [-1.5 * d - (1 - d) * 0.9, 0, -0.12], legL: [-0.35 * d, 0, 0], legR: [-0.2 * d, 0, 0] }; },
  craft: (k) => ({ _y: -0.12, torso: [0.45, 0, 0], head: [0.3, Math.sin(k * 9) * 0.3, 0], legL: [-1.3, 0, 0], legR: [-1.3, 0, 0], armL: [-0.95 + Math.sin(k * 25) * 0.15, 0, 0.3], armR: [-0.95 - Math.sin(k * 25) * 0.15, 0, -0.3] }),
  pick: (k) => ({ torso: [0.15, 0, 0], armL: [-1.3, 0, 0.1], armR: [-1.4 + 0.25 * Math.sin(k * 20), 0, -0.1] }),
  reach: (k) => ({ torso: [0, Math.sin(k * 8) * 0.12, 0], head: [-0.3, 0, 0], armL: [-2.4 - 0.25 * Math.sin(k * 16), 0, 0.15], armR: [-2.4 + 0.25 * Math.sin(k * 16), 0, -0.15] }),
  pour: (k) => ({ torso: [0.25 * hump(k), Math.sin(k * 6) * 0.2, 0], head: [0.25, 0, 0], armR: [-1.15 * ease(k * 4) * (1 - ease((k - 0.85) / 0.15)), 0, -0.08], armL: [-0.4, 0, 0.1], legL: [-0.15, 0, 0], legR: [0.15, 0, 0] }),
};

/** สิ่งกีดขวาง : วงกลม { x, z, r } หรือกล่องตั้งฉาก { x, z, w, d } */
export function createBlocks(P, g, extra) {
  const H = PLACE.house, S = PLACE.shed, circles = [...extra, ...TREES.map(([x, z]) => ({ x, z, r: 0.16 })), { ...PLACE.pump, r: 0.4 }, { ...PLACE.car, r: 0.55 }, { x: PLACE.car.x + 0.35, z: PLACE.car.z + 0.55, r: 0.4 }];
  const boxes = [{ x: H.x, z: H.z, w: H.w - 0.2, d: H.d - 0.2 }, { x: S.x, z: S.z, w: S.d, d: S.w }];
  const live = [...P.rocks.map((p, i) => ({ ...p, r: 0.34, on: () => g.rocks[i] })), ...P.logs.map((p, i) => ({ ...p, r: 0.34, on: () => g.logs[i] }))];
  const edge = (p) => {
    const A = LAND.plot - 0.3, open = g.gate <= 0 && Math.abs(p.z - PLACE.gate.z) < 0.75;
    p.x = Math.min(open ? A + 1.6 : A, Math.max(-A, p.x)); p.z = Math.min(A, Math.max(-A, p.z));
  };
  return (p, from) => {
    for (const b of boxes) {
      const dx = p.x - b.x, dz = p.z - b.z, ox = b.w / 2 + RADIUS - Math.abs(dx), oz = b.d / 2 + RADIUS - Math.abs(dz);
      if (ox > 0 && oz > 0) { if (ox < oz) p.x += Math.sign(dx) * ox; else p.z += Math.sign(dz) * oz; }
    }
    for (const c of [...circles, ...live.filter((l) => l.on())]) { const d = Math.hypot(p.x - c.x, p.z - c.z) || 1e-6, r = c.r + RADIUS; if (d < r) { p.x = c.x + (p.x - c.x) / d * r; p.z = c.z + (p.z - c.z) / d * r; } }
    edge(p);
    if (isWet(p.x, p.z)) { if (!isWet(p.x, from.z)) p.z = from.z; else if (!isWet(from.x, p.z)) p.x = from.x; else { p.x = from.x; p.z = from.z; } }
  };
}

/** ground = { collide(p, from), height(x,z) } → { at, yaw, busy, move(dir, dt, slow), start(offer, onHit), update(dt) } */
export function createHero(scene, art, mat, at, { collide, height: floor = height }) {
  const model = art.folk.folk_ruin_coat_m, rig = buildRig(model, humanSpec(model), mat, SCALE), tools = {}, hero = { at: { x: at.x, z: at.z }, yaw: at.yaw ?? 0, busy: null, pace: 0, phase: 0, root: rig.root };
  for (const key of Object.keys(GRIP)) { tools[key] = toolGroup(rig, art.tools[key], mat); tools[key].visible = false; }
  scene.add(rig.root);
  let y = floor(at.x, at.z), pose = {};
  const turnTo = (want, dt) => { const d = Math.atan2(Math.sin(want - hero.yaw), Math.cos(want - hero.yaw)); hero.yaw += d * Math.min(1, dt * TURN); };
  const blend = (next, dt) => { const k = Math.min(1, dt * 16), keys = new Set([...Object.keys(pose), ...Object.keys(next)]), out = {}; for (const j of keys) { const a = pose[j], b = next[j]; out[j] = j === '_y' ? lerp(a ?? 0, b ?? 0, k) : [0, 1, 2].map((i) => lerp(a?.[i] ?? 0, b?.[i] ?? 0, k)); } pose = out; };
  hero.move = (dir, dt, slow) => {
    const reaping = hero.busy?.offer.anim === 'reap', k = reaping ? REAP_WALK : 1, len = hero.busy && !reaping ? 0 : Math.min(1, Math.hypot(dir.x, dir.z)) * k;   // ถางไปเดินไปได้ งานอื่นต้องยืนทำ
    hero.pace = lerp(hero.pace, len, Math.min(1, dt * 10));
    if (len < 0.05) return;
    const from = { ...hero.at }, v = RULE.walk * slow * dt * k;
    hero.at.x += dir.x * v; hero.at.z += dir.z * v; collide(hero.at, from);
    if (!reaping) turnTo(Math.atan2(dir.x, dir.z), dt);
  };
  hero.start = (offer, onHit) => { hero.busy = { offer, onHit, t: 0, hit: false, need: offer.ms / 1000 }; };
  hero.update = (dt, t) => {
    const b = hero.busy;
    hero.phase += dt * STEP * hero.pace;
    let next = hero.pace > 0.06 ? walkSwing(hero.phase, 0.62 * hero.pace) : { torso: [Math.sin(t * 1.6) * 0.025, 0, 0], armL: [0.04, 0, 0.05], armR: [0.04, 0, -0.05] };
    if (b) {
      b.t += dt; const k = Math.min(1, b.t / b.need);
      turnTo(Math.atan2(b.offer.at.x - hero.at.x, b.offer.at.z - hero.at.z), dt * 1.6); next = POSES[b.offer.anim](k);
      if (!b.hit && k >= HIT) { b.hit = true; b.onHit(); }
      if (k >= 1) hero.busy = null;
    }
    blend(next, dt); rig.pose(pose);
    for (const [key, grp] of Object.entries(tools)) { grp.visible = b?.offer.tool === key; if (grp.visible) holdTool(rig, grp, 'armR', HAND, GRIP[key]); }
    y = lerp(y, floor(hero.at.x, hero.at.z), Math.min(1, dt * 12));
    rig.root.position.set(hero.at.x, y, hero.at.z); rig.root.rotation.y = hero.yaw;
  };
  return hero;
}
