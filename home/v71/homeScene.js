import { createGround, createWater } from './ground.js';
import { createGarden } from './garden.js';
import { loadWalkIn, placeWalkIn } from './walkIn.js';
import { PLACE } from './config.js';
import { height } from './plot.js';
import { createBlocks } from './hero.js';
import { loadForest } from './forestTreegen.js';
import * as scenery from './scenery.js';

/** จุดพื้นของอาคาร : สูงสุดของมุมทั้งสี่กับกลาง ไม่ให้ดินโผล่ทะลุพื้น (w d ตามแกนโมเดล หมุนตาม yaw) */
function floorAt(B) {
  const turn = Math.abs(Math.sin(B.yaw)) > 0.5, w = turn ? B.d : B.w, d = turn ? B.w : B.d;
  return { x: B.x, z: B.z, y: Math.max(...[[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => height(B.x + a * w / 2, B.z + b * d / 2))) };
}

export async function createHomeScene(v, P, g, art) {
  scenery.useArt(art);
  const spots = scenery.forestSpots(P);
  const [homeModel, shedModel, bedModel, forest] = await Promise.all([
    loadWalkIn('home_interior.glb'), loadWalkIn('shed_interior.glb'), loadWalkIn('farm_beds.glb'), loadForest(spots),
  ]);
  const home = placeWalkIn(v.scene, homeModel, floorAt(PLACE.house), PLACE.house.yaw);
  const shed = placeWalkIn(v.scene, shedModel, floorAt(PLACE.shed), PLACE.shed.yaw);
  shed.open(g.shed);
  const wild = new Map(P.weeds.map((w, i) => [w.cell, () => g.weeds[i]]));
  const ground = createGround(v.scene, P, v.solid, (c) => (wild.get(c)?.() ? 0 : 1));
  const water = createWater(v.scene);
  const garden = createGarden(v.scene, P, g, art, v.solid, v.time, bedModel);
  const drawCar = () => v.put('car', scenery.car(g.strip));
  const drawGate = () => v.put('gate', scenery.gate(g.gate <= 0));
  v.put('forest', scenery.borderForest(spots, !forest));
  if (forest) v.scene.add(forest);
  v.put('fence', scenery.fence());
  v.put('village', scenery.villageView());
  v.put('yard', scenery.yard());
  v.put('sign', scenery.sign());
  drawCar();
  drawGate();
  const collide = createBlocks(P, g, scenery.YARD_BLOCKS, [...home.walls, ...home.props, ...shed.walls, ...shed.props]);
  return { home, shed, ground, water, garden, drawCar, drawGate, collide };
}
