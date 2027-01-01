// gunFx.js — ภาพของการยิง : ไฟปากกระบอก รอยกระสุน ปลอกกระเด็น ควัน ลูกธนูที่บินและที่ปักอยู่ในทุ่ง · วาดตามเหตุการณ์และ R.guns ไม่แก้สถานะ
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, OctahedronGeometry, Vector3 } from 'three';
import { AMMO, BOW, CROSSBOW, PISTOL, SHOTGUN } from './configGuns.js';
import { FX } from './configGunFx.js';
import { FEEL, MUZZLE, PORT } from './configGunPose.js';
import { ownerOf } from './gunModel.js';
import { flyAt } from './gunShot.js';
import { shaftsOn } from './gunRules.js';

const X = new Vector3(1, 0, 0), HOT = Object.freeze([PISTOL, SHOTGUN]), dir = new Vector3(), a = new Vector3(), b = new Vector3();

/** ไฟปากกระบอก : ดาวสองชิ้นขัดกัน อยู่แวบเดียว */
function createFlash(mount) {
  const mat = new MeshBasicMaterial({ color: FX.flash.color, transparent: true, depthWrite: false }), root = new Group(); let left = 0;
  for (const [x, y, z] of [[2.2, 0.35, 0.35], [0.8, 1, 0.3], [0.8, 0.3, 1]]) { const m = new Mesh(new OctahedronGeometry(1, 0), mat); m.scale.set(x, y, z); m.position.x = x * 0.7; root.add(m); }
  root.visible = false; mount.add(root);
  return { fire(id) { root.position.set(...MUZZLE[id]); root.scale.setScalar((FX.flash.size[id] / (0.01 * FEEL.world)) * (0.85 + Math.random() * 0.3)); root.rotation.x = Math.random() * 3; root.visible = true; left = FX.flash.life; }, update(dt) { if ((left -= dt) <= 0) root.visible = false; } };
}
/** รอยกระสุน : เส้นบางจากปากกระบอกถึงจุดชน */
function createTrails(scene) {
  const geo = new BoxGeometry(1, 1, 1), T = FX.trail, pool = Array.from({ length: T.n }, () => { const m = new Mesh(geo, new MeshBasicMaterial({ color: T.color, transparent: true, depthWrite: false })); m.visible = false; m.frustumCulled = false; scene.add(m); return { m, left: 0 }; });
  let next = 0;
  return {
    add(from, to) { const q = pool[next++ % T.n]; dir.copy(to).sub(from); q.m.position.copy(from).addScaledVector(dir, 0.5); q.m.scale.set(dir.length(), T.width, T.width); q.m.quaternion.setFromUnitVectors(X, dir.normalize()); q.m.visible = true; q.left = T.life; },
    update(dt) { for (const q of pool) if (q.m.visible) { q.left -= dt; q.m.material.opacity = T.opacity * Math.max(0, q.left / T.life); if (q.left <= 0) q.m.visible = false; } },
  };
}
/** ปลอกที่คัดออก : กระเด็นไปทางขวา ตกแล้วนอนอยู่ครู่หนึ่ง */
function createShells(m, models) {
  const pool = Array.from({ length: FX.shell.n }, () => { const o = new Mesh(); o.visible = false; m.v.scene.add(o); return { o, t: 9, v: new Vector3() }; }), parts = {}; let next = 0;
  for (const id of HOT) models.part(id, 'case').then((p) => { parts[id] = p; }).catch(() => {});
  return {
    toss(id, at, yaw) {
      if (!parts[id]) return;
      const s = pool[next++ % pool.length]; s.o.geometry = parts[id].geometry; s.o.material = parts[id].material; s.o.position.copy(at); s.o.visible = true; s.t = 0;
      s.v.set(-Math.cos(yaw) * FX.shell.side, FX.shell.up, Math.sin(yaw) * FX.shell.side).multiplyScalar(0.8 + Math.random() * 0.4);
    },
    update(dt) {
      for (const s of pool) {
        if (!s.o.visible) continue;
        s.t += dt; if (s.t > FX.shell.life) { s.o.visible = false; continue; }
        const floor = m.foot(s.o.position.x, s.o.position.z) + 0.006; if (s.o.position.y <= floor && s.v.y < 0) { s.o.position.y = floor; continue; }
        s.v.y -= FX.shell.fall * dt; s.o.position.addScaledVector(s.v, dt); s.o.rotation.x += FX.shell.spin * dt; s.o.rotation.z += FX.shell.spin * 0.6 * dt;
      }
    },
  };
}
/** ลูกธนูและลูกดอก : ที่บินอยู่ และที่ปักหรือตกอยู่ */
function createShafts(m, models) {
  const root = new Group(), parts = {}, air = []; let shown = '';
  m.v.scene.add(root);
  for (const id of [BOW, CROSSBOW]) models.part(id, 'missile').then((p) => { parts[id] = p; shown = ''; }).catch(() => {});
  const make = (id) => { const o = new Mesh(parts[id].geometry, parts[id].material); o.castShadow = true; o.scale.setScalar(FEEL.scale[id]); o.userData.id = id; return o; };
  const long = (o) => { o.geometry.computeBoundingBox(); return o.geometry.boundingBox.max.x * o.scale.x; };
  function ground() {
    const list = shaftsOn(m.g.sites[m.S.id]), key = list.map((p) => p.id).join() + Object.keys(parts).length;
    if (key === shown) return;
    shown = key; root.clear();
    for (const p of list) {
      const id = ownerOf(p.kind); if (!parts[id]) continue;
      const o = make(id), c = Math.cos(p.tilt); dir.set(Math.sin(p.yaw) * c, -Math.sin(p.tilt), Math.cos(p.yaw) * c);
      o.quaternion.setFromUnitVectors(X, dir); o.position.set(p.x, m.foot(p.x, p.z) + p.y, p.z).addScaledVector(dir, -long(o) * 0.92); root.add(o);
    }
  }
  function flying() {
    const list = m.rules.guns.flying();
    while (air.length > list.length) m.v.scene.remove(air.pop());
    list.forEach((f, i) => {
      if (!parts[f.id]) return;
      if (air[i]?.userData.id !== f.id) { if (air[i]) m.v.scene.remove(air[i]); air[i] = make(f.id); m.v.scene.add(air[i]); }
      const u = Math.min(1, f.t / f.T), p = flyAt(f, u), q = flyAt(f, Math.min(1, u + 0.02)), r = u > 0.98 ? flyAt(f, u - 0.02) : null;
      if (r) dir.set(p.x - r.x, p.y - r.y, p.z - r.z); else dir.set(q.x - p.x, q.y - p.y, q.z - p.z);
      air[i].quaternion.setFromUnitVectors(X, dir.normalize()); air[i].position.set(p.x, p.y, p.z).addScaledVector(dir, -long(air[i]) * 0.5);
    });
  }
  return { update() { ground(); flying(); } };
}

