// moodWall.js — กำแพงฝุ่นของพายุฝุ่น : ผืนโค้งด้านต้นลม ขอบบนเป็นก้อนเมฆม้วน เคลื่อนจากขอบฟ้าเข้าหาตัวเราช่วงก่อตัว แล้วจางไปเมื่อฝุ่นกลืนทั้งฉาก
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, ShaderMaterial } from 'three';

const VERTEX = `
  attribute vec2 aPad; uniform float uR; uniform float uHigh; varying vec2 vPad;
  void main() { vPad = aPad; vec3 p = vec3(position.x * uR, position.y * uHigh - 2.0, position.z * uR); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`;
const FRAGMENT = `
  uniform float uTime; uniform float uShow; uniform vec3 uLow; uniform vec3 uTop; uniform vec3 uSky; varying vec2 vPad;
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
  float puff(vec2 p) { return noise(p) * 0.52 + noise(p * 2.1 + 5.0) * 0.28 + noise(p * 4.3 + 9.0) * 0.14 + noise(p * 8.7) * 0.06; }
  void main() {
    vec2 p = vec2(vPad.x * 13.0, vPad.y * 4.2 - uTime * 0.16); float a = puff(p), b = puff(p + vec2(a * 1.6, 0.55));
    float side = smoothstep(0.0, 0.2, vPad.x) * smoothstep(1.0, 0.8, vPad.x), crown = 0.42 + 0.5 * puff(vec2(vPad.x * 9.0 + 3.0, uTime * 0.05)) * side;
    float body = 1.0 - smoothstep(crown - 0.05, crown + 0.07, vPad.y + (b - 0.5) * 0.34);
    vec3 c = mix(uLow, uTop, clamp(vPad.y * 0.9 + (b - 0.42) * 1.9, 0.0, 1.0)); c *= uSky;
    gl_FragColor = vec4(c, body * side * uShow); if (gl_FragColor.a < 0.01) discard;
    #include <colorspace_fragment>
  }`;

function arc(wide, turn) {
  const n = 48, pos = [], pad = [], index = [];
  for (let i = 0; i <= n; i++) for (const y of [0, 1]) { const a = turn + (i / n - 0.5) * wide; pos.push(Math.cos(a), y, Math.sin(a)); pad.push(i / n, y); }
  for (let i = 0; i < n; i++) { const k = i * 2; index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  const geo = new BufferGeometry(); geo.setAttribute('position', new Float32BufferAttribute(pos, 3)); geo.setAttribute('aPad', new Float32BufferAttribute(pad, 2)); geo.setIndex(index);
  return geo;
}
/** dir = ทิศที่ลมพัดไป (กำแพงมาจากฝั่งตรงข้าม) */
export function createWall(v, W, dir) {
  const sky = new Color(), uniforms = { uTime: v.time, uShow: { value: 0 }, uR: { value: W.far }, uHigh: { value: W.high }, uLow: { value: new Color(W.low) }, uTop: { value: new Color(W.top) }, uSky: { value: sky } };
  const mesh = new Mesh(arc(W.arc, dir + Math.PI), new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide }));
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2; mesh.name = 'moodWall'; v.scene.add(mesh);
  const day = new Color(W.top);
  /** กลางคืนฟ้าหรี่แค่ไหน กำแพงหรี่เท่านั้น */
  mesh.onBeforeRender = () => { const b = v.scene.background; sky.setScalar(Math.min(1, Math.max(b.r, b.g, b.b) / Math.max(day.r, day.g, day.b))); };
  return {
    /** s = พายุ { warn, full, leaving } */
    update(s) {
      const k = s.warn * s.warn; mesh.visible = s.warn > 0.02 && s.full < 0.98 && !s.leaving; if (!mesh.visible) return;
      uniforms.uR.value = W.far + (W.near - W.far) * Math.min(1, k * 0.72 + s.full * 0.5); uniforms.uShow.value = Math.min(1, s.warn * 4) * (1 - s.full);
      mesh.position.set(v.cam.at.x, v.cam.at.y, v.cam.at.z);
    },
  };
}
