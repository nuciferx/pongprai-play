// poleView.js — ภาพไม้หนุ่ม : เบิร์ชเล็กจาก TreeGen ไหวตามลม โดนมีดแล้วสะเทือน ล้มลง เหลือลำไม้ลอยเข้าเป้กับตอ · วันต่อ ๆ มาโตใหม่ · ไม่แก้สถานะเกม
import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { POLE_KIND, POLE_VIEW as V } from './configPole.js';
import { poleGrown, poleSpots } from './poleRules.js';

const FLAT = Math.PI / 2 - 0.06, UP = new Vector3(0, 1, 0), _axis = new Vector3(), _turn = new Quaternion();
const smooth = (k) => { const x = Math.min(1, Math.max(0, k)); return x * x * (3 - 2 * x); };
const paint = (color) => new MeshStandardMaterial({ color, roughness: 0.9, flatShading: true });

/** ริดใบและกิ่งข้างที่ต่ำกว่า crown ออก เหลือเป็นลำโล่ง · h = สูงของโมเดล */
function prune(mesh, h) {
  const geo = mesh.geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone(), pos = geo.attributes.position, low = V.crown * h, keep = [];
  for (let i = 0; i < pos.count; i += 3) {
    let y = 0, far = 0;
    for (let k = i; k < i + 3; k++) { y += pos.getY(k) / 3; far = Math.max(far, Math.hypot(pos.getX(k), pos.getZ(k))); }
    if (y > low || far < V.trunk * h) keep.push(i, i + 1, i + 2);
  }
  geo.setIndex(keep);
  if (mesh.material.alphaTest || mesh.material.transparent) { mesh.material = mesh.material.clone(); mesh.material.color.setScalar(V.light); }
}
/** ต้นหนึ่ง → { root (หมุนล้มรอบโคน), tree, stub, pole } */
function sapling(scene, height, p, i, src, mats) {
  const root = new Group(), tree = src.root.clone(), tall = V.tall[0] + (V.tall[1] - V.tall[0]) * ((i * 0.618) % 1), k = tall / src.h;
  tree.scale.set(k * V.thick, k, k * V.thick); tree.rotation.y = i * 2.4; tree.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
  root.add(tree); root.position.set(p.x, height(p.x, p.z), p.z);
  const stub = new Mesh(new CylinderGeometry(V.stub.r, V.stub.r * 1.35, V.stub.h, 7).translate(0, V.stub.h / 2 - 0.01, 0), [mats.bark, mats.cut, mats.bark]); stub.position.copy(root.position);
  const pole = new Mesh(new CylinderGeometry(V.pole.r, V.pole.r * 1.3, V.pole.long, 6), mats.pole); pole.visible = false; pole.castShadow = true;
  scene.add(root, stub, pole);
  return { i, root, stub, pole, x: p.x, z: p.z, shake: 0, hits: 0, down: null };
}

export async function createPoleView({ v, g, S, hero, sound, foot }) {
  const { scene } = await new GLTFLoader().loadAsync(new URL(V.file, import.meta.url).href), mats = { bark: paint(V.stub.bark), cut: paint(V.stub.cut), pole: paint(V.pole.bark) };
  scene.updateMatrixWorld(true);
  let h = 0; scene.traverse((m) => { if (m.isMesh) { m.geometry.computeBoundingBox(); h = Math.max(h, m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld).max.y); } });
  scene.traverse((m) => { if (!m.isMesh) return; prune(m, h); if (m.material.alphaTest && v.mood?.bare) m.visible = false; });
  const list = poleSpots(S.id).map((p, i) => sapling(v.scene, S.height, p, i, { root: scene, h }, mats));
  /** เอนลำต้นไปทาง a เป็นมุม lean */
  const lean = (q, angle, a) => q.root.quaternion.setFromAxisAngle(_axis.set(Math.sin(a), 0, -Math.cos(a)), angle);

  function stand(q, t, grown) {
    q.root.visible = grown > 0; q.root.scale.setScalar(grown >= 1 ? 1 : 0.25 + 0.6 * grown); q.stub.visible = grown < 1;
    lean(q, Math.sin(t * 1.4 + q.x) * V.sway + q.shake * V.shake * Math.sin(t * V.hz), Math.atan2(q.z - hero.at.z, q.x - hero.at.x));
  }
  /** ตัดขาดแล้ว : ล้ม → นอนนิ่ง → เหลือลำไม้ลอยเข้าเป้ */
  function falling(q, dt) {
    const d = q.down, was = d.t; d.t += dt;
    const k = Math.min(1, d.t / V.fall), fly = (d.t - V.fall - V.rest) / V.fly;
    lean(q, FLAT * k * k, d.a); q.stub.visible = true; q.root.visible = fly < 0; q.pole.visible = fly >= 0;
    if (was < V.fall && d.t >= V.fall) { sound.play(V.drop, 0.6); if (!v.mood?.bare) v.burst({ x: q.x + Math.cos(d.a) * 0.7, y: foot(q.x, q.z), z: q.z + Math.sin(d.a) * 0.7 }, V.leaves.color, V.leaves.n, V.leaves.size); }
    if (fly < 0) return;
    const s = smooth(fly);
    q.pole.position.set(q.x + Math.cos(d.a) * V.pole.long / 2, foot(q.x, q.z) + 0.04, q.z + Math.sin(d.a) * V.pole.long / 2).lerp(_axis.set(hero.at.x, foot(hero.at.x, hero.at.z) + V.bag, hero.at.z), s);
    q.pole.position.y += Math.sin(Math.PI * s) * V.up; q.pole.scale.setScalar(1 - 0.6 * s);
    q.pole.quaternion.copy(_turn.setFromUnitVectors(UP, _axis.set(Math.cos(d.a), 0.02 + s, Math.sin(d.a)).normalize()));
    if (fly >= 1) { q.pole.visible = false; q.down = null; q.hits = 0; }
  }
  /** จังหวะมีดโดน : ครั้งสุดท้ายตรงกับ hitAt */
  function follow(q, job) {
    const { cuts } = job.offer, beat = job.need / cuts, want = Math.min(cuts, Math.floor((job.t - job.hitAt) / beat + cuts));
    while (q.hits < want) { q.hits++; q.shake = 1; sound.play(V.hit); }
  }
  return {
    update(dt, t) {
      const job = hero.busy?.offer.kind === POLE_KIND ? hero.busy : null;
      for (const q of list) {
        if (job?.offer.i === q.i && !q.down) follow(q, job); else if (!q.down) q.hits = 0;
        q.shake = Math.max(0, q.shake - dt * V.fade * Math.max(0.2, q.shake));
        if (q.down) falling(q, dt); else stand(q, Math.hypot(q.x - hero.at.x, q.z - hero.at.z) < V.near ? t : 0, poleGrown(g, S.id, q.i));
      }
    },
    event(e) { if (e.type === POLE_KIND) { const q = list[e.i]; q.root.scale.setScalar(1); q.down = { t: 0, a: Math.atan2(q.z - hero.at.z, q.x - hero.at.x) + 0.35 }; } },
  };
}
