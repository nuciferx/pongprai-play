// fire.js — ไฟและควัน : เปลวหลายลิ้น ประกายลากเส้น ควันรับแดดและแสงไฟ ถ่านเรือง · วาดเป็นแผ่นหันหากล้อง 2 ชุดทั้งฉาก
import { BufferAttribute, Color, CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, PointLight, ShaderMaterial, Vector3 } from 'three';

const FLAME = Object.freeze({ layers: 2, wide: 1.15, tall: 1.75, shift: 0.17 });
const EMBER = Object.freeze({ max: 46, rate: 9, life: [0.9, 2.1], up: [0.7, 1.5], size: 0.026 });
const SMOKE = Object.freeze({ max: 110, life: [3.4, 5.2], up: 0.62, grow: 0.85, start: 0.2, wind: [0.2, -0.06], alpha: 0.62 });
const KIND = Object.freeze({ flame: 0, ember: 1, glow: 2, coal: 3 });

const NOISE = `
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ return noise(p) * 0.55 + noise(p * 2.1 + 7.3) * 0.3 + noise(p * 4.3 + 3.1) * 0.15; }`;
/** แผ่นหันหากล้อง · iBox = กว้าง สูง หมุน จุดยึด (0 กลาง 1 ฐาน) · upright 1 = ตั้งตรงตามแกนโลก (เปลว) 0 = หันหากล้องเต็ม */
const VERT = `
attribute vec3 iPos; attribute vec4 iBox; attribute vec4 iData; attribute vec4 iTone;
varying vec2 vP; varying vec4 vData; varying vec4 vTone;
void main(){
  vP = position.xy; vData = iData; vTone = iTone;
  vec2 q = position.xy; float upright = iData.w; q.y += iBox.w;
  float c = cos(iBox.z), s = sin(iBox.z); q = vec2(q.x * c - q.y * s, q.x * s + q.y * c) * iBox.xy * 0.5;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  up = normalize(mix(up, vec3(0.0, 1.0, 0.0), upright * 0.55));
  gl_Position = projectionMatrix * viewMatrix * vec4(iPos + right * q.x + up * q.y, 1.0);
}`;
/** ออกเป็น premultiplied : alpha < 1 = เรืองทับฉาก · alpha สูง = บังฉาก (เปลวจึงไม่ซีดตอนกลางวัน) */
const HOT = `
varying vec2 vP; varying vec4 vData; varying vec4 vTone; uniform float uTime;
${NOISE}
vec4 flame(vec2 p, float seed){
  float y = p.y * 0.5 + 0.5, t = uTime * 1.15 + seed * 13.0;
  float sway = (noise(vec2(seed * 5.0, t * 0.9 - y * 1.2)) - 0.5) * 0.75 * y * y;
  float warp = (fbm(vec2(p.x * 1.6 + seed * 4.0, y * 2.0 - t * 1.6)) - 0.5) * 0.85 * smoothstep(0.05, 0.7, y);
  float x = p.x - sway + warp;
  float w = 0.62 * pow(max(0.0, 1.0 - y), 0.72) * smoothstep(-0.08, 0.16, y);
  float tongue = fbm(vec2(x * 3.4 - seed * 2.0, y * 2.6 - t * 2.5));
  float lick = noise(vec2(x * 6.0 + seed, y * 4.2 - t * 4.1));
  float d = (w - abs(x)) * 1.9 + (tongue - 0.48) * (0.35 + 1.15 * y) + (lick - 0.5) * 0.22 * y - y * 0.16;
  float a = smoothstep(0.0, 0.09, d);
  vec3 c = mix(vec3(0.78, 0.09, 0.015), vec3(1.0, 0.3, 0.02), smoothstep(0.04, 0.2, d));
  c = mix(c, vec3(1.0, 0.62, 0.08), smoothstep(0.2, 0.4, d));
  c = mix(c, vec3(1.0, 0.88, 0.38), smoothstep(0.42, 0.66, d + (0.35 - y) * 0.35));
  c = mix(c, vec3(1.0, 0.97, 0.78), smoothstep(0.72, 1.02, d + (0.3 - y) * 0.5));
  float thin = mix(0.95, 0.55, smoothstep(0.35, 1.0, y));
  return vec4(c * a, a * thin);
}
void main(){
  int kind = int(vData.x + 0.5); float seed = vData.y, r = length(vP); vec4 o = vec4(0.0);
  if (kind == 0) o = flame(vP, seed) * vTone.a;
  else if (kind == 1) { float a = pow(max(0.0, 1.0 - r), 1.6); o = vec4(vTone.rgb * a * 1.6, a * 0.5) * vTone.a; }
  else if (kind == 2) { float a = pow(max(0.0, 1.0 - r), 2.2); o = vec4(vTone.rgb * a, 0.0) * vTone.a; }
  else { float n = fbm(vP * 2.6 + vec2(seed, uTime * 0.35)), a = 1.0 - smoothstep(0.45, 1.0, r + (n - 0.5) * 0.7); o = vec4(mix(vec3(0.7, 0.06, 0.0), vec3(1.0, 0.55, 0.1), smoothstep(0.4, 0.72, n)) * a, a * 0.8) * vTone.a; }
  if (max(o.a, max(o.r, o.g)) < 0.004) discard;
  gl_FragColor = o;   // สีเปลวกำหนดเป็นสีจอตรง ๆ
}`;
const HAZE = `
varying vec2 vP; varying vec4 vData; varying vec4 vTone; uniform vec3 uSun; uniform vec3 uShade; uniform vec3 uFire;
${NOISE}
float puff(vec2 p, float seed, float age){ vec2 w = vec2(fbm(p * 1.1 + seed), fbm(p * 1.1 + seed + 9.0)) - 0.5; return 1.0 - length(p + w * 0.75) + (fbm(p * 2.2 + seed * 3.0 + vec2(0.0, -age * 1.4)) - 0.5) * 0.85; }
void main(){
  float seed = vData.y, age = vData.z; if (length(vP) > 0.995) discard;
  float d = puff(vP, seed, age), wear = 0.16 + age * 0.34;
  float a = smoothstep(wear, wear + 0.42, d) * (1.0 - smoothstep(0.72, 1.0, length(vP))) * vTone.a;
  if (a < 0.004) discard;
  float lit = clamp(0.5 + (d - puff(vP + vec2(-0.16, 0.2), seed, age)) * 1.5, 0.0, 1.0);
  lit = floor(lit * 4.0 + 0.5) / 4.0 * 0.45 + lit * 0.55;
  float under = 1.0 - smoothstep(-0.65, 0.5, vTone.g * vP.x + vTone.b * vP.y);   // ด้านล่างของก้อนรับแสงไฟ
  vec3 c = mix(uShade, uSun, lit) + uFire * vTone.r * (0.25 + under);
  gl_FragColor = vec4(linearToOutputTexel(vec4(c, 1.0)).rgb * a, a);
}`;

