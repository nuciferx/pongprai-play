// moodFlakes.js — เกล็ดหิมะปลิวรอบกล้อง : จุดชุดเดียว วนในกล่องที่ตามจุดที่กล้องมอง ขยับใน GPU · กลางคืนเห็นเฉพาะรอบดวงไฟ
import { BufferGeometry, Color, Float32BufferAttribute, Points, ShaderMaterial, Vector3 } from 'three';
import { makeRng } from 'quad/grid.js';
import { GLOW } from '../nightGlow.js';
import { qualityId } from '../quality.js';

const VERTEX = `
  attribute vec3 aSeed; uniform vec3 uBox; uniform vec3 uAt; uniform vec3 uDrift; uniform float uSize; uniform float uTime; uniform float uPixels; varying vec3 vAt; varying float vFade;
  void main() {
    vec3 p = position * uBox + uDrift * (0.7 + 0.6 * aSeed.x);
    p.xz += vec2(sin(uTime * (0.7 + aSeed.y) + aSeed.z * 6.3), cos(uTime * (0.6 + aSeed.z) + aSeed.x * 6.3)) * 0.22;
    vec3 q = mod(p - uAt, uBox) - uBox * 0.5; vAt = uAt + q;
    vec3 edge = abs(q) / (uBox * 0.5); vFade = 1.0 - smoothstep(0.72, 1.0, max(edge.x, max(edge.y, edge.z)));
    vec4 view = viewMatrix * vec4(vAt, 1.0); gl_Position = projectionMatrix * view;
    gl_PointSize = clamp(uSize * (0.6 + 0.9 * aSeed.y) * uPixels * projectionMatrix[1][1] / max(0.5, -view.z), 1.0, 9.0);
    vFade *= smoothstep(1.2, 3.0, -view.z);
  }`;
const FRAGMENT = `
  uniform vec3 uColor; uniform float uDim; uniform float uWarm; uniform vec4 uLampA; uniform vec4 uLampB; varying vec3 vAt; varying float vFade;
  float lamp(vec4 l) { return l.w > 0.0 ? pow(clamp(1.0 - distance(vAt, l.xyz) / l.w, 0.0, 1.0), 1.7) : 0.0; }
  void main() {
    float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard;
    vec3 c = uColor * (vec3(uDim) + vec3(1.0, 0.6, 0.3) * min(1.0, lamp(uLampA) + lamp(uLampB)) * uWarm);
    gl_FragColor = vec4(c, vFade * 0.8 * (1.0 - smoothstep(0.25, 0.5, d)) * clamp(max(c.r, c.b) * 2.0, 0.0, 1.0));
    #include <colorspace_fragment>
  }`;

export function createFlakes(v, F) {
  const n = F.n[qualityId()], rng = makeRng(19), pos = [], seed = [];
  for (let i = 0; i < n; i++) { pos.push(rng(), rng(), rng()); seed.push(rng(), rng(), rng()); }
  const geo = new BufferGeometry(), drift = new Vector3();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3)); geo.setAttribute('aSeed', new Float32BufferAttribute(seed, 3));
  const uniforms = { uBox: { value: new Vector3(...F.box) }, uAt: { value: new Vector3() }, uDrift: { value: drift }, uSize: { value: F.size }, uTime: v.time, uPixels: { value: 400 }, uColor: { value: new Color(F.color) }, ...GLOW };
  const mesh = new Points(geo, new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false }));
  mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.name = 'moodFlakes'; v.scene.add(mesh);
  return {
    /** push = { x, z } ความเร็วลม (หน่วยต่อวินาที) */
    update(dt, push) {
      drift.x += push.x * dt; drift.z += push.z * dt; drift.y -= F.fall * dt;
      uniforms.uAt.value.copy(v.cam.at); uniforms.uAt.value.y += F.box[1] * 0.3; uniforms.uPixels.value = v.renderer.domElement.height / 2;
    },
  };
}
