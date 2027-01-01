// woundBlood.js — เลือดและผ้าพันแผลที่เห็นได้ : คราบซึมบนเสื้อผ้า (ตามตัวทุกท่า) ผ้าพันที่แขนซ้าย หยดบนพื้น และกองเลือดตอนตาย · ไม่รู้จักกติกา
import { CircleGeometry, Color, DynamicDrawUsage, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3, Vector4 } from 'three';
import { WOUND_VIEW as V } from './configWound.js';

const FLAT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2), UP = new Vector3(0, 0, 1), LIFT = 0.012;
const SPOTS = V.stain.length;

/** จุดบนตัวในท่าตั้งต้น (ก่อนกระดูกขยับ) : ระหว่างกระดูก a กับ b */
function restSpot(mesh, [a, b, k, r]) {
  const at = (name) => { const i = mesh.skeleton.bones.findIndex((o) => o.name === name); return new Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert()); };
  const p = at(a).lerp(at(b), k);
  return new Vector4(p.x, p.y, p.z, r);
}
const HEAD = `uniform vec4 uSpot[${SPOTS}]; uniform float uWet[${SPOTS}]; uniform vec3 uBlood; uniform vec3 uCloth; uniform vec2 uBand; uniform vec3 uAlong; varying vec3 vRest;
float stainHash(vec3 p) { return fract(sin(dot(floor(p * 190.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }`;
const PAINT = `#include <color_fragment>
  for (int i = 0; i < ${SPOTS}; i++) {
    float d = length(vRest - uSpot[i].xyz) / max(uSpot[i].w * uWet[i], 0.0001);
    diffuseColor.rgb = mix(diffuseColor.rgb, uBlood, (1.0 - smoothstep(0.55, 1.0, d + (stainHash(vRest) - 0.5) * 0.35)) * 0.92 * step(0.01, uWet[i]));
  }
  vec3 arm = vRest - uSpot[0].xyz; float along = dot(arm, uAlong), band = uBand.x * step(abs(along), uBand.y) * step(length(arm), 0.075);
  vec3 wrap = uCloth * (0.8 + 0.2 * step(0.35, fract(along * 95.0 + arm.y * 22.0)));
  wrap = mix(wrap, uBlood, (1.0 - smoothstep(0.006, 0.02, length(arm.xz))) * 0.0 + 0.45 * (1.0 - smoothstep(0.1, 0.55, abs(along) / uBand.y)) * step(0.45, stainHash(vRest * 0.6)));
  diffuseColor.rgb = mix(diffuseColor.rgb, wrap, band);`;

/** ทาลงวัสดุของตัวเรา (วัสดุของตัวเองเท่านั้น ไม่ใช้ร่วมกับฉาก) → { set(ความเปียกแต่ละจุด, พันแล้ว) } */
export function paintBody(mesh, shared) {
  if (mesh.material === shared) mesh.material = shared.clone();
  const spots = V.stain.map((s) => restSpot(mesh, s)), next = restSpot(mesh, [V.stain[0][0], V.stain[0][1], 1, 0]);
  const along = new Vector3(next.x - spots[0].x, next.y - spots[0].y, next.z - spots[0].z).normalize();
  const u = { uSpot: { value: spots }, uWet: { value: spots.map(() => 0) }, uBlood: { value: new Color(V.blood) }, uCloth: { value: new Color(V.cloth) }, uBand: { value: { x: 0, y: V.band } }, uAlong: { value: along } };
  const mat = mesh.material, before = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    before?.call(mat, sh, r); Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <color_fragment>', PAINT);
  };
  mat.customProgramCacheKey = () => 'wound-body'; mat.needsUpdate = true;
  return { set(wet, bound) { wet.forEach((k, i) => { u.uWet.value[i] = k; }); u.uBand.value.x = bound ? 1 : 0; } };
}

/** หยดเลือดบนพื้น : วงเก่าสุดถูกใช้ซ้ำ · จางด้วยการหดเมื่อครบเวลา → { drop(at, r), update(dt) } */
export function createDrops(v, footY) {
  const D = V.drop, mat = new MeshStandardMaterial({ color: V.wet, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new InstancedMesh(new CircleGeometry(1, 9), mat, D.max), m = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3();
  const live = Array.from({ length: D.max }, () => null); let next = 0;
  mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.frustumCulled = false; mesh.receiveShadow = true; v.scene.add(mesh);
  const put = (i) => {
    const o = live[i], k = o ? Math.min(1, o.t / o.grow) * Math.min(1, Math.max(0, (o.secs - o.t) / 6)) : 0;
    if (o) q.copy(FLAT).multiply(_turn.setFromAxisAngle(UP, o.yaw));
    mesh.setMatrixAt(i, m.compose(o ? p.set(o.x, o.y, o.z) : p.set(0, -9, 0), q, s.set((o?.r ?? 1) * k + 1e-5, (o?.r ?? 1) * k * (o?.thin ?? 1) + 1e-5, 1)));
  };
  for (let i = 0; i < D.max; i++) put(i);
  return {
    drop(at, r, grow = 0.08, secs = D.secs) { live[next] = { x: at.x, z: at.z, y: footY(at.x, at.z) + LIFT + next * 2e-5, r, yaw: Math.random() * 6.28, thin: 0.6 + Math.random() * 0.4, t: 0, grow, secs }; next = (next + 1) % D.max; },
    update(dt) {
      let dirty = false;
      live.forEach((o, i) => { if (!o) return; const still = o.t > o.grow && o.t < o.secs - 6; o.t += dt; if (still) return; if (o.t >= o.secs) live[i] = null; put(i); dirty = true; });
      if (dirty) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
const _turn = new Quaternion();