/** mount = กรอบอาวุธในมือ · models = gunModel.js */
export function createGunFx(m, mount, models) {
  const { v } = m, flash = createFlash(mount), trails = createTrails(v.scene), shells = createShells(m, models), shafts = createShafts(m, models); let eject = null;
  const puff = (p, color, n, size) => v.burst({ x: p.x, y: p.y - 0.2, z: p.z }, color, n, size);
  function shot(e) {
    if (!HOT.includes(e.id)) return;
    mount.updateWorldMatrix(true, false); mount.localToWorld(a.set(...MUZZLE[e.id]));
    flash.fire(e.id); puff(a, FX.smoke.color, FX.smoke.n[e.id], FX.smoke.size);
    for (const end of e.ends) { trails.add(a, b.set(end.x, end.y, end.z)); if (end.on === 'tree' || end.on === 'ground') puff(end, end.on === 'tree' ? '#8a6a45' : '#a08c62', FX.hit.dust, 0.5); }
    eject = { id: e.id, yaw: e.yaw, t: e.id === SHOTGUN ? 0.24 : 0.03 };
  }
  return {
    event(e) {
      if (e.type === 'gun-shot') shot(e);
      if (e.type === 'gun-hit') puff({ ...e, y: e.y + 0.3 }, '#c9b48a', FX.hit.body, 0.9);
      if (e.type === 'shaft-land') puff({ ...e, y: e.y + 0.05 }, e.on === 'tree' ? '#8a6a45' : '#a08c62', FX.hit.dust, 0.5);
    },
    update(dt) {
      if (eject && (eject.t -= dt) <= 0) { shells.toss(eject.id, mount.localToWorld(b.set(...PORT[eject.id])), eject.yaw); eject = null; }
      flash.update(dt); trails.update(dt); shells.update(dt); shafts.update();
    },
  };
}