/** ถังแผ่นหันหากล้อง : push(ตำแหน่ง, กล่อง, ข้อมูล, สี) ใหม่ทุกเฟรม */
function sheet(scene, cap, fragmentShader, uniforms, order) {
  const g = new InstancedBufferGeometry(), at = {}, size = { iPos: 3, iBox: 4, iData: 4, iTone: 4 };
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [k, n] of Object.entries(size)) { at[k] = new InstancedBufferAttribute(new Float32Array(cap * n), n); at[k].setUsage(DynamicDrawUsage); g.setAttribute(k, at[k]); }
  const mesh = new Mesh(g, new ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }));
  mesh.frustumCulled = false; mesh.renderOrder = order; scene.add(mesh);
  let n = 0;
  return {
    begin() { n = 0; },
    push(pos, box, data, tone) { if (n >= cap) return; at.iPos.array.set(pos, n * 3); at.iBox.array.set(box, n * 4); at.iData.array.set(data, n * 4); at.iTone.array.set(tone, n * 4); n++; },
    end() { g.instanceCount = n; for (const a of Object.values(at)) a.needsUpdate = true; },
  };
}
const hash = (i, s) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
const wave = (x, s) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i, s) * (1 - u) + hash(i + 1, s) * u; };
const rr = ([a, b]) => a + (b - a) * Math.random();

/** hearths = [{ x, y, z, size, light?, glow? (ตัวคูณความสว่าง ปกติ 1), smoke (แรงควัน), flame: false = ปล่องควันอย่างเดียว, on?() = ติดอยู่ไหม (ดับ = ไม่มีเปลวและแสงเป็น 0) }] · แก้ x y z size glow ระหว่างเล่นได้
 *  → { hearths, update(dt, t, dark 0–1, camera) } · dark = ความมืด : เปลวสูงขึ้นและแสงแรงขึ้นตอนค่ำ */
