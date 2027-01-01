// bushFlakes.js — ใบไม้ร่วง : ปลิวขึ้นนิดแล้วส่ายลงช้า ๆ นอนบนพื้นครู่หนึ่งก่อนจาง
import { Color, DoubleSide, InstancedMesh, MeshStandardMaterial, Object3D } from 'three';
import { BUSH_VIEW } from './configBush.js';
import { flakeGeo } from './bushGeo.js';

const V = BUSH_VIEW.flakes, OFF = 1e-4;
export function createFlakes(scene, floor, bare = false) {
  const mesh = new InstancedMesh(flakeGeo(), new MeshStandardMaterial({ side: DoubleSide, roughness: 0.9, flatShading: true }), V.n), pose = new Object3D(), tint = new Color();
  const live = Array.from({ length: V.n }, () => ({ t: Infinity }));
  let next = 0, idle = true;
  mesh.frustumCulled = false; scene.add(mesh);
  const hide = (i) => { pose.position.set(0, -9, 0); pose.scale.setScalar(OFF); pose.updateMatrix(); mesh.setMatrixAt(i, pose.matrix); };
  live.forEach((_, i) => { hide(i); mesh.setColorAt(i, tint.set(BUSH_VIEW.leaves[i % BUSH_VIEW.leaves.length])); });
  function put(b, i, dt) {
    b.t += dt;
    if (b.t > V.life) { hide(i); b.t = Infinity; return; }
    const ground = floor(b.x, b.z) + 0.012, down = b.y <= ground;
    if (!down) { b.vy += (-V.sink - b.vy) * Math.min(1, dt * 5); b.y = Math.max(ground, b.y + b.vy * dt); b.x += (b.vx + Math.sin(b.t * 5 + b.a) * V.drift) * dt; b.z += (b.vz + Math.cos(b.t * 4 + b.a) * V.drift) * dt; b.vx *= 1 - 2 * dt; b.vz *= 1 - 2 * dt; b.spin += dt * 4; }
    pose.position.set(b.x, b.y, b.z); pose.rotation.set(down ? 0 : Math.sin(b.spin) * 0.9, b.a + b.spin * 0.4, down ? 0 : Math.cos(b.spin) * 0.7);
    pose.scale.setScalar(V.size * b.size * Math.min(1, (V.life - b.t) / 0.4)); pose.updateMatrix(); mesh.setMatrixAt(i, pose.matrix);
  }
  return {
    /** โปรยใบ n ใบรอบจุด at ในรัศมี r */
    shed(at, n, r, up = 0.8) {
      if (bare) return;   // พุ่มโกร๋น ไม่มีใบให้ร่วง
      idle = false;
      for (let k = 0; k < n; k++) {
        const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r;
        live[next++ % V.n] = { t: Math.random() * 0.3, x: at.x + Math.cos(a) * d, y: at.y + (Math.random() - 0.4) * r, z: at.z + Math.sin(a) * d, vx: Math.cos(a) * 0.5, vy: up * Math.random(), vz: Math.sin(a) * 0.5, a, spin: Math.random() * 6, size: 0.8 + Math.random() * 0.6 };
      }
    },
    update(dt) {
      if (idle) return;
      idle = true;
      live.forEach((b, i) => { if (b.t !== Infinity) { idle = false; put(b, i, dt); } });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
