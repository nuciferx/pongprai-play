// bushView.js — ภาพพุ่มไม้ : ไหวตามลมและตอนเดินเฉียด · โดนมีดแล้วสะเทือน กิ่งล้มทีละช่วง ใบร่วง เหลือท่อนไม้ลอยเข้าเป้ · วันต่อ ๆ มาแตกกิ่งใหม่ · ไม่แก้สถานะเกม
import { DoubleSide, InstancedMesh, MeshStandardMaterial, Object3D, Quaternion, Vector3 } from 'three';
import { createFlakes } from './bushFlakes.js';
import { stemGeo, stubGeo } from './bushGeo.js';
import { bushGrown, bushSpots } from './bushRules.js';
import { BUSH_KIND, BUSH_VIEW as V } from './configBush.js';

const UP = new Vector3(0, 1, 0), _axis = new Vector3(), _q = new Quaternion(), _p = new Vector3(), GONE = 1e-4;
const smooth = (k) => { const x = Math.min(1, Math.max(0, k)); return x * x * (3 - 2 * x); };
/** ล้มเร่งขึ้นเรื่อย ๆ แตะพื้นแล้วเด้งนิดหนึ่ง */
const topple = (k) => (k < 0.72 ? (k / 0.72) ** 2 : 1 - 0.09 * Math.sin(Math.PI * (k - 0.72) / 0.28));

/** กิ่งของพุ่มหนึ่ง : ทิศเอน มุมเอน และจุดโคน (กระจายแบบก้นหอย กลางตั้ง ริมเอน) */
const stemsOf = (i) => Array.from({ length: V.stems }, (_, k) => {
  const u = Math.sqrt((k + 0.4) / V.stems), a = k * 2.4 + i * 1.7;
  return { k, a, lean: V.lean[0] + (V.lean[1] - V.lean[0]) * u, x: Math.cos(a) * V.foot * u, z: Math.sin(a) * V.foot * u, size: 0.9 + 0.2 * ((i * 0.37 + k * 0.61) % 1), cut: null };
});

