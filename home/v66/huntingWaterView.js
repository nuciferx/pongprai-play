// ผิวน้ำหนึ่งผืนและริ้วลอยหนึ่งชุด ใช้ลายเดียวกับพื้นดิน
import { BufferGeometry, Color, DynamicDrawUsage, Float32BufferAttribute, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { makeRng } from 'quad/grid.js';
import { HUNT, HUNT_GROUND as LOOK } from './configHunting.js';
import { groundPattern } from './huntingGround.js';

const { waterY, limit, core, stream: W } = HUNT, far = LOOK.far;
const varying = 'varying vec2 vFlow; varying vec4 vRiver;\n';
const waterColor = `#include <color_fragment>
  float side = abs(vFlow.x), pool = vRiver.w;
  float phase = fract(uTime * 0.24), second = fract(phase + 0.5);
  vec2 drift = vRiver.xy * (1.0 - 0.6 * pool) / 0.24;
  vec2 a = vFlow - drift * phase, b = vFlow - drift * second;
  float blend = abs(phase * 2.0 - 1.0);
  vec2 fine = vec2(0.60, 0.12), wide = vec2(0.42, 0.055);
  float s1 = mix(texture2D(uTile, a * wide).b, texture2D(uTile, b * wide).b, blend);
  float s2 = mix(texture2D(uTile, a * fine + vec2(0.3,0.)).b, texture2D(uTile, b * fine + vec2(0.3,0.)).b, blend);
  float shore = side + (s2 - 0.5) * 0.35 + 0.03 * sin(uTime * 1.3 + vFlow.y * 1.7);
  vec3 body = mix(uDeep, uLight, smoothstep(0.25, 1.0, side + (s1 - 0.5) * 0.7));
  body *= 1.0 - 0.32 * pool * (1.0 - smoothstep(0.35, 1.0, side));
  float glint = smoothstep(0.62, 0.72, (s1 + s2) * 0.5 + 0.06);
  float foam = smoothstep(0.88, 0.94, shore) * (1.0 - smoothstep(0.98, 1.1, shore));
  float wave = smoothstep(0.0014, 0.0055, vRiver.z) + 0.22 * smoothstep(0.002, 0.012, -vRiver.z);
  float light = glint * 0.24 * (1.0 - 0.75 * pool) + foam * 0.55 + wave * 0.62;
  diffuseColor.rgb = mix(body, vec3(0.86, 0.95, 0.88), min(light, 1.0));
  diffuseColor.a = mix(0.9, 0.66, smoothstep(0.5, 1.0, side)) + foam * 0.2;`;

function waterMaterial(v) {
  const mat = new MeshStandardMaterial({ transparent: true, roughness: 0.22, metalness: 0.05 });
  const uTile = { value: groundPattern(v) };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uTile, uTime: v.time, uDeep: { value: new Color(v.mood?.water.deep ?? LOOK.deep) }, uLight: { value: new Color(v.mood?.water.shallow ?? LOOK.shallow) } });
    sh.vertexShader = 'attribute vec2 aFlow; attribute vec4 aRiver;\n' + varying +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = aFlow; vRiver = aRiver; transformed.y += aRiver.z;');
    sh.fragmentShader = 'uniform sampler2D uTile; uniform float uTime; uniform vec3 uDeep; uniform vec3 uLight;\n' +
      varying + sh.fragmentShader.replace('#include <color_fragment>', waterColor);
  };
  return mat;
}

