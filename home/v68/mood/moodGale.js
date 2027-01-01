// moodGale.js — หิมะในพายุ : แผ่นบางหันเข้ากล้อง ยืดตามทิศลม วนในกล่องรอบจุดที่กล้องมอง ขยับใน GPU · ใช้ทั้งเส้นหิมะ (soft 0) และก้อนฟุ้งเรี่ยพื้น (soft 1)
import { Color, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector2, Vector3 } from 'three';
import { makeRng } from 'quad/grid.js';
import { GLOW } from '../nightGlow.js';
import { qualityId } from '../quality.js';

const VERTEX = `
  attribute vec3 aHome; attribute vec3 aSeed; uniform vec3 uBox; uniform vec3 uAt; uniform vec3 uDrift; uniform vec3 uPush; uniform vec2 uSize; uniform float uLow; uniform float uSoft; varying vec3 vAt; varying vec2 vPad; varying float vFade;
  void main() {
    vec3 p = aHome * uBox + uDrift * (0.75 + 0.5 * aSeed.x);
    vec3 q = mod(p - uAt, uBox); vec2 mid = q.xz - uBox.xz * 0.5;
    float high = pow(q.y / uBox.y, uLow) * uBox.y; vAt = vec3(uAt.x + mid.x, uAt.y + high - uBox.y * 0.16, uAt.z + mid.y);
    vec2 edge = abs(mid) / (uBox.xz * 0.5); vFade = (1.0 - smoothstep(0.7, 1.0, max(edge.x, edge.y))) * smoothstep(0.0, 0.08, q.y / uBox.y) * (1.0 - smoothstep(0.88, 1.0, q.y / uBox.y));
    vec4 view = viewMatrix * vec4(vAt, 1.0); vec3 run = (viewMatrix * vec4(uPush, 0.0)).xyz; float speed = length(uPush);
    vec2 along = length(run.xy) > 0.001 ? normalize(run.xy) : vec2(1.0, 0.0), side = vec2(-along.y, along.x);
    float seen = mix(max(0.18, length(run.xy) / max(speed, 0.001)), 1.0, uSoft);
    view.xy += along * position.x * uSize.y * seen * (0.5 + aSeed.y) + side * position.y * uSize.x * (0.6 + 0.8 * aSeed.z);
    vPad = position.xy * 2.0; vFade *= smoothstep(mix(0.8, 3.0, uSoft), mix(2.2, 8.0, uSoft), -view.z); gl_Position = projectionMatrix * view;
    vec4 front = projectionMatrix * vec4(view.xy, view.z + 1.6 * uSoft, 1.0); gl_Position.z = front.z / front.w * gl_Position.w;   // ก้อนฟุ้งที่จมพื้นครึ่งใบต้องไม่โดนพื้นตัดเป็นขอบคม
  }`;
const FRAGMENT = `
  uniform vec3 uColor; uniform float uAlpha; uniform float uSoft; uniform float uDim; uniform float uWarm; uniform vec4 uLampA; uniform vec4 uLampB; varying vec3 vAt; varying vec2 vPad; varying float vFade;
  float lamp(vec4 l) { return l.w > 0.0 ? pow(clamp(1.0 - distance(vAt, l.xyz) / l.w, 0.0, 1.0), 1.7) : 0.0; }
  void main() {
    float shape = mix((1.0 - vPad.y * vPad.y) * (1.0 - vPad.x * vPad.x), pow(max(0.0, 1.0 - dot(vPad, vPad)), 1.6), uSoft);
    vec3 c = uColor * (vec3(uDim) + vec3(1.0, 0.6, 0.3) * min(1.0, lamp(uLampA) + lamp(uLampB)) * uWarm);
    gl_FragColor = vec4(c, shape * vFade * uAlpha * clamp(max(c.r, c.b) * 2.0, 0.0, 1.0)); if (gl_FragColor.a < 0.004) discard;
    #include <colorspace_fragment>
  }`;

function sheets(n) {
  const geo = new InstancedBufferGeometry(), rng = makeRng(53), triple = () => new InstancedBufferAttribute(Float32Array.from({ length: n * 3 }, () => rng()), 3);
  geo.setAttribute('position', new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('aHome', triple()); geo.setAttribute('aSeed', triple()); geo.instanceCount = 0;
  return geo;
}
export function createGale(v, F) {
  const n = F.n[qualityId()], geo = sheets(n), drift = new Vector3(), push = new Vector3(1, 0, 0);
  const uniforms = { uBox: { value: new Vector3(...F.box) }, uAt: { value: new Vector3() }, uDrift: { value: drift }, uPush: { value: push }, uSize: { value: new Vector2(...F.size) }, uLow: { value: F.low }, uSoft: { value: F.soft }, uAlpha: { value: 0 }, uColor: { value: new Color(F.color) }, ...GLOW };
  const mesh = new Mesh(geo, new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false }));
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 4; mesh.name = 'moodGale'; v.scene.add(mesh);
  return {
    /** wind = { x, z } หน่วยต่อวินาที · k = แรงพายุ 0–1 (0 = ไม่วาดเลย) */
    update(dt, wind, k) {
      mesh.visible = k > 0.01; if (!mesh.visible) return;
      push.set(wind.x, -F.fall, wind.z); drift.addScaledVector(push, dt); geo.instanceCount = Math.ceil(n * k); uniforms.uAlpha.value = F.alpha * Math.min(1, k * 1.5);
      uniforms.uAt.value.copy(v.cam.at);
    },
  };
}