export function createBushView({ v, g, S, hero, sound, foot }) {
  const spots = bushSpots(S.id), kinds = Array.from({ length: V.stems }, (_, k) => stemGeo(k, !v.mood?.bare)), mat = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, flatShading: true, roughness: 0.9 });
  const layer = (geo, n) => { const m = new InstancedMesh(geo, mat, n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; v.scene.add(m); return m; };
  const full = kinds.map((s) => layer(s.full, spots.length)), bare = kinds.map((s) => layer(s.bare, spots.length)), stubs = layer(stubGeo(), spots.length * V.stems);
  const flakes = createFlakes(v.scene, foot, v.mood?.bare), pose = new Object3D(), bushes = spots.map((p, i) => ({ i, ...p, y: S.height(p.x, p.z), stems: stemsOf(i), shake: 0, tug: 0, hits: 0, grown: -1, awake: true }));

  /** กิ่ง s ของพุ่ม b : เอน lean ไปทาง a ยกโคน lift */
  function set(mesh, b, s, scale, lean = s.lean, a = s.a, lift = V.stub * 0.8) {
    pose.position.set(b.x + s.x, b.y + lift, b.z + s.z);
    pose.quaternion.setFromAxisAngle(_axis.set(Math.sin(a), 0, -Math.cos(a)), lean).multiply(_q.setFromAxisAngle(UP, s.a));
    pose.scale.setScalar(scale); pose.updateMatrix(); mesh.setMatrixAt(b.i, pose.matrix);
  }
  const hide = (mesh, i) => { pose.position.set(0, -9, 0); pose.scale.setScalar(GONE); pose.updateMatrix(); mesh.setMatrixAt(i, pose.matrix); };
  function stand(b, s, t, scale) {
    const wind = Math.sin(t * V.sway.hz + b.x + s.k * 0.9) * V.sway.k, jolt = b.shake * V.shake.k * Math.sin(t * V.shake.hz + s.k * 1.7);
    const dx = b.x - hero.at.x, dz = b.z - hero.at.z, d = Math.hypot(dx, dz), push = Math.max(0, 1 - d / V.brush.r) * V.brush.k * (0.6 + 0.4 * Math.sin(t * 9 + s.k)) * Math.min(1, hero.pace * 2);
    set(full[s.k], b, s, scale, s.lean + wind + jolt + b.tug * V.tug * Math.cos(s.a - Math.atan2(-dz, -dx)) + push * Math.max(-0.4, Math.cos(s.a - Math.atan2(dz, dx)))); hide(bare[s.k], b.i);
  }
  /** กิ่งที่ถูกตัดแล้ว : ล้ม → นอนนิ่ง ใบหลุด → ท่อนไม้ลอยเข้าเป้ */
  function fallen(b, s, dt) {
    const c = s.cut, flat = Math.PI / 2 - 0.04, k = topple(Math.min(1, (c.t += dt) / V.fall)), lean = s.lean + (flat - s.lean) * k, lift = V.stub * 0.8 * (1 - k) + V.r + s.k * 0.004, size = s.size;
    if (!c.landed && c.t > V.fall * 0.72) { c.landed = true; sound.play(V.drop, 0.5); flakes.shed(_p.set(b.x + Math.cos(c.a) * 0.3, b.y + 0.08, b.z + Math.sin(c.a) * 0.3), V.flakes.perStem, 0.2, 0.5); }
    if (c.go === undefined) { set(full[s.k], b, s, size, lean, c.a, lift); hide(bare[s.k], b.i); return; }
    c.go += dt; hide(full[s.k], b.i);
    const h = smooth(c.go / V.hop);
    if (c.go >= V.hop) { hide(bare[s.k], b.i); s.cut = { ...c, done: true }; return; }
    set(bare[s.k], b, s, size * (1 - 0.65 * h), lean * (1 - 0.6 * h), c.a, lift);
    pose.position.lerp(_p.set(hero.at.x, foot(hero.at.x, hero.at.z) + V.bag, hero.at.z), h); pose.position.y += Math.sin(Math.PI * h) * V.up; pose.updateMatrix(); bare[s.k].setMatrixAt(b.i, pose.matrix);
  }
  /** ตัดกิ่งที่ยังตั้งอยู่อีก n กิ่ง ใช้มีด = ล้มออกจากตัวเราแผ่เป็นพัด · มือเปล่า = ถูกดึงมาล้มข้างตัวสองฝั่ง */
  function chop(b, n, bare) {
    const away = Math.atan2(b.z - hero.at.z, b.x - hero.at.x);
    b.stems.filter((s) => !s.cut).slice(0, n).forEach((s, j) => { s.cut = { t: -j * 0.05, a: bare ? away + (s.k % 2 ? 1 : -1) * (1.5 + 0.6 * ((s.k * 0.618) % 1)) : away + (((s.k * 0.618) % 1) - 0.5) * 2.2 }; });
    b.shake = 1; flakes.shed(_p.set(b.x, b.y + 0.3, b.z), V.flakes.perHit, 0.22); sound.play(bare ? V.snap : V.hit);
  }
  /** ก้าวเข้าไปให้มีดถึงโคนพุ่ม (ช่วงต้นท่า) */
  function stepIn(b, dt) {
    const dx = b.x - hero.at.x, dz = b.z - hero.at.z, d = Math.hypot(dx, dz), k = Math.min(1, dt * V.stepIn.speed) * Math.max(0, d - V.stepIn.gap) / (d || 1);
    hero.at.x += dx * k; hero.at.z += dz * k;
  }
  /** จังหวะมีดโดน : ท่าเดิมซ้ำ cuts รอบใน need วินาที ครั้งสุดท้ายตรงกับ hitAt */
  function follow(b, job) {
    const { cuts, tool } = job.offer, beat = job.need / cuts, first = job.hitAt - (cuts - 1) * beat, pull = (job.t - first) / beat + 1, want = Math.min(cuts, Math.floor(pull));
    b.tug = !tool && pull < cuts ? smooth((pull % 1 - 0.35) / 0.65) : 0;   // ดึงแรงขึ้นเรื่อย ๆ แล้วหลุดตอนกิ่งหัก
    while (b.hits < want) { b.hits++; chop(b, Math.ceil(V.stems * b.hits / cuts) - Math.ceil(V.stems * (b.hits - 1) / cuts), !tool); }
  }
  const reset = (b) => { b.hits = 0; b.tug = 0; for (const s of b.stems) s.cut = null; };
  function gather(b) {
    b.taken = true;
    b.stems.forEach((s, j) => { s.cut ??= { t: 0, a: s.a }; s.cut.go = -(V.fall + V.rest + j * V.gap); });
  }
  function shedAll(b, s) { if (s.cut.go !== undefined && !s.cut.bald && s.cut.go > -0.02) { s.cut.bald = true; flakes.shed(_p.set(b.x + Math.cos(s.cut.a) * 0.32, b.y + 0.06, b.z + Math.sin(s.cut.a) * 0.32), V.flakes.perStem, 0.2, 0.4); } }

  function draw(b, dt, t) {
    b.shake = Math.max(0, b.shake - dt * V.shake.fade * Math.max(0.25, b.shake));
    if (b.taken) {
      for (const s of b.stems) { if (s.cut.done) continue; if (s.cut.go < 0) { const go = s.cut.go + dt; s.cut.go = undefined; fallen(b, s, dt); s.cut.go = go; } else fallen(b, s, dt); shedAll(b, s); }
      if (b.stems.every((s) => s.cut.done)) { b.taken = false; reset(b); }
      return;
    }
    const grown = bushGrown(g, S.id, b.i);
    for (const s of b.stems) {
      if (s.cut) fallen(b, s, dt);
      else if (grown <= 0) { hide(full[s.k], b.i); hide(bare[s.k], b.i); }
      else stand(b, s, t, s.size * (grown >= 1 ? 1 : 0.25 + 0.6 * grown));
    }
  }
  function update(dt, t) {
    const job = hero.busy?.offer.kind === BUSH_KIND ? hero.busy : null;
    for (const b of bushes) {
      if (job?.offer.i === b.i && !b.taken) { stepIn(b, dt); follow(b, job); } else if (b.hits && !b.taken) reset(b);
      const near = Math.hypot(b.x - hero.at.x, b.z - hero.at.z) < V.near, grown = bushGrown(g, S.id, b.i);
      if (near || b.taken || b.grown !== grown) { b.grown = grown; draw(b, dt, t); }
    }
    for (const m of [...full, ...bare]) m.instanceMatrix.needsUpdate = true;
    flakes.update(dt);
  }
  bushes.forEach((b) => b.stems.forEach((s) => { pose.position.set(b.x + s.x, b.y, b.z + s.z); pose.quaternion.setFromAxisAngle(_axis.set(Math.sin(s.a), 0, -Math.cos(s.a)), s.lean); pose.scale.setScalar(s.size); pose.updateMatrix(); stubs.setMatrixAt(b.i * V.stems + s.k, pose.matrix); }));
  return { update, event(e) { if (e.type === BUSH_KIND) gather(bushes[e.i]); } };
}