function strip(S, f) {
  const geo = new BufferGeometry(), pos = [], flow = [], index = [], stride = f.cols + 2;
  function row(z) {
    const x = S.streamX(z);
    for (let c = -1; c <= f.cols; c++) {
      const dx = Math.max(-W.water - 0.05, Math.min(W.water + 0.05, f.offset(c)));
      const i = pos.length / 3;
      pos.push(x + dx, waterY, z); flow.push(dx / (W.water + 0.05), z);
      if (i < stride || c === f.cols) continue;
      index.push(i - stride, i, i + 1, i - stride, i + 1, i - stride + 1);
    }
  }
  row(-far);
  for (let z = -HUNT.half; z <= -core; z += 0.5) row(z);
  const first = pos.length / 3;
  for (let r = 0; r < f.rows; r++) row(f.along(r));
  for (let z = core; z <= HUNT.half; z += 0.5) row(z);
  row(far);
  geo.setIndex(index);
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('aFlow', new Float32BufferAttribute(flow, 2));
  geo.computeVertexNormals();
  const river = new Float32BufferAttribute(new Float32Array(pos.length / 3 * 4), 4).setUsage(DynamicDrawUsage);
  for (let i = 0; i < river.count; i++) river.setY(i, 0.42 * (1 - 0.65 * Math.abs(flow[i * 2])));
  geo.setAttribute('aRiver', river);
  return { geo, river, first, stride };
}

function surface(v, S, f) {
  const { geo, river, first, stride } = strip(S, f);
  const mesh = new Mesh(geo, waterMaterial(v));
  mesh.receiveShadow = true;
  v.scene.add(mesh);
  return () => {
    for (let r = 0; r < f.rows; r++) {
      const start = first + r * stride + 1;
      for (let c = 0; c < f.cols; c++) {
        const i = r * f.cols + c;
        river.setXYZW(start + c, f.u[i] - f.slope[r] * f.v[i], f.v[i], f.eta[i], f.pool[i]);
      }
    }
    river.needsUpdate = true;
  };
}

// ริ้วหัวท้ายเรียว ลอยตามความเร็วโลก ค่อย ๆ จางแล้วเกิดใหม่ ไม่กองติดตลิ่ง
function streaks(v, S, sim) {
  const rng = makeRng(S.seed + 83), count = Math.round(186 * limit / core), geo = new BufferGeometry(), idx = [];
  const pos = new Float32BufferAttribute(new Float32Array(count * 12), 3).setUsage(DynamicDrawUsage);
  function reset(p) {
    p.z = (rng() * 2 - 1) * limit;
    p.x = S.streamX(p.z) + (rng() * 2 - 1) * W.water * 0.93;
    p.age = 0; p.life = 2 + rng() * 4; p.length = 0.06 + rng() * 0.14;
    return p;
  }
  const live = Array.from({ length: count }, (_, i) => {
    const j = i * 4, p = reset({});
    idx.push(j, j + 1, j + 2, j, j + 2, j + 3);
    p.age = p.life * rng();
    return p;
  });
  geo.setIndex(idx); geo.setAttribute('position', pos);
  const mesh = new Mesh(geo, new MeshBasicMaterial({ color: '#d6fff2', transparent: true, opacity: 0.54, depthWrite: false }));
  mesh.frustumCulled = false; mesh.renderOrder = 1; v.scene.add(mesh);
  return dt => {
    for (let i = 0; i < count; i++) {
      const p = live[i], j = i * 4;
      p.age += dt;
      if (p.age >= p.life || p.z > limit) reset(p);
      const { u, v: speed, h } = sim.at(p.x, p.z), y = h + 0.008;
      const fade = Math.min(1, p.age * 2, (p.life - p.age) * 2);
      const dx = u * p.length * fade, dz = speed * p.length * fade;
      p.x += u * dt; p.z += speed * dt;
      pos.setXYZ(j, p.x - dx, y, p.z - dz);
      pos.setXYZ(j + 1, p.x - dz * 0.17, y, p.z + dx * 0.17);
      pos.setXYZ(j + 2, p.x + dx, y, p.z + dz);
      pos.setXYZ(j + 3, p.x + dz * 0.17, y, p.z - dx * 0.17);
    }
    pos.needsUpdate = true;
  };
}

export function createStreamView(v, S, sim) {
  const paint = surface(v, S, sim.field), drift = streaks(v, S, sim);
  paint(); drift(0);
  return { update(dt, t, heroAt) { paint(); drift(Math.min(dt, 0.1)); } };
}
