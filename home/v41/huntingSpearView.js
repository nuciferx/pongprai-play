// huntingSpearView.js — ตำแหน่งหอกยึดมือเฉพาะตอนถือ · ระหว่างบินใช้วิถีจากกติกา · หอกปักที่ซาก (ไม่มีห่อผ้าแล้ว) · วงระยะไกลสุดตอนเล็งเอง
import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, RingGeometry, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { SPEAR } from './configHuntPlay.js';
import { createAimRing } from './huntingAimView.js';
import { WEAPONS } from './configWeapons.js';

const UP = new Vector3(0, 1, 0), TIP = .481, SLIM = [.65, 1, .8],   // หัวหอกกว้าง 10 ซม. ด้ามกำรอบได้ (โมเดลเดิมหนาเกินมือ)
  GOLD = 0xffca55, RED = 0xcf3928;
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
  const model = new Group(), flag = ribbon(model), mark = marker(), dir = new Vector3(), ring = createAimRing(v, S);
  const launch = { range: 0, offset: new Vector3() };
  v.scene.add(model, mark.root);
  model.visible = mark.root.visible = false;
  const ready = Promise.all([hero.prepareSpear(), loadSpear()]).then(([, { scene }]) => {
    const shaft = scene.clone();
    shaft.traverse(o => { if (o.isMesh) o.castShadow = true; });
    shaft.scale.set(...SLIM); model.add(shaft);
  }).catch(e => {
    console.warn('โหลดหอกไม่ได้', e);
    piece(model, new CylinderGeometry(.009, .009, .72, 8), 0xa87145, 0, 0, 0);
    piece(model, new CylinderGeometry(0, .032, .13, 4), 0xb8ccdb, 0, TIP - .065, 0);
  });
  /** weapon = อาวุธที่ถือ (ไม่ใช่หอก = หอกซ่อนไว้ ขวาน/เคียวอยู่ที่ huntingWeaponView.js) · แทงด้วยหอกอยู่ระหว่างท่า thrust หอกยังอยู่ในมือ */
  function update(dt, t, spear, _drop, away = false, weapon = 'spear') {   // away = มือถืออย่างอื่นอยู่ (เบ็ด) · _drop ไม่ใช้แล้ว (ซากวาดที่ huntingAnimalView.js)
    const { state, land } = spear, held = state === 'draw' || state === 'ready', stabbing = hero.busy?.offer.anim === WEAPONS.spear.clip;
    const free = !away && !hero.sit && (!hero.busy || stabbing);
    model.visible = !held || (weapon === 'spear' && free);
    hero.holdSpear(held && !!weapon && (weapon === 'spear' ? model.visible : free));
    flag.visible = state === 'ground';
    flag.rotation.y = .32 * Math.sin(t * 5);
    if (model.visible) placeSpear(model, dir, hero, S, spear, launch);
    if (state === 'draw' && spear.aiming && spear.range && !spear.cancel) ring.show(hero.at, spear.range); else ring.hide();   // วงระยะรอบตัว : เฉพาะตอนเล็งเอง
    mark.root.visible = !!land && (state === 'draw' || state === 'flight');
    if (mark.root.visible) {
      mark.root.scale.setScalar((spear.hit ?? SPEAR.hit) / SPEAR.hit);   // วงตามระยะโดนของชนิดเป้า (def.hit)
      mark.root.position.set(land.x, S.footY(land.x, land.z) + .026, land.z);
      mark.progress.geometry.setDrawRange(0, 6 * Math.round(64 * (state === 'flight' ? 1 : spear.draw)));
    }
  }
  return { ready, update };
}