export function createFires(scene, hearths) {
  const time = { value: 0 }, tint = { uSun: { value: new Color() }, uShade: { value: new Color() }, uFire: { value: new Color('#FF6A1E') } };
  const haze = sheet(scene, SMOKE.max, HAZE, tint, 3), hot = sheet(scene, EMBER.max + hearths.length * 8, HOT, { uTime: time }, 4), smokes = [], embers = [], eye = new Vector3(), side = new Vector3();
  const DAY = [new Color('#F4F0E8'), new Color('#85868C')], NIGHT = [new Color('#56607E'), new Color('#262C40')];
  for (const h of hearths) { h.seed = hearths.indexOf(h) * 3.7 + 1; h.puff = Math.random(); h.spark = 0; if (h.light) { h.lamp = new PointLight('#FF8E3A', 0, h.light, 1.6); h.lamp.position.set(h.x, h.y + h.size * 0.9, h.z); scene.add(h.lamp); } }

  const burn = (h, dt, t, dark) => {
    const beat = 0.9 + 0.1 * wave(t * 7, h.seed) + 0.07 * wave(t * 17, h.seed + 4), s = h.size * (0.8 + 0.28 * dark), tall = s * FLAME.tall * beat;
    if (h.lamp) { h.lamp.intensity = (0.7 + 4.6 * dark) * beat * (h.glow ?? 1); h.lamp.position.y = h.y + h.size * 0.9; h.lamp.position.x = h.x + 0.05 * wave(t * 5, 8); h.lamp.position.z = h.z + 0.05 * wave(t * 5, 9); }
    hot.push([h.x, h.y + 0.02, h.z], [s * 1.25, s * 0.75, 0, 0], [KIND.coal, h.seed, 0, 0], [1, 1, 1, 0.7 + 0.3 * beat]);
    hot.push([h.x, h.y + s * 0.6, h.z], [s * 4.6, s * 4.6, 0, 0], [KIND.glow, 0, 0, 0], [1, 0.42, 0.1, (0.1 + 0.3 * dark) * beat * (h.glow ?? 1)]);
    const tongues = [0, 1, 2].map((k) => { const a = h.seed + k * 2.094, x = Math.cos(a), z = Math.sin(a); return { x, z, k, near: x * eye.x + z * eye.z }; }).sort((a, b) => a.near - b.near);
    const lick = (q) => { const hi = 0.62 + 0.22 * wave(t * 2.3, h.seed + q.k * 5); hot.push([h.x + q.x * s * 0.27, h.y - s * 0.05, h.z + q.z * s * 0.27], [s * 0.6, s * hi * 1.15, -0.12 * (q.x * side.x + q.z * side.z), 1], [KIND.flame, h.seed + 11 + q.k * 4.3, 0, 1], [1, 1, 1, 0.95]); };
    tongues.filter((q) => q.near < 0).forEach(lick);
    for (let k = FLAME.layers - 1; k >= 0; k--) {   // ชั้นหลังวาดก่อน : กระจายรอบกองตามทิศกล้อง
      const a = h.seed + k * 2.4, off = k ? s * FLAME.shift : 0, w = s * FLAME.wide * (1 - k * 0.2), tl = tall * (1 - k * 0.2);
      hot.push([h.x + side.x * Math.sin(a) * off * 1.5 - eye.x * off, h.y - s * 0.04, h.z + side.z * Math.sin(a) * off * 1.5 - eye.z * off], [w, tl, 0.06 * wave(t * 0.8, h.seed + k), 1], [KIND.flame, h.seed + k * 3.1, 0, 1], [1, 1, 1, 1]);
    }
    tongues.filter((q) => q.near >= 0).forEach(lick);
    h.spark += dt * EMBER.rate * (0.5 + 0.8 * dark) * Math.min(1, h.size * 1.6);
    while (h.spark > 1) { h.spark--; if (embers.length < EMBER.max) embers.push({ x: h.x + (Math.random() - 0.5) * s * 0.5, y: h.y + s * (0.3 + Math.random() * 0.6), z: h.z + (Math.random() - 0.5) * s * 0.5, vx: (Math.random() - 0.5) * 0.4, vy: rr(EMBER.up), vz: (Math.random() - 0.5) * 0.4, t: 0, life: rr(EMBER.life), seed: Math.random() * 99 }); }
  };
  const smoulder = (h, dt) => {
    h.puff += dt * 3.1 * h.smoke;
    while (h.puff > 1) { h.puff--; if (smokes.length < SMOKE.max) smokes.push({ x: h.x + (Math.random() - 0.5) * h.size * 0.2, y: h.y + h.size * (h.flame === false ? 0.1 : 1.25), z: h.z + (Math.random() - 0.5) * h.size * 0.2, k: h.size, vy: SMOKE.up * (0.85 + Math.random() * 0.4), t: 0, life: rr(SMOKE.life), seed: Math.random() * 60, spin: (Math.random() - 0.5) * 0.7, hot: h.flame === false ? 0 : 1, a: Math.min(1, 0.55 + h.smoke * 0.45) }); }
  };
  const drift = (dt, t, dark, thin) => {
    for (let i = smokes.length - 1; i >= 0; i--) { const p = smokes[i]; p.t += dt; if (p.t >= p.life) smokes.splice(i, 1); }
    for (const p of smokes) {   // เกิดก่อน = อยู่ไกลบนสุด วาดก่อน
      const u = p.t / p.life, lean = Math.min(1, u * 2.2);
      p.y += p.vy * (1 - u * 0.45) * dt; p.x += (SMOKE.wind[0] * lean + 0.16 * wave(t * 0.5 + p.seed, 5)) * dt; p.z += (SMOKE.wind[1] * lean + 0.12 * wave(t * 0.45 + p.seed, 6)) * dt;
      const size = p.k * (SMOKE.start + 0.35) + SMOKE.grow * p.k * 1.7 * (1 - Math.exp(-u * 2.4));
      const turn = p.seed + p.spin * p.t;
      haze.push([p.x, p.y, p.z], [size, size, turn, 0], [0, p.seed, u, 0], [p.hot * (0.25 + dark * 0.6) * Math.max(0, 1 - u * 2.8), Math.sin(turn), Math.cos(turn), SMOKE.alpha * p.a * Math.min(1, u * 8) * (1 - u) * thin]);
    }
  };
  const rise = (dt, t) => {
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i]; e.t += dt; if (e.t >= e.life) { embers.splice(i, 1); continue; }
      e.vx += wave(t * 1.7 + e.seed, 1) * 1.5 * dt; e.vz += wave(t * 1.4 + e.seed, 2) * 1.5 * dt; e.vy *= 1 - 0.25 * dt; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
      const k = 1 - e.t / e.life, tw = 0.7 + 0.3 * Math.sin(t * 26 + e.seed);
      hot.push([e.x, e.y, e.z], [EMBER.size * (0.7 + k), EMBER.size * (1.4 + e.vy * 1.5), -e.vx * 0.5, 0], [KIND.ember, e.seed, 0, 0], [1, 0.25 + 0.5 * k, 0.05 + 0.15 * k, Math.min(1, k * 3) * tw]);
    }
  };
  for (const h of hearths) if (h.smoke && (!h.on || h.on())) for (let i = 0; i < 160; i++) { smoulder(h, 1 / 30); drift(1 / 30 / hearths.length, i / 30, 0, 1); }   // เปิดมามีควันลอยอยู่แล้ว
  return {
    hearths,
    update(dt, t, dark, camera) {
      time.value = t; tint.uSun.value.copy(DAY[0]).lerp(NIGHT[0], dark); tint.uShade.value.copy(DAY[1]).lerp(NIGHT[1], dark);
      const look = Math.max(-1, Math.min(-0.75, camera.getWorldDirection(eye).y));   // ก้มมาก = ควันบางลง ไม่บังเปลว
      eye.setY(0).normalize().negate(); side.set(eye.z, 0, -eye.x);
      haze.begin(); hot.begin();
      for (const h of hearths) { if (h.on && !h.on()) { if (h.lamp) h.lamp.intensity = 0; continue; } if (h.flame !== false) burn(h, dt, t, dark); if (h.smoke) smoulder(h, dt); }
      drift(dt, t, dark, 1 - 0.35 * Math.max(0, (0.75 + look) / -0.25)); rise(dt, t); haze.end(); hot.end();
    },
  };
}
