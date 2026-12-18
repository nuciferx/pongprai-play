// waterLook.js — ภาพน้ำจากตารางเดียวกับกติกา : ผิวน้ำ 84×84 ซุงลอย เศษใบไม้ · อ่านน้ำอย่างเดียว ไม่แก้
import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry } from 'three';

const DEEP = new Color('#1f6f7c'), SHALLOW = new Color('#7fcbb8'), MUD = new Color('#6b4329'), FOAM = new Color('#e9eee4');
const LOGS = 7, LEAVES = 70, _c = new Color(), _o = new Object3D();
const ramp = (a, b, v) => Math.max(0, Math.min(1, (v - a) / (b - a)));

/** ผิวน้ำแผ่นเดียว : ยกตามพื้น+ความลึกทุกเฟรม ช่องแห้งจมใต้พื้น · สีขุ่นตาม mud ฟองตามความเร็ว */
function surface(scene, water) {
  const N = water.N, pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3), idx = new Uint32Array((N - 1) * (N - 1) * 6);
  for (let i = 0; i < N * N; i++) { pos[i * 3] = water.xOf(i); pos[i * 3 + 2] = water.zOf(i); }
  let k = 0;
  for (let z = 0; z < N - 1; z++) for (let x = 0; x < N - 1; x++) { const a = z * N + x; idx.set([a, a + N, a + 1, a + 1, a + N, a + N + 1], k); k += 6; }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3)); geo.setAttribute('color', new BufferAttribute(col, 3)); geo.setIndex(new BufferAttribute(idx, 1));
  geo.computeBoundingSphere(); geo.boundingSphere.radius = 40;
  const mesh = new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.86, roughness: 0.18, metalness: 0.05 }));
  mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
  return (mud, t) => {
    const { b, h, ux, uz } = water;
    for (let i = 0; i < N * N; i++) {
      const d = h[i], x = pos[i * 3], z = pos[i * 3 + 2], sp = Math.hypot(ux[i], uz[i]);
      pos[i * 3 + 1] = d > 0.012 ? b[i] + d + 0.02 * Math.sin(t * 1.6 + x * 1.9 + z * 1.3) * Math.min(1, d * 3) : b[i] - 0.09;
      _c.copy(SHALLOW).lerp(DEEP, ramp(0.1, 1.1, d)).lerp(MUD, mud * 0.85).lerp(FOAM, ramp(0.9, 2.4, sp) * 0.6);
      col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
  };
}

/** ของลอยตามความเร็วในตาราง : ติดตื้นแล้วหยุด หลุดปลายน้ำแล้วกลับไปเริ่มที่ต้นน้ำ (ถ้ายังปล่อยอยู่) */
function drifters(mesh, n, water, spin) {
  const live = Array.from({ length: n }, () => ({ on: false, x: 0, z: 0, yaw: 0, y: -9 }));
  const m = new Matrix4();
  const move = (dt, keep) => live.forEach((p, i) => {
    if (p.on) {
      const [vx, vz] = water.vel(p.x, p.z), d = water.depth(p.x, p.z);
      if (d > 0.12) { p.x += vx * dt * 0.9; p.z += vz * dt * 0.9; if (Math.hypot(vx, vz) > 0.15) p.yaw += (Math.atan2(vx, vz) - p.yaw) * Math.min(1, dt * spin); }
      p.y = water.surface(p.x, p.z) - 0.04;
      if (p.z > 20.3) { p.on = keep; p.z = -19.8; p.x = -6.6 + (i % 3) * 0.5; }
    }
    _o.position.set(p.x, p.on ? p.y : -20, p.z); _o.rotation.set(0, p.yaw, 0); _o.updateMatrix(); mesh.setMatrixAt(i, m.copy(_o.matrix));
  });
  return { live, move };
}

/** → { update(dt, t, mud), log(x, z, yaw), logs(on), leaves(cells), save(), load() } */
export function createWaterLook(scene, water) {
  const paint = surface(scene, water);
  const logMesh = new InstancedMesh(new CylinderGeometry(0.15, 0.18, 2.3, 6).rotateX(Math.PI / 2), new MeshStandardMaterial({ color: '#6b4a33', flatShading: true, roughness: 0.9 }), LOGS);
  const leafMesh = new InstancedMesh(new PlaneGeometry(0.13, 0.09).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: '#9aa548', side: DoubleSide, roughness: 1 }), LEAVES);
  for (let i = 0; i < LEAVES; i++) leafMesh.setColorAt(i, _c.set(i % 3 ? '#8e9e3e' : '#c9a24a'));
  for (const m of [logMesh, leafMesh]) { m.frustumCulled = false; m.castShadow = m === logMesh; scene.add(m); }
  const logs = drifters(logMesh, LOGS, water, 1.2), leaves = drifters(leafMesh, LEAVES, water, 3);
  let flowing = false, next = 0;
  return {
    update(dt, t, mud) {
      paint(mud, t); logs.move(dt, flowing); leaves.move(dt, false);
      logMesh.instanceMatrix.needsUpdate = true; leafMesh.instanceMatrix.needsUpdate = true;
    },
    /** วางซุงหนึ่งท่อนลงน้ำ (เช่น ขอนสะพานที่หัก) */
    log(x, z, yaw) { Object.assign(logs.live[next++ % LOGS], { on: true, x, z, yaw }); },
    /** ปล่อยซุงจากต้นน้ำต่อเนื่อง */
    logs(on) { flowing = on; logs.live.forEach((p, i) => { if (on && !p.on && i >= next) Object.assign(p, { on: true, x: -6.6 + (i % 3) * 0.5, z: -19.6 - (i % 2) * 0.6, yaw: 0 }); }); },
    /** โรยใบไม้ลงช่องน้ำที่ให้มา (เหนือน้ำของตัวเรา) */
    leaves(spots) { spots.slice(0, LEAVES).forEach((s, i) => Object.assign(leaves.live[i], { on: true, x: s.x, z: s.z, yaw: i })); },
    save: () => ({ logs: logs.live.map((p) => ({ ...p })), flowing, next }),
    load(s) { s.logs.forEach((p, i) => Object.assign(logs.live[i], p)); flowing = s.flowing; next = s.next; leaves.live.forEach((p) => { p.on = false; }); },
  };
}
