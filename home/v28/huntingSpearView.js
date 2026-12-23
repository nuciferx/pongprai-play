// huntingSpearView.js — ตำแหน่งหอกยึดมือเฉพาะตอนถือ · ระหว่างบินใช้วิถีจากกติกา
import { CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, RingGeometry, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { SPEAR } from './configHuntPlay.js';

const UP = new Vector3(0, 1, 0), TIP = .481, GOLD = 0xffca55, RED = 0xcf3928;
let asset;
function loadSpear() {
  return asset ??= new GLTFLoader().loadAsync(new URL('./animals/spear.glb', import.meta.url).href);
}

function piece(parent, geometry, color, x, y, z) {
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ color, roughness: .9, flatShading: true }));
  mesh.castShadow = true;
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function bundle() {
  const bag = new Group(), cloth = 0xf6cd8e;
  const fold = (x, y, z, color) => piece(bag, new IcosahedronGeometry(1, 0), color, x, y, z);
  fold(0, .083, 0, cloth).scale.set(.16, .106, .13);
  fold(0, .157, 0, RED).scale.set(.052, .034, .048);
  for (const side of [-1, 1]) {
    const knot = fold(side * .044, .19, 0, cloth);
    knot.scale.set(.04, .069, .034);
    knot.rotation.z = -side * .78;
  }
  return bag;
}

function marker() {
  const root = new Group();
  function ring(inner, outer, color) {
    const m = new Mesh(new RingGeometry(inner * SPEAR.hit, outer * SPEAR.hit, 64), new MeshBasicMaterial({ color, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    root.add(m);
    return m;
  }
  ring(.92, 1, 0xfff4cb);
  const progress = ring(.78, .905, GOLD);
  progress.rotation.z = Math.PI / 2;
  return { root, progress };
}

function ribbon(parent) {
  const flag = new Group();
  flag.position.y = -.29;
  parent.add(flag);
  piece(flag, new CylinderGeometry(.019, .019, .05, 8), RED, 0, 0, 0);
  for (const side of [-1, 1]) {
    const tail = piece(flag, new CylinderGeometry(.025, .014, .18, 4), side > 0 ? RED : GOLD, .087, .038 * side, 0);
    tail.rotation.z = Math.PI / 2 + side * .44;
    tail.scale.z = .22;
  }
  return flag;
}

function placeSpear(model, dir, hero, S, spear, launch) {
  const { state, at, land } = spear;
  if (state === 'ground') {
    const p = land ?? at;
    dir.set(.18, -1, .14).normalize();
    model.position.set(p.x, S.footY(p.x, p.z) - .066, p.z).addScaledVector(dir, -TIP);
  } else if (state === 'flight') {
    dir.copy(spear.dir).normalize();
    model.position.copy(at);
    // ต้นวิถีตามมือขวา ปลายวิถีใช้ปลายเหล็กแตะจุดตก โดยไม่แก้ตำแหน่งที่กติกาใช้
    if (land && launch.range > 0) {
      const left = Math.min(1, Math.hypot(land.x - at.x, land.z - at.z) / launch.range);
      model.position.addScaledVector(launch.offset, left * left).addScaledVector(dir, -TIP * (1 - left) ** 3);
    }
  } else {
    hero.spearGrip.getWorldPosition(model.position);
    const pitch = state === 'draw' ? .22 - .14 * spear.draw : .22;
    dir.set(0, pitch, 1).normalize().applyQuaternion(hero.root.quaternion);
    launch.range = land ? Math.hypot(land.x - hero.at.x, land.z - hero.at.z) : 0;
    launch.offset.copy(model.position).sub(hero.root.position);
    launch.offset.y -= SPEAR.hand;
  }
  model.quaternion.setFromUnitVectors(UP, dir);
}

export function createSpearView(v, hero, S) {
  const model = new Group(), flag = ribbon(model), bag = bundle(), mark = marker(), dir = new Vector3();
  const launch = { range: 0, offset: new Vector3() };
  v.scene.add(model, bag, mark.root);
  model.visible = bag.visible = mark.root.visible = false;
  const ready = Promise.all([hero.prepareSpear(), loadSpear()]).then(([, { scene }]) => {
    const shaft = scene.clone();
    shaft.traverse(o => { if (o.isMesh) o.castShadow = true; });
    model.add(shaft);
  }).catch(e => {
    console.warn('โหลดหอกไม่ได้', e);
    piece(model, new CylinderGeometry(.009, .009, .72, 8), 0xa87145, 0, 0, 0);
    piece(model, new CylinderGeometry(0, .032, .13, 4), 0xb8ccdb, 0, TIP - .065, 0);
  });
  function update(dt, t, spear, drop, away = false) {   // away = มือถืออย่างอื่นอยู่ (เบ็ด)
    const { state, land } = spear, held = state === 'draw' || state === 'ready';
    model.visible = !held || (!away && !hero.sit && !hero.busy);
    hero.holdSpear(held && model.visible);
    flag.visible = state === 'ground';
    flag.rotation.y = .32 * Math.sin(t * 5);
    if (model.visible) placeSpear(model, dir, hero, S, spear, launch);
    mark.root.visible = !!land && (state === 'draw' || state === 'flight');
    if (mark.root.visible) {
      mark.root.position.set(land.x, S.footY(land.x, land.z) + .026, land.z);
      mark.progress.geometry.setDrawRange(0, 6 * Math.round(64 * (state === 'flight' ? 1 : spear.draw)));
    }
    bag.visible = drop?.animalId != null;
    if (bag.visible) bag.position.set(drop.x, S.footY(drop.x, drop.z), drop.z);
  }
  return { ready, update };
}

