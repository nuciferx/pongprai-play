// waterSpray.js — ละอองที่จุดน้ำตก : เม็ดน้ำกระเด็นตามวิถีจริง (แรงโน้มถ่วง) และหมอกลอยช้า ๆ ตามลม · คำนวณตำแหน่งบนการ์ดจอทั้งหมด วาดครั้งเดียว
import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, UniformsLib, UniformsUtils, Vector2 } from 'three';
import { makeRng } from 'quad/grid.js';
import { UNIT } from './configValley.js';
import { SPRAY as P, WIND } from './configWater.js';
import { G } from './waterHydro.js';

/** จุดตก → รายการเม็ด · แรงกระเด็นมาจากความเร็วตอนกระทบ */
function drops(falls, share) {
  const rng = makeRng(P.seed), at = [], go = [], kind = [];
  for (const f of falls) {
    const n = Math.round(Math.min(P.most, f.wide * P.per) * share * (f.dam ? 1.3 : 1)), up = f.v * P.rise * UNIT;
    for (let i = 0; i < n; i++) {
      const s = (rng() - 0.5) * f.wide * UNIT * (f.dam ? 1.5 : 1), mist = rng() < 0.6 ? 1 : 0, [size, life] = mist ? P.mist : P.drop, out = (rng() - 0.5) * up;
      at.push(f.x + f.nx * s, f.y + 0.05, f.z + f.nz * s, rng());
      go.push(f.nz * (out + up * P.along) + (rng() - 0.5) * up * 0.5, up * (0.45 + 0.55 * rng()), -f.nx * (out + up * P.along) + (rng() - 0.5) * up * 0.5, life * (0.75 + 0.5 * rng()));
      kind.push(size * (0.6 + 0.8 * rng()) * (mist ? Math.min(1.6, 0.55 + f.tall / 14) : 1), mist);
    }
  }
  return { at, go, kind };
}
export function createSpray(v, light, falls) {
  const d = drops(falls, v.coarse ? P.touch : 1), quad = new PlaneGeometry(1, 1), geo = new InstancedBufferGeometry();
  geo.index = quad.index; geo.setAttribute('position', quad.attributes.position);
  for (const [name, list, w] of [['aAt', d.at, 4], ['aGo', d.go, 4], ['aKind', d.kind, 2]]) geo.setAttribute(name, new InstancedBufferAttribute(new Float32Array(list), w));
  const mat = new ShaderMaterial({ transparent: true, depthWrite: false, fog: true, uniforms: Object.assign(UniformsUtils.clone(UniformsLib.fog), light.u, { uWind: { value: new Vector2(...WIND.dir).multiplyScalar(WIND.speed * UNIT * 0.28) } }), vertexShader: `
attribute vec4 aAt; attribute vec4 aGo; attribute vec2 aKind; uniform float uTime; uniform vec2 uWind; varying vec2 vUv; varying float vShow; varying float vSeed;
#include <common>
#include <fog_pars_vertex>
void main() {
  float life = aGo.w, k = fract(uTime / life + aAt.w), age = k * life; vec3 p = aAt.xyz;
  if (aKind.y > 0.5) { float slow = (1.0 - exp(-age * 1.6)) / 1.6; p += aGo.xyz * slow + vec3(uWind.x, 0.0, uWind.y) * (age - slow); }   // หมอก : แรงต้านอากาศหยุดมัน แล้วลมพาไป
  else p += aGo.xyz * age - vec3(0.0, ${(G * UNIT / 2).toFixed(3)} * age * age, 0.0);
  vUv = position.xy; vSeed = aAt.w; vShow = smoothstep(0.0, 0.12, k) * (1.0 - k) * (aKind.y > 0.5 ? ${P.alpha.toFixed(2)} : 0.8);
  vec4 mvPosition = viewMatrix * vec4(p, 1.0); mvPosition.xy += position.xy * aKind.x * (aKind.y > 0.5 ? 0.6 + 1.5 * k : 1.0); mvPosition.z += 0.3; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`, fragmentShader: `
uniform sampler2D uTile; uniform vec3 uSun; uniform vec3 uSky; uniform vec3 uFoam; uniform float uMist; varying vec2 vUv; varying float vShow; varying float vSeed;
#include <common>
#include <fog_pars_fragment>
void main() { float r = length(vUv) * 2.0, a = smoothstep(1.0, 0.1, r + (texture2D(uTile, vUv * 0.5 + vSeed * 7.0).b - 0.5) * 0.9) * vShow * uMist; if (a < 0.01) discard; gl_FragColor = vec4(uFoam * (uSun * 0.6 + uSky), a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
}` });
  mat.onBeforeRender = light.tick;
  const mesh = new Mesh(geo, mat); geo.instanceCount = d.kind.length / 2; mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.name = 'valleySpray'; v.scene.add(mesh);
  return mesh;
}
